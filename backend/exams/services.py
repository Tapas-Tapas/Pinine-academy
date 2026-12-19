"""Exam engine.

Rules this module enforces (see the design doc, section D):
  * Time comes from the server only. Deadline = min(start + duration, window close) for live exams.
  * Saves and submits get a 5-second grace, then are refused.
  * Each save carries a sequence number; the database keeps only the newest per question.
  * One device at a time: starting again rotates the attempt's session token; the old device is locked out.
  * Answer keys (QuestionKey) are never read by student-facing paper code.
  * Results publish once, only after the window closes and every attempt is graded.
"""
import bisect
import logging
import random
import secrets
import threading
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import IntegrityError, connection, transaction
from django.db.models import Count, F, Q, Value
from django.db.models.functions import Greatest
from django.utils import timezone

from core.audit import audit
from core.exceptions import AppError

from .models import Answer, Attempt, Exam, Question, QuestionKey, Registration, Result, RetakePass, SubjectScore

log = logging.getLogger(__name__)
GRACE = timedelta(seconds=settings.EXAM_GRACE_SECONDS)
MIN_TIME_TO_START = timedelta(seconds=60)
A = Attempt.Status
E = Exam.Status
FINISHED = (A.SUBMITTED, A.AUTO_SUBMITTED, A.GRADED)
WARNING_LIMIT = 2  # warnings per kind; the next event ends the attempt
VIOLATIONS = {"tab_switches": Attempt.EndReason.TAB_SWITCH, "screenshot_attempts": Attempt.EndReason.SCREENSHOT}


# ---------- status -------------------------------------------------------------
def effective_status(exam, now=None):
    """Status from the clock, so a late cron run never lets anyone in early or late."""
    now = now or timezone.now()
    if exam.status in (E.DRAFT, E.PUBLISHED) or not exam.is_live_category:
        return exam.status
    if now < exam.opens_at:
        return E.SCHEDULED
    if now < exam.closes_at:
        return E.LIVE
    return E.CLOSED


# ---------- exam access ---------------------------------------------------------
# An admin grants each student weekend (live test) access and practice (PYQ and chapter test)
# access separately, each until a date. Everyone can browse tests; only these students take them.
ACCESS_FIELD = {"live": "live_access_until", "practice": "practice_access_until"}
NO_ACCESS = {
    "live": "Your account needs access to take weekend live tests.",
    "practice": "Your account needs access to take PYQ papers and chapter tests.",
}


def access_kind(exam):
    return "live" if exam.is_live_category else "practice"


def has_pass(user, exam):
    """An admin's reset gives a student a pass for that one exam (see reset_for_student)."""
    return RetakePass.objects.filter(user=user, exam=exam, expires_at__gt=timezone.now()).exists()


def has_access(user, exam, today=None):
    if user.role == "admin":
        return True  # admins can try their own tests
    until = getattr(user, ACCESS_FIELD[access_kind(exam)])
    if until is not None and until >= (today or timezone.localdate()):
        return True
    return has_pass(user, exam)  # opens this exam only, never the others


def require_access(user, exam):
    if not has_access(user, exam):
        raise AppError("no_access", NO_ACCESS[access_kind(exam)], 403)


def is_available_practice(exam):
    return not exam.is_live_category and exam.status in (E.LIVE, E.PUBLISHED)


# ---------- paper (no answer keys) -------------------------------------------
_paper_cache = {}
_paper_lock = threading.Lock()
PAPER_FIELDS = ("id", "number", "subject", "topic", "qtype", "text", "image_url", "options", "marks", "negative_marks")


def base_paper(exam):
    """Questions without keys, built once per exam version and kept in memory."""
    key = (exam.pk, exam.updated_at)
    paper = _paper_cache.get(key)
    if paper is None:
        rows = list(Question.objects.filter(exam_id=exam.pk).order_by("number").values(*PAPER_FIELDS))
        with _paper_lock:
            for k in [k for k in _paper_cache if k[0] == exam.pk]:
                _paper_cache.pop(k, None)
            _paper_cache[key] = rows
        paper = rows
    return paper


