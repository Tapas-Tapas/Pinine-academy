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
| A server: Ubuntu 24.04, 2 vCPU / 4 GB, in Mumbai or Bangalore | runs everything | — |
| Email sending: Brevo, Resend or Amazon SES, with SPF and DKIM set up for your domain | sign-up codes, sign-in codes, result emails. Without SPF/DKIM they land in spam | `EMAIL_*` in `backend/.env` |
| Cloudinary (you already have one) | book covers, notice posters and attachments, team and topper photos | `CLOUDINARY_URL` |
| The owner's WhatsApp number (now +91 98612 47722) | every book order opens WhatsApp to this number | built in; to change it, set `OWNER_WHATSAPP_NUMBER` (backend) **and** `NEXT_PUBLIC_WHATSAPP_NUMBER` (website) to the same number |
| Contact phone, email and both offices | shown in the footer and on Contact | `SITE` in `lib/pinene.ts` |
| Off-server backups: Backblaze B2, Cloudflare R2 or S3, via `rclone` | a copy of the database that survives losing the server | `BACKUP_REMOTE` |
| UptimeRobot (free) | tells you when the site or the job runner stops | monitors `https://yourdomain/healthz?deep=1` |
| Google sign-in (optional): an OAuth client ID with your domain added | the "Continue with Google" button | `GOOGLE_OAUTH_CLIENT_ID` (backend) **and** `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (website) |
| Sentry (optional, free tier) | emails you about server errors | `SENTRY_DSN` |

---

## 3. Put it on the server

Everything lives in one clone of this repository at `/srv/pinene/app` (backend in `backend/`),
with the Python packages in `/srv/pinene/venv`. Files in `backend/deploy/` are written for that layout.

```bash
# 1. Packages
sudo apt update
sudo apt install -y nginx postgresql python3-venv python3-dev git certbot python3-certbot-nginx rclone
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs

# 2. A user for the app, the code and the log folder
sudo adduser --system --group --home /srv/pinene pinene
sudo -u pinene git clone https://github.com/Tapas-Tapas/Pinine-academy.git /srv/pinene/app
sudo mkdir -p /var/log/pinene && sudo chown pinene:pinene /var/log/pinene

