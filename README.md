# Pinene Academy

Books and mock tests for Class 9–12, JEE and NEET.

| Part | Where | Runs as |
| --- | --- | --- |
| Website (students and admin) | this folder: `app/`, `components/`, `lib/` | Next.js 14, `npm run dev` / `npm run start` on port 3000 |
| API, scheduled jobs | `backend/` | Django 5.1 + PostgreSQL 16, port 8000 |

The browser only talks to the website's address. Calls to `/api/v1/*` go to Django: in development
Next.js forwards them (`next.config.mjs`), on the server nginx sends them straight to Django.
Because it is one address, sign-in cookies work without any CORS setup.

---

## 1. Set up your computer (Windows)

Install once:
- **Node.js 20 or newer** (https://nodejs.org, LTS)
- **Python 3.11 or newer** (https://www.python.org; tick "Add python.exe to PATH")
- **PostgreSQL 16** (https://www.postgresql.org/download/windows/)
- **Git** and, optionally, the GitHub CLI `gh`

### Database
In pgAdmin or `psql`, as the `postgres` user:
```sql
CREATE USER pinene WITH PASSWORD 'pick-a-password' CREATEDB;
CREATE DATABASE pinene OWNER pinene;
```
(`CREATEDB` lets the tests create their own temporary database.)

### Backend
In PowerShell, from the project folder:
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```
Edit `backend\.env` for your computer:
```
DJANGO_SECRET_KEY=<any long random text>
DJANGO_DEBUG=true
ALLOWED_HOSTS=localhost,127.0.0.1
CSRF_TRUSTED_ORIGINS=http://localhost:3000
DATABASE_URL=postgres://pinene:pick-a-password@localhost:5432/pinene
DB_CONN_MAX_AGE=0
SITE_URL=http://localhost:3000
OTP_HMAC_KEY=<another long random text>
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME
OWNER_WHATSAPP_NUMBER=919861247722
```
Make random text with `python -c "import secrets; print(secrets.token_urlsafe(50))"`.
With the console email backend, sign-up and sign-in codes are printed in the backend terminal.
`DB_CONN_MAX_AGE=0` matters on your computer: `runserver` uses a new thread per request, and kept-open
connections pile up until PostgreSQL refuses new ones.

Then, still in `backend` with the venv active:
```powershell
python manage.py migrate
python manage.py createcachetable
python manage.py createsuperuser
python manage.py load_books
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000
```
`createsuperuser` makes an **admin** account (it can open `/admin` on the website). `load_books` adds
the real book catalogue (see below). `seed_demo` adds sample books, exams and notices; skip it if you
want an empty site.

**The book catalogue.** The books on sale are listed in `backend/books/catalogue.py`, one book per
set: Class 9 and 10 (two modules a subject), JEE (Class 11 is modules 1–4, Class 12 is 5–8) and NEET
(Class 11 is modules 1–5, Class 12 is 6–10). `python manage.py load_books` puts them in the database.
Run `python manage.py load_books --dry-run` first to see what would change.

Running it again is safe. It **keeps** what you set in Admin → Books: price, MRP, stock, "featured",
"hidden", and a cover you uploaded. It **puts back** the title, subtitle, description, series and
modules from `catalogue.py`, so change those in that file, not in the admin. Older books replaced by
a set are hidden, never deleted, so past orders still show them. New books start with 100 in stock
(`--stock 50` to change that) and a placeholder price: set the real prices in Admin → Books.

Scheduled jobs (opening and closing exams, auto-submit, scheduled notices, emails) run when you call
`python manage.py run_jobs`. On your computer, keep `python manage.py run_jobs --loop` running in a
second terminal (it repeats every minute, like the server's cron). A submitted test is graded the
moment it is submitted; the job only re-grades anything that failed.

### Website
In a new PowerShell window, from the project folder:
```powershell
copy .env.example .env.local
npm install
npm run dev
```
Fill in `.env.local` (the WhatsApp number and contact details shown on the site), then open
http://localhost:3000. Restart `npm run dev` after changing `.env.local`.

### How sign-in works
- **Email and password:** after sign-up the site emails a 6-digit code. The account cannot sign in until
  that code is entered. If an unverified account signs in with the right password, the site sends a new
  code and shows the code box instead. The code is asked for once; after that the password is enough.
- **Google:** Google has already checked the email, so no code is needed.
- **Forgot password:** a code is emailed; entering it also verifies the email.

### Google sign-in (optional)
The "Continue with Google" button appears only when a Google client ID is set.
1. https://console.cloud.google.com → create a project (e.g. "Pinene Academy").
2. **APIs & Services → OAuth consent screen**: user type **External**, app name, your support email.
   Leave it in "Testing" while you develop, and add your own Gmail under **Test users**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
   Under **Authorised JavaScript origins** add `http://localhost` and `http://localhost:3000`
   (later also `https://yourdomain.in` and `https://www.yourdomain.in`). No redirect URI is needed.
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into both files:
   `GOOGLE_OAUTH_CLIENT_ID=` in `backend\.env` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID=` in `.env.local`.
   The client ID is not a secret; you don't need the client secret at all.
5. Restart the backend and `npm run dev`.

The first time someone uses Google, the site asks for their class, target exam and the privacy consent
before it creates the account. If an account with the same email already exists, Google signs into it.

### Checks before you push
```powershell
npm run typecheck
npm run build
```
and in `backend` with the venv active: `python manage.py test tests`.

---

## 2. Accounts to set up before going live

| What | Why | Goes into |
| --- | --- | --- |
| A domain (e.g. `pineneacademy.in`) | the site's address | DNS A record → server IP |
| A server: Ubuntu 24.04, 4 GB RAM or more (2 CPUs for big live exams), in India if possible | runs everything | — |
| An app password for the academy's Gmail (about 500 emails a day). If you outgrow it: Brevo, Resend or Amazon SES, with SPF and DKIM set up for your domain | sign-up codes, sign-in codes, result emails | `EMAIL_*` in `backend/.env` |
| Cloudinary (you already have one) | book covers, notice posters and attachments, team and topper photos | `CLOUDINARY_URL` |
| The owner's WhatsApp number (now +91 98612 47722) | every book order opens WhatsApp to this number | built in; to change it, set `OWNER_WHATSAPP_NUMBER` (backend) **and** `NEXT_PUBLIC_WHATSAPP_NUMBER` (website) to the same number |
| Contact phone, email and both offices | shown in the footer and on Contact | `SITE` in `lib/pinene.ts` |
| Off-server backups: Backblaze B2, Cloudflare R2 or S3, via `rclone` | a copy of the database that survives losing the server | `BACKUP_REMOTE` |
| UptimeRobot (free) | tells you when the site or the job runner stops | monitors `https://yourdomain/healthz?deep=1` |
| Google sign-in (optional): an OAuth client ID with your domain added | the "Continue with Google" button | `GOOGLE_OAUTH_CLIENT_ID` (backend) **and** `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (website) |
| Sentry (optional, free tier) | emails you about server errors | `SENTRY_DSN` |

---

## 3. Put it on the server

Follow **[DEPLOY.md](DEPLOY.md)**: a step-by-step guide from buying the domain to daily backups.
To put new code live later, run `sudo /srv/pinene/app/backend/deploy/update.sh` on the server.

---

## 4. Before the first real students

- [ ] `https://yourdomain.in/healthz?deep=1` returns OK, and UptimeRobot watches it.
- [ ] Sign up with a real email: the code arrives in the inbox, not spam.
- [ ] Place a book order: WhatsApp opens to the owner's number with the order typed in.
- [ ] Footer and Contact page show the phone, email and both offices; the WhatsApp button opens a chat with +91 98612 47722.
- [ ] In `/admin`: upload a book cover, import questions from Excel, publish a notice.
- [ ] Run a practice exam end to end; let a scheduled exam open and close by itself (checks cron).
- [ ] Restore a backup into a scratch database once, so you know the backups work.
- [ ] Load test: run `backend/locustfile.py` against a **staging copy** (never production) with 500+ students.
- [ ] Remove the demo content from `seed_demo` (books, exams, notices) or hide it in `/admin`.
- [ ] Admin → Books shows every set with its real price (`load_books` starts with placeholders) and stock.
- [ ] Your admin password is long and only you know it; test accounts from your computer don't exist on the server.