def paper_for(attempt, exam):
    """Shuffle within each subject (subjects keep their order) using the attempt's seed."""
    rows = base_paper(exam)
    by_subject = defaultdict(list)
    order = []
    for q in rows:
        if q["subject"] not in by_subject:
            order.append(q["subject"])
        by_subject[q["subject"]].append(q)
    rng = random.Random(attempt.seed)
    out = []
    for subj in order:
        qs = list(by_subject[subj])
        if exam.shuffle_questions:
            rng.shuffle(qs)
        for q in qs:
            q = dict(q)
            if exam.shuffle_options and q["options"]:
                opts = list(q["options"])
                random.Random(attempt.seed * 1_000_003 + q["id"]).shuffle(opts)
                q["options"] = opts
            out.append(q)
    return out


def _question_index(exam):
    return {q["id"]: q for q in base_paper(exam)}


def bump_exam_version(exam_id):
    """Call after any question change so cached papers rebuild."""
    Exam.objects.filter(pk=exam_id).update(updated_at=timezone.now())


# ---------- registration ---------------------------------------------------------
TYPE_CODES = {"jee_main": "JM", "jee_advanced": "JA", "neet": "NT", "board_9": "B9", "board_10": "BX",
              "board_11": "BE", "board_12": "BT"}


def register(user, exam, data):
    existing = Registration.objects.filter(user=user, exam=exam).first()
    if existing:
        return existing, False
    if not exam.is_live_category:
        raise AppError("no_registration_needed", "Practice tests and PYQ papers don't need registration.")
    require_access(user, exam)
    if effective_status(exam) != E.SCHEDULED:
        raise AppError("registration_closed", "Registration closes when the exam opens.", 409)
    for _ in range(5):
        code = f"{TYPE_CODES.get(exam.exam_type, 'EX')}{exam.pk:02d}-{secrets.randbelow(900000) + 100000}"
        try:
            with transaction.atomic():
                reg = Registration.objects.create(
                    user=user, exam=exam, reg_code=code,
                    name_on_result=data.get("name_on_result") or user.full_name or user.email,
                    whatsapp=data.get("whatsapp") or user.whatsapp,
                    student_class=data.get("student_class") or user.student_class,
                    medium=data.get("medium") or user.medium,
                )
            return reg, True
        except IntegrityError:
            existing = Registration.objects.filter(user=user, exam=exam).first()
            if existing:  # double tap from two tabs
                return existing, False
    raise AppError("try_again", "Please try again.", 503)


# ---------- start / resume ------------------------------------------------------
def start(user, exam):
    now = timezone.now()
    with transaction.atomic():
        # One Start at a time per student: a double tap (or two tabs) waits here, then resumes the
        # attempt the first request made, instead of racing it.
        type(user).objects.select_for_update().filter(pk=user.pk).first()
        open_attempt = (
            Attempt.objects.select_for_update().filter(user=user, exam=exam, status=A.IN_PROGRESS).first()
        )
        if open_attempt:
            require_access(user, exam)  # stopping access also stops a test already under way
            if now > open_attempt.deadline + GRACE:
                raise AppError("time_over", "Your time for this exam is over.", 409)
            open_attempt.session_token = secrets.token_hex(16)  # this device takes over
            open_attempt.save(update_fields=["session_token"])
            return open_attempt, False

        require_access(user, exam)
        # One sitting per exam. Only an admin's reset (which clears the old attempt) allows another.
        done = Attempt.objects.filter(user=user, exam=exam).count()
        if done:
            raise AppError("already_attempted", "You have already taken this exam.", 409)

        retake = None
        if exam.is_live_category:
            if not Registration.objects.filter(user=user, exam=exam).exists():
                raise AppError("not_registered", "Register for this exam before it opens.", 403)
            status = effective_status(exam, now)
            if status != E.LIVE:
                # A pass only opens a window that has closed: nobody sees the paper before it opens.
                if status == E.CLOSED:
                    retake = RetakePass.objects.select_for_update().filter(user=user, exam=exam, expires_at__gt=now).first()
                if not retake:
                    if status == E.SCHEDULED:
                        raise AppError("not_open", "This exam has not opened yet.", 409)
                    raise AppError("closed", "This exam window has closed.", 409)
        elif not is_available_practice(exam):
            raise AppError("not_available", "This test is not available.", 404)

        deadline = now + timedelta(minutes=exam.duration_minutes)
        if exam.is_live_category and not retake:
            deadline = min(deadline, exam.closes_at)
        if deadline - now < MIN_TIME_TO_START:
            raise AppError("closed", "Less than a minute is left in this exam window.", 409)
        attempt = Attempt.objects.create(  # attempt_no 1 + the (user, exam, attempt_no) unique key = one sitting
            user=user, exam=exam, attempt_no=1, started_at=now, deadline=deadline,
            seed=secrets.randbelow(2**31), session_token=secrets.token_hex(16),
        )
        # A pass stays until this sitting can no longer be saved, so the student can finish it. It
        # can't open another sitting: the attempt above now exists.
        if RetakePass.objects.filter(user=user, exam=exam, expires_at__gt=now).update(
            expires_at=Greatest("expires_at", Value(deadline + GRACE))
        ):
            log.info("retake_started", extra={"user": user.pk, "exam": exam.pk, "attempt": attempt.pk})
        return attempt, True


