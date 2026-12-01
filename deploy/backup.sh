#!/usr/bin/env bash
# Daily backup of the database and uploaded files. Add to crontab:
#   15 3 * * * /home/utilisateur/bmgraphic-site/deploy/backup.sh >> /home/utilisateur/bmgraphic-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${BACKUP_DIR:-$HOME/bmgraphic-backups}"
mkdir -p "$DEST"
STAMP=$(date +%Y%m%d-%H%M)
docker exec bmgraphic-web node -e "require('better-sqlite3')('/data/bmgraphic.sqlite').backup('/data/backup.sqlite').then(()=>console.log('db ok'))"
dirs=""; for d in uploads media devis; do [ -d "data/$d" ] && dirs="$dirs $d"; done
tar -czf "$DEST/bmgraphic-$STAMP.tar.gz" -C data backup.sqlite $dirs
find "$DEST" -name 'bmgraphic-*.tar.gz' -mtime +30 -delete
echo "Backup written to $DEST/bmgraphic-$STAMP.tar.gz"
