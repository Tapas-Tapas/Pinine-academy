# Pinene Academy backend

Django 5.1 + Django REST Framework + PostgreSQL. 100–500 students per live exam,
email OTP only (no SMS), WhatsApp book orders, results announced through notices.

Setting up your computer and putting the site on a server are covered in the
[project README](../README.md). Useful commands, run in `backend/` with the virtual
environment active (`venv\Scripts\activate` on Windows, `source venv/bin/activate` on Linux):

| What | Command |
| --- | --- |
| Run the API | `python manage.py runserver 127.0.0.1:8000` |
| Run scheduled jobs once (the server runs them every minute from cron) | `python manage.py run_jobs` |
| Keep running scheduled jobs every minute on your computer | `python manage.py run_jobs --loop` |
| Apply database changes | `python manage.py migrate` |
| Tests (need PostgreSQL) | `python manage.py test tests` |
| Demo books, exams and notices | `python manage.py seed_demo` |
| Production settings check | `python manage.py check --deploy` |

Server files are in `deploy/`: `pinene.service` (API), `pinene-web.service` (website),
`nginx.conf`, `crontab` (jobs + daily backup) and `backup.sh`. `locustfile.py` is the load test
to run against a staging copy before the first real live exam.

## API for the frontend

Base URL `/api/v1/`. Errors always look like
`{"error": {"code": "...", "message": "...", "fields": {...}, "request_id": "..."}}` — show `message`.

**Sign-in.** `POST auth/login` / `auth/register` / `auth/otp/verify` / `auth/google` return `{"access": ...}`
and set an HttpOnly refresh cookie. Keep the access token in memory (not localStorage) and send
`Authorization: Bearer <access>`. When a call returns 401, call `POST auth/refresh` once (cookie only) and retry.
`POST auth/logout` ends the session.

| Screen | Calls |
| --- | --- |
| Sign up | `auth/register` {email, password, full_name, student_class, target_exam, whatsapp?, consent} → then `auth/otp/verify` {email, purpose: "verify", code} |
| Sign in | `auth/login` {email, password}; "Use OTP instead": `auth/otp/request` {email, purpose: "login"} then `auth/otp/verify` {…, purpose: "login"} |
| Forgot password | `auth/otp/request` {purpose: "reset"} then `auth/password/reset-confirm` {email, code, new_password} |
| Profile | `GET/PATCH me` |
| Books | `GET books?category=&search=&ordering=price`, `GET books/{slug}/chapters` |
| Order on WhatsApp | `POST orders` {idempotency_key (new random string per checkout), items:[{book_id, quantity}], name, whatsapp, address, pin_code, city, state?, note?} → open `whatsapp_url` from the reply. `GET orders`, `POST orders/{number}/cancel` |
| Notices | `GET notices?type=result`, `GET notices/{id}` |
| Notifications | `GET notifications` (poll every 60 s, not during an exam), `POST notifications/{id}/read`, `POST notifications/read-all` |
| Mock tests | `GET exams?tab=live|pyq|practice&exam_type=`, `GET exam-schedule`, `GET me/attempts`, `GET me/registrations` |
| Register for exam | `POST exams/{id}/register` {name_on_result?, whatsapp?, student_class?, medium?} → `reg_code` |
| Exam screen | `POST exams/{id}/start` → {attempt_id, session_token, server_time, deadline, questions, answers}. Send `X-Attempt-Token: <session_token>` on every call below |
| Autosave | `PUT attempts/{id}/answers` {answers:[{question_id, response, marked_review, visited, seq}]} — `seq` goes up by one on every change; retry failed saves with the same seq |
| Timer | `POST attempts/{id}/heartbeat` {tab_switches} every 30 s → {server_time, deadline}. Count down from the server's deadline, not the device clock |
| Submit | `POST attempts/{id}/submit` (safe to call twice) |
| Result | `GET attempts/{id}/result`, `GET attempts/{id}/review` (409 `not_published` until results are out) |
| Contact | `POST contact` {name, phone or email, topic, sender_role, order_number?, message} |

Exam error codes to handle on the exam screen: `other_device` (show "continue on the other device or press
Start again"), `time_over` (go to the submitted screen), `submitted`.

**Admin** (`/api/v1/admin/`, admin role only): `dashboard`; `students`; `exams` (+ `/{id}/schedule`,
`/extend-window` {minutes}, `/monitor`, `/results` (`?export=csv`), `/publish-results`, `/import-questions`
(multipart `file`, `dry_run=true|false`)); `questions?exam={id}`; `attempts/{id}/extend` {minutes, reopen};
`notices` (+ `/{id}/publish` {at?}); `books`; `chapters?book={id}`; `uploads/sign` {kind: cover|notice|question};
`orders` (+ `/{id}/transition` {to_status, note}, `/{id}/mark-paid`); `contact-messages`; `audit-log`; `email-health`.

Excel import columns: `number, subject, topic, type (mcq|numerical), question, option_a…option_d,
correct (a–d), numeric_answer, tolerance, marks, negative_marks, solution, image_url`.
Question text is Markdown with LaTeX between `$` signs: render it with KaTeX and with raw HTML turned off.

## Scheduled jobs (`manage.py run_jobs`, every minute)

`advance_exam_status`, `sweep_attempts` (auto-submit after the deadline), `grade_attempts`,
`publish_scheduled_notices` (a result notice waits until results can publish), `fanout_notifications`
(+ 24-hour and 1-hour exam reminders), `send_notification_emails` (5 tries with back-off), `housekeeping` (daily).
Each takes a database lock, records its last success in `JobRun`, and is safe to run twice.
Exam deadlines are also checked on every request, so a late cron run never lets anyone answer after time.

Measured on a development machine: 500 attempts on a 75-question paper graded in about 2 seconds;
one autosave about 1.4 ms of database time.