def get_attempt_for(user, attempt_id):
    attempt = Attempt.objects.select_related("exam", "user").filter(pk=attempt_id, user=user).first()
    if not attempt:
        raise AppError("not_found", "Not found.", 404)
    return attempt


def _check_live(attempt, token, now):
    if attempt.status != A.IN_PROGRESS:
        raise AppError("submitted", "This exam is already submitted.", 409)
    if token != attempt.session_token:
        raise AppError("other_device", "This exam was opened on another device. Continue there, or press Start again here.", 409)
    if now > attempt.deadline + GRACE:
        raise AppError("time_over", "Time is over. Your saved answers have been submitted.", 409)
    # Checked on every save and heartbeat, so an admin stopping access ends a test in progress at
    # once. Answers already saved stay, and the attempt is submitted when its time runs out.
    require_access(attempt.user, attempt.exam)


# ---------- autosave --------------------------------------------------------------
def _clean_response(q, raw):
    if raw is None or raw == "":
        return ""
    raw = str(raw).strip()
    if q["qtype"] == "mcq":
        if raw not in {o["id"] for o in q["options"]}:
            raise AppError("bad_answer", f"Question {q['number']}: not one of the options.")
        return raw
    try:
        value = Decimal(raw)
    except InvalidOperation:
        raise AppError("bad_answer", f"Question {q['number']}: enter a number.")
    if not value.is_finite() or len(raw) > 20:
        raise AppError("bad_answer", f"Question {q['number']}: enter a number.")
    return raw


UPSERT_SQL = """
INSERT INTO exams_answer (attempt_id, question_id, response, marked_review, visited, seq, updated_at)
VALUES {values}
ON CONFLICT (attempt_id, question_id) DO UPDATE
   SET response = EXCLUDED.response, marked_review = EXCLUDED.marked_review,
       visited = EXCLUDED.visited, seq = EXCLUDED.seq, updated_at = EXCLUDED.updated_at
 WHERE exams_answer.seq < EXCLUDED.seq
"""


def save_answers(attempt, token, items):
    """Batch save. A save with an older seq than what is stored is ignored, so late-arriving
    old saves never overwrite newer answers."""
    now = timezone.now()
    qindex = _question_index(attempt.exam)
    rows = {}
    for it in items:
        q = qindex.get(it["question_id"])
        if not q:
            raise AppError("bad_question", "That question is not in this exam.")
        prev = rows.get(q["id"])
        if prev and prev[5] >= it["seq"]:
            continue
        rows[q["id"]] = (attempt.pk, q["id"], _clean_response(q, it.get("response")),
                         bool(it.get("marked_review")), bool(it.get("visited", True)), it["seq"], now)
    if not rows:
        return 0
    with transaction.atomic():
        with connection.cursor() as cur:
            # FOR SHARE: waits for a concurrent submit, so no save lands after the attempt closes.
            cur.execute("SELECT status, session_token, deadline FROM exams_attempt WHERE id = %s FOR SHARE", [attempt.pk])
            status, session_token, deadline = cur.fetchone()
            attempt.status, attempt.session_token, attempt.deadline = status, session_token, deadline
            _check_live(attempt, token, now)
            values = ", ".join(["(%s, %s, %s, %s, %s, %s, %s)"] * len(rows))
            params = [v for row in rows.values() for v in row]
            cur.execute(UPSERT_SQL.format(values=values), params)
    return len(rows)


def heartbeat(attempt, token, counts=None):
    """Keeps time in step; also carries the proctoring counts, so a lost report still arrives."""
    now = timezone.now()
    if counts and any(counts.values()):
        state = record_violations(attempt.pk, attempt.user, token, counts)
        if state["status"] != A.IN_PROGRESS:
            return {"server_time": now, "deadline": attempt.deadline, **state}
    else:
        _check_live(attempt, token, now)
    return {"server_time": now, "deadline": attempt.deadline, "status": A.IN_PROGRESS}