# 3. Database (use a long random password)
sudo -u postgres psql -c "CREATE USER pinene WITH PASSWORD 'LONG-RANDOM-PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE pinene OWNER pinene;"
```

**4. Backend settings.** Create `/srv/pinene/app/backend/.env` from `backend/.env.example`:
- `DJANGO_DEBUG=false`, new random `DJANGO_SECRET_KEY` and `OTP_HMAC_KEY` (never reuse the ones from your computer)
- `ALLOWED_HOSTS=yourdomain.in,www.yourdomain.in`, `CSRF_TRUSTED_ORIGINS=https://yourdomain.in,https://www.yourdomain.in`, `SITE_URL=https://yourdomain.in`
- `DATABASE_URL` with the password from step 3, `DB_CONN_MAX_AGE=60`
- `ADMIN_URL_PATH`: a path nobody would guess, ending in `/` (Django's own admin lives there)
- the real `EMAIL_*`, `CLOUDINARY_URL`, `OWNER_WHATSAPP_NUMBER`; leave `CORS_ORIGINS` and `EMAIL_BACKEND` out

Then `sudo chmod 600 /srv/pinene/app/backend/.env && sudo chown pinene:pinene /srv/pinene/app/backend/.env`.

```bash
# 5. Backend: packages, tables, admin account
sudo -u pinene python3 -m venv /srv/pinene/venv
sudo -u pinene /srv/pinene/venv/bin/pip install -r /srv/pinene/app/backend/requirements.txt
cd /srv/pinene/app/backend
sudo -u pinene bash -c 'set -a; . ./.env; set +a
  /srv/pinene/venv/bin/python manage.py migrate
  /srv/pinene/venv/bin/python manage.py createcachetable
  /srv/pinene/venv/bin/python manage.py collectstatic --noinput
  /srv/pinene/venv/bin/python manage.py load_books
  /srv/pinene/venv/bin/python manage.py check --deploy'
# load_books fills the shop; without it the Books page is empty. Then set real prices in Admin -> Books.
# check --deploy should only warn about SECURE_HSTS_INCLUDE_SUBDOMAINS and SECURE_HSTS_PRELOAD (optional).
sudo -u pinene bash -c 'set -a; . ./.env; set +a; /srv/pinene/venv/bin/python manage.py createsuperuser'
```

**6. Website settings.** Only needed for Google sign-in: create `/srv/pinene/app/.env.production` with
`NEXT_PUBLIC_GOOGLE_CLIENT_ID`. The WhatsApp number, phone, email and offices are already in `lib/pinene.ts`.
These values are built into the pages, so rebuild after changing them.

```bash
# 7. Website build
cd /srv/pinene/app
sudo -u pinene npm ci
sudo -u pinene API_ORIGIN=http://127.0.0.1:8000 npm run build

# 8. Services: API (gunicorn) and website (next start)
sudo cp backend/deploy/pinene.service backend/deploy/pinene-web.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pinene pinene-web

# 9. nginx + HTTPS. First edit the copy: your domain, and secret-admin-path -> your ADMIN_URL_PATH
sudo cp backend/deploy/nginx.conf /etc/nginx/sites-available/pinene
sudo ln -s /etc/nginx/sites-available/pinene /etc/nginx/sites-enabled/pinene
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.in -d www.yourdomain.in

# 10. Every-minute jobs, the daily backup and the nightly photo cleanup
sudo chmod +x backend/deploy/backup.sh
sudo crontab -u pinene backend/deploy/crontab
```
For off-server backups, run `sudo -u pinene rclone config` once and add `BACKUP_REMOTE=yourremote:bucket/pinene`
to `backend/.env`. Then run `sudo -u pinene backend/deploy/backup.sh` and check the file arrived.

**Photo cleanup.** When an admin replaces or deletes a photo, the old file is removed from Cloudinary.
Every night `clean_cloudinary` also removes uploads that no page uses, such as a photo uploaded
and then replaced before saving. Only files in the site's folder (`pinene/`) are touched, and none younger than 24 hours. At first it
only lists what it would delete in `/var/log/pinene/cloudinary.log`. After a few nights, if the list
looks right, set `CLOUDINARY_CLEANUP_DELETE=true` in `backend/.env`. If your computer uses the same Cloudinary
account, set `CLOUDINARY_FOLDER=pinene-dev` in your computer's `backend/.env`, so neither side deletes the other's photos. To check by hand:
`cd /srv/pinene/app/backend && sudo -u pinene bash -c 'set -a; . ./.env; set +a; /srv/pinene/venv/bin/python manage.py clean_cloudinary'`.

### Deploying an update later
```bash
cd /srv/pinene/app
sudo -u pinene backend/deploy/backup.sh          # always, before migrating
sudo -u pinene git pull
sudo -u pinene /srv/pinene/venv/bin/pip install -r backend/requirements.txt
cd backend && sudo -u pinene bash -c 'set -a; . ./.env; set +a
  /srv/pinene/venv/bin/python manage.py migrate
  /srv/pinene/venv/bin/python manage.py collectstatic --noinput
  /srv/pinene/venv/bin/python manage.py load_books' && cd ..
sudo -u pinene npm ci && sudo -u pinene npm run build
sudo systemctl restart pinene pinene-web
```
Don't deploy while a live exam is running. `load_books` changes nothing unless `catalogue.py` changed,
and it keeps the prices and stock you set in the admin.

---

## 4. Before the first real students

- [ ] `https://yourdomain.in/healthz?deep=1` returns OK, and UptimeRobot watches it.
- [ ] Sign up with a real email: the code arrives in the inbox, not spam.
- [ ] Place a book order: WhatsApp opens to the owner's number with the order typed in.
- [ ] Footer and Contact page show the phone, email and both offices; the WhatsApp button opens a chat with +91 98612 47722.
- [ ] Home page: replace the `[X]` numbers (students, tests, titles, `[YEAR]`) and the toppers cards (`[STUDENT NAME]`, `[RANK]`) in `app/(main)/page.tsx` with real figures, or remove those two sections. Show toppers only with their written permission.
- [ ] In `/admin`: upload a book cover, import questions from Excel, publish a notice.
- [ ] Run a practice exam end to end; let a scheduled exam open and close by itself (checks cron).
- [ ] Restore a backup into a scratch database once, so you know the backups work.
- [ ] Load test: run `backend/locustfile.py` against a **staging copy** (never production) with 500+ students.
- [ ] Remove the demo content from `seed_demo` (books, exams, notices) or hide it in `/admin`.
- [ ] Admin → Books shows every set with its real price (`load_books` starts with placeholders) and stock.
- [ ] Your admin password is long and only you know it; test accounts from your computer don't exist on the server.
