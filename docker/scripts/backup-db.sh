#!/bin/bash
# Daily PostgreSQL backup for GunVest
# Run via cron: 0 3 * * * /opt/gunvest/app/docker/scripts/backup-db.sh
set -euo pipefail

BACKUP_DIR="/opt/gunvest/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/gunvest_${TIMESTAMP}.sql.gz"
RETENTION_DAYS=7

mkdir -p "${BACKUP_DIR}"

# Dump from the running PostgreSQL container
docker exec gunvest-db pg_dump -U gunvest gunvest | gzip > "${BACKUP_FILE}"

echo "Backup created: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"

# Remove backups older than retention period
find "${BACKUP_DIR}" -name "gunvest_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

echo "Cleanup done — kept last ${RETENTION_DAYS} days of backups"