def _proctoring(attempt):
    return {
        "status": attempt.status, "end_reason": attempt.end_reason, "limit": WARNING_LIMIT,
        "tab_switches": attempt.tab_switches, "screenshot_attempts": attempt.screenshot_attempts,
    }


def record_violations(attempt_id, user, token, counts):
    """The exam screen sends its running totals ({"tab_switches": 2}). Totals only ever go up, so a
    repeated or reordered report changes nothing, and a client can't lower its own count. One
    report can raise a count by at most one past the limit. Past the limit the attempt is closed
    here on the server and graded, whatever the screen does next."""
    now = timezone.now()
    with transaction.atomic():
        attempt = Attempt.objects.select_for_update().filter(pk=attempt_id, user=user).first()
        if not attempt:
            raise AppError("not_found", "Not found.", 404)
        if attempt.status != A.IN_PROGRESS:
            return _proctoring(attempt)
        _check_live(attempt, token, now)
        changed, reason = [], ""
        for field, why in VIOLATIONS.items():
            try:
                sent = int(counts.get(field) or 0)
            except (TypeError, ValueError):
                continue
            new = min(max(getattr(attempt, field), sent), WARNING_LIMIT + 1)
            if new != getattr(attempt, field):
                setattr(attempt, field, new)
                changed.append(field)
            if new > WARNING_LIMIT and not reason:
                reason = why
        if changed:
            attempt.save(update_fields=changed)
            log.info("proctoring_event", extra={"attempt": attempt.pk, **{f: getattr(attempt, f) for f in VIOLATIONS}})
        if reason:
            attempt.end_reason = reason
            attempt.save(update_fields=["end_reason"])
            _close(attempt, A.AUTO_SUBMITTED, now)
            log.warning("attempt_ended_by_proctoring", extra={"attempt": attempt.pk, "reason": reason})
    if reason:
        grade_now(attempt.pk)
        attempt.refresh_from_db(fields=["status"])
    return _proctoring(attempt)


# ---------- submit / sweep -----------------------------------------------------
def _close(attempt, status, now):
    attempt.submitted_at = min(now, attempt.deadline)
    attempt.time_used_seconds = max(0, int((attempt.submitted_at - attempt.started_at).total_seconds()))
    attempt.status = status
    attempt.save(update_fields=["submitted_at", "time_used_seconds", "status"])


def submit(attempt_id, user, token):
    """Safe to call twice. The answers are saved first; then the attempt is graded at once so the
    result is ready without waiting. If that grading fails, the grade_attempts job does it later."""
    now = timezone.now()
    with transaction.atomic():
        attempt = Attempt.objects.select_for_update().filter(pk=attempt_id, user=user).first()
        if not attempt:
            raise AppError("not_found", "Not found.", 404)
        if attempt.status == A.IN_PROGRESS:
            if token != attempt.session_token:
                raise AppError("other_device", "This exam was opened on another device. Submit it there.", 409)
            _close(attempt, A.SUBMITTED if now <= attempt.deadline + GRACE else A.AUTO_SUBMITTED, now)
    if attempt.status in (A.SUBMITTED, A.AUTO_SUBMITTED) and grade_now(attempt.pk):
        attempt.refresh_from_db(fields=["status", "graded_at"])
    return attempt


def sweep_overdue(limit=1000):
    now = timezone.now()
    n = 0
    with transaction.atomic():
        overdue = Attempt.objects.select_for_update(skip_locked=True).filter(
            status=A.IN_PROGRESS, deadline__lt=now - GRACE
        )[:limit]
        for attempt in overdue:
            _close(attempt, A.AUTO_SUBMITTED, now)
            n += 1
    return n


# ---------- grading ---------------------------------------------------------------
def _keys(exam_id):
    return {k.question_id: k for k in QuestionKey.objects.filter(question__exam_id=exam_id)}


def _is_correct(q, key, response):
    if q.qtype == Question.QType.MCQ:
        return response == key.correct_option
    try:
        return abs(Decimal(response) - key.numeric_answer) <= key.tolerance
    except (InvalidOperation, TypeError):
        return False


