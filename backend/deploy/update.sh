#!/usr/bin/env bash
# Put the newest code from GitHub on the live site:  sudo /srv/pinene/app/backend/deploy/update.sh
# Stops at the first error. Never run it while a live exam is open.
set -euo pipefail

APP=/srv/pinene/app
PY=/srv/pinene/venv/bin/python
as_app() { sudo -u pinene -H "$@"; }

main() {   # a function, so git can replace this file while it runs
  [ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
  read -rp "Is any live exam open right now? Type no to continue: " answer
  [ "$answer" = no ] || { echo "Stopped. Nothing was changed."; exit 1; }

  cd "$APP"
  echo "== Backup";   as_app backend/deploy/backup.sh
  echo "== New code"; as_app git pull --ff-only
  echo "== Packages"; as_app /srv/pinene/venv/bin/pip install -q -r backend/requirements.txt
                      as_app npm ci --no-audit --no-fund
  echo "== Website build"
  as_app env API_ORIGIN=http://127.0.0.1:8000 npm run build
  echo "== Database and admin files"
  cd "$APP/backend"
  as_app "$PY" manage.py migrate --noinput
  as_app "$PY" manage.py collectstatic --noinput
  as_app "$PY" manage.py load_books
  echo "== Restart"
  systemctl restart pinene pinene-web
  sleep 5
  systemctl is-active pinene pinene-web
  echo "Done. Open the site and check it."
}
main "$@"; exit
