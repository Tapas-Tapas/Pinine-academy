"""Admin API (/api/v1/admin/...). Every view here uses IsAdminRole; a test enforces it.
Every change is written to the audit log in the same transaction."""
import csv
import logging
import time
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count
from django.forms.models import model_to_dict
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from books.models import Book, Chapter, module_label
from exams import services as exam_services
from exams.models import Attempt, Exam, Question, QuestionKey, Registration, Result, RetakePass
from notices import services as notice_services
from notices.models import Notice, Notification
from orders import services as order_services
from orders.models import Order
from orders.views import OrderSerializer

from .audit import audit
from .exceptions import AppError
from . import cloudinary, home_stats, team, toppers
from .models import AuditLog, ContactMessage, HomeStat, TeamMember, ToppersWeek, WeeklyTopper
from .pagination import CataloguePagination
from .permissions import IsAdminRole

log = logging.getLogger(__name__)

User = get_user_model()


def _snapshot(obj):
    data = model_to_dict(obj)
    return {k: (str(v) if not isinstance(v, (int, float, bool, str, type(None), list, dict)) else v) for k, v in data.items()}


class AuditedModelViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]

    def perform_create(self, serializer):
        with transaction.atomic():
            obj = serializer.save(**self.extra_create_kwargs())
            audit(self.request.user, f"{obj._meta.model_name}.create", obj, after=_snapshot(obj))

    # Uploaded files a record stops pointing at (replaced or deleted) are removed from Cloudinary
    # once the change commits, unless another record still uses them.
    def perform_update(self, serializer):
        with transaction.atomic():
            before = _snapshot(serializer.instance)
            old_files = cloudinary.refs_of(serializer.instance)
            obj = serializer.save()
            audit(self.request.user, f"{obj._meta.model_name}.update", obj, before=before, after=_snapshot(obj))
            cloudinary.release(old_files - cloudinary.refs_of(obj))

    def perform_destroy(self, instance):
        with transaction.atomic():
            audit(self.request.user, f"{instance._meta.model_name}.delete", instance, before=_snapshot(instance))
            files = cloudinary.refs_of(instance) | self.extra_files_of(instance)
            instance.delete()
            cloudinary.release(files)

    def extra_files_of(self, instance):
        """Files of records deleted along with this one."""
        return set()

    def extra_create_kwargs(self):
        return {}


# ---------- dashboard ------------------------------------------------------------
class DashboardView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        now = timezone.now()
        students = User.objects.filter(role="student")
        return Response({
            "students": students.count(),
            "students_this_week": students.filter(date_joined__gte=now - timedelta(days=7)).count(),
            "exams": Exam.objects.count(),
            "exams_upcoming": Exam.objects.filter(status=Exam.Status.SCHEDULED).count(),
            "live_attempts": Attempt.objects.filter(status=Attempt.Status.IN_PROGRESS).count(),
            # By the clock, like effective_status: a test whose time is up counts even before the job marks it closed.
            "results_waiting": Exam.objects.filter(category="live", closes_at__lte=timezone.now())
            .exclude(status__in=[Exam.Status.DRAFT, Exam.Status.PUBLISHED]).count(),
            "orders_pending": Order.objects.filter(status__in=["pending", "contacted"]).count(),
            "orders_pending_over_24h": Order.objects.filter(status="pending", created_at__lt=now - timedelta(hours=24)).count(),
            "books_low_stock": Book.objects.filter(is_active=True, stock__lt=10).count(),
            "contact_unhandled": ContactMessage.objects.filter(handled=False).count(),
            "emails_failed": Notification.objects.filter(email_status="failed").count(),
            "recent_activity": list(AuditLog.objects.values("action", "target_type", "target_id", "before", "after", "created_at")[:10]),
        })


# ---------- students ---------------------------------------------------------------
ACCESS_FIELDS = ("live_access_until", "practice_access_until")
MAX_ACCESS_DAYS = 5 * 366


def check_access_date(value):
    """An access end date: empty removes access; otherwise today or later, at most five years ahead."""
    if value is None:
        return value
    today = timezone.localdate()
    if value < today:
        raise serializers.ValidationError("Pick today or a later date. Clear the date to remove access.")
    if value > today + timedelta(days=MAX_ACCESS_DAYS):
        raise serializers.ValidationError("Pick a date within five years.")
    return value


class StudentSerializer(serializers.ModelSerializer):
    tests_taken = serializers.IntegerField(read_only=True)
    order_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "whatsapp", "student_class", "target_exam", "email_verified",
                  "is_active", "date_joined", "last_login", "tests_taken", "order_count", *ACCESS_FIELDS]
        read_only_fields = [f for f in fields if f not in ("is_active", *ACCESS_FIELDS)]

    validate_live_access_until = staticmethod(check_access_date)
    validate_practice_access_until = staticmethod(check_access_date)

    def validate_is_active(self, value):
        # Admins stop a student taking tests by removing exam access; the student can still sign in,
        # read notices, order books and see past results. Turning an account back on stays possible
        # for accounts switched off before this rule.
        if not value:
            raise serializers.ValidationError("Students keep their sign-in. To stop tests, remove their exam access.")
        return value


class GrantAccessIn(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(), min_length=1, max_length=500)
    kind = serializers.ChoiceField(choices=["live", "practice", "both"])
    until = serializers.DateField(allow_null=True)

    def validate_until(self, value):
        return check_access_date(value)


class StudentViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = StudentSerializer
    filterset_fields = ["student_class", "target_exam", "email_verified", "is_active"]
    search_fields = ["email", "full_name", "whatsapp"]
    ordering_fields = ["date_joined", "full_name"]
    http_method_names = ["get", "patch", "post"]  # post: only the grant-access action (no create)

    def get_queryset(self):
        qs = User.objects.filter(role="student").annotate(
            tests_taken=Count("attempts", distinct=True), order_count=Count("orders", distinct=True)
        ).order_by("-date_joined")
        # ?access=live|practice: has that access today; ?access=none: has neither.
        access, today = self.request.query_params.get("access"), timezone.localdate()
        if access == "live":
            qs = qs.filter(live_access_until__gte=today)
        elif access == "practice":
            qs = qs.filter(practice_access_until__gte=today)
        elif access == "none":
            qs = qs.exclude(live_access_until__gte=today).exclude(practice_access_until__gte=today)
        return qs

    def perform_update(self, serializer):
        def state(u):
            return {"is_active": u.is_active, **{f: getattr(u, f) and getattr(u, f).isoformat() for f in ACCESS_FIELDS}}

        with transaction.atomic():
            before = state(serializer.instance)
            obj = serializer.save()
            after = state(obj)
            if not any(getattr(obj, f) for f in ACCESS_FIELDS):
                # "Stop exams": also close any single exam a reset had opened for them.
                after["reset_passes_removed"] = RetakePass.objects.filter(user=obj).delete()[0]
            audit(self.request.user, "student.update", obj, before=before, after=after)

    @action(detail=False, methods=["post"], url_path="grant-access")
    def grant_access(self, request):
        """Set (or, with until=null, remove) exam access for many students at once."""
        data = GrantAccessIn(data=request.data)
        data.is_valid(raise_exception=True)
        kind, until = data.validated_data["kind"], data.validated_data["until"]
        fields = list(ACCESS_FIELDS) if kind == "both" else [f"{kind}_access_until"]
        with transaction.atomic():
            students = User.objects.filter(role="student", pk__in=data.validated_data["ids"])
            ids = sorted(students.values_list("pk", flat=True))
            changed = students.update(**{f: until for f in fields})
            if until is None and kind == "both":
                RetakePass.objects.filter(user_id__in=ids).delete()  # no exams at all, reset passes included
            audit(request.user, "student.grant_access", None, target_type="accounts.User",
                  after={"student_ids": ids, "access": kind, "until": until and until.isoformat()})
        return Response({"updated": changed})


# ---------- exams -----------------------------------------------------------------
class ExamAdminSerializer(serializers.ModelSerializer):
    question_count = serializers.IntegerField(read_only=True)
    registration_count = serializers.IntegerField(read_only=True)
    effective_status = serializers.SerializerMethodField()

    class Meta:
        model = Exam
        fields = [
            "id", "title", "exam_type", "category", "difficulty", "duration_minutes", "opens_at", "closes_at",
            "status", "effective_status", "max_attempts", "shuffle_questions", "shuffle_options", "result_mode",
            "default_marks", "default_negative", "instructions", "results_published_at", "question_count",
            "registration_count", "created_at",
        ]
        read_only_fields = ["status", "results_published_at", "max_attempts"]  # always one sitting

    def get_effective_status(self, obj):
        return exam_services.effective_status(obj)

    def validate(self, data):
        inst = self.instance
        category = data.get("category", inst.category if inst else "live")
        if category == "live":
            data.setdefault("result_mode", "after_publish")
        if inst and inst.status != Exam.Status.DRAFT:
            locked = {"category", "duration_minutes", "opens_at", "closes_at", "max_attempts", "exam_type"}
            changed = [f for f in locked if f in data and data[f] != getattr(inst, f)]
            if changed:
                raise serializers.ValidationError(
                    {f: "Can't change after scheduling. Use 'extend window' for timing." for f in changed}
                )
        opens = data.get("opens_at", inst.opens_at if inst else None)
        closes = data.get("closes_at", inst.closes_at if inst else None)
        if opens and closes and closes <= opens:
            raise serializers.ValidationError({"closes_at": "Must be after the opening time."})
        return data