def grade_attempt(attempt, questions, keys):
    answers = {a.question_id: a.response for a in Answer.objects.filter(attempt=attempt)}
    subj = defaultdict(lambda: {"score": 0, "max_score": 0, "correct": 0, "wrong": 0, "unattempted": 0})
    topic = defaultdict(lambda: [0, 0, None])  # marks got, marks possible, chapter id
    total = {"score": 0, "max": 0, "correct": 0, "wrong": 0, "un": 0}
    for q in questions:
        s = subj[q.subject]
        s["max_score"] += q.marks
        total["max"] += q.marks
        resp = answers.get(q.id, "")
        t = topic[q.topic or q.subject]
        t[1] += q.marks
        t[2] = t[2] or q.chapter_id
        if not resp:
            s["unattempted"] += 1
            total["un"] += 1
            continue
        if _is_correct(q, keys[q.id], resp):
            s["score"] += q.marks
            s["correct"] += 1
            total["score"] += q.marks
            total["correct"] += 1
            t[0] += q.marks
        else:
            s["score"] -= q.negative_marks
            s["wrong"] += 1
            total["score"] -= q.negative_marks
            total["wrong"] += 1
            t[0] -= q.negative_marks

    attempted = total["correct"] + total["wrong"]
    weak = sorted(
        (
            {"topic": name, "percent": round(max(got, 0) * 100 / possible), "chapter_id": ch}
            for name, (got, possible, ch) in topic.items()
            if possible >= 8 and got * 100 / possible < 50
        ),
        key=lambda w: w["percent"],
    )[:3]
    result = Result.objects.create(
        attempt=attempt, score=total["score"], max_score=total["max"], correct=total["correct"],
        wrong=total["wrong"], unattempted=total["un"],
        accuracy=Decimal(round(total["correct"] * 100 / attempted, 2)) if attempted else Decimal(0),
        weak_topics=weak,
    )
    SubjectScore.objects.bulk_create([SubjectScore(result=result, subject=k, **v) for k, v in subj.items()])
    attempt.status = A.GRADED
    attempt.graded_at = timezone.now()
    attempt.save(update_fields=["status", "graded_at"])
    return result


def grade_now(attempt_id):
    """Grade one submitted attempt right away. Best effort: returns the Result, or None when the
    attempt is already graded, locked by the job, missing answer keys, or grading failed. In every
    None case the grade_attempts job still grades it (and logs missing keys)."""
    try:
        with transaction.atomic():
            attempt = (
                Attempt.objects.select_for_update(skip_locked=True)
                .filter(pk=attempt_id, status__in=[A.SUBMITTED, A.AUTO_SUBMITTED])
                .first()
            )
            if not attempt:
                return None
            questions = list(Question.objects.filter(exam_id=attempt.exam_id).order_by("number"))
            keys = _keys(attempt.exam_id)
            if any(q.id not in keys for q in questions):
                return None
            result = grade_attempt(attempt, questions, keys)
    except Exception:
        log.exception("grade_on_submit_failed", extra={"attempt": attempt_id})
        return None
    log.info("graded_on_submit", extra={"attempt": attempt_id, "score": result.score})
    return result


def grade_pending(limit=500):
    n = 0
    cache = {}
    with transaction.atomic():
        todo = list(
            Attempt.objects.select_for_update(skip_locked=True)
            .filter(status__in=[A.SUBMITTED, A.AUTO_SUBMITTED])
            .order_by("submitted_at")[:limit]
        )
        for attempt in todo:
            if attempt.exam_id not in cache:
                cache[attempt.exam_id] = (
                    list(Question.objects.filter(exam_id=attempt.exam_id).order_by("number")),
                    _keys(attempt.exam_id),
                )
            questions, keys = cache[attempt.exam_id]
            missing = [q.number for q in questions if q.id not in keys]
            if missing:
                log.error("grading_blocked_missing_keys", extra={"exam": attempt.exam_id, "questions": missing[:10]})
                continue
            grade_attempt(attempt, questions, keys)
            n += 1
    return n


# ---------- results ------------------------------------------------------------
def results_visible(attempt):
    exam = attempt.exam
    if attempt.status != A.GRADED:
        return False
    if exam.result_mode == Exam.ResultMode.IMMEDIATE:
        return True
    return exam.status == E.PUBLISHED


