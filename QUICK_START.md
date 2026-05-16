# GunVest — Quick Start

Get the full system running locally in under 5 minutes.

## Prerequisites

- Node.js 20+ (`node --version`)
- npm 10+ (`npm --version`)
- Git

## 1. Clone and Configure

```bash
git clone https://github.com/givewgun/gunvest.git
cd gunvest

# Set up environment
cp backend/.env.example backend/.env
```

Edit `backend/.env` to add optional API keys:

```
TELEGRAM_BOT_TOKEN=       # from @BotFather — enables mobile alerts
FINNHUB_API_KEY=          # from finnhub.io (free) — better news + sentiment
THB_USD_RATE=33.5         # Thai Baht to USD rate
```

All APIs degrade gracefully to mock data. The system works with zero keys configured.

## 2. Start Backend

```bash
cd backend
npm install
npm run db:seed           # seeds your full portfolio transaction history
npm start                 # Express + Socket.io on http://localhost:3001
```

Verify it's running:
```bash
curl http://localhost:3001/api/health/status
# → {"status":"ok","timestamp":"...","uptime":...}
```

## 3. Start Frontend

In a separate terminal:
```bash
cd frontend
npm install
npm run dev               # Vite dev server on http://localhost:5173
```

Open http://localhost:5173 — the dashboard auto-proxies API calls to the backend.

## 4. Quick API Smoke Tests

```bash
# Portfolio snapshot
curl http://localhost:3001/api/portfolio | jq '.totalValue'

# Market overview
curl http://localhost:3001/api/market | jq '.sp500.price'

# Sentiment for NVDA
curl http://localhost:3001/api/sentiment/NVDA | jq '.composite'

# Health check (trim triggers, overweight flags)
curl http://localhost:3001/api/portfolio/health | jq '.flags'

# Add a new transaction
curl -X POST http://localhost:3001/api/transactions \
  -H "Content-Type: application/json" \
  -d '{"type":"BUY","ticker":"NVDA","shares":5,"price":120.50,"date":"2026-03-27"}'
```

## 5. Production Mode (Single Server)

Build the frontend and serve everything from the backend:

```bash
cd frontend && npm run build    # outputs to frontend/dist/
cd ../backend && npm start      # serves API + dashboard on :3001
```

Open http://localhost:3001 — backend serves everything.

## 6. Docker (One Command)

```bash
cd docker
docker-compose up -d            # builds + starts on :3001
docker-compose logs -f          # watch logs
```

## What Runs Automatically

Once the backend starts, cron jobs fire on schedule:

| Schedule | Job |
|----------|-----|
| Every 5 min | Price check, trim trigger detection, daily drop alerts |
| Every 15 min | News refresh |
| Daily 7:00 AM (UTC+7) | Morning Telegram brief: portfolio summary + top movers |
| Daily 10:30 PM (UTC+7) | Post-market summary |
| Weekly Saturday 9 AM | Planning prep |
| Quarterly | Rebalance reminder |

## Telegram Bot Setup

1. Message [@BotFather](https://t.me/botfather) on Telegram → `/newbot` → follow prompts
2. Copy the token into `backend/.env` as `TELEGRAM_BOT_TOKEN`
3. Start the backend — message your bot `/start`
4. Available commands: `/portfolio` `/pnl` `/alerts` `/news` `/macro` `/btc` `/checklist` `/lesson`

## All API Endpoints

### Portfolio
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/portfolio` | Full snapshot with live prices |
| GET | `/api/portfolio/health` | Flags: trim triggers, drops, overweight |
| GET | `/api/portfolio/history` | Historical portfolio value |

### Transactions (CRUD)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/transactions?ticker=NVDA&type=BUY&limit=200` | List transactions |
| POST | `/api/transactions` | Add buy/sell/deposit/withdraw |
| PUT | `/api/transactions/:id` | Edit transaction |
| DELETE | `/api/transactions/:id` | Delete transaction |

### Market & Macro
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/market` | S&P, NASDAQ, VIX, Gold, Oil, BTC, ETH, DXY |
| GET | `/api/macro` | Risk environment + indicators |
| GET | `/api/macro/fed-watch` | Fed Watch probabilities |

### News
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/news` | Market news |
| GET | `/api/news/:ticker` | Ticker-specific news |
| GET | `/api/news/macro/overview` | Macro news (Fed, tariffs) |

### Sentiment
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/sentiment/:ticker` | Composite score (Finnhub + StockTwits + Reddit) |
| GET | `/api/sentiment/crypto/fear-greed` | Crypto Fear & Greed index |
| GET | `/api/sentiment/social/:ticker` | Social buzz detail |

### Reference
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/earnings` | 60-day earnings calendar |
| GET | `/api/watchlist` | Watchlist with live prices |
| GET | `/api/watchlist/db` | Watchlist CRUD (also POST, DELETE) |
| GET | `/api/lessons` | Behavioral lessons + identity |
| GET | `/api/checklist` | Pre-trade checklist |
| GET | `/api/rules` | Portfolio rules + allocation targets |
| GET | `/api/health/status` | Server health |

## Troubleshooting

**Port in use:** `PORT=3002 npm start`

**Module not found:** `rm -rf node_modules && npm install`

**Frontend can't reach backend:** Make sure backend is running on :3001. The Vite proxy in `vite.config.js` forwards `/api` and `/socket.io` to `http://localhost:3001`.

**Telegram not sending:** Check `TELEGRAM_BOT_TOKEN` in `.env`. Watch logs: `tail -f backend/logs/error.log`

**Stale data:** The in-memory cache has TTLs (60s for prices, 300s for news). Restart the backend to clear.

## Documentation

| Doc | What it covers |
|-----|----------------|
| [README.md](README.md) | Project overview, tech stack, setup |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, component diagram, data flow |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | All endpoints with request/response shapes |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker, CI/CD, backup, monitoring |
| [docs/ADR-001 to ADR-005](docs/) | Architecture Decision Records |
