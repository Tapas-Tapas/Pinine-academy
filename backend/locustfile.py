"""Load test: 750 students (500 + headroom) start a live exam within a minute, autosave, then submit.

Run on the staging server, never on production:
  1. Create a live exam that is open now, with 75 questions, and 750 registered, verified test accounts
     load1@test.in ... load750@test.in, all with password LoadTest-123.
  2. pip install locust
     EXAM_ID=<id> locust -f locustfile.py --host https://staging.yourdomain.in -u 750 -r 15 --run-time 15m
Targets: start < 2 s, save < 250 ms (95th percentile), submit < 1 s, errors < 0.1 %.
"""
import itertools
import os
import random

from locust import HttpUser, between, task

EXAM_ID = int(os.environ.get("EXAM_ID", "1"))
counter = itertools.count(1)


class Student(HttpUser):
    wait_time = between(4, 8)  # one change every few seconds, like a real student

    def on_start(self):
        n = next(counter)
        r = self.client.post("/api/v1/auth/login", json={"email": f"load{n}@test.in", "password": "LoadTest-123"})
        self.client.headers["Authorization"] = f"Bearer {r.json()['access']}"
        s = self.client.post(f"/api/v1/exams/{EXAM_ID}/start", name="start").json()
        self.attempt, self.token = s["attempt_id"], s["session_token"]
        self.questions = s["questions"]
        self.seq = 0

    @task(20)
    def answer(self):
        q = random.choice(self.questions)
        self.seq += 1
        resp = random.choice(q["options"])["id"] if q["qtype"] == "mcq" else str(random.randint(1, 99))
        self.client.put(
            f"/api/v1/attempts/{self.attempt}/answers", name="save",
            json={"answers": [{"question_id": q["id"], "response": resp, "seq": self.seq}]},
            headers={"X-Attempt-Token": self.token},
        )

    @task(1)
    def heartbeat(self):
        self.client.post(f"/api/v1/attempts/{self.attempt}/heartbeat", name="heartbeat",
                         headers={"X-Attempt-Token": self.token})

    def on_stop(self):
        self.client.post(f"/api/v1/attempts/{self.attempt}/submit", name="submit",
                         headers={"X-Attempt-Token": self.token})