def publish_results(exam_id, actor=None):
    """Rank: higher score, then fewer wrong, then less time; true ties share a rank.
    Percentile = share of students with a strictly lower score (shown only with 30+ students)."""
    from notices.services import notify_user

    with transaction.atomic():
        exam = Exam.objects.select_for_update().get(pk=exam_id)
        if exam.status == E.PUBLISHED:
            return exam
        if exam.is_live_category and effective_status(exam) != E.CLOSED:
            raise AppError("not_closed", "Results can be published only after the exam window closes.", 409)
        pending = exam.attempts.exclude(status=A.GRADED).count()
        if pending:
            raise AppError("grading_pending", f"{pending} attempts are still being graded. Try again in a minute.", 409)
        results = list(
            Result.objects.select_related("attempt").filter(attempt__exam=exam)
            .order_by("-score", "wrong", "attempt__time_used_seconds")
        )
        n = len(results)
        scores = sorted(r.score for r in results)
        prev_key, rank = None, 0
        for i, r in enumerate(results, start=1):
            k = (r.score, r.wrong, r.attempt.time_used_seconds)
            if k != prev_key:
                rank, prev_key = i, k
            r.rank = rank
            r.participants = n
            r.percentile = (
                Decimal(round(bisect.bisect_left(scores, r.score) * 100 / n, 2)) if n >= 30 else None
            )
        Result.objects.bulk_update(results, ["rank", "participants", "percentile"], batch_size=500)
        exam.status = E.PUBLISHED
        exam.results_published_at = timezone.now()
        exam.save(update_fields=["status", "results_published_at", "updated_at"])
        if actor is not None:
            audit(actor, "exam.publish_results", exam, after={"participants": n})
        for r in results:
            notify_user(
                r.attempt.user, kind="result", title=f"Result published: {exam.title}",
                body=f"You scored {r.score} / {r.max_score}. Rank {r.rank} of {n}.",
                link=f"/results/{r.attempt_id}", dedupe_key=f"result:{exam.pk}", email=True,
            )
    return exam


# ---------- reminders ------------------------------------------------------------
def create_exam_reminders():
    from notices.services import notify_user

    now = timezone.now()
    n = 0
    upcoming = Exam.objects.filter(
        category=Exam.Category.LIVE, status__in=[E.SCHEDULED, E.LIVE], opens_at__gt=now, opens_at__lte=now + timedelta(hours=24)
    )
    for exam in upcoming:
        window = "1 hour" if exam.opens_at - now <= timedelta(hours=1) else "24 hours"
        tag = "r1h" if window == "1 hour" else "r24"
        local = timezone.localtime(exam.opens_at)
        for reg in exam.registrations.select_related("user"):
            notify_user(
                reg.user, kind="exam_reminder", title=f"{exam.title} opens in {window}",
                body=f"Opens {local:%d %b, %I:%M %p}. Registration ID {reg.reg_code}.",
                link=f"/tests/{exam.pk}", dedupe_key=f"exam:{exam.pk}:{tag}", email=True,
            )
            n += 1
    return n


def advance_statuses():
    now = timezone.now()
    n = Exam.objects.filter(category=Exam.Category.LIVE, status=E.SCHEDULED, opens_at__lte=now).update(
        status=E.LIVE, updated_at=now
    )
    n += Exam.objects.filter(category=Exam.Category.LIVE, status=E.LIVE, closes_at__lte=now).update(
        status=E.CLOSED, updated_at=now
    )
    return n


# ---------- admin operations ----------------------------------------------------
def schedule_exam(exam_id, actor):
    with transaction.atomic():
        exam = Exam.objects.select_for_update().get(pk=exam_id)
        if exam.status != E.DRAFT:
            raise AppError("not_draft", "Only a draft can be scheduled.", 409)
        qs = Question.objects.filter(exam=exam)
        count = qs.count()
        if not count:
            raise AppError("no_questions", "Add at least one question first.", 409)
        no_key = list(qs.filter(key__isnull=True).values_list("number", flat=True)[:10])
        if no_key:
            raise AppError("missing_answers", f"Questions without a correct answer: {no_key}", 409)
        if exam.is_live_category:
            if not exam.opens_at or not exam.closes_at or exam.opens_at <= timezone.now():
                raise AppError("bad_window", "Set an opening time in the future and a closing time.", 409)
            exam.status = E.SCHEDULED
        else:
            exam.status = E.LIVE  # practice and PYQ papers become available now
        exam.save(update_fields=["status", "updated_at"])
        audit(actor, "exam.schedule", exam, after={"status": exam.status, "questions": count})
    return exam


