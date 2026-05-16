#!/bin/bash
# ══════════════════════════════════════════════════════════════════════
# GunVest — Ubuntu VM Initial Setup (Oracle Cloud)
# Run once as 'ubuntu' user after SSH-ing into a new Ubuntu VM.
#
# Usage: bash ubuntu-vm-setup.sh <GITHUB_TOKEN>
# Example: bash ubuntu-vm-setup.sh ghp_xxxxxxxxxxxx
#
# GITHUB_TOKEN: Personal Access Token with repo read scope.
# Create one at: https://github.com/settings/tokens/new
# Required scopes: Contents (read) — or use a fine-grained token
# ══════════════════════════════════════════════════════════════════════
set -euo pipefail

GITHUB_TOKEN="${1:?Usage: bash ubuntu-vm-setup.sh <GITHUB_TOKEN>}"
GITHUB_REPO="givewgun/gunvest"
REPO_URL="https://${GITHUB_TOKEN}@github.com/${GITHUB_REPO}.git"
APP_DIR="/opt/gunvest/app"
BACKUP_DIR="/opt/gunvest/backups"
VM_USER="ubuntu" # Default user for Ubuntu on Oracle Cloud

echo "═══════════════════════════════════════════════"
echo " GunVest — Ubuntu VM Setup"
echo "═══════════════════════════════════════════════"

# ── 1. System Update ──────────────────────────────────────────────────
echo "[1/8] Updating system packages..."
export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -y -q
sudo apt-get upgrade -y -q

# ── 2. Install Docker ─────────────────────────────────────────────────
echo "[2/8] Installing Docker..."
# Install prerequisites
sudo apt-get install -y -q ca-certificates curl gnupg git

# Add Docker's official GPG key
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg --yes
sudo chmod a+r /etc/apt/keyrings/docker.gpg

# Set up the repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker Engine
sudo apt-get update -y -q
sudo apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

sudo systemctl enable --now docker
sudo usermod -aG docker ${VM_USER}
echo "  Docker $(docker --version) installed"

# ── 3. Firewall Rules ────────────────────────────────────────────────
echo "[3/8] Configuring firewall (ports 22, 80, 443)..."
# Using UFW (Uncomplicated Firewall) which is standard for Ubuntu
sudo ufw allow 22/tcp 2>/dev/null || true # Ensure SSH isn't blocked
sudo ufw allow 80/tcp 2>/dev/null || true
sudo ufw allow 443/tcp 2>/dev/null || true
sudo ufw --force enable 2>/dev/null || true
echo "  Firewall configured"

# ── 4. Create App Directory ──────────────────────────────────────────
echo "[4/8] Setting up directories..."
sudo mkdir -p "${APP_DIR}" "${BACKUP_DIR}"
sudo chown -R ${VM_USER}:${VM_USER} /opt/gunvest

# ── 5. Clone Repository ─────────────────────────────────────────────
echo "[5/8] Cloning repository..."
if [ -d "${APP_DIR}/.git" ]; then
  echo "  Repository already exists, pulling latest..."
  cd "${APP_DIR}"
  # Update remote URL in case token changed
  git remote set-url origin "${REPO_URL}"
  git pull origin main
else
  git clone "${REPO_URL}" "${APP_DIR}"
  cd "${APP_DIR}"
fi

# Store credentials so future git pulls (by GitHub Actions deploy) work
# The token is stored in the local git config (not global)
cd "${APP_DIR}"
git config credential.helper store
git remote set-url origin "${REPO_URL}"

# ── 6. Create .env.production ────────────────────────────────────────
echo "[6/8] Setting up environment..."
if [ ! -f "${APP_DIR}/.env.production" ]; then
  cp "${APP_DIR}/.env.production.example" "${APP_DIR}/.env.production"
  echo ""
  echo "  ╔══════════════════════════════════════════════════╗"
  echo "  ║  IMPORTANT: Edit .env.production before deploy!  ║"
  echo "  ║  nano ${APP_DIR}/.env.production                 ║"
  echo "  ╚══════════════════════════════════════════════════╝"
  echo ""
  echo "  Fill in: DB_PASSWORD, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,"
  echo "  FINNHUB_API_KEY, GEMINI_API_KEY, YOUTUBE_API_KEY"
  echo ""
  echo "  Then re-run this script or run manually:"
  echo "    cd ${APP_DIR}"
  echo "    sudo docker compose -f docker/docker-compose.prod.yml up -d --build"
  echo "    sudo docker compose -f docker/docker-compose.prod.yml exec app node src/db/seed.js"
  echo ""
  exit 0
