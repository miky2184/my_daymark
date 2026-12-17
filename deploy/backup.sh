#!/bin/sh
# Nightly logical backup of the Daymark database (custom format, restorable with pg_restore).
#   BACKUP_HOUR       hour of day (0-23, container TZ) to run, default 3
#   BACKUP_KEEP_DAYS  delete dumps older than this, default 14
# Run once by hand:  docker compose run --rm backup now
set -eu
HOUR="${BACKUP_HOUR:-3}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
DIR=/backups

dump() {
  ts=$(date +%Y%m%d-%H%M%S)
  tmp="$DIR/.daymark-$ts.dump.partial"
  if pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$tmp"; then
    mv "$tmp" "$DIR/daymark-$ts.dump"
    echo "[backup] wrote daymark-$ts.dump ($(du -h "$DIR/daymark-$ts.dump" | cut -f1))"
  else
    rm -f "$tmp"
    echo "[backup] FAILED at $ts" >&2
    return 1
  fi
  find "$DIR" -name 'daymark-*.dump' -type f -mtime "+$KEEP" -print -delete | sed 's/^/[backup] pruned /'
}

if [ "${1:-}" = "now" ]; then
  dump
  exit $?
fi

echo "[backup] scheduled daily at ${HOUR}:00, keeping ${KEEP} days"
while true; do
  now_h=$(date +%H | sed 's/^0//'); now_m=$(date +%M | sed 's/^0//')
  wait=$(( ((HOUR - now_h + 24) % 24) * 3600 - now_m * 60 ))
  [ "$wait" -le 0 ] && wait=$(( wait + 86400 ))
  sleep "$wait"
  dump || true
done
