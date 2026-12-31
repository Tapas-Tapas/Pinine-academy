# Put Pinene Academy on the internet

A step-by-step guide for a first deployment. Do the steps in order; each ends with a **check**.
Don't go on until the check passes.

**What you will build:** one rented computer (a *server* or *VPS*) that runs everything.

```
Visitor -> your domain -> nginx (the receptionist, HTTPS)
                            |-- pages        -> Next.js website  (port 3000, private)
                            |-- /api, admin  -> Django backend   (port 8000, private)
                                                   |-- PostgreSQL database (private)
```

Photos stay on Cloudinary and emails go out through the academy's Gmail.

**How to run commands.** Blocks marked *on your computer* go in PowerShell. All others go in the server's
window, after you log in (step 3). Copy a whole block, paste it (right-click), and press Enter.
When you type a password on Linux nothing appears on screen; that is normal.

---

## 1. Buy the domain and the server

1. **Domain:** buy a `.in` name. Compare the *renewal* price, and turn on auto-renew.
2. **On your computer**, make a login key. It is safer than a password. Press Enter at the questions
   (if it says the key already exists, answer `n` and use the one you have):
   ```powershell
   ssh-keygen -t ed25519
   ```
   Then show the public half, which you may share. Never share the file without `.pub`:
   ```powershell
   Get-Content $HOME\.ssh\id_ed25519.pub
   ```
3. **Server:** rent a VPS with **Ubuntu 24.04** (plain, no control panel), at least **4 GB RAM**, in India
   if offered, otherwise Singapore. Paste the public key where it asks for an SSH key.
4. Note the server's **IP address** (like `203.0.113.10`).

**Check:** you have a domain name and an IP address.

## 2. Point the domain at the server

In the domain's **DNS** settings, delete any old `A` or `AAAA` records for `@` and `www`, then add:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | your server's IP |
| A | `www` | your server's IP |

**Check**, on your computer (it can take from minutes to a day). It must show your server's IP:
```powershell
nslookup yourdomain.in 8.8.8.8
```

## 3. Log in and protect the server

*On your computer*, with your real IP. Answer `yes` the first time:
```powershell
ssh root@YOUR_SERVER_IP
```
You are now typing on the server. Update it, set its clock, and add 2 GB of spare memory:
```bash
apt update && DEBIAN_FRONTEND=noninteractive apt upgrade -y
timedatectl set-timezone UTC
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```
Turn on the firewall (only login and web traffic get in) and Fail2Ban (blocks password guessers):
```bash
apt install -y ufw fail2ban unattended-upgrades
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp
ufw --force enable
systemctl enable --now fail2ban
```
If the update asked for a restart, type `reboot`, wait a minute, and log in again.

**Check:** `ufw status` says `active` and lists OpenSSH, 80 and 443.

## 4. Install the programs

```bash
# Web server, Python, Git, HTTPS tool, backup copier
apt install -y nginx python3-venv git curl certbot python3-certbot-nginx rclone postgresql-common

# PostgreSQL 18, from PostgreSQL's own package list (same version as the Neon database)
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
apt install -y postgresql-18

# Node.js 24 (long-term support)
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
```

**Check:** `node -v` shows `v24...`, and `psql --version` shows `18...`.

## 5. Download the code

The app gets its own limited user, `pinene`, so a problem in the site can't take over the server.
```bash
adduser --system --group --home /srv/pinene pinene
mkdir -p /var/log/pinene && chown pinene:pinene /var/log/pinene
cd /srv/pinene
sudo -u pinene git clone https://github.com/Tapas-Tapas/Pinine-academy.git app
```
**If the repository is private**, that last command is refused. Make a read-only key for the server instead:
```bash
sudo -u pinene mkdir -p -m 700 /srv/pinene/.ssh
sudo -u pinene ssh-keygen -t ed25519 -N "" -f /srv/pinene/.ssh/id_ed25519
cat /srv/pinene/.ssh/id_ed25519.pub
```
On GitHub open the repository → **Settings → Deploy keys → Add deploy key**, paste the line, leave
"Allow write access" off. Then:
```bash
sudo -u pinene -H git clone git@github.com:Tapas-Tapas/Pinine-academy.git app
```

**Check:** `ls app` lists `app`, `backend`, `package.json` and more.

## 6. Create the database and the settings file

