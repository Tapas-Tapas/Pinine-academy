# Pinene Academy backend

Django 5.1 + Django REST Framework + PostgreSQL. Built from the approved design doc
"Pinene Academy – Backend Design (Django + PostgreSQL)": 100–500 students per live exam,
email OTP only (no SMS), WhatsApp book orders, results announced through notices.

The previous backend is kept unchanged in `backend_old_2026-12-06/` next to this folder.
Its SQLite data is not carried over (it was development data).

## Run it on your computer (Windows)

1. Install Python 3.11+ and PostgreSQL 16 (https://www.postgresql.org/download/windows/).
2. In pgAdmin or psql, create the database:
   ```sql
   CREATE USER pinene WITH PASSWORD 'pinene' CREATEDB;
   CREATE DATABASE pinene OWNER pinene;
   ```
3. In `backend/`:
   ```bat
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   copy .env.example .env
   ```
   Edit `.env` for development:
   ```
   DJANGO_SECRET_KEY=any-long-random-text
   DJANGO_DEBUG=true
   DATABASE_URL=postgres://pinene:pinene@localhost:5432/pinene
   OTP_HMAC_KEY=another-random-text
   CORS_ORIGINS=http://localhost:3000
   EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
   OWNER_WHATSAPP_NUMBER=919876543210
   ```
   With the console email backend, OTP codes are printed in the terminal instead of emailed.
4. Set up the database and demo data:
   ```bat
   python manage.py migrate
   python manage.py createcachetable
   python manage.py createsuperuser        (this is your admin account: role = admin)
   python manage.py seed_demo
   python manage.py runserver 8000
   ```
5. Scheduled jobs: run `python manage.py run_jobs` in a second terminal whenever you want them
   (on the server, cron runs it every minute).
6. Tests (need PostgreSQL): `python manage.py test tests`

## Put it on the server

One Ubuntu VPS (2 vCPU / 4 GB, Mumbai or Bangalore), Nginx, gunicorn, PostgreSQL 16, cron.

1. `apt install nginx postgresql python3-venv certbot python3-certbot-nginx`
2. Create user `pinene`; copy the project to `/srv/pinene/` (`backend/` and the React `dist/` as `frontend/dist`).
3. `python3 -m venv /srv/pinene/venv && /srv/pinene/venv/bin/pip install -r backend/requirements.txt`
4. Create `/srv/pinene/backend/.env` from `.env.example` (real secrets, `DJANGO_DEBUG=false`).
   Generate secrets with `python -c "import secrets; print(secrets.token_urlsafe(50))"`.
5. `manage.py migrate`, `manage.py createcachetable`, `manage.py collectstatic`, `manage.py createsuperuser`.
6. Copy `deploy/pinene.service` to `/etc/systemd/system/` and run `systemctl enable --now pinene`.
7. Copy `deploy/nginx.conf` to `/etc/nginx/sites-available/pinene` (change the domain and the admin path),
   link it into `sites-enabled`, then `certbot --nginx -d yourdomain.in -d www.yourdomain.in`.
8. `crontab -u pinene deploy/crontab` (jobs every minute + daily backup). Set `BACKUP_REMOTE` for off-server copies.
9. UptimeRobot: monitor `https://yourdomain.in/healthz?deep=1` (fails if any job is more than 3 minutes late).
10. Before the first real exam: run `locustfile.py` against a staging copy, and test a backup restore.

Before every migration and before every live exam: `deploy/backup.sh`.

## API for the React frontend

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
