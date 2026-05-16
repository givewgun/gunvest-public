<!--
  PUBLIC SNAPSHOT -- this repo is a sanitized mirror of a private dev repo.
  All real portfolio numbers, transactions, and personal financial profile
  have been replaced with example data. For active development, see the
  private repo (not publicly linked).
-->

> **Note:** This is a public, sanitized snapshot of a personal project.
> All portfolio positions, transactions, and profile values shown here are
> example data. Real values live in `portfolio.local.js` / `seed.local.js`,
> which are gitignored.

# GunVest — Personal Portfolio Command Center

> Real-time investment dashboard, macro tracker, and behavioral coaching system.
> Built for Example User | Target: $10,000 → $1,000,000 USD

## Prerequisites

- Node.js 20+ and npm
- (Optional) Docker and Docker Compose for containerized deployment
- (Optional) Telegram account for mobile push notifications
- (Optional) Finnhub free API key for enhanced news and sentiment data
- (Optional) Google Gemini API key for AI sentiment + geopolitical impact analysis (free tier)
- (Optional) YouTube Data API v3 key for Inverse Cramer live pick extraction (free tier)

## Quick Start — Local Development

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

Open http://localhost:3001 — backend serves everything.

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
| `TELEGRAM_BOT_TOKEN` | No | — | Get from [@BotFather](https://t.me/botfather). Enables Telegram alerts. |
| `TELEGRAM_CHAT_ID` | No | — | Your Telegram chat ID. Enables proactive alerts (portfolio + geopolitical). |
| `FINNHUB_API_KEY` | No | — | Free at [finnhub.io](https://finnhub.io). Improves news + sentiment. |
| `GEMINI_API_KEY` | No | — | Free at [ai.google.dev](https://ai.google.dev). Powers AI sentiment + geopolitical impact scoring. |
| `YOUTUBE_API_KEY` | No | — | Free at [Google Cloud Console](https://console.cloud.google.com). Powers Inverse Cramer live fetch. |
| `GEO_ALERT_THRESHOLD` | No | `7` | Minimum impact score (1-10) to trigger a geopolitical Telegram alert. |
| `THB_USD_RATE` | No | `33.5` | Thai Baht to USD exchange rate |

All external APIs degrade gracefully to mock data when keys are missing. The system is fully functional out of the box with zero configuration.

## Project Structure

```
gunvest/
├── backend/                      # Node.js + Express + SQLite
│   ├── src/
│   │   ├── config/               # App config, portfolio rules, lessons
│   │   ├── db/                   # SQLite schema (WAL mode) + seed data
│   │   ├── services/
│   │   │   ├── market/           # Yahoo Finance v8 + CoinGecko prices
│   │   │   ├── portfolio/        # Transaction engine, FIFO cost basis
│   │   │   ├── news/             # Finnhub news + keyword sentiment
│   │   │   ├── sentiment/        # Composite: Finnhub + StockTwits + Reddit + Gemini AI
│   │   │   ├── earnings/         # 60-day earnings calendar
│   │   │   ├── macro/            # VIX, yields, risk assessment, Fed Watch
│   │   │   ├── geopolitical/     # RSS ingestion, GDELT, keyword + AI impact scoring
│   │   │   ├── cramer/           # Inverse Cramer: YouTube + Gemini AI pick extraction
│   │   │   └── notifications/    # Telegram bot + alerts (portfolio + geopolitical)
│   │   ├── routes/api.js         # REST endpoints + transaction/watchlist/cramer/geopolitical CRUD
│   │   ├── jobs/cronJobs.js      # Scheduled: 5m prices, 15m news, daily brief, geo polling, AI analysis
│   │   ├── utils/                # Logger (Winston), TTL cache
│   │   └── index.js              # Express + Socket.io + SPA fallback
│   └── package.json
├── frontend/                     # React 18 + Vite 5 + Tailwind CSS 3
│   ├── src/
│   │   ├── api/client.js         # Fetch wrapper (GET/POST/PUT/DELETE)
│   │   ├── hooks/                # useApi (polling), useSocket (real-time)
│   │   ├── components/
│   │   │   ├── common/           # KpiCard, Badge, Modal, Loader, SentimentBar
│   │   │   └── layout/           # Sidebar (NavLink), Layout (Outlet)
│   │   ├── pages/                # 12 pages (see Dashboard Pages below)
│   │   └── utils/formatters.js   # fmtUSD, fmtPct, fmtK, clr helpers
│   ├── vite.config.js            # @ alias, API proxy to backend
│   ├── tailwind.config.js        # Custom dark theme tokens
│   └── package.json
├── docker/
│   ├── Dockerfile                # Multi-stage: build frontend → serve with backend
│   └── docker-compose.yml        # Single-container deployment
├── docs/                         # Architecture docs, ADRs
│   ├── ARCHITECTURE.md
│   ├── ADR-001-database.md
│   ├── ADR-002-frontend-stack.md
│   ├── ADR-003-api-design.md
│   ├── ADR-004-sentiment-sources.md
│   ├── ADR-005-deployment.md
│   ├── ADR-006-geopolitical-war-room.md
│   ├── ADR-007-inverse-cramer.md
│   ├── API_REFERENCE.md
│   └── DEPLOYMENT.md
└── .github/workflows/ci.yml     # Separate backend/frontend/docker jobs
```

## Dashboard Pages

| Page | Route | Description |
|------|-------|-------------|
| Overview | `/` | KPIs, holdings table, allocation pie chart, $1M progress bar, portfolio history |
| Holdings | `/holdings` | Detailed position-level view with cost basis, unrealised P&L, weight |
| Transactions | `/portfolio` | Full CRUD ledger — add/edit/delete buys, sells, deposits, withdrawals |
| Macro | `/macro` | Risk environment assessment, VIX, yields, Fed Watch, commodity prices |
| War Room | `/war-room` | Geopolitical intelligence: threat level, US gov + Trump + world events, AI impact scores |
| News | `/news` | Tabbed feed — market news, macro news, per-ticker news with sentiment |
| Sentiment | `/sentiment` | Composite score by ticker, Crypto Fear & Greed gauge, social buzz |
| Watchlist | `/watchlist` | Tracked tickers with live prices, conviction ratings, thesis — CRUD |
| Earnings | `/earnings` | 60-day calendar with urgency indicators and portfolio flags |
| Lessons | `/lessons` | Behavioral lessons, portfolio rules, investor identity affirmations |
| Checklist | `/checklist` | 9-question pre-trade gate — must pass all before executing any trade |
| Inverse Cramer | `/inverse-cramer` | Jim Cramer Lightning Round picks with inverse signals as contrarian indicators |

## Telegram Bot Commands

Set `TELEGRAM_BOT_TOKEN` in `.env` and start the backend. Message your bot:

| Command | Description |
|---------|-------------|
| `/portfolio` | Full portfolio snapshot with current prices |
| `/pnl` | Today's profit/loss summary |
| `/alerts` | Active flags — trim triggers, daily drops, overweight positions |
| `/news` | Latest 5 market news headlines |
| `/macro` | Macro environment — VIX level, risk assessment |
| `/btc` | Bitcoin price + Crypto Fear & Greed index |
| `/checklist` | Pre-trade behavioral questions |
| `/lesson` | Random lesson from the lessons database |
| `/events` | Latest high-impact geopolitical events + current threat level |

## Documentation

See the `docs/` folder for detailed technical documentation:

- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture, component diagram, data flow
- **[API_REFERENCE.md](docs/API_REFERENCE.md)** — Complete REST API endpoint documentation
- **[DEPLOYMENT.md](docs/DEPLOYMENT.md)** — Docker, CI/CD, production deployment guide
- **ADR-001** — SQLite database choice
- **ADR-002** — Frontend stack (React + Vite + Tailwind)
- **ADR-003** — REST API design
- **ADR-004** — Composite sentiment from three free sources
- **ADR-005** — Multi-stage Docker deployment
- **ADR-006** — Geopolitical War Room: RSS + GDELT + AI impact scoring
- **ADR-007** — Inverse Cramer: YouTube + Gemini AI pick extraction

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
