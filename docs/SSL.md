# The Multi-App Cloudflare Tunnel (Zero Trust) Guide

This architecture uses a single, global `cloudflared` tunnel container on your Oracle VM. It creates a secure, outbound-only connection to Cloudflare. You manage all subdomains (`gunvest.givewgun.com`, `osint.givewgun.com`) directly from the Cloudflare Dashboard, routing them to your internal Docker containers without ever opening a firewall port.

---

## Phase 1: Create the Tunnel in Cloudflare

Instead of configuring DNS records and SSL manually, you will create a Tunnel that does it for you.

1. Log into Cloudflare and select your domain (`givewgun.com`).
2. On the left sidebar, navigate to **Zero Trust** (this will open a new dashboard).
3. In the Zero Trust dashboard, go to **Networks** -> **Tunnels**.
4. Click **Create a tunnel**.
   * Choose **Cloudflared**.
   * Name it something like `oracle-vm-gateway`.
   * Click **Save tunnel**.
5. You will see a page that says "Install and run a connector". Choose the **Docker** environment.
6. Cloudflare will give you a command containing a long string of characters: your **Tunnel Token**. Copy *only* the token string. You will need it in Phase 3.

---

## Phase 2: Server Preparation (Oracle VM)

SSH into your Oracle VM. Because we are using Tunnels, **do not open ports 80 or 443**. Keep your server completely locked down.

All we need to do is create the master Docker network that the Tunnel and all your apps will share.

```bash
docker network create tunnel-gateway
```

---

## Phase 3: Deploy the Global Tunnel

We will create a dedicated directory on the VM to run the Tunnel. This tunnel will stay running permanently, acting as the bridge for all current and future apps.

**1. Set up the directory:**
```bash
sudo mkdir -p /opt/cloudflare-tunnel
cd /opt/cloudflare-tunnel
```

**2. Create a `.env` file for your token:**
```bash
sudo nano .env
```
Paste your token inside:
```env
TUNNEL_TOKEN=ey...your_massive_token_string_here...
```

**3. Create the Tunnel Compose file:**
```bash
sudo nano docker-compose.yml
```
Paste this configuration:
```yaml
services:
  cloudflared:
    image: cloudflare/cloudflared:latest
    container_name: global-tunnel
    restart: unless-stopped
    command: tunnel run
    env_file:
      - .env
    networks:
      - tunnel-gateway

networks:
  tunnel-gateway:
    external: true
```

**4. Start the Tunnel:**
```bash
docker compose up -d
```
*If you look back at your Cloudflare Zero Trust dashboard, your Tunnel status should now say **Healthy**.*

---

## Phase 4: Connecting Applications (GunVest & Future Apps)

For an application to receive traffic from the Tunnel, it just needs to join the `tunnel-gateway` network. 

### 1. Update your Application's Compose File
Edit `/opt/gunvest/app/docker/docker-compose.prod.yml`. Note that we are **not** mapping any ports to the host machine. 

```yaml
services:
  db:
    image: postgres:16-alpine
    container_name: gunvest-db
    restart: unless-stopped
    env_file:
      - ../.env.production
    environment:
      POSTGRES_USER: ${DB_USER:-gunvest}
      # POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME:-gunvest}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-gunvest}"]
      interval: 10s
      timeout: 5s
      retries: 5

  app:
    build:
      context: ..
      dockerfile: docker/Dockerfile
    container_name: gunvest-app
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    # We DO NOT expose ports to the host. We just let the container expose its internal port.
    expose:
      - "3001"
    networks:
      - default
      - tunnel-gateway
    env_file:
      - ../.env.production
    environment:
      - NODE_ENV=production
    volumes:
      - app_logs:/app/logs
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3001/api/health/status"]
      interval: 30s
      timeout: 10s
      retries: 3

volumes:
  pgdata:
  app_logs:

networks:
  default:
  tunnel-gateway:
    external: true
```

### 2. Route the Traffic in Cloudflare (The Magic)
Now that your app is running on the shared network, tell Cloudflare how to reach it.

1. Go back to the **Cloudflare Zero Trust Dashboard** -> **Networks** -> **Tunnels**.
2. Click your `oracle-vm-gateway` tunnel and click **Configure**.
3. Go to the **Public Hostname** tab and click **Add a public hostname**.
4. Set it up like this:
   * **Subdomain:** `gunvest`
   * **Domain:** `givewgun.com`
   * **Service Type:** `HTTP`
   * **URL:** `gunvest-app:3001` *(This is your Docker container name and internal port)*
5. Click **Save hostname**.

*Done. Cloudflare instantly generates the SSL certificate, creates the CNAME DNS record, and routes `https://gunvest.givewgun.com` directly to your container.*

*(To add a second app later, just spin it up on the `tunnel-gateway` network and add another Public Hostname in this dashboard pointing to `app2-container:8080`).*

---

## Phase 5: CI/CD Automation

Because the Tunnel config lives safely on the VM and routing is handled via Cloudflare's dashboard, your GitHub Actions pipeline becomes incredibly clean. It only needs to deploy the application code.

### 1. The GitHub Actions Pipeline (`.github/workflows/ci.yml`)
Update your `deploy` job. It now uses the explicit `--env-file` flag to fix the database password issue.

```yaml
  deploy:
    runs-on: ubuntu-latest
    needs: [docker]
    if: github.ref == 'refs/heads/main'
    steps:
      - name: Deploy to Oracle Cloud VM
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.ORACLE_VM_HOST }}
          username: opc
          key: ${{ secrets.ORACLE_VM_SSH_KEY }}
          port: 22
          script: |
            cd /opt/gunvest/app
            git pull origin main
            
            echo "Deploying GunVest App..."
            # Note the explicit env-file flag to ensure DB_PASSWORD is read correctly
            docker compose --env-file .env.production -f docker/docker-compose.prod.yml up -d --build
            
            docker system prune -f
            echo "Deploy complete at $(date)"
```