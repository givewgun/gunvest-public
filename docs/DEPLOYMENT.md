# GunVest Deployment Guide

This guide covers deploying GunVest to **Oracle Cloud Always Free** (ARM64 VM) with Docker Compose, PostgreSQL, and automated CI/CD via GitHub Actions.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Prerequisites](#prerequisites)
3. [Oracle Cloud VM Setup (Manual)](#oracle-cloud-vm-setup-manual)
4. [Application Deployment](#application-deployment)
5. [GitHub Actions CI/CD](#github-actions-cicd)
6. [Environment Variables Reference](#environment-variables-reference)
7. [Telegram Bot Setup](#telegram-bot-setup)
8. [API Keys Setup](#api-keys-setup)
9. [Backup & Restore](#backup--restore)
10. [Monitoring](#monitoring)
11. [Updating & Rollback](#updating--rollback)
12. [Troubleshooting](#troubleshooting)

---

## Architecture Overview

```
GitHub (push to main)
  → GitHub Actions (test → build → deploy via SSH)
    → Oracle Cloud A1 VM

Oracle Cloud A1 VM (1 OCPU, 6GB RAM, ARM64, Always Free)
┌───────────────────────────────────────────┐
│  Docker Compose                           │
│  ┌──────────────────┐  ┌───────────────┐ │
│  │  gunvest-app     │  │  gunvest-db   │ │
│  │  Express + React │──│  PostgreSQL   │ │
│  │  Port 80 → 3001  │  │  Port 5432    │ │
│  │  (public)        │  │  (internal)   │ │
│  └──────────────────┘  └───────────────┘ │
│  Volumes: app_logs      Volumes: pgdata  │
└───────────────────────────────────────────┘
```

**Key design decisions:**
- Single Docker Compose with 2 services (app + PostgreSQL)
- PostgreSQL has no exposed ports — only reachable within Docker network
- App maps host port 80 → container port 3001
- ARM64 compatible (all images have official ARM builds)
- `restart: unless-stopped` ensures services survive VM reboot
- See [ADR-010](ADR-010-oracle-cloud-deployment.md) for rationale

---

## Prerequisites

- Oracle Cloud account (free tier)
- GitHub repository with the GunVest codebase
- SSH key pair (for VM access)
- API keys: Finnhub, Telegram Bot, Gemini (all free tier)

---

## Oracle Cloud VM Setup (Manual)

### Step 1: Create an Oracle Cloud Account

1. Go to [cloud.oracle.com](https://cloud.oracle.com) and sign up
2. Complete identity verification (credit card required but not charged for Always Free)
3. Select a home region (choose one close to you for lower latency)

### Step 2: Create an A1 Flex VM Instance

1. Navigate to **Compute → Instances → Create Instance**
2. Configure:
   - **Name:** `gunvest`
   - **Image:** Canonical Ubuntu 22.04 or 24.04 (ARM64 compatible)
   - **Shape:** VM.Standard.A1.Flex
     - **OCPUs:** 1 (up to 4 are free, start small)
     - **Memory:** 6 GB (up to 24 GB free)
   - **Networking:** Create new VCN or use default
   - **SSH Key:** Upload your public key (`~/.ssh/id_rsa.pub` or `~/.ssh/id_ed25519.pub`)
3. Click **Create** and wait for the instance to be **Running**
4. Note the **Public IP Address** from the instance details page

### Step 3: Configure Firewall (VCN Security List)

Because we use **Cloudflare Tunnels**, you do **not** need to open ports 80 or 443.

1. Navigate to **Networking → Virtual Cloud Networks → your VCN → Security Lists**
2. Edit the **Default Security List**
3. Ensure only Port 22 (SSH) is open.

### Step 4: SSH into the VM

```bash
ssh -i ~/.ssh/your_private_key ubuntu@<PUBLIC_IP>
```

The default user on Oracle Linux is `opc` with sudo privileges.

### Step 5: Run the Setup Script

The automated setup script handles everything: Docker installation, firewall config, repo cloning, and first deploy.

```bash
# Download and run the setup script
curl -fsSL https://raw.githubusercontent.com/YOUR_USER/gunvest/main/scripts/oracle-vm-setup.sh -o setup.sh
bash setup.sh https://github.com/YOUR_USER/gunvest.git
```

**What the script does:**
1. Updates system packages (dnf)
2. Installs Docker + Docker Compose plugin
3. Configures OS firewall (ports 80, 443)
4. Clones the repository to `/opt/gunvest/app`
5. Creates `.env.production` from template (first run exits here for you to fill in secrets)
6. Builds and starts Docker containers
7. Seeds the database (if empty)
8. Configures daily backup cron job

### Step 6: Configure Environment Variables

On first run, the script creates `.env.production` and asks you to fill it in:

```bash
nano /opt/gunvest/app/.env.production
```

Fill in at minimum:
- `DB_PASSWORD` — strong random password (e.g., `openssl rand -base64 32`)
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`
- `FINNHUB_API_KEY`
- `GEMINI_API_KEY`

Then re-run the script or deploy manually:

```bash
cd /opt/gunvest/app
docker compose -f docker/docker-compose.prod.yml up -d --build
```

### Step 7: Verify Deployment

```bash
# Check containers are running
docker compose -f docker/docker-compose.prod.yml ps

# Check app health
curl http://localhost/api/health/status

# Check from your browser
# http://<PUBLIC_IP>
```

---

## Application Deployment

### Docker Compose (Production)

The production setup uses `docker/docker-compose.prod.yml` with two services:

**`db` (PostgreSQL 16):**
- Image: `postgres:16-alpine` (official ARM64 support)
- Data persisted in `pgdata` Docker volume
- No ports exposed externally — only reachable by the app container
- Healthcheck: `pg_isready` every 10 seconds

**`app` (GunVest):**
- Built from `docker/Dockerfile` (multi-stage: frontend build → backend + static files)
- Depends on `db` being healthy before starting
- Port mapping: `80:3001`
- Env file: `.env.production` + Docker Compose environment overrides for DB connection
- Logs persisted in `app_logs` volume

### Manual Deploy Commands

```bash
cd /opt/gunvest/app

# Pull latest code
git pull origin main

# Rebuild and restart
docker compose -f docker/docker-compose.prod.yml up -d --build

# View logs
docker compose -f docker/docker-compose.prod.yml logs -f app

# Seed database (first time only)
docker compose -f docker/docker-compose.prod.yml exec app node src/db/seed.js
```

### Local Development Setup

For local development (not on the VM):

```bash
# Backend (terminal 1)
cd backend
cp .env.example .env  # or create from .env.production.example
npm install
npm run dev           # Starts on :3001

# Frontend (terminal 2)
cd frontend
npm install
npm run dev           # Starts on :5173, proxies API to :3001
```

---

## GitHub Actions CI/CD

### How It Works

The CI/CD pipeline (`.github/workflows/ci.yml`) runs on every push to `main`:

1. **`backend` job** — Spins up PostgreSQL service container, installs deps, initializes schema, smoke tests `/api/health/status`
2. **`frontend` job** — Installs deps, runs Vite build
3. **`docker` job** — Builds Docker image to verify Dockerfile is valid
4. **`deploy` job** — SSHs to Oracle VM, pulls latest code, rebuilds containers

### Required GitHub Secrets

Add these in **Settings → Secrets and variables → Actions**:

| Secret | Value | Description |
|--------|-------|-------------|
| `ORACLE_VM_HOST` | `<PUBLIC_IP>` | Oracle VM public IP address |
| `ORACLE_VM_SSH_KEY` | `<PRIVATE_KEY>` | SSH private key content (the full key, not the path) |

### Deploy Key (for git pull on VM)

The VM needs read access to your GitHub repository:

1. Generate a deploy key on the VM:
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/deploy_key -C "gunvest-deploy"
   cat ~/.ssh/deploy_key.pub
   ```
2. Add the public key to GitHub: **Repo Settings → Deploy Keys → Add**
3. Configure git to use it:
   ```bash
   echo 'Host github.com
     IdentityFile ~/.ssh/deploy_key' >> ~/.ssh/config
   ```

---

## Environment Variables Reference

See `.env.production.example` for the full template. Key groups:

| Variable | Required | Description |
|----------|----------|-------------|
| `DB_PASSWORD` | Yes | PostgreSQL password (must match docker-compose) |
| `TELEGRAM_BOT_TOKEN` | Yes | Telegram bot token from @BotFather |
| `TELEGRAM_CHAT_ID` | Yes | Your Telegram chat ID |
| `FINNHUB_API_KEY` | Yes | finnhub.io free API key |
| `GEMINI_API_KEY` | Recommended | Google AI Studio key (enables AI sentiment + geopolitical analysis) |
| `YOUTUBE_API_KEY` | Optional | Google Cloud YouTube key (enables Inverse Cramer) |
| `NEWSAPI_KEY` | Optional | newsapi.org key (additional news source) |
| `THB_USD_RATE` | Optional | Thai Baht to USD rate (default: 33.5) |

---

## Telegram Bot Setup

1. Open Telegram, search for `@BotFather`, send `/newbot`
2. Follow prompts to name your bot
3. Copy the token (format: `123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11`)
4. Send a message to your bot, then get your chat ID:
   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/getUpdates" | python3 -m json.tool
   ```
5. Find `chat.id` in the response
6. Set both in `.env.production`:
   ```
   TELEGRAM_BOT_TOKEN=123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11
   TELEGRAM_CHAT_ID=987654321
   ```

---

## API Keys Setup

### Finnhub (Required)
1. Sign up at [finnhub.io](https://finnhub.io) → Get free API key
2. Free tier: 60 calls/minute (sufficient for GunVest polling intervals)

### Google Gemini AI (Recommended)
1. Go to [ai.google.dev](https://ai.google.dev) → Get API key
2. Free tier: 15 RPM, 1M tokens/day
3. Powers: AI sentiment analysis, geopolitical impact scoring, Cramer pick extraction

### YouTube Data API (Optional)
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create project → Enable YouTube Data API v3 → Create API key
3. Free tier: 10,000 units/day (sufficient for hourly Cramer checks)

---

## Backup & Restore

### Automated Daily Backups

A cron job runs daily at 3 AM UTC, configured by the setup script:

```bash
# View current cron
crontab -l

# Manual backup
/opt/gunvest/app/docker/scripts/backup-db.sh
```

Backups are stored in `/opt/gunvest/backups/` as gzipped SQL dumps. Last 7 days are retained.

### Manual Backup

```bash
docker exec gunvest-db pg_dump -U gunvest gunvest > backup.sql
```

### Restore from Backup

```bash
# Stop the app (keep DB running)
docker compose -f docker/docker-compose.prod.yml stop app

# Restore
gunzip -c /opt/gunvest/backups/gunvest_20260329.sql.gz | \
  docker exec -i gunvest-db psql -U gunvest gunvest

# Restart
docker compose -f docker/docker-compose.prod.yml start app
```

---

## Monitoring

### Health Check

```bash
# From the VM
curl http://localhost/api/health/status

# From anywhere
curl http://<PUBLIC_IP>/api/health/status
```

### Container Status

```bash
docker compose -f docker/docker-compose.prod.yml ps
docker stats gunvest-app gunvest-db
```

### Application Logs

```bash
# Real-time logs
docker compose -f docker/docker-compose.prod.yml logs -f app

# Last 100 lines
docker compose -f docker/docker-compose.prod.yml logs --tail 100 app

# Persistent error log (inside container volume)
docker exec gunvest-app cat logs/error.log
```

### External Monitoring (Optional)

Set up [UptimeRobot](https://uptimerobot.com) (free, 50 monitors):
- URL: `http://<PUBLIC_IP>/api/health/status`
- Interval: 5 minutes
- Alert: Email or Telegram webhook

---

## Updating & Rollback

### Automated Update (via CI/CD)

Push to `main` → GitHub Actions automatically deploys to the VM.

### Manual Update

```bash
cd /opt/gunvest/app
git pull origin main
docker compose -f docker/docker-compose.prod.yml up -d --build
```

### Rollback

```bash
cd /opt/gunvest/app

# Check recent commits
git log --oneline -10

# Rollback to a specific commit
git checkout <commit-hash>
docker compose -f docker/docker-compose.prod.yml up -d --build

# Return to latest
git checkout main
```

**Database rollback:** Restore from the most recent backup (see Backup & Restore section).

---

## Troubleshooting

### Container won't start

```bash
# Check logs for errors
docker compose -f docker/docker-compose.prod.yml logs app
docker compose -f docker/docker-compose.prod.yml logs db

# Check if PostgreSQL is healthy
docker exec gunvest-db pg_isready -U gunvest
```

### Can't access from browser

Two firewalls must be open:
1. **Oracle Cloud VCN Security List** — check ingress rule for port 80
2. **OS firewall** — check: `sudo firewall-cmd --list-ports`

```bash
# Open port if missing
sudo firewall-cmd --permanent --add-port=80/tcp
sudo firewall-cmd --reload
```

### Database connection errors

```bash
# Verify DB is running
docker compose -f docker/docker-compose.prod.yml ps db

# Check env vars match
docker compose -f docker/docker-compose.prod.yml exec app env | grep DB_

# Test connection
docker exec gunvest-db psql -U gunvest -c "SELECT 1"
```

### Out of disk space

```bash
# Check disk usage
df -h

# Clean Docker resources
docker system prune -af --volumes
# Warning: --volumes removes unused volumes (backup pgdata first!)
```

### High memory usage

```bash
docker stats
# If needed, restart the app (PostgreSQL keeps running)
docker compose -f docker/docker-compose.prod.yml restart app
```
