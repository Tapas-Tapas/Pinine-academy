#!/usr/bin/env bash
# Daily PostgreSQL dump, copied off the server. Keep 14 daily dumps locally.
# Also run it by hand right before every migration and before every live exam.
set -euo pipefail
cd /srv/pinene/app/backend
set -a; . ./.env; set +a
mkdir -p /srv/pinene/backups
FILE=/srv/pinene/backups/pinene-$(date -u +%Y%m%d-%H%M).dump
pg_dump --format=custom --no-owner "$DATABASE_URL" > "$FILE"
# Copy off-server (Backblaze B2 / Cloudflare R2 / S3) with rclone, configured once with `rclone config`:
if command -v rclone >/dev/null && [ -n "${BACKUP_REMOTE:-}" ]; then rclone copy "$FILE" "$BACKUP_REMOTE"; fi
find /srv/pinene/backups -name 'pinene-*.dump' -mtime +14 -delete
echo "backup ok $FILE"