class ExamAdminViewSet(AuditedModelViewSet):
    serializer_class = ExamAdminSerializer
    filterset_fields = ["category", "exam_type", "status"]
    search_fields = ["title"]

    def get_queryset(self):
        return Exam.objects.annotate(
            question_count=Count("questions", distinct=True), registration_count=Count("registrations", distinct=True)
        ).order_by("-created_at")

    def extra_create_kwargs(self):
        return {"created_by": self.request.user}

    def perform_destroy(self, instance):
        if instance.status != Exam.Status.DRAFT:
            raise AppError("not_draft", "Only draft exams can be deleted.", 409)
        super().perform_destroy(instance)

    def extra_files_of(self, instance):
        return set().union(*(cloudinary.refs_of(q) for q in instance.questions.select_related("key")))

    @action(detail=True, methods=["post"])
    def schedule(self, request, pk=None):
        exam = exam_services.schedule_exam(pk, request.user)
        return Response(ExamAdminSerializer(self.get_queryset().get(pk=exam.pk)).data)

    @action(detail=True, methods=["post"], url_path="extend-window")
    def extend_window(self, request, pk=None):
        minutes = int(request.data.get("minutes", 0))
        if not 1 <= minutes <= 240:
            raise AppError("invalid", "Minutes must be between 1 and 240.")
        exam_services.extend_window(pk, minutes, request.user)
        return Response(ExamAdminSerializer(self.get_queryset().get(pk=pk)).data)

    @action(detail=True, methods=["get"])
    def monitor(self, request, pk=None):
        exam = self.get_object()
        counts = exam_services.exam_counts(exam)
        counts["registered"] = exam.registrations.count()
        return Response(counts)

    @action(detail=True, methods=["get"])
    def results(self, request, pk=None):
        exam = self.get_object()
        rows = (
            Result.objects.filter(attempt__exam=exam)
            .select_related("attempt__user")
            .order_by("rank", "-score")
        )
        regs = {r.user_id: r for r in Registration.objects.filter(exam=exam)}
        data = [{
            "attempt_id": r.attempt_id, "student": r.attempt.user.email,
            "name": getattr(regs.get(r.attempt.user_id), "name_on_result", r.attempt.user.full_name),
            "reg_code": getattr(regs.get(r.attempt.user_id), "reg_code", ""),
            "score": r.score, "max_score": r.max_score, "correct": r.correct, "wrong": r.wrong,
            "accuracy": r.accuracy, "rank": r.rank, "percentile": r.percentile,
            "time_used_seconds": r.attempt.time_used_seconds, "tab_switches": r.attempt.tab_switches,
            "screenshot_attempts": r.attempt.screenshot_attempts, "end_reason": r.attempt.end_reason,
            "student_id": r.attempt.user_id,
        } for r in rows]
        if request.query_params.get("export") == "csv":
            resp = HttpResponse(content_type="text/csv")
            resp["Content-Disposition"] = f'attachment; filename="results-exam-{exam.pk}.csv"'
            if data:
                w = csv.DictWriter(resp, fieldnames=list(data[0].keys()))
                w.writeheader()
                w.writerows({k: csv_safe(v) for k, v in row.items()} for row in data)
            return resp
        return Response({"counts": exam_services.exam_counts(exam), "results": data})

    @action(detail=True, methods=["get"])
    def students(self, request, pk=None):
        """Everyone linked to this exam (registered or attempted) and where they stand, so the admin
        can pick the one student to reset: absent, cut off mid-test, or auto-submitted."""
        exam = self.get_object()
        now = timezone.now()
        rows = {}
        for reg in Registration.objects.filter(exam=exam).select_related("user")[:3000]:
            rows[reg.user_id] = {"student_id": reg.user_id, "email": reg.user.email, "name": reg.name_on_result,
                                 "reg_code": reg.reg_code, "status": "not_started"}
        for a in Attempt.objects.filter(exam=exam).select_related("user", "result")[:3000]:
            row = rows.setdefault(a.user_id, {"student_id": a.user_id, "email": a.user.email,
                                              "name": a.user.full_name, "reg_code": ""})
            res = getattr(a, "result", None)
            row.update({
                "status": "time_over" if a.status == Attempt.Status.IN_PROGRESS and now > a.deadline else a.status,
                "end_reason": a.end_reason, "started_at": a.started_at,
                "score": res.score if res else None, "max_score": res.max_score if res else None,
                "warnings": a.tab_switches + a.screenshot_attempts,
            })
        passes = {p.user_id: p.expires_at for p in RetakePass.objects.filter(exam=exam, expires_at__gt=now)}
        for uid, until in passes.items():
            if uid in rows:
                rows[uid]["pass_until"] = until
        return Response(sorted(rows.values(), key=lambda x: (x["name"] or x["email"]).lower()))

    @action(detail=True, methods=["post"], url_path="reset-student")
    def reset_student(self, request, pk=None):
        """POST {"email": "...", "hours": 24}: let this one student sit the exam again."""
        ser = ResetStudentIn(data=request.data)
        ser.is_valid(raise_exception=True)
        student = User.objects.filter(email__iexact=ser.validated_data["email"], role="student").first()
        if not student:
            raise AppError("not_found", "No student account has this email.", 404)
        out = exam_services.reset_for_student(pk, student, ser.validated_data["hours"], request.user)
        return Response({**out, "student": student.email})

    @action(detail=True, methods=["post"], url_path="publish-results")
    def publish_results(self, request, pk=None):
        exam = exam_services.publish_results(pk, request.user)
        return Response({"status": exam.status, "results_published_at": exam.results_published_at})

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser], url_path="import-questions")
    def import_questions(self, request, pk=None):
        exam = self.get_object()
        upload = request.FILES.get("file")
        if not upload or not upload.name.lower().endswith(".xlsx") or upload.size > 2 * 1024 * 1024:
            raise AppError("bad_file", "Upload an .xlsx file of 2 MB or less.")
        dry_run = str(request.data.get("dry_run", "true")).lower() != "false"
        result = import_questions_xlsx(exam, upload, dry_run, request.user)
        return Response(result, status=200 if dry_run or not result["errors"] else 400)


FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def csv_safe(value):
    """Students type their own name, so a cell could start with "=" and run as a formula
    when an admin opens the file in Excel. Prefix such text with ' so it stays plain text.
    Numbers (scores can be negative) are left alone."""
    if isinstance(value, str) and value.startswith(FORMULA_START):
        return "'" + value
    return value


class ResetStudentIn(serializers.Serializer):
    email = serializers.EmailField()
    hours = serializers.IntegerField(min_value=1, max_value=72, default=24)


class AttemptAdminView(APIView):
    """POST /admin/attempts/{id}/extend {"minutes": 10, "reopen": false}"""

    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        try:
            minutes = int(request.data.get("minutes") or 0)
        except (TypeError, ValueError):
            minutes = 0
        if not 1 <= minutes <= 120:
            raise AppError("invalid", "Minutes must be between 1 and 120.")
        a = exam_services.extend_attempt(pk, minutes, request.user, reopen=bool(request.data.get("reopen")))
        return Response({"status": a.status, "deadline": a.deadline})


# ---------- questions ---------------------------------------------------------------
class QuestionAdminSerializer(serializers.ModelSerializer):
    correct_option = serializers.CharField(source="key.correct_option", required=False, allow_blank=True)
    numeric_answer = serializers.DecimalField(source="key.numeric_answer", max_digits=14, decimal_places=4, required=False, allow_null=True)
    tolerance = serializers.DecimalField(source="key.tolerance", max_digits=10, decimal_places=4, required=False)
    solution = serializers.CharField(source="key.solution", required=False, allow_blank=True)

    class Meta:
        model = Question
        fields = ["id", "exam", "number", "subject", "topic", "chapter", "qtype", "text", "image_url", "options",
                  "marks", "negative_marks", "correct_option", "numeric_answer", "tolerance", "solution"]

    def validate(self, data):
        exam = data.get("exam") or self.instance.exam
        if Attempt.objects.filter(exam=exam).exists():
            raise serializers.ValidationError("Students have already started this exam; questions are locked.")
        key = data.get("key", {})
        qtype = data.get("qtype", getattr(self.instance, "qtype", "mcq"))
        options = data.get("options", getattr(self.instance, "options", []))
        if qtype == "mcq":
            ids = [o.get("id") for o in options if isinstance(o, dict)]
            if len(ids) < 2 or len(set(ids)) != len(ids) or not all(o.get("text") for o in options):
                raise serializers.ValidationError({"options": "Give 2+ options, each with a unique id and text."})
            if "correct_option" in key and key["correct_option"] not in ids:
                raise serializers.ValidationError({"correct_option": "Must be one of the option ids."})
        return data

    def _save_key(self, question, key):
        if key:
            QuestionKey.objects.update_or_create(question=question, defaults=key)

    def create(self, validated):
        key = validated.pop("key", {})
        with transaction.atomic():
            q = Question.objects.create(**validated)
            self._save_key(q, key)
            exam_services.bump_exam_version(q.exam_id)
        return q

    def update(self, instance, validated):
        key = validated.pop("key", {})
        with transaction.atomic():
            q = super().update(instance, validated)
            self._save_key(q, key)
            exam_services.bump_exam_version(q.exam_id)
        return q


class QuestionAdminViewSet(AuditedModelViewSet):
    """GET /admin/questions?exam=12"""

    serializer_class = QuestionAdminSerializer
    filterset_fields = ["exam", "subject", "qtype"]
    pagination_class = None

    def get_queryset(self):
        return Question.objects.select_related("key").order_by("exam", "number")

    def perform_destroy(self, instance):
        if Attempt.objects.filter(exam=instance.exam).exists():
            raise AppError("locked", "Students have already started this exam; questions are locked.", 409)
        exam_id = instance.exam_id
        super().perform_destroy(instance)
        exam_services.bump_exam_version(exam_id)


IMPORT_COLUMNS = ["number", "subject", "topic", "type", "question", "option_a", "option_b", "option_c", "option_d",
                  "correct", "numeric_answer", "tolerance", "marks", "negative_marks", "solution", "image_url"]


def import_questions_xlsx(exam, upload, dry_run, actor):
    """Excel import with a dry run that lists row errors first. Formulas are not run (values only)."""
    from openpyxl import load_workbook

    if Attempt.objects.filter(exam=exam).exists():
        raise AppError("locked", "Students have already started this exam; questions are locked.", 409)
    wb = load_workbook(upload, read_only=True, data_only=True)
    ws = wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        raise AppError("empty", "The sheet is empty.")
    header = [str(h or "").strip().lower() for h in rows[0]]
    missing = [c for c in ("number", "subject", "type", "question", "correct") if c not in header]
    if missing:
        raise AppError("bad_columns", f"Missing columns: {', '.join(missing)}. Expected: {', '.join(IMPORT_COLUMNS)}")
    if len(rows) > 501:
        raise AppError("too_many_rows", "At most 500 questions per import.")
    errors, parsed, seen = [], [], set()
    for i, raw in enumerate(rows[1:], start=2):
        r = {h: (raw[j] if j < len(raw) else None) for j, h in enumerate(header)}
        if all(v in (None, "") for v in r.values()):
            continue
        try:
            number = int(r["number"])
            if number in seen:
                raise ValueError("duplicate number")
            seen.add(number)
            qtype = str(r["type"]).strip().lower()
            if qtype not in ("mcq", "numerical"):
                raise ValueError("type must be mcq or numerical")
            text = str(r["question"] or "").strip()
            if not text:
                raise ValueError("question is empty")
            options, key = [], {"solution": str(r.get("solution") or "")}
            if qtype == "mcq":
                for letter in "abcd":
                    val = r.get(f"option_{letter}")
                    if val not in (None, ""):
                        options.append({"id": letter, "text": str(val)})
                correct = str(r["correct"] or "").strip().lower()
                if len(options) < 2 or correct not in {o["id"] for o in options}:
                    raise ValueError("needs 2+ options and correct = a, b, c or d")
                key["correct_option"] = correct
            else:
                try:
                    key["numeric_answer"] = Decimal(str(r.get("numeric_answer") if r.get("numeric_answer") not in (None, "") else r["correct"]))
                    key["tolerance"] = Decimal(str(r.get("tolerance") or 0))
                except InvalidOperation:
                    raise ValueError("numeric answer must be a number")
            parsed.append({
                "q": dict(number=number, subject=str(r["subject"]).strip(), topic=str(r.get("topic") or "").strip(),
                          qtype=qtype, text=text, options=options, image_url=str(r.get("image_url") or ""),
                          marks=int(r.get("marks") or exam.default_marks),
                          negative_marks=int(r.get("negative_marks") if r.get("negative_marks") not in (None, "") else exam.default_negative)),
                "key": key,
            })
        except (ValueError, TypeError) as exc:
            errors.append({"row": i, "error": str(exc)})
    result = {"rows": len(parsed), "errors": errors, "dry_run": dry_run}
    if dry_run or errors:
        return result
    with transaction.atomic():
        old = Question.objects.filter(exam=exam)
        old_files = set().union(*(cloudinary.refs_of(q) for q in old.select_related("key")))
        old.delete()
        for p in parsed:
            q = Question.objects.create(exam=exam, **p["q"])
            QuestionKey.objects.create(question=q, **p["key"])
        exam_services.bump_exam_version(exam.pk)
        audit(actor, "exam.import_questions", exam, after={"questions": len(parsed)})
        cloudinary.release(old_files)
    result["imported"] = len(parsed)
    return result