Change the first line to your domain. **Run this block only once**: it makes new random passwords
and writes them into the settings files for you.
```bash
DOMAIN=yourdomain.in

DBPASS=$(openssl rand -hex 24)
ADMINPATH=manage-$(openssl rand -hex 6)
sudo -u postgres psql -c "CREATE USER pinene WITH PASSWORD '$DBPASS';"
sudo -u postgres psql -c "CREATE DATABASE pinene OWNER pinene;"

cd /srv/pinene/app/backend
install -o pinene -g pinene -m 600 .env.example .env
sed -i -e "s/yourdomain\.in/$DOMAIN/g" \
  -e "s|^DJANGO_SECRET_KEY=.*|DJANGO_SECRET_KEY=$(openssl rand -hex 40)|" \
  -e "s|^OTP_HMAC_KEY=.*|OTP_HMAC_KEY=$(openssl rand -hex 40)|" \
  -e "s|^DATABASE_URL=.*|DATABASE_URL=postgres://pinene:$DBPASS@localhost:5432/pinene|" \
  -e "s|^ADMIN_URL_PATH=.*|ADMIN_URL_PATH=$ADMINPATH/|" .env

echo "NEXT_PUBLIC_SITE_URL=https://$DOMAIN" > ../.env.production
echo "NEXT_PUBLIC_GOOGLE_CLIENT_ID=" >> ../.env.production
chown pinene:pinene .env ../.env.production

sed -e "s/yourdomain\.in/$DOMAIN/g" -e "s/secret-admin-path/$ADMINPATH/g" deploy/nginx.conf \
  > /etc/nginx/sites-available/pinene
```
Now add the values only you have:
```bash
nano /srv/pinene/app/backend/.env
```
(`nano` is a simple editor: arrow keys to move, **Ctrl+O** then Enter to save, **Ctrl+X** to leave.)

| Setting | What to put |
| --- | --- |
| `EMAIL_HOST_PASSWORD` | the academy Gmail's *app password*, 16 letters **without spaces**. Turn on 2-Step Verification, then make one at https://myaccount.google.com/apppasswords |
| `CLOUDINARY_URL` | copy it from the Cloudinary dashboard (or from Render → Environment) |
| `GOOGLE_OAUTH_CLIENT_ID` | only for "Continue with Google". Put the same value in `/srv/pinene/app/.env.production` |

Rules: no spaces around `=`, and quotes around any value with spaces or symbols. Never put this file on GitHub
or send it to anyone.

**Check:** this shows your domain and no passwords:
```bash
grep -E '^(ALLOWED_HOSTS|SITE_URL|ADMIN_URL_PATH)=' /srv/pinene/app/backend/.env
```
Keep the `ADMIN_URL_PATH` value: `https://yourdomain.in/<that path>` is Django's own admin page.

## 7. Prepare the backend

```bash
sudo -u pinene python3 -m venv /srv/pinene/venv
sudo -u pinene -H /srv/pinene/venv/bin/pip install -r /srv/pinene/app/backend/requirements.txt
```

**Bring your current data from Neon?** Decide now, while the new database is empty.

- **Yes, keep students, books, exams and orders.** First **suspend the service on Render**, so nothing new
  is written to the old database. In Neon: your project → **Connect** → turn **Connection pooling off** →
  copy the connection string. Then, on the server (the pasted text stays hidden):
  ```bash
  read -rsp "Paste the Neon connection string, then Enter: " NEON; echo
  umask 077
  pg_dump --format=custom --no-owner --no-privileges "$NEON" > /root/neon.dump
  NEW=$(sed -n 's/^DATABASE_URL=//p' /srv/pinene/app/backend/.env)
  pg_restore --no-owner --no-privileges --exit-on-error --dbname "$NEW" /root/neon.dump && echo COPIED
  unset NEON; umask 022
  ```
  It must end with `COPIED`. Your old admin account works on the new site.
- **No, start fresh.** Skip this; you make an admin account below.

Then, in both cases:
```bash
cd /srv/pinene/app/backend
sudo -u pinene /srv/pinene/venv/bin/python manage.py migrate
sudo -u pinene /srv/pinene/venv/bin/python manage.py createcachetable
sudo -u pinene /srv/pinene/venv/bin/python manage.py collectstatic --noinput
sudo -u pinene /srv/pinene/venv/bin/python manage.py load_books
sudo -u pinene /srv/pinene/venv/bin/python manage.py check --deploy
```
`load_books` fills the shop and keeps prices and stock you already set. On a fresh start the prices are
placeholders: set the real ones in Admin → Books.

Only if you started fresh, make your admin account with a long password:
```bash
sudo -u pinene /srv/pinene/venv/bin/python manage.py createsuperuser
```

**Check:** no red errors. `check --deploy` may only warn about `SECURE_HSTS_INCLUDE_SUBDOMAINS` and
`SECURE_HSTS_PRELOAD`; both are optional.

## 8. Start the backend, then build and start the website

`systemd` keeps both running and restarts them after a crash or reboot.
```bash
cd /srv/pinene/app
cp backend/deploy/pinene.service backend/deploy/pinene-web.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now pinene

sudo -u pinene -H npm ci
sudo -u pinene -H env API_ORIGIN=http://127.0.0.1:8000 npm run build
systemctl enable --now pinene-web
```

