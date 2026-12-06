import json
from datetime import timedelta

from django.core import mail
from django.test import TestCase
from django.utils import timezone

from exams import services
from exams.models import Attempt, Result

from .helpers import client_for, close_exam, make_exam, make_user, open_exam


class ExamFlowTests(TestCase):
    def setUp(self):
        self.exam = make_exam(n_questions=4)
        self.student = make_user()
        self.c = client_for(self.student)

    def register(self, c=None):
        return (c or self.c).post(f"/api/v1/exams/{self.exam.pk}/register", {"name_on_result": "Aarav"}, format="json")

    def start(self, c=None):
        return (c or self.c).post(f"/api/v1/exams/{self.exam.pk}/start")

    def save(self, attempt_id, token, answers, c=None):
        return (c or self.c).put(f"/api/v1/attempts/{attempt_id}/answers", {"answers": answers},
                                 format="json", HTTP_X_ATTEMPT_TOKEN=token)

    def test_register_twice_returns_same_id(self):
        r1, r2 = self.register(), self.register()
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.data["reg_code"], r2.data["reg_code"])

    def test_unverified_student_cannot_register(self):
        c = client_for(make_user("u@example.com", verified=False))
        self.assertEqual(self.register(c).status_code, 403)

    def test_registration_closes_when_exam_opens(self):
        open_exam(self.exam)
        r = self.register()
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data["error"]["code"], "registration_closed")

    def test_cannot_start_before_open_or_unregistered(self):
        self.register()
        self.assertEqual(self.start().data["error"]["code"], "not_open")
        open_exam(self.exam)
        other = client_for(make_user("x@example.com"))
        self.assertEqual(self.start(other).data["error"]["code"], "not_registered")

    def test_paper_never_contains_answer_keys(self):
        self.register()
        open_exam(self.exam)
        body = json.dumps(self.start().data, default=str)
        self.assertNotIn("SECRET-SOLUTION", body)
        self.assertNotIn("correct", body)
        listing = json.dumps(self.c.get(f"/api/v1/exams/{self.exam.pk}").data, default=str)
        self.assertNotIn("SECRET-SOLUTION", listing)

    def test_full_flow_save_submit_grade_publish(self):
        self.register()
        open_exam(self.exam)
        s = self.start().data
        q = {x["number"]: x["id"] for x in s["questions"]}
        # newer seq wins; an older save arriving late is ignored
        self.save(s["attempt_id"], s["session_token"], [{"question_id": q[1], "response": "a", "seq": 5}])
        self.save(s["attempt_id"], s["session_token"], [{"question_id": q[1], "response": "b", "seq": 3}])
        self.save(s["attempt_id"], s["session_token"], [{"question_id": q[2], "response": "c", "seq": 6}])
        r = self.c.post(f"/api/v1/attempts/{s['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=s["session_token"])
        self.assertEqual(r.data["status"], "submitted")
        again = self.c.post(f"/api/v1/attempts/{s['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=s["session_token"])
        self.assertEqual(again.status_code, 200)  # safe to submit twice

        # Results hidden until published
        self.assertEqual(self.c.get(f"/api/v1/attempts/{s['attempt_id']}/result").status_code, 409)
        with self.assertRaises(Exception):
            services.publish_results(self.exam.pk)  # window still open
        close_exam(self.exam)
        self.assertEqual(services.grade_pending(), 1)
        services.publish_results(self.exam.pk)
        services.publish_results(self.exam.pk)  # twice changes nothing

        res = self.c.get(f"/api/v1/attempts/{s['attempt_id']}/result").data
        self.assertEqual((res["score"], res["correct"], res["wrong"], res["unattempted"]), (3, 1, 1, 2))
        self.assertEqual(res["rank"], 1)
        self.assertIsNone(res["percentile"])  # fewer than 30 students
        review = self.c.get(f"/api/v1/attempts/{s['attempt_id']}/review").data
        self.assertEqual(review[0]["correct_answer"], "a")

    def test_second_device_takes_over(self):
        self.register()
        open_exam(self.exam)
        first = self.start().data
        second = self.start().data
        self.assertEqual(first["attempt_id"], second["attempt_id"])
        qid = first["questions"][0]["id"]
        r = self.save(first["attempt_id"], first["session_token"], [{"question_id": qid, "response": "a", "seq": 1}])
        self.assertEqual(r.data["error"]["code"], "other_device")
        r = self.save(second["attempt_id"], second["session_token"], [{"question_id": qid, "response": "a", "seq": 1}])
        self.assertEqual(r.status_code, 200)

    def test_save_after_deadline_refused_and_sweep_auto_submits(self):
        self.register()
        open_exam(self.exam)
        s = self.start().data
        Attempt.objects.filter(pk=s["attempt_id"]).update(
            started_at=timezone.now() - timedelta(hours=1), deadline=timezone.now() - timedelta(seconds=10))
        qid = s["questions"][0]["id"]
        r = self.save(s["attempt_id"], s["session_token"], [{"question_id": qid, "response": "a", "seq": 1}])
        self.assertEqual(r.data["error"]["code"], "time_over")
        self.assertEqual(services.sweep_overdue(), 1)
        self.assertEqual(Attempt.objects.get(pk=s["attempt_id"]).status, "auto_submitted")

    def test_late_joiner_gets_less_time(self):
        self.register()
        open_exam(self.exam, minutes_ago=150)  # 30 minutes of the 3-hour window left
        s = self.start().data
        a = Attempt.objects.get(pk=s["attempt_id"])
        self.assertEqual(a.deadline, self.exam.closes_at)

    def test_other_students_attempt_is_not_found(self):
        self.register()
        open_exam(self.exam)
        s = self.start().data
        other = client_for(make_user("y@example.com"))
        self.assertEqual(other.get(f"/api/v1/attempts/{s['attempt_id']}/result").status_code, 404)
        r = other.put(f"/api/v1/attempts/{s['attempt_id']}/answers", {"answers": [{"question_id": 1, "seq": 1}]},
                      format="json", HTTP_X_ATTEMPT_TOKEN=s["session_token"])
        self.assertEqual(r.status_code, 404)

    def test_invalid_option_rejected(self):
        self.register()
        open_exam(self.exam)
        s = self.start().data
        r = self.save(s["attempt_id"], s["session_token"], [{"question_id": s["questions"][0]["id"], "response": "z", "seq": 1}])
        self.assertEqual(r.data["error"]["code"], "bad_answer")


class RankingTests(TestCase):
    def test_ties_share_rank_and_order_is_score_wrong_time(self):
        exam = make_exam(n_questions=2)
        open_exam(exam)
        users = [make_user(f"r{i}@example.com") for i in range(4)]
        plan = [("a", "a", 100), ("a", "a", 100), ("a", "b", 50), ("a", "", 10)]  # q1, q2, seconds used
        for u, (r1, r2, secs) in zip(users, plan):
            exam.registrations.create(user=u, reg_code=f"X{u.pk}", name_on_result=u.email)
            a, _ = services.start(u, exam)
            qs = {q["number"]: q["id"] for q in services.base_paper(exam)}
            services.save_answers(a, a.session_token, [
                {"question_id": qs[1], "response": r1, "seq": 1}, {"question_id": qs[2], "response": r2, "seq": 2}])
            services.submit(a.pk, u, a.session_token)
            Attempt.objects.filter(pk=a.pk).update(time_used_seconds=secs)
        close_exam(exam)
        services.grade_pending()
        services.publish_results(exam.pk)
        ranks = {r.attempt.user.email: (r.score, r.rank) for r in Result.objects.select_related("attempt__user")}
        self.assertEqual(ranks["r0@example.com"], (8, 1))
        self.assertEqual(ranks["r1@example.com"], (8, 1))  # true tie
        self.assertEqual(ranks["r3@example.com"], (4, 3))  # 4 marks, no wrong answer: ahead of r2
        self.assertEqual(ranks["r2@example.com"], (3, 4))
        self.assertTrue(len(mail.outbox) == 0)  # result emails go through the queue, not inline


class PracticeTests(TestCase):
    def test_pyq_shows_result_immediately_without_rank(self):
        exam = make_exam(category="pyq", status="live", result_mode="immediate", max_attempts=3)
        u = make_user()
        c = client_for(u)
        s = c.post(f"/api/v1/exams/{exam.pk}/start").data
        c.post(f"/api/v1/attempts/{s['attempt_id']}/submit", HTTP_X_ATTEMPT_TOKEN=s["session_token"])
        services.grade_pending()
        r = c.get(f"/api/v1/attempts/{s['attempt_id']}/result")
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data["rank"])