# ---------- notices -----------------------------------------------------------------
class NoticeAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notice
        exclude = ["created_by", "fanned_out_at"]
        read_only_fields = ["status", "published_at", "last_error"]

    def validate_cta_link(self, value):
        """The button link is shown to every student, so only a page on this site ("/books")
        or an https:// address is allowed: never javascript: or another scheme."""
        value = (value or "").strip()
        if not value:
            return ""
        on_site = value.startswith("/") and not value.startswith("//") and "\\" not in value
        if not (on_site or value.lower().startswith("https://")) or any(ord(c) < 32 for c in value):
            raise serializers.ValidationError("Use a page on this site like /books, or a full https:// link.")
        return value

    def validate(self, data):
        image = data.get("image_url", getattr(self.instance, "image_url", ""))
        home = data.get("show_on_home", getattr(self.instance, "show_on_home", False))
        if home and not image:
            raise serializers.ValidationError({"show_on_home": "Add a poster image to show this notice on the home page."})
        return data


class NoticeAdminViewSet(AuditedModelViewSet):
    serializer_class = NoticeAdminSerializer
    filterset_fields = ["type", "status"]
    search_fields = ["title"]
    queryset = Notice.objects.order_by("-created_at")

    def extra_create_kwargs(self):
        return {"created_by": self.request.user}

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        """{"at": null} publishes now (with results if ticked); {"at": "<ISO time>"} schedules it."""
        at = request.data.get("at")
        if at:
            notice = self.get_object()
            notice_services.require_publishable(notice)
            notice.publish_at = serializers.DateTimeField().to_internal_value(at)
            notice.status = Notice.Status.SCHEDULED
            notice.save(update_fields=["publish_at", "status", "updated_at"])
            audit(request.user, "notice.schedule", notice, after={"publish_at": notice.publish_at.isoformat()})
        else:
            notice = notice_services.publish_notice(pk, request.user)
        return Response(NoticeAdminSerializer(notice).data)


# ---------- books ------------------------------------------------------------------
class BookAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = Book
        fields = "__all__"
        # The series/module uniqueness is checked in validate() with a readable message; DRF's
        # generated validator would also make both fields required for every book.
        validators = []
        extra_kwargs = {"series": {"required": False}, "module": {"required": False}, "module_to": {"required": False}}

    def validate_cover_url(self, value):
        value = (value or "").strip()
        if value and not (value.startswith("https://") or (value.startswith("/books/covers/") and ".." not in value)):
            raise serializers.ValidationError("Use an https:// link or a /books/covers/ path.")
        return value

    def validate(self, data):
        series = data.get("series", getattr(self.instance, "series", ""))
        module = data.get("module", getattr(self.instance, "module", None))
        module_to = data.get("module_to", getattr(self.instance, "module_to", None))
        if module_to and (not module or module_to < module):
            raise serializers.ValidationError({"module_to": "The last module must be the first module or later."})
        if module_to == module:
            data["module_to"] = module_to = None  # one module: store it the simple way
        if series and module:
            last = module_to or module
            others = Book.objects.filter(series=series, module__isnull=False).exclude(pk=getattr(self.instance, "pk", None))
            for b in others:
                if b.module <= last and (b.module_to or b.module) >= module:
                    raise serializers.ValidationError(
                        {"module": f"{series} already has {module_label(b.module, b.module_to).lower()} in “{b.title}”."}
                    )
        price = data.get("price", getattr(self.instance, "price", None))
        mrp = data.get("mrp", getattr(self.instance, "mrp", None))
        if price is not None and mrp is not None and price > mrp:
            raise serializers.ValidationError({"price": "Price can't be more than MRP."})
        return data


