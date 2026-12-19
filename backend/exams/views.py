"""Student-facing exam endpoints. Nothing here reads QuestionKey except the review,
which is only served after results are visible."""
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.exceptions import AppError
from core.permissions import IsVerifiedStudent

from . import services
from .models import Answer, Attempt, Exam, Question, QuestionKey, Registration, Result

E = Exam.Status


def annotated_exams():
    from django.db.models import Count, Sum

    return Exam.objects.annotate(question_count=Count("questions"), total_marks=Sum("questions__marks"))


class ExamListSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    question_count = serializers.IntegerField(read_only=True)
    total_marks = serializers.IntegerField(read_only=True)

    class Meta:
        model = Exam
        fields = [
            "id", "title", "exam_type", "category", "difficulty", "duration_minutes", "opens_at", "closes_at",
            "status", "question_count", "total_marks", "result_mode", "instructions",
        ]

    def get_status(self, obj):
        return services.effective_status(obj)


class ExamViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /exams?tab=live|pyq|practice&exam_type=neet — public list, no answers ever."""

    permission_classes = [AllowAny]
    serializer_class = ExamListSerializer
    filterset_fields = ["exam_type", "category"]
    search_fields = ["title"]

    def get_queryset(self):
        qs = annotated_exams().exclude(status=E.DRAFT)
        tab = self.request.query_params.get("tab")
        if tab == "live":
            qs = qs.filter(category=Exam.Category.LIVE, closes_at__gt=timezone.now()).order_by("opens_at")
        elif tab in ("pyq", "practice"):
            qs = qs.filter(category=tab, status__in=[E.LIVE, E.PUBLISHED]).order_by("-created_at")
        return qs

    @action(detail=True, methods=["post"], permission_classes=[IsVerifiedStudent])
    def register(self, request, pk=None):
        exam = self.get_object()
        reg, created = services.register(request.user, exam, request.data)
        return Response(RegistrationSerializer(reg).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=["post"], permission_classes=[IsVerifiedStudent])
    def start(self, request, pk=None):
        exam = Exam.objects.exclude(status=E.DRAFT).filter(pk=pk).first()
        if not exam:
            raise AppError("not_found", "Not found.", 404)
        attempt, created = services.start(request.user, exam)
        saved = list(
            Answer.objects.filter(attempt=attempt).values("question_id", "response", "marked_review", "visited", "seq")
        )
        return Response({
            "attempt_id": attempt.pk,
            "session_token": attempt.session_token,
            "server_time": timezone.now(),
            "started_at": attempt.started_at,
            "deadline": attempt.deadline,
            "exam": {"id": exam.pk, "title": exam.title, "instructions": exam.instructions},
            "questions": services.paper_for(attempt, exam),
            "answers": saved,
            "proctoring": {"limit": services.WARNING_LIMIT, "tab_switches": attempt.tab_switches,
                           "screenshot_attempts": attempt.screenshot_attempts},
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class RegistrationSerializer(serializers.ModelSerializer):
    exam_title = serializers.CharField(source="exam.title", read_only=True)
    opens_at = serializers.DateTimeField(source="exam.opens_at", read_only=True)
    closes_at = serializers.DateTimeField(source="exam.closes_at", read_only=True)

    class Meta:
        model = Registration
        fields = ["reg_code", "exam_id", "exam_title", "opens_at", "closes_at", "name_on_result", "medium", "created_at"]


class AnswerIn(serializers.Serializer):
    question_id = serializers.IntegerField()
    response = serializers.CharField(allow_blank=True, allow_null=True, max_length=20, required=False)
    marked_review = serializers.BooleanField(default=False)
    visited = serializers.BooleanField(default=True)
    seq = serializers.IntegerField(min_value=1, max_value=2_000_000_000)


class SaveIn(serializers.Serializer):
    answers = AnswerIn(many=True, allow_empty=False, max_length=250)


def _token(request):
    return request.headers.get("X-Attempt-Token", "")


class AttemptAnswersView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "autosave"

    def put(self, request, pk):
        attempt = services.get_attempt_for(request.user, pk)
        ser = SaveIn(data=request.data)
        ser.is_valid(raise_exception=True)
        n = services.save_answers(attempt, _token(request), ser.validated_data["answers"])
        return Response({"saved": n, "server_time": timezone.now(), "deadline": attempt.deadline})


class AttemptHeartbeatView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "autosave"

    def post(self, request, pk):
        attempt = services.get_attempt_for(request.user, pk)
        counts = {f: request.data.get(f) for f in services.VIOLATIONS if isinstance(request.data.get(f), int)}
        return Response(services.heartbeat(attempt, _token(request), counts))


class AttemptViolationView(APIView):
    """POST {"tab_switches": 1} or {"screenshot_attempts": 2}: running totals from the exam screen."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "autosave"

    def post(self, request, pk):
        counts = {f: request.data.get(f) for f in services.VIOLATIONS if isinstance(request.data.get(f), int)}
        if not counts:
            raise AppError("invalid", "Send tab_switches or screenshot_attempts as a number.")
        return Response(services.record_violations(pk, request.user, _token(request), counts))


class AttemptSubmitView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "exam_action"

    def post(self, request, pk):
        attempt = services.submit(pk, request.user, _token(request))
        return Response({"status": attempt.status, "submitted_at": attempt.submitted_at,
                         "result_mode": attempt.exam.result_mode, "end_reason": attempt.end_reason})


class SubjectOut(serializers.Serializer):
    subject = serializers.CharField()
    score = serializers.IntegerField()
    max_score = serializers.IntegerField()
    correct = serializers.IntegerField()
    wrong = serializers.IntegerField()
    unattempted = serializers.IntegerField()


class ResultSerializer(serializers.ModelSerializer):
    subjects = SubjectOut(many=True)
    exam_title = serializers.CharField(source="attempt.exam.title")
    time_used_seconds = serializers.IntegerField(source="attempt.time_used_seconds")
    submitted_at = serializers.DateTimeField(source="attempt.submitted_at")

    class Meta:
        model = Result
        fields = [
            "exam_title", "score", "max_score", "correct", "wrong", "unattempted", "accuracy", "rank",
            "participants", "percentile", "weak_topics", "time_used_seconds", "submitted_at", "subjects",
        ]


class MyAttemptsView(APIView):
    """The "My attempts" tab."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        out = []
        for a in Attempt.objects.filter(user=request.user).select_related("exam", "result").order_by("-started_at")[:100]:
            visible = services.results_visible(a)
            r = getattr(a, "result", None) if visible else None
            out.append({
                "attempt_id": a.pk, "exam_id": a.exam_id, "exam_title": a.exam.title, "exam_type": a.exam.exam_type,
                "status": a.status, "started_at": a.started_at, "submitted_at": a.submitted_at, "end_reason": a.end_reason,
                "result_ready": visible, "score": r.score if r else None, "max_score": r.max_score if r else None,
                "accuracy": r.accuracy if r else None, "rank": r.rank if r else None,
            })
        return Response(out)


class MyRegistrationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        regs = Registration.objects.filter(user=request.user).select_related("exam").order_by("-exam__opens_at")
        return Response(RegistrationSerializer(regs, many=True).data)


class AttemptResultView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        attempt = services.get_attempt_for(request.user, pk)
        if attempt.status != Attempt.Status.GRADED and attempt.status != Attempt.Status.IN_PROGRESS:
            raise AppError("grading", "Your answers are being checked. This takes about a minute.", 409)
        if not services.results_visible(attempt):
            raise AppError("not_published", "Results are not published yet. Watch the notice board.", 409)
        result = Result.objects.prefetch_related("subjects").select_related("attempt__exam").get(attempt=attempt)
        return Response(ResultSerializer(result).data)


class AttemptReviewView(APIView):
    """Question-wise review with correct answers and solutions — only after results are visible."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        attempt = services.get_attempt_for(request.user, pk)
        if not services.results_visible(attempt):
            raise AppError("not_published", "The review opens when results are published.", 409)
        answers = {a.question_id: a for a in Answer.objects.filter(attempt=attempt)}
        keys = {k.question_id: k for k in QuestionKey.objects.filter(question__exam=attempt.exam)}
        items = []
        for q in Question.objects.filter(exam=attempt.exam).order_by("number"):
            k, a = keys.get(q.id), answers.get(q.id)
            resp = a.response if a else ""
            items.append({
                "number": q.number, "subject": q.subject, "topic": q.topic, "qtype": q.qtype, "text": q.text,
                "image_url": q.image_url, "options": q.options, "your_answer": resp,
                "correct_answer": k.correct_option or str(k.numeric_answer) if k else None,
                "is_correct": bool(resp) and k is not None and services._is_correct(q, k, resp),
                "solution": k.solution if k else "",
            })
        return Response(items)


class ExamScheduleView(APIView):
    """Public list of upcoming live exams (home page, notice board)."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = annotated_exams().filter(
            category=Exam.Category.LIVE, status__in=[E.SCHEDULED, E.LIVE], closes_at__gt=timezone.now()
        ).order_by("opens_at")[:20]
        return Response(ExamListSerializer(qs, many=True).data)
