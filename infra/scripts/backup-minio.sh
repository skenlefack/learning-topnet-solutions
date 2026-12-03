#!/bin/bash
# ============================================================================
# Topnet Solutions Academy — MinIO (uploaded files) Backup Script
# Archives the MinIO data volume: course images, lesson documents,
# certificates. Run as root (reads the Docker volume directly).
#
# Usage:
#   ./infra/scripts/backup-minio.sh
#
# Retention: last 14 daily archives
# ============================================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups/minio}"
LOG_FILE="${LOG_FILE:-/var/log/academy-backup.log}"
VOLUME_DIR="${VOLUME_DIR:-/var/lib/docker/volumes/topnet-academy_minio_data/_data}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
ARCHIVE="${BACKUP_DIR}/minio_$(date +%Y-%m-%d_%H%M%S).tar.gz"

log() {
    local msg="[$(date '+%Y-%m-%d %H:%M:%S')] $1"
    echo "$msg"
    echo "$msg" >> "$LOG_FILE" 2>/dev/null || true
}

log "=== MinIO Backup ==="
if [ ! -d "$VOLUME_DIR" ]; then
    log "ERROR: MinIO volume not found: $VOLUME_DIR"
    exit 1
fi
mkdir -p "$BACKUP_DIR"

if tar -czf "$ARCHIVE" -C "$VOLUME_DIR" . 2>>"$LOG_FILE" && gzip -t "$ARCHIVE"; then
    log "MinIO backup completed: $(basename "$ARCHIVE") ($(du -h "$ARCHIVE" | cut -f1))"
else
    log "ERROR: MinIO backup failed"
    rm -f "$ARCHIVE"
    exit 1
fi

find "$BACKUP_DIR" -maxdepth 1 -name 'minio_*.tar.gz' -type f -mtime +"$RETAIN_DAYS" -delete
log "=== MinIO backup finished ==="