class BookAdminViewSet(AuditedModelViewSet):
    serializer_class = BookAdminSerializer
    # The admin list loads every book at once, like the store, so none drops off the end.
    pagination_class = CataloguePagination
    filterset_fields = ["category", "is_active"]
    search_fields = ["title", "subject", "series"]
    queryset = Book.objects.order_by("series", "module", "title")

    def perform_destroy(self, instance):
        # Books in past orders are kept; hide them instead.
        with transaction.atomic():
            instance.is_active = False
            instance.save(update_fields=["is_active", "updated_at"])
            audit(self.request.user, "book.deactivate", instance)


class ChapterAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chapter
        fields = "__all__"


class ChapterAdminViewSet(AuditedModelViewSet):
    serializer_class = ChapterAdminSerializer
    filterset_fields = ["book"]
    pagination_class = None
    queryset = Chapter.objects.order_by("book", "number")


class UploadSignView(APIView):
    """Short-lived signature so the browser uploads straight to Cloudinary."""

    permission_classes = [IsAdminRole]
    FOLDERS = {"cover": "covers", "notice": "notices", "question": "questions", "topper": "toppers", "team": "team"}

    def post(self, request):
        kind = request.data.get("kind")
        cfg = cloudinary.config()
        if kind not in self.FOLDERS or not cfg:
            raise AppError("invalid", "Unknown upload type, or Cloudinary is not set up.")
        cloud, key, secret = cfg
        # A readable name (from the book title, notice title or person's name) so files can be
        # told apart in the Cloudinary console.
        params = {"folder": cloudinary.folder(self.FOLDERS[kind]), "public_id": cloudinary.upload_name(request.data.get("label") or kind),
                  "timestamp": int(time.time())}
        return Response({
            "cloud_name": cloud, "api_key": key, **params, "signature": cloudinary.sign(params, secret),
            "max_bytes": 10 * 1024 * 1024 if kind == "notice" else 5 * 1024 * 1024,
        })


# ---------- orders --------------------------------------------------------------------
class OrderAdminSerializer(OrderSerializer):
    student = serializers.EmailField(source="user.email", read_only=True)

    class Meta(OrderSerializer.Meta):
        fields = ["id", "student"] + OrderSerializer.Meta.fields


class OrderAdminViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = OrderAdminSerializer
    filterset_fields = ["status", "payment_status"]
    search_fields = ["order_number", "name", "whatsapp", "user__email"]
    queryset = Order.objects.select_related("user").prefetch_related("items", "events").order_by("-created_at")

    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        to = request.data.get("to_status")
        if to not in Order.Status.values:
            raise AppError("invalid", "Unknown status.")
        order = order_services.transition(pk, to, request.user, str(request.data.get("note", "")))
        return Response(OrderAdminSerializer(order).data)

    @action(detail=True, methods=["post"], url_path="update")
    def post_update(self, request, pk=None):
        tracking = {k: str(request.data[k]) for k in order_services.TRACKING_FIELDS if k in request.data}
        order = order_services.post_update(pk, request.user, str(request.data.get("note", "")), tracking)
        return Response(OrderAdminSerializer(order).data)

    @action(detail=True, methods=["post"], url_path="mark-paid")
    def mark_paid(self, request, pk=None):
        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=pk)
            before = order.payment_status
            order.payment_status = Order.PaymentStatus.PAID
            order.payment_method = str(request.data.get("method", "upi_manual"))[:30]
            order.save(update_fields=["payment_status", "payment_method", "updated_at"])
            audit(request.user, "order.mark_paid", order, before={"payment_status": before}, after={"payment_status": "paid"})
        return Response(OrderAdminSerializer(order).data)


# ---------- logs --------------------------------------------------------------------
class ContactAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = "__all__"
        read_only_fields = [f.name for f in ContactMessage._meta.fields if f.name != "handled"]


class ContactAdminViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = ContactAdminSerializer
    filterset_fields = ["topic", "handled"]
    queryset = ContactMessage.objects.all()
    http_method_names = ["get", "patch"]


# ---------- home page numbers -------------------------------------------------------
class HomeStatSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=HomeStat.Key.choices)
    mode = serializers.ChoiceField(choices=HomeStat.Mode.choices)
    custom_value = serializers.CharField(max_length=24, allow_blank=True, required=False, default="", trim_whitespace=True)
    label = serializers.CharField(max_length=40, trim_whitespace=True)
    show_from = serializers.IntegerField(min_value=0, max_value=10_000_000)

    def validate(self, data):
        if data["mode"] == HomeStat.Mode.CUSTOM and not data.get("custom_value"):
            raise serializers.ValidationError({"custom_value": "Type the number to show, or switch back to Automatic."})
        return data


FIELDS = ["mode", "custom_value", "label", "show_from"]


class HomeStatsAdminView(APIView):
    """GET: the four home page numbers with their live counts. PUT: save all four at once."""

    permission_classes = [IsAdminRole]

    def _payload(self):
        counts = home_stats.live_counts()
        out = []
        for s in HomeStat.objects.all():
            n = counts.get(s.key, 0)
            out.append({
                "key": s.key, "mode": s.mode, "custom_value": s.custom_value, "label": s.label,
                "show_from": s.show_from, "count": n, "auto_value": home_stats.rounded(n),
                "shown_value": home_stats.describe(s, n), "updated_at": s.updated_at,
            })
        return {"items": out}

    def get(self, request):
        return Response(self._payload())

    def put(self, request):
        ser = HomeStatSerializer(data=request.data.get("items", []), many=True)
        ser.is_valid(raise_exception=True)
        keys = [row["key"] for row in ser.validated_data]
        if len(set(keys)) != len(keys):
            raise AppError("duplicate_key", "Each number can appear only once.")
        with transaction.atomic():
            stats = {s.key: s for s in HomeStat.objects.select_for_update().filter(key__in=keys)}
            for row in ser.validated_data:
                s = stats.get(row["key"])
                if s is None:
                    continue
                before = {f: getattr(s, f) for f in FIELDS}
                after = {f: row.get(f, "") for f in FIELDS}
                if before == after:
                    continue
                for f, v in after.items():
                    setattr(s, f, v)
                s.save()
                audit(request.user, "home_stat.update", s, before=before, after=after)
        home_stats.clear_cache()
        return Response(self._payload())


# ---------- about page team ---------------------------------------------------------
class TeamMemberSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=80, trim_whitespace=True)
    designation = serializers.CharField(max_length=80, trim_whitespace=True)

    class Meta:
        model = TeamMember
        fields = ["id", "name", "designation", "photo_public_id", "photo_url", "sort_order", "is_visible", "updated_at"]
        read_only_fields = ["sort_order", "updated_at"]

    def validate_photo_url(self, url):
        if url and not url.startswith("https://res.cloudinary.com/"):
            raise serializers.ValidationError("Upload the photo here; links to other sites aren't allowed.")
        return url

    def validate(self, attrs):
        pid = attrs.get("photo_public_id", getattr(self.instance, "photo_public_id", ""))
        url = attrs.get("photo_url", getattr(self.instance, "photo_url", ""))
        if bool(pid) != bool(url):
            raise serializers.ValidationError({"photo_url": "The photo didn't finish uploading. Upload it again."})
        return attrs


class TeamAdminViewSet(AuditedModelViewSet):
    """People on the About page. New members go to the end; "reorder" sets the order."""

    serializer_class = TeamMemberSerializer
    pagination_class = None
    queryset = TeamMember.objects.order_by("sort_order", "id")
    http_method_names = ["get", "post", "patch", "delete"]

    def extra_create_kwargs(self):
        last = TeamMember.objects.order_by("-sort_order").values_list("sort_order", flat=True).first()
        return {"sort_order": (last or 0) + 1}

    def perform_create(self, serializer):
        super().perform_create(serializer)
        team.clear_cache()

    def perform_update(self, serializer):
        super().perform_update(serializer)
        team.clear_cache()

    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        team.clear_cache()

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        ids = request.data.get("ids")
        current = list(TeamMember.objects.values_list("id", flat=True))
        if not isinstance(ids, list) or sorted(ids) != sorted(current):
            raise AppError("invalid", "The list changed while you were ordering it. Reload and try again.", 409)
        with transaction.atomic():
            for pos, pk in enumerate(ids, start=1):
                TeamMember.objects.filter(pk=pk).update(sort_order=pos)
            audit(request.user, "teammember.reorder", target_type="core.TeamMember", after={"ids": ids})
        team.clear_cache()
        return Response(self.get_serializer(self.get_queryset(), many=True).data)


# ---------- weekly toppers ---------------------------------------------------------
class WeeklyTopperSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(max_length=60, trim_whitespace=True)

    class Meta:
        model = WeeklyTopper
        fields = ["stream", "place", "student_name", "photo_public_id", "photo_url"]
        extra_kwargs = {"place": {"min_value": 1, "max_value": 3}}
        validators = []  # the week is set by the view; duplicates are checked there

    def validate(self, attrs):
        if bool(attrs.get("photo_public_id")) != bool(attrs.get("photo_url")):
            raise serializers.ValidationError({"photo_url": "The photo didn't finish uploading. Upload it again."})
        return attrs


class ToppersWeekSerializer(serializers.ModelSerializer):
    toppers = WeeklyTopperSerializer(many=True, read_only=True)

    class Meta:
        model = ToppersWeek
        fields = ["id", "test_date", "status", "permission_confirmed", "created_at", "updated_at", "toppers"]
        read_only_fields = ["status", "permission_confirmed", "created_at", "updated_at"]

    def validate_test_date(self, d):
        if d.weekday() != 6:
            raise serializers.ValidationError("Choose a Sunday, the day the weekly test is held.")
        if d > timezone.localdate():
            raise serializers.ValidationError("That Sunday hasn't happened yet.")
        qs = ToppersWeek.objects.filter(test_date=d)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("That Sunday already has toppers. Open it from the list instead.")
        return d


def _week_snapshot(w):
    return {"test_date": w.test_date.isoformat(), "status": w.status,
            "toppers": [f"{t.stream}{t.place}:{t.student_name}" for t in w.toppers.all()]}


class WeeklyToppersAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                                mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Sunday test toppers: up to 3 for JEE and 3 for NEET per week. Saving sends the whole
    week (every place) with the updated_at it started from; a mismatch is a 409."""

    permission_classes = [IsAdminRole]
    serializer_class = ToppersWeekSerializer
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        return ToppersWeek.objects.prefetch_related("toppers").order_by("-test_date")[:60]

    def _locked(self, pk):
        w = ToppersWeek.objects.select_for_update().filter(pk=pk).first()
        if w is None:
            raise AppError("not_found", "This week no longer exists. Reload the list.", 404)
        return w

    def _fresh(self, w):
        return self.get_serializer(ToppersWeek.objects.prefetch_related("toppers").get(pk=w.pk)).data

    def perform_create(self, ser):
        with transaction.atomic():
            w = ser.save(created_by=self.request.user)
            audit(self.request.user, "toppers_week.create", w, after=_week_snapshot(w))
        toppers.clear_cache()

    def partial_update(self, request, pk=None):
        try:
            started_from = serializers.DateTimeField().to_internal_value(request.data.get("updated_at") or "")
        except serializers.ValidationError:
            raise AppError("edit_token_missing", "Reload the week and try again.")
        rows = WeeklyTopperSerializer(data=request.data.get("toppers", []), many=True)
        rows.is_valid(raise_exception=True)
        seen = set()
        for r in rows.validated_data:
            key = (r["stream"], r["place"])
            if key in seen:
                raise AppError("duplicate_place", "Each place can have only one student.")
            seen.add(key)

        with transaction.atomic():
            w = self._locked(pk)
            if started_from != w.updated_at:
                raise AppError("stale_edit", "Someone else changed this week. Reload it and make your change again.", 409)
            if "test_date" in request.data:
                ser = self.get_serializer(w, data={"test_date": request.data["test_date"]}, partial=True)
                ser.is_valid(raise_exception=True)
                w.test_date = ser.validated_data["test_date"]
            if w.status == ToppersWeek.Status.PUBLISHED and not rows.validated_data:
                raise AppError("empty_published", "A week on the site needs at least one student. Unpublish it first.")
            before = _week_snapshot(w)
            old_files = set().union(*(cloudinary.refs_of(t) for t in w.toppers.all()))
            w.toppers.all().delete()
            WeeklyTopper.objects.bulk_create([WeeklyTopper(week=w, **r) for r in rows.validated_data])
            w.save()  # bumps updated_at
            audit(request.user, "toppers_week.update", w, before=before, after=_week_snapshot(w))
            cloudinary.release(old_files)  # photos kept in the new rows are still in use, so they stay
        toppers.clear_cache()
        return Response(self._fresh(w))

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, pk=kwargs.get("pk"))

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        with transaction.atomic():
            w = self._locked(pk)
            if w.status != ToppersWeek.Status.PUBLISHED:
                if request.data.get("permission_confirmed") is not True:
                    raise AppError("permission_required", "Confirm that these students or their parents agreed to be shown.")
                if not w.toppers.exists():
                    raise AppError("no_toppers", "Add at least one student before publishing.")
                w.permission_confirmed = True
                w.status = ToppersWeek.Status.PUBLISHED
                w.save(update_fields=["permission_confirmed", "status", "updated_at"])
                audit(request.user, "toppers_week.publish", w)
        toppers.clear_cache()
        return Response(self._fresh(w))

    @action(detail=True, methods=["post"])
    def unpublish(self, request, pk=None):
        with transaction.atomic():
            w = self._locked(pk)
            if w.status != ToppersWeek.Status.DRAFT:
                w.status = ToppersWeek.Status.DRAFT
                w.save(update_fields=["status", "updated_at"])
                audit(request.user, "toppers_week.unpublish", w)
        toppers.clear_cache()
        return Response(self._fresh(w))

    def destroy(self, request, pk=None):
        with transaction.atomic():
            w = self._locked(pk)
            photos = set().union(*(cloudinary.refs_of(t) for t in w.toppers.all()))
            # Keep the audit row free of the students' names.
            audit(request.user, "toppers_week.delete", w, before={"test_date": w.test_date.isoformat(),
                                                                  "students": w.toppers.count(), "status": w.status})
            w.delete()
            cloudinary.release(photos)
        toppers.clear_cache()
        toppers.log.info("toppers_week.deleted", extra={"week_id": pk, "actor_id": request.user.pk, "photos": len(photos)})
        return Response(status=204)




class AuditLogView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = AuditLog.objects.select_related("actor")
        kind = request.query_params.get("target_type", "").strip().lower()
        if kind:
            # Entries store the model's full label ("books.Book"); the filter sends just "book".
            qs = qs.filter(target_type__iendswith="." + kind)
        return Response([
            {"actor": a.actor.email if a.actor else None, "action": a.action, "target_type": a.target_type,
             "target_id": a.target_id, "before": a.before, "after": a.after, "created_at": a.created_at}
            for a in qs[:200]
        ])


class EmailTestView(APIView):
    """GET: which address emails come from and how they are sent. POST: send a test email to yourself."""

    permission_classes = [IsAdminRole]

    def _setup(self):
        console = settings.EMAIL_BACKEND.endswith("console.EmailBackend")
        return {
            "from": settings.DEFAULT_FROM_EMAIL,
            "sending": "console" if console else ("smtp" if settings.EMAIL_HOST else "not_set"),
            "host": "" if console else settings.EMAIL_HOST,
        }

    def get(self, request):
        return Response(self._setup())

    def post(self, request):
        from django.core.mail import send_mail

        setup = self._setup()
        if setup["sending"] == "not_set":
            raise AppError("email_not_set", "Email sending is not set up. Add the EMAIL_* settings to backend/.env.")
        try:
            send_mail(
                "Test email from Pinene Academy",
                "This is a test. If you can read it, emails to students (notices, sign-in codes) will arrive.",
                None, [request.user.email], fail_silently=False,
            )
        except Exception as exc:  # the SMTP server's reason helps the admin fix the settings
            log.warning("email_test_failed", extra={"error": str(exc)[:200]})
            raise AppError("email_failed", f"The email could not be sent: {str(exc)[:200]}", 502)
        return Response({**setup, "to": request.user.email})


class EmailHealthView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response(dict(Notification.objects.values_list("email_status").annotate(n=Count("id")).values_list("email_status", "n")))
