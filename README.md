<!--
  PUBLIC SNAPSHOT â€” this repo is a sanitized mirror of a private dev repo.
  All real portfolio numbers, transactions, and personal financial profile
  have been replaced with example data. For active development, see the
  private repo (not publicly linked).
-->

> **Note:** This is a public, sanitized snapshot of a personal project.
> All portfolio positions, transactions, and profile values shown here are
> example data. Real values live in `portfolio.local.js` / `seed.local.js`,
> which are gitignored.

# GunVest â€” Personal Portfolio Command Center

> Real-time investment dashboard, macro tracker, and behavioral coaching system.
> Built for Example User | Target: $10,000 â†’ $1,000,000 USD

## Prerequisites

- Node.js 20+ and npm
- (Optional) Docker and Docker Compose for containerized deployment
- (Optional) Telegram account for mobile push notifications
- (Optional) Finnhub free API key for enhanced news and sentiment data
- (Optional) Google Gemini API key for AI sentiment + geopolitical impact analysis (free tier)
- (Optional) YouTube Data API v3 key for Inverse Cramer live pick extraction (free tier)

## Quick Start â€” Local Development

**1. Backend**

```bash
cd backend
cp .env.example .env          # configure your API keys (see below)
npm install
npm run db:seed               # seeds portfolio with full transaction history
npm start                     # Express + Socket.io on http://localhost:3001
```

**2. Frontend**

```bash
cd frontend
npm install
npm run dev                   # Vite dev server on http://localhost:5173
                              # auto-proxies /api and /socket.io to :3001
```

Open http://localhost:5173 in your browser. The dashboard is live.

**3. Production Build (single server)**

```bash
cd frontend && npm run build  # outputs to frontend/dist/
cd ../backend && npm start    # serves API + frontend/dist on :3001
```

Open http://localhost:3001 â€” backend serves everything.

## Docker Deployment

```bash
cp backend/.env.example backend/.env   # fill in your keys
cd docker
docker-compose up -d                   # single container on :3001
docker-compose logs -f                 # watch logs
```