**Check:** both lines say `active`, and the last command prints `200`:
```bash
systemctl is-active pinene pinene-web
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000
```

## 9. Open it to the world, with HTTPS

```bash
ln -s /etc/nginx/sites-available/pinene /etc/nginx/sites-enabled/pinene
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```
Then get the free certificate, with your real domain. It asks for your email and to accept the terms.
It renews by itself:
```bash
certbot --nginx --redirect -d yourdomain.in -d www.yourdomain.in
```

**Check:** `https://yourdomain.in` opens with a padlock, and the Books page shows books.

## 10. Exam timers, backups and alerts

**Don't skip this.** Without it, exams don't open or close on time, and notice emails are not sent.
```bash
cp /srv/pinene/app/backend/deploy/logrotate.conf /etc/logrotate.d/pinene
crontab -u pinene /srv/pinene/app/backend/deploy/crontab
sudo -u pinene /srv/pinene/app/backend/deploy/backup.sh
```
The last command makes the first backup; it must say `backup ok`. Backups then run daily at 02:30 IST.

**Keep a copy off the server**, or losing the server loses everything. Make a free Cloudflare R2 or
Backblaze B2 bucket, run `sudo -u pinene -H rclone config` and follow its questions. Then set
`BACKUP_REMOTE=yourremote:bucket/pinene` in `backend/.env` and run `backup.sh` again.

**Alerts:** at https://uptimerobot.com (free) add an HTTP monitor for `https://yourdomain.in/healthz?deep=1`.
It warns you when the site, the database or the exam timer stops.

**Check:** wait two minutes, open that `healthz` address, and look for `"status":"ok"`.

## 11. Finish

- **Google sign-in:** in Google Cloud → Credentials, add `https://yourdomain.in` and `https://www.yourdomain.in`
  under *Authorised JavaScript origins*.
- Go through **"Before the first real students"** in the [README](README.md).
- When the new site works, keep Render suspended and delete the Vercel project, so nobody uses the old
  copy. Keep Neon for a few weeks as a spare, then delete it.
- **Restart test:** type `reboot`, wait two minutes, and open the site. It must come back by itself.

---

## Everyday tasks

**Put new code live** (after it is merged on GitHub). Never during a live exam:
```bash
sudo /srv/pinene/app/backend/deploy/update.sh
```
It makes a backup, downloads and builds the new code, updates the database and restarts the site.
Pages may misbehave for a minute or two while it runs.

**After changing `backend/.env`:** `systemctl restart pinene`.
**After changing `.env.production`:** run `update.sh`, because those values are built into the pages.

**Something is wrong?** Look at the last messages:

| Problem | Command |
| --- | --- |
| "502 Bad Gateway" or login fails | `journalctl -u pinene -n 50` |
| Pages don't open | `journalctl -u pinene-web -n 50` |
| Exams don't open, or emails are late | `tail -n 50 /var/log/pinene/jobs.log` |
| Domain or HTTPS | `nginx -t`, then `tail -n 50 /var/log/nginx/error.log` |
| Backups | `tail /var/log/pinene/backup.log` |
| Server full or out of memory | `df -h /` and `free -h` |

**Test a backup** once, and then every few months. This restores the newest one into a spare database:
```bash
sudo -u postgres createdb backup_test
LATEST=$(ls -t /srv/pinene/backups/*.dump | head -n 1)
sudo -u postgres pg_restore --no-owner -d backup_test < "$LATEST"
sudo -u postgres psql -d backup_test -c "select count(*) from accounts_user;"
sudo -u postgres dropdb backup_test
```
The number should match your students plus admins.

**Photo cleanup.** Every night the server lists uploaded photos that no page uses, in
`/var/log/pinene/cloudinary.log`. It only looks in the site's folder (`pinene/`) and skips files younger
than 24 hours. After a few nights, if the list looks right, set `CLOUDINARY_CLEANUP_DELETE=true` in
`backend/.env` so it deletes them. If your own computer uses the same Cloudinary account, set
`CLOUDINARY_FOLDER=pinene-dev` in your computer's `backend/.env` **first**, so neither side deletes the other's photos.

---

## Later: Cloudflare

Cloudflare's free DNS works at any time with the grey cloud (**DNS only**). Its protection (orange cloud)
hides the server and blocks attacks, but every visitor then seems to come from Cloudflare, and the site's
login limits would treat everyone as one person. So **before** you turn on the orange cloud:
```bash
{ for ip in $(curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6); do
    echo "set_real_ip_from $ip;"; done
  echo "real_ip_header CF-Connecting-IP;"; } > /etc/nginx/conf.d/cloudflare.conf
nginx -t && systemctl reload nginx
```
In Cloudflare set **SSL/TLS → Full (strict)**. Leave `TRUSTED_PROXY_COUNT=1`.