else
  echo "  .env.production already exists"
  cp .env.production .env
fi

# ── 6. Create gateway .env ────────────────────────────────────────
echo "[6/8] Setting up cloudflare gateway environment..."
if [ ! -f "${APP_DIR}/gateway/.env" ]; then
  cp "${APP_DIR}/gateway/.env.example" "${APP_DIR}/gateway/.env"
  echo ""
  echo "  ╔══════════════════════════════════════════════════╗"
  echo "  ║  IMPORTANT: Edit .env before deploy!             ║"
  echo "  ║  nano ${APP_DIR}/gateway/.env                    ║"
  echo "  ╚══════════════════════════════════════════════════╝"
  echo ""
  echo "  Fill in: TUNNEL_TOKEN"
  echo ""
  echo "  Then re-run this script or run manually:"
  echo "    cd ${APP_DIR}"
  echo "    sudo docker compose -f gateway/docker-compose.yml up -d --build"
  echo ""
  exit 0
else
  echo "  .env already exists"
fi

# Run Gateway
echo "[6.5/8] Building and starting gateway..."

if [ -z "$(sudo docker network ls --filter name=^tunnel-gateway$ --format="{{.Name}}")" ]; then
  sudo docker network create tunnel-gateway
else
  echo "Network 'tunnel-gateway' already exists, skipping..."
fi

cd "${APP_DIR}/gateway"
sudo docker compose --env-file .env -f docker-compose.yml up -d --build

# ── 7. Build & Start ─────────────────────────────────────────────────
echo "[7/8] Building and starting containers..."
cd "${APP_DIR}"
sudo docker compose --env-file .env.production -f docker/docker-compose.prod.yml up -d --build

# Wait for PostgreSQL to be healthy
echo "  Waiting for PostgreSQL to be ready..."
for i in $(seq 1 30); do
  if docker exec gunvest-db pg_isready -U gunvest > /dev/null 2>&1; then
    echo "  PostgreSQL is ready"
    break
  fi
  sleep 2
done

# ── 8. Seed Database (first run only) ────────────────────────────────
echo "[8/8] Seeding database..."
TXNS=$(sudo docker compose -f docker/docker-compose.prod.yml exec -T app node -e "
  require('dotenv').config();
  const {query,closePool} = require('./src/db/database');
  query('SELECT count(*) as n FROM transactions').then(r => {
    console.log(r.rows[0].n);
    closePool();
  }).catch(() => { console.log('0'); closePool(); });
" 2>/dev/null || echo "0")

if [ "${TXNS}" = "0" ] || [ -z "${TXNS}" ]; then
  sudo docker compose -f docker/docker-compose.prod.yml exec -T app node src/db/seed.js
  echo "  Database seeded"
else
  echo "  Database already has ${TXNS} transactions — skipping seed"
fi

# ── Setup Daily Backup Cron ──────────────────────────────────────────
echo "Setting up daily backup cron..."
CRON_CMD="0 3 * * * ${APP_DIR}/docker/scripts/backup-db.sh >> /opt/gunvest/backups/cron.log 2>&1"

chmod +x ${APP_DIR}/docker/scripts/backup-db.sh 2>/dev/null || true
CRON_EXISTING=$(crontab -l 2>/dev/null || true)
(echo "$CRON_EXISTING" | grep -v "backup-db.sh" || true; echo "${CRON_CMD}") | crontab -

echo ""
echo "═══════════════════════════════════════════════"
echo " GunVest deployment complete!"
echo " App: http://$(curl -s ifconfig.me):80"
echo " Logs: sudo docker compose -f ${APP_DIR}/docker/docker-compose.prod.yml logs -f"
echo "═══════════════════════════════════════════════"