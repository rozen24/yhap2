#!/bin/sh
# Backs up the database and the uploaded images. Run from the repository folder, for example daily from cron:
#   0 2 * * *  cd /srv/yhap-lms && ./deploy/backup.sh >> /var/log/yhap-backup.log 2>&1
# Copy the backups folder off the server too (another machine or object storage); a backup on the same disk is not a backup.
set -eu
DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
COMPOSE="docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod"

mkdir -p "$DIR"
$COMPOSE exec -T db pg_dump -U yhap -d yhap_lms --no-owner | gzip > "$DIR/db-$STAMP.sql.gz"
# identity pictures are left out on purpose: they are deleted after review, and a backup would keep them
$COMPOSE exec -T api tar -C /app --exclude=uploads/identity -czf - uploads > "$DIR/uploads-$STAMP.tar.gz"
find "$DIR" -type f \( -name 'db-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete
echo "backup $STAMP done: $(du -h "$DIR/db-$STAMP.sql.gz" | cut -f1) database, $(du -h "$DIR/uploads-$STAMP.tar.gz" | cut -f1) uploads"
