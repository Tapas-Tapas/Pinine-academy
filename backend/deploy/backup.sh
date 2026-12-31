#!/usr/bin/env bash
# Daily PostgreSQL dump, copied off the server. Keep 14 daily dumps locally.
# Also run it by hand right before every migration and before every live exam.
set -euo pipefail
umask 077
cd /srv/pinene/app/backend

# Read one value from .env without running the file as a script, so spaces or < > in it are harmless.
setting() { sed -n "s/^$1=//p" .env | tail -n 1 | sed -E "s/^(['\"])(.*)\1\$/\2/"; }
DATABASE_URL=$(setting DATABASE_URL)
BACKUP_REMOTE=$(setting BACKUP_REMOTE)
[ -n "$DATABASE_URL" ] || { echo "backup FAILED: DATABASE_URL is missing from .env" >&2; exit 1; }

mkdir -p /srv/pinene/backups
FILE=/srv/pinene/backups/pinene-$(date -u +%Y%m%d-%H%M).dump
# Written under a temporary name first: a dump that failed halfway never looks like a good backup.
pg_dump --format=custom --no-owner "$DATABASE_URL" > "$FILE.partial"
mv "$FILE.partial" "$FILE"
find /srv/pinene/backups -name 'pinene-*.dump*' -mtime +14 -delete
# Copy off-server (Backblaze B2 / Cloudflare R2 / S3) with rclone, configured once with `rclone config`:
if [ -n "$BACKUP_REMOTE" ]; then rclone copy "$FILE" "$BACKUP_REMOTE"; fi
echo "backup ok $FILE"
