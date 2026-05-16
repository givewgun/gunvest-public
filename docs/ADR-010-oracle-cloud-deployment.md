# ADR-010: Oracle Cloud Always Free Deployment

**Status:** Accepted
**Supersedes:** ADR-005 (partially); Updated to include Ubuntu + Cloudflare Tunnel

## Context

GunVest runs 11 cron jobs (some every 5 minutes) for market monitoring, sentiment analysis, and geopolitical alerts. The system needs to run 24/7 to deliver timely Telegram notifications. Free hosting platforms (Render, Railway, Vercel) either spin down after inactivity or don't support persistent background processes.

Requirements:
- **Always-on** — no cold starts, no spindown, cron jobs run continuously
- **Free tier** — $0/month, no credit-based billing that expires
- **Single-user** — no need for horizontal scaling or load balancing
- **PostgreSQL** — already migrated from SQLite (ADR-008)
- **CI/CD** — automated deploys from GitHub

Alternatives considered:

1. **Render Free Tier** — Spins down after 15 min of inactivity. Workaround (GitHub Actions keep-alive ping every 14 min) is fragile and wastes CI minutes. Cron jobs miss windows during cold starts.
2. **Fly.io Free Tier** — Can be configured to always run, but free tier machines are limited and Fly has changed pricing multiple times.
3. **Oracle Cloud Always Free** — True always-on VM, 4 OCPU + 24GB RAM available.
4. **Cloudflare Tunnel** — Provides SSL and secure exposure without opening firewall ports.

## Decision

Deploy to an **Oracle Cloud A1 (Ampere ARM64) VM** running **Ubuntu** on the Always Free tier, utilizing **Cloudflare Tunnels** for secure access.

### Infrastructure

- **VM:** 1 OCPU, 6GB RAM (conservative allocation, leaves 3 OCPU + 18GB for future use)
- **OS:** Ubuntu 22.04/24.04 LTS (ARM64)
- **Container runtime:** Docker + Docker Compose (plugin)
- **Connectivity:** Cloudflare Tunnel (`cloudflared`) via a dedicated gateway container.

### Deployment Model

```
GitHub push to main
  → GitHub Actions CI (test + build verification)
    → SSH to Oracle VM via appleboy/ssh-action
      → git pull origin main
      → docker compose build + up -d
```

No container registry is used. The Docker image is built directly on the VM from the pulled source code. This avoids registry authentication complexity and cross-architecture build issues (the ARM64 VM builds native ARM64 images).

### Networking

- **Zero Inbound Ports**: No ports (80/443) are opened on the Oracle VCN or OS firewall. Only Port 22 (SSH) is permitted for management.
- **Shared Network**: A Docker network `tunnel-gateway` connects the application to the Cloudflare connector.
- **SSL**: Automatically managed by Cloudflare at the edge.

### Data Persistence

- PostgreSQL data: Docker named volume `pgdata`
- Application logs: Docker named volume `app_logs`
- Backups: Daily pg_dump via host cron to `/opt/gunvest/backups/`, 7-day retention

## Consequences

**Advantages:**
- True 24/7 uptime — all 11 cron jobs run without interruption
- Massive free resources (1 OCPU + 6GB RAM is far more than needed)
- Full VM control — can add services, monitoring, or HTTPS proxy as needed
- No vendor lock-in on the application layer — standard Docker deployment
- Automated deploys via SSH keep the CI/CD simple
- **Enhanced Security**: Server is invisible to the public internet; no risk of port scanning or direct IP attacks.

**Trade-offs:**
- Higher initial setup complexity than managed platforms (Render, Vercel)
- Must manage OS updates, Docker upgrades, and security patches manually
- Oracle Cloud account requires credit card for verification (not charged)
- ARM64 architecture requires all Docker images to have ARM builds (Node.js, PostgreSQL do; some niche images may not)

**Mitigation:**
- Setup script (`scripts/oracle-vm-setup.sh`) automates initial provisioning
- `restart: unless-stopped` in Docker Compose handles container crashes and VM reboots
- Daily automated backups with 7-day retention

## Notes

The Always Free tier is genuinely permanent (not a trial). Oracle's free tier includes up to 4 A1 OCPUs and 24GB RAM total. Our 1 OCPU + 6GB allocation is well within limits and leaves room for additional services if needed.