def extend_window(exam_id, minutes, actor):
    """Exam-day control: push the closing time; open attempts get the extra time too."""
    with transaction.atomic():
        exam = Exam.objects.select_for_update().get(pk=exam_id)
        if not exam.is_live_category or exam.status == E.PUBLISHED:
            raise AppError("cannot_extend", "Only an unpublished live exam can be extended.", 409)
        before = exam.closes_at
        exam.closes_at = exam.closes_at + timedelta(minutes=minutes)
        if exam.status == E.CLOSED and exam.closes_at > timezone.now():
            exam.status = E.LIVE
        exam.save(update_fields=["closes_at", "status", "updated_at"])
        Attempt.objects.filter(exam=exam, status=A.IN_PROGRESS).update(deadline=F("deadline") + timedelta(minutes=minutes))
        audit(actor, "exam.extend_window", exam, before={"closes_at": before.isoformat()},
              after={"closes_at": exam.closes_at.isoformat()})
    return exam


def extend_attempt(attempt_id, minutes, actor, reopen=False):
    """Give one student more time, or reopen a wrongly auto-submitted attempt (before results)."""
    with transaction.atomic():
        attempt = Attempt.objects.select_for_update().select_related("exam").get(pk=attempt_id)
        if attempt.exam.status == E.PUBLISHED:
            raise AppError("published", "Results are already published.", 409)
        before = {"status": attempt.status, "deadline": attempt.deadline.isoformat()}
        now = timezone.now()
        if attempt.status != A.IN_PROGRESS:
            if not reopen:
                raise AppError("not_open", "This attempt is submitted. Use reopen.", 409)
            Result.objects.filter(attempt=attempt).delete()
            attempt.status = A.IN_PROGRESS
            attempt.submitted_at = None
            attempt.graded_at = None
        attempt.deadline = max(attempt.deadline, now) + timedelta(minutes=minutes)
        attempt.save(update_fields=["status", "submitted_at", "graded_at", "deadline"])
        audit(actor, "attempt.extend", attempt, before=before,
              after={"status": attempt.status, "deadline": attempt.deadline.isoformat()})
    return attempt


def reset_for_student(exam_id, student, hours, actor):
    """Let one student sit one exam again: their attempt (answers and result) is removed and they
    get a pass for this exam only, valid for `hours` (for a live test that is still open or not yet
    open, at least until its window closes). The pass works even without general exam access."""
    now = timezone.now()
    with transaction.atomic():
        exam = Exam.objects.select_for_update().get(pk=exam_id)
        if exam.status == E.DRAFT:
            raise AppError("draft", "This exam is not published yet.", 409)
        if exam.is_live_category and exam.status == E.PUBLISHED:
            raise AppError("published", "Results are already published, so this test can't be reset.", 409)
        if student.role != "student":
            raise AppError("not_student", "Only student accounts can be reset.", 400)
        if exam.is_live_category and not Registration.objects.filter(user=student, exam=exam).exists():
            raise AppError("not_registered", "This student never registered for this test.", 409)
        attempts = list(Attempt.objects.select_for_update(of=("self",)).filter(user=student, exam=exam).select_related("result"))
        before = [{
            "attempt": a.pk, "status": a.status, "score": getattr(getattr(a, "result", None), "score", None),
            "tab_switches": a.tab_switches, "screenshot_attempts": a.screenshot_attempts, "end_reason": a.end_reason,
        } for a in attempts]
        Attempt.objects.filter(pk__in=[a.pk for a in attempts]).delete()
        expires = now + timedelta(hours=hours)
        if exam.is_live_category and effective_status(exam, now) != E.CLOSED:
            expires = max(expires, exam.closes_at)
        RetakePass.objects.update_or_create(
            user=student, exam=exam, defaults={"expires_at": expires, "created_by": actor}
        )
        audit(actor, "exam.reset_student", exam, before={"student": student.pk, "attempts": before},
              after={"student": student.pk, "pass_until": expires.isoformat() if expires else None})
    return {"removed_attempts": len(before), "pass_until": expires}


def exam_counts(exam):
    return exam.attempts.aggregate(
        in_progress=Count("id", filter=Q(status=A.IN_PROGRESS)),
        submitted=Count("id", filter=Q(status__in=[A.SUBMITTED, A.AUTO_SUBMITTED])),
        graded=Count("id", filter=Q(status=A.GRADED)),
    )