The Dockerfile uses a multi-stage build: builds the frontend in stage 1 then copies the dist into the backend image. One container serves both API and UI.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3001` | Server port |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `TELEGRAM_BOT_TOKEN` | No | â€” | Get from [@BotFather](https://t.me/botfather). Enables Telegram alerts. |
| `TELEGRAM_CHAT_ID` | No | â€” | Your Telegram chat ID. Enables proactive alerts (portfolio + geopolitical). |
| `FINNHUB_API_KEY` | No | â€” | Free at [finnhub.io](https://finnhub.io). Improves news + sentiment. |
| `GEMINI_API_KEY` | No | â€” | Free at [ai.google.dev](https://ai.google.dev). Powers AI sentiment + geopolitical impact scoring. |
| `YOUTUBE_API_KEY` | No | â€” | Free at [Google Cloud Console](https://console.cloud.google.com). Powers Inverse Cramer live fetch. |
| `GEO_ALERT_THRESHOLD` | No | `7` | Minimum impact score (1-10) to trigger a geopolitical Telegram alert. |
| `THB_USD_RATE` | No | `33.5` | Thai Baht to USD exchange rate |

All external APIs degrade gracefully to mock data when keys are missing. The system is fully functional out of the box with zero configuration.

## Project Structure

```
gunvest/
â”œâ”€â”€ backend/                      # Node.js + Express + SQLite
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ config/               # App config, portfolio rules, lessons
â”‚   â”‚   â”œâ”€â”€ db/                   # SQLite schema (WAL mode) + seed data
â”‚   â”‚   â”œâ”€â”€ services/
â”‚   â”‚   â”‚   â”œâ”€â”€ market/           # Yahoo Finance v8 + CoinGecko prices
â”‚   â”‚   â”‚   â”œâ”€â”€ portfolio/        # Transaction engine, FIFO cost basis
â”‚   â”‚   â”‚   â”œâ”€â”€ news/             # Finnhub news + keyword sentiment
â”‚   â”‚   â”‚   â”œâ”€â”€ sentiment/        # Composite: Finnhub + StockTwits + Reddit + Gemini AI
â”‚   â”‚   â”‚   â”œâ”€â”€ earnings/         # 60-day earnings calendar
â”‚   â”‚   â”‚   â”œâ”€â”€ macro/            # VIX, yields, risk assessment, Fed Watch
â”‚   â”‚   â”‚   â”œâ”€â”€ geopolitical/     # RSS ingestion, GDELT, keyword + AI impact scoring
â”‚   â”‚   â”‚   â”œâ”€â”€ cramer/           # Inverse Cramer: YouTube + Gemini AI pick extraction
â”‚   â”‚   â”‚   â””â”€â”€ notifications/    # Telegram bot + alerts (portfolio + geopolitical)
â”‚   â”‚   â”œâ”€â”€ routes/api.js         # REST endpoints + transaction/watchlist/cramer/geopolitical CRUD
â”‚   â”‚   â”œâ”€â”€ jobs/cronJobs.js      # Scheduled: 5m prices, 15m news, daily brief, geo polling, AI analysis
â”‚   â”‚   â”œâ”€â”€ utils/                # Logger (Winston), TTL cache
â”‚   â”‚   â””â”€â”€ index.js              # Express + Socket.io + SPA fallback
â”‚   â””â”€â”€ package.json
â”œâ”€â”€ frontend/                     # React 18 + Vite 5 + Tailwind CSS 3
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ api/client.js         # Fetch wrapper (GET/POST/PUT/DELETE)
â”‚   â”‚   â”œâ”€â”€ hooks/                # useApi (polling), useSocket (real-time)
â”‚   â”‚   â”œâ”€â”€ components/
â”‚   â”‚   â”‚   â”œâ”€â”€ common/           # KpiCard, Badge, Modal, Loader, SentimentBar
â”‚   â”‚   â”‚   â””â”€â”€ layout/           # Sidebar (NavLink), Layout (Outlet)
â”‚   â”‚   â”œâ”€â”€ pages/                # 12 pages (see Dashboard Pages below)
â”‚   â”‚   â””â”€â”€ utils/formatters.js   # fmtUSD, fmtPct, fmtK, clr helpers
â”‚   â”œâ”€â”€ vite.config.js            # @ alias, API proxy to backend
â”‚   â”œâ”€â”€ tailwind.config.js        # Custom dark theme tokens
â”‚   â””â”€â”€ package.json
â”œâ”€â”€ docker/
â”‚   â”œâ”€â”€ Dockerfile                # Multi-stage: build frontend â†’ serve with backend
â”‚   â””â”€â”€ docker-compose.yml        # Single-container deployment
â”œâ”€â”€ docs/                         # Architecture docs, ADRs
â”‚   â”œâ”€â”€ ARCHITECTURE.md
â”‚   â”œâ”€â”€ ADR-001-database.md
â”‚   â”œâ”€â”€ ADR-002-frontend-stack.md
â”‚   â”œâ”€â”€ ADR-003-api-design.md
â”‚   â”œâ”€â”€ ADR-004-sentiment-sources.md
â”‚   â”œâ”€â”€ ADR-005-deployment.md
â”‚   â”œâ”€â”€ ADR-006-geopolitical-war-room.md
â”‚   â”œâ”€â”€ ADR-007-inverse-cramer.md
â”‚   â”œâ”€â”€ API_REFERENCE.md
â”‚   â””â”€â”€ DEPLOYMENT.md
â””â”€â”€ .github/workflows/ci.yml     # Separate backend/frontend/docker jobs
```

## Dashboard Pages

| Page | Route | Description |
|------|-------|-------------|
| Overview | `/` | KPIs, holdings table, allocation pie chart, $1M progress bar, portfolio history |
| Holdings | `/holdings` | Detailed position-level view with cost basis, unrealised P&L, weight |
| Transactions | `/portfolio` | Full CRUD ledger â€” add/edit/delete buys, sells, deposits, withdrawals |
| Macro | `/macro` | Risk environment assessment, VIX, yields, Fed Watch, commodity prices |
| War Room | `/war-room` | Geopolitical intelligence: threat level, US gov + Trump + world events, AI impact scores |
| News | `/news` | Tabbed feed â€” market news, macro news, per-ticker news with sentiment |
| Sentiment | `/sentiment` | Composite score by ticker, Crypto Fear & Greed gauge, social buzz |
| Watchlist | `/watchlist` | Tracked tickers with live prices, conviction ratings, thesis â€” CRUD |
| Earnings | `/earnings` | 60-day calendar with urgency indicators and portfolio flags |
| Lessons | `/lessons` | Behavioral lessons, portfolio rules, investor identity affirmations |
| Checklist | `/checklist` | 9-question pre-trade gate â€” must pass all before executing any trade |
| Inverse Cramer | `/inverse-cramer` | Jim Cramer Lightning Round picks with inverse signals as contrarian indicators |

## Telegram Bot Commands

Set `TELEGRAM_BOT_TOKEN` in `.env` and start the backend. Message your bot:

| Command | Description |
|---------|-------------|
| `/portfolio` | Full portfolio snapshot with current prices |
| `/pnl` | Today's profit/loss summary |
| `/alerts` | Active flags â€” trim triggers, daily drops, overweight positions |
| `/news` | Latest 5 market news headlines |
| `/macro` | Macro environment â€” VIX level, risk assessment |
| `/btc` | Bitcoin price + Crypto Fear & Greed index |
| `/checklist` | Pre-trade behavioral questions |
| `/lesson` | Random lesson from the lessons database |
| `/events` | Latest high-impact geopolitical events + current threat level |

## Documentation

See the `docs/` folder for detailed technical documentation:

- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** â€” System architecture, component diagram, data flow
- **[API_REFERENCE.md](docs/API_REFERENCE.md)** â€” Complete REST API endpoint documentation
- **[DEPLOYMENT.md](docs/DEPLOYMENT.md)** â€” Docker, CI/CD, production deployment guide
- **ADR-001** â€” SQLite database choice
- **ADR-002** â€” Frontend stack (React + Vite + Tailwind)
- **ADR-003** â€” REST API design
- **ADR-004** â€” Composite sentiment from three free sources
- **ADR-005** â€” Multi-stage Docker deployment
- **ADR-006** â€” Geopolitical War Room: RSS + GDELT + AI impact scoring
- **ADR-007** â€” Inverse Cramer: YouTube + Gemini AI pick extraction

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Backend runtime | Node.js 20 + Express | Fast I/O, single-language stack |
| Database | SQLite (better-sqlite3, WAL) | Zero-config, embedded, portable |
| Frontend | React 18 + Vite 5 | Fast HMR, tree-shaking, modern DX |
| Styling | Tailwind CSS 3 | Utility-first, consistent dark theme |
| Charts | Recharts | Declarative, React-native charting |
| Real-time | Socket.io | WebSocket with polling fallback |
| Notifications | Telegram Bot API | Free, instant mobile push |
| CI/CD | GitHub Actions | Native, zero-cost for public repos |
| Containerization | Docker (multi-stage) | Reproducible builds, single-image deploy |

## License

Private project. Not licensed for redistribution.
