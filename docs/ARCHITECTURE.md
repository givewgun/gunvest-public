# GunVest â€” System Architecture

**Version:** 1.3
**Author:** Example User
**Last updated:** 2026-03-31

---

## 1. System Overview

GunVest is a personal investment portfolio management system designed to track a multi-asset portfolio (US equities + crypto) from $10,000 to a $1M target. It provides real-time monitoring, behavioral guardrails, and push notifications â€” purpose-built for a single user operating from the Thailand timezone (UTC+7) who cannot monitor US markets past 11 PM local time.

### Core Capabilities

1. **Portfolio Management** â€” Transaction-based ledger with FIFO cost basis computation, CRUD for buys/sells/deposits/withdrawals, position-level and portfolio-level P&L.
2. **Market Data** â€” Real-time (5-minute polling) prices from Yahoo Finance and CoinGecko, macro indicators (VIX, yields, commodities).
3. **Sentiment Analysis** â€” Composite scoring from three sources: Finnhub news sentiment, StockTwits social data, Reddit keyword analysis.
4. **Behavioral System** â€” Pre-trade checklist enforcement, lessons database, identity affirmations, trim/stop-loss rule engine.
5. **Notifications** â€” Telegram bot with command interface and proactive alerts for price drops, trim triggers, earnings dates, and geopolitical threat escalations.
6. **Macro Intelligence** â€” Risk environment classification (LOW/MODERATE/HIGH/EXTREME), yield curve analysis, Fed Watch integration.
7. **Geopolitical War Room** â€” Near-real-time monitoring of government RSS feeds, global news sources, and GDELT conflict data. AI-powered impact scoring, threat-level computation, and Telegram alerts for high-severity events.
8. **Inverse Cramer** â€” Automated extraction of Jim Cramer's Mad Money Lightning Round picks via YouTube API + Gemini AI. Tracks his recommendations and surfaces the inverse signal as a contrarian indicator.

---

## 2. Architecture Style

**Monolithic, layered architecture** with a clean service boundary pattern. This is intentional â€” a single-user system does not benefit from microservice overhead. The architecture is structured to allow future extraction of services if needed.
```mermaid
graph TD
    %% --- Client Layer ---
    subgraph ClientLayer [Client Layer]
        direction LR
        SPA["React SPA<br/>(Vite + TW)"]
        TBot["Telegram Bot (mobile)<br/>(node-telegram-bot-api)"]
    end

    %% --- Server Layer ---
    subgraph ServerLayer [Server Layer]
        direction TB
        
        Gateway["Express + Socket.io<br/>(API Gateway Layer)"]
        
        subgraph Routes [Route Layer]
            direction LR
            R1["/api/portfolio"]
            R2["/api/market"]
            R3["/api/news"]
        end

        subgraph Services [Service Layer]
            direction TB
            S1["Portfolio Svc"]
            S2["Market Svc"]
            S3["News Svc"]
            S4["Macro Svc"]
            S5["Sentiment Svc"]
            S6["Earnings Svc"]
            S7["Telegram Svc"]
            S8["Cron Jobs"]
            S9["Geopolitical +<br/>Impact Analysis Svc"]
            S10["Inverse Cramer Svc<br/>(YouTube + Gemini)"]
            
            %% %% Service Logical Grouping
            %% S1 --- S5
            %% S2 --- S6
            %% S3 --- S7
            %% S4 --- S8
        end

        subgraph DAL [Data Access Layer]
            direction LR
            DB[("PostgreSQL<br/>(Pool)")]
            Cache["TTL Cache<br/>(In-Memory)"]
            Log["Winston Logger"]
        end
    end

    %% --- External Data Layer ---
    subgraph ExternalProviders [External Data Sources]
        direction TB
        subgraph Finance ["Market & Crypto"]
            P1["Yahoo Finance v8"]
            P2["Finnhub"]
            P3["CoinGecko"]
        end
        subgraph Social ["Social & Sentiment"]
            P4["StockTwits"]
            P5["Reddit (JSON API)"]
            P6["Alternative.me (F&G)"]
        end
        subgraph NewsAI ["News, RSS & AI"]
            P7[".gov RSS / GDELT"]
            P8["YouTube Data API"]
            P9["Al Jazeera / BBC / NPR"]
            P10["Gemini AI API"]
        end
    end

    %% --- Global Connections ---
    SPA -->|HTTP + WS| Gateway
    TBot -->|Telegram API| Gateway
    
    Gateway --> Routes
    Routes --> Services
    Services --> DAL
    
    DAL ==> ExternalProviders

    %% Styling
    classDef client fill:#e0f2fe,stroke:#0369a1,stroke-width:2px;
    classDef server fill:#f8fafc,stroke:#334155,stroke-width:2px;
    classDef external fill:#f0fdf4,stroke:#15803d,stroke-width:2px;
    
    class ClientLayer client;
    class ServerLayer server;
    class ExternalProviders external;
```


---

## 3. Component Deep-Dive

### 3.1 Backend (Node.js + Express)

**Entry point:** `backend/src/index.js`

The backend is a single Express application that serves three roles: REST API server, WebSocket hub (Socket.io), and static file server (production mode serves the React build from `frontend/dist/`).

**Service layer pattern:** Each service module is self-contained with its own external API integration, caching strategy, and fallback behavior. Services do not depend on each other (no circular deps), except where explicitly composed (e.g., `portfolioService` calls `priceService` to enrich positions with live prices).

| Service | Responsibility | External Dependency | Cache TTL |
|---------|---------------|-------------------|-----------|
| `priceService` | Stock + crypto prices, market overview | Yahoo Finance v8, CoinGecko | 60s |
| `portfolioService` | Transaction engine, position computation, P&L, health checks | None (PostgreSQL only) | None |
| `newsService` | Market + ticker + macro news | Finnhub | 300s |
| `sentimentService` | Composite sentiment scoring + Gemini AI enrichment | Finnhub, StockTwits, Reddit, Gemini | 300s |
| `earningsService` | Upcoming earnings calendar | Finnhub | 3600s |
| `macroService` | Risk environment, yield analysis, Fed Watch | Yahoo Finance (VIX, yields) | 300s |
| `telegramService` | Bot commands, alert dispatch (portfolio + geopolitical) | Telegram Bot API | None |
| `geopoliticalService` | RSS ingestion, GDELT data, keyword classification, threat-level computation | .gov RSS feeds, Al Jazeera, BBC, NPR, GDELT, trumpstruth.org | None (PostgreSQL-backed) |
| `impactAnalysisService` | AI market-impact scoring of geopolitical events | Gemini AI (with keyword fallback) | None (PostgreSQL-backed) |
| `cramerService` | Inverse Cramer: extract Lightning Round picks, compute inverse signals | YouTube Data API, Gemini AI | 300s |

### 3.2 Database (PostgreSQL)

**Engine:** PostgreSQL via `node-postgres` (`pg`) connection pool. Async operations throughout. See [DATABASE.md](DATABASE.md) for full schema documentation.

**Schema (12 tables):**

```sql
-- Identity & auth (multi-user ready)
users                   -- User accounts (Google OAuth support, default user id=1)

-- Core portfolio tables (all with user_id FK)
cash_accounts           -- USD + currency cash balances per user
transactions            -- BUY/SELL/DEPOSIT/WITHDRAW/DIVIDEND/SPLIT ledger (source of truth)
portfolio_snapshots     -- Daily portfolio value history (for charts)
watchlist               -- Tracked tickers with thesis + conviction per user
trade_journal           -- Trade notes and lessons learned
alerts_log              -- History of triggered alerts
holdings_cache          -- Optional materialized position cache (NOT source of truth)

-- Inverse Cramer tables
cramer_picks            -- Jim Cramer Lightning Round recommendations + inverse signals

-- Geopolitical War Room tables
geopolitical_events     -- Events ingested from RSS/GDELT (JSONB raw data, SHA-256 dedup)
event_impact_analysis   -- AI/keyword market-impact scores (JSONB sectors/tickers)
geopolitical_alerts     -- Telegram alert dedup tracking
```

The `transactions` table is the source of truth. Portfolio positions are never stored directly â€” they are always computed from the transaction history using FIFO cost basis. This ensures consistency: you can never have a "phantom share" that doesn't trace back to a buy transaction.

**Key PostgreSQL features used:**
- `NUMERIC(18,8)` for financial precision (no floating-point rounding)
- `TIMESTAMPTZ` for timezone-aware timestamps with interval arithmetic
- `JSONB` for semi-structured data (raw events, affected sectors/tickers, snapshots)
- `ON CONFLICT ... DO UPDATE/NOTHING` for upserts (replaces SQLite's `INSERT OR REPLACE/IGNORE`)
- Connection pooling (max 10 connections) for concurrent request handling

**Transaction schema:**
```
id | user_id | type | ticker | asset_type | shares | price | fees | amount | currency | notes | date
```

Where `type` is one of: `BUY`, `SELL`, `DEPOSIT`, `WITHDRAW`, `DIVIDEND`, `SPLIT`.

### 3.3 Frontend (React + Vite)

**Architecture:** Single-page application using React Router v6 with a layout/outlet pattern. The sidebar is persistent; page content swaps via `<Outlet />`.

```
App (BrowserRouter)
â””â”€â”€ Layout
    â”œâ”€â”€ Sidebar (NavLink for each route)
    â””â”€â”€ Outlet
        â”œâ”€â”€ Overview        (/)
        â”œâ”€â”€ Holdings        (/holdings)
        â”œâ”€â”€ Portfolio       (/portfolio)
        â”œâ”€â”€ Macro           (/macro)
        â”œâ”€â”€ War Room        (/war-room)   â† geopolitical intelligence dashboard
        â”œâ”€â”€ News            (/news)
        â”œâ”€â”€ Sentiment       (/sentiment)
        â”œâ”€â”€ Watchlist       (/watchlist)
        â”œâ”€â”€ Earnings        (/earnings)
        â”œâ”€â”€ Lessons         (/lessons)
        â”œâ”€â”€ Checklist       (/checklist)
        â””â”€â”€ Inverse Cramer  (/inverse-cramer)
```

**War Room layout pattern:** Uses a sticky left panel (300px, `self-start sticky top-6`) alongside a scrollable right content area. The outer scroll container uses `style={{ height: 0 }}` combined with `flex-1 overflow-y-auto` on the same element so the browser has a bounded height reference for sticky positioning to work correctly inside a flex parent.

**Key design decisions:**

- **No global state manager** (Redux/Zustand) â€” each page fetches its own data via `useApi` hook. This keeps pages independent and simplifies reasoning. If shared state becomes needed later, introduce Zustand.
- **API client** (`api/client.js`) â€” thin fetch wrapper. No Axios dependency. Handles JSON serialization, error extraction, and base URL prefixing.
- **`useApi` hook** â€” generic data-fetching hook with configurable polling interval. Returns `{ data, loading, error, refetch }`. Polling intervals are page-specific (60s for portfolio, 120s for market, 300s for news).
- **`useSocket` hook** â€” connects to Socket.io on mount, tracks `connected` state and `lastUpdate` timestamp from portfolio broadcasts.

### 3.4 Real-Time Data Flow

```
[Cron Job: every 5 min]
    â”‚
    â–¼
priceService.getStockPrices()
    â”‚
    â–¼
portfolioService.getPortfolioSnapshot()
    â”‚
    â–¼
io.emit('portfolio_broadcast', snapshot)
    â”‚
    â–¼
[All connected React clients receive update via useSocket hook]
```

Additionally, clients can request on-demand updates via Socket.io events: `request_portfolio`, `request_market`, `request_sentiment`, `request_geopolitical`.

### 3.6 Geopolitical Monitoring Pipeline

```
[Cron: gov sources every 5 min]  â†’  geopoliticalService.fetchAndStoreEvents('gov')
[Cron: world sources every 10 min] â†’ geopoliticalService.fetchAndStoreEvents('world')
[Cron: trump sources every 15 min] â†’ geopoliticalService.fetchAndStoreEvents('trump')
    â”‚
    â–¼ (all three paths merge into PostgreSQL with SHA256 dedup)
geopolitical_events table
    â”‚
    â–¼ [Cron: hourly]
impactAnalysisService.analyzeAndStore(unanalyzedEvents)
    â”‚  â”œâ”€â”€ Gemini AI batch prompt â†’ structured JSON array
    â”‚  â””â”€â”€ keyword fallback â†’ deterministic scoring
    â–¼
event_impact_analysis table
    â”‚
    â”œâ”€â”€ Unalerted events with score â‰¥ 7 â†’ telegramService.sendGeopoliticalAlert()
    â”‚                                    â†’ geopolitical_alerts (dedup by event_id+channel)
    â””â”€â”€ Socket.io broadcastGeopoliticalUpdate() â†’ all connected clients
```

**SHA256 deduplication:** `dedup_hash = SHA256(title|source)` stored as `UNIQUE` in PostgreSQL. Duplicate events from repeated RSS polls are silently ignored via `ON CONFLICT DO NOTHING`.

**Source groups and their RSS feeds:**

| Group | Sources |
|-------|---------|
| `gov` | White House, Pentagon, State Dept, Treasury (Google News proxy), Congress, Fed Reserve |
| `world` | Al Jazeera, BBC World, NPR, GDELT JSON API |
| `trump` | trumpstruth.org (Truth Social mirror), Google News RSS (Trump query) |

**Threat level algorithm:** Weighted score from recent events â†’ `criticalÃ—10 + highÃ—5 + mediumÃ—2 + lowÃ—0.5`. Maps to: LOW (<10), ELEVATED (10-24), HIGH (25-49), SEVERE (50-79), CRITICAL (â‰¥80).

### 3.7 Inverse Cramer Pipeline

```
[Cron: daily â€” YouTube Data API]
    â”‚
    â–¼
Search Mad Money Lightning Round videos (last 7 days)
    â”‚
    â–¼
Fetch video transcripts / descriptions
    â”‚
    â–¼
Gemini AI extraction â†’ [{ticker, recommendation: BUY|SELL|HOLD}]
    â”‚
    â–¼
cramer_picks table (dedup by hash)
    â”‚
    â–¼
/api/cramer â†’ {picks, stats} (inverseSignal = BUYâ†’SELL, SELLâ†’BUY, HOLDâ†’HOLD)
```

If `YOUTUBE_API_KEY` is not set, the service falls back to a static seed dataset of recent known picks.

### 3.5 Notification Pipeline

```
[Cron: price check every 5 min]
    â”‚
    â”œâ”€â”€ Daily drop > 5%?  â”€â”€â†’ Telegram alert
    â”œâ”€â”€ Position +50%?    â”€â”€â†’ Trim reminder
    â”œâ”€â”€ Stop-loss breach? â”€â”€â†’ Warning alert
    â””â”€â”€ Earnings in 3d?   â”€â”€â†’ Heads-up alert

[Cron: daily at 7 AM UTC+7]
    â”‚
    â””â”€â”€ Morning brief: portfolio summary, top movers, market overview
```

---

## 4. External API Strategy

All external APIs are free tier with no billing. The system is designed with **graceful degradation** â€” every service has a mock data fallback that activates when:

- The API key is not configured
- The API returns an error or rate limit
- Network is unavailable

This means the system boots and runs with zero configuration. API keys improve data quality but are not required.

| API | Auth | Rate Limit | Fallback |
|-----|------|-----------|----------|
| Yahoo Finance v8 | None | ~2000/hr | Mock prices from seed data |
| CoinGecko | None | 30/min | Mock BTC/ETH prices |
| Finnhub | Free API key | 60/min | Mock news + sentiment |
| StockTwits | None (public) | ~200/hr | Neutral sentiment |
| Reddit JSON API | None | ~60/min | Empty results |
| Alternative.me | None | ~100/hr | Neutral Fear & Greed (50) |
| Telegram Bot API | Bot token | 30 msg/sec | Notifications silently disabled |
| Gemini AI | Free API key | 15 req/min (free) | Keyword-based fallback |
| .gov RSS feeds | None | Unlimited | Skip source, log warning |
| GDELT API | None | Unlimited | Skip, empty results |
| YouTube Data API | Free API key | 10,000 units/day | Static seed Cramer picks |
| trumpstruth.org | None | Unlimited | Skip source |

**Caching:** An in-memory TTL cache (`utils/cache.js`) sits in front of all external API calls. The `getOrFetch(key, ttlMs, fetchFn)` pattern ensures repeated requests within the TTL window are served from memory without hitting external APIs.

---

## 5. Security Considerations

This is a single-user, localhost-only system. Security posture reflects that:

- **No authentication** on the web UI or API. The system is intended to run on a local machine or a private server behind a VPN. The `users` table and multi-user schema are in place for future Google OAuth integration.
- **No HTTPS** in development. For production, terminate TLS at the reverse proxy (nginx/Caddy) or Docker overlay.
- **PostgreSQL credentials** are stored in `.env` (excluded from git via `.gitignore`). Use strong passwords in production.
- **API keys** are stored in `.env` (excluded from git via `.gitignore`). Never committed.
- **Telegram bot token** is the most sensitive credential. Anyone with it can read your portfolio summaries. Use a dedicated bot, not a shared one.

If exposing to the internet (not recommended without auth), add at minimum: HTTP Basic Auth on the Express layer, or front with Cloudflare Access / Tailscale.

---

## 6. Performance Characteristics

| Metric | Value | Notes |
|--------|-------|-------|
| Backend cold start | ~500ms | PostgreSQL pool + schema init |
| API response (cached) | <5ms | In-memory TTL cache hit |
| API response (uncached) | 200-800ms | External API round-trip |
| Frontend initial load | ~150KB gzipped | Vite tree-shaking, React + Recharts |
| PostgreSQL query time | <5ms | For 200-300 transactions (pool overhead) |
| WebSocket broadcast | <10ms | Server â†’ all connected clients |
| Memory footprint | ~80MB | Node.js heap with cache |

The system is designed for a portfolio of <50 positions and <1000 transactions. PostgreSQL handles this comfortably with the existing indexes. The connection pool (max 10) supports concurrent API requests, cron jobs, and WebSocket handlers.

---

## 7. Deployment Topology

### Local Development

```mermaid
graph LR
    %% Nodes
    Vite["Vite Dev Server<br/>(Port: 5173)"]
    Express["Express Backend<br/>(Port: 3001)"]
    Postgres[("PostgreSQL DB<br/>(Port: 5432)")]

    %% Connections
    Vite -->|Proxy| Express
    Express -->|TCP/SQL| Postgres

    %% Styling
    classDef frontend fill:#e0f2fe,stroke:#0369a1,stroke-width:2px;
    classDef backend fill:#fef3c7,stroke:#d97706,stroke-width:2px;
    classDef database fill:#dcfce7,stroke:#15803d,stroke-width:2px;

    class Vite frontend;
    class Express backend;
    class Postgres database;
```

### Production (Oracle Cloud Always Free â€” ARM64 VM) (TO BE UPDATED)

```mermaid
graph TD
    %% CI/CD Pipeline
    subgraph CI["CI/CD"]
        GitHubActions["GitHub Actions<br>(SSH Deploy on push to main)"]
    end

    %% External Network
    subgraph External["External Network"]
        UserBrowser["User Browser"]
        Cloudflare["Cloudflare Edge<br>(SSL / WAF / DNS)"]
    end

    %% Oracle Cloud VM Environment
    subgraph VM["Oracle Cloud A1 VM (1 OCPU, 6GB RAM, Always Free)"]
        
        %% Docker Engine Boundary
        subgraph Docker["Docker Engine"]
            
            %% Internal Network Boundary
            subgraph Network["Network: tunnel-gateway"]
                Tunnel["global-tunnel<br>(cloudflared)"]
                App["gunvest-app<br>(Express + React)<br>Listen: localhost:3001"]
            end
            
            DB["gunvest-db<br>(PostgreSQL)<br>Listen: 5432"]
            Vol[("Volume: pgdata")]
        end
    end

    %% Connections
    GitHubActions -->|Deploy| VM
    UserBrowser -->|HTTPS/TLS| Cloudflare
    Cloudflare -->|Tunnel| Tunnel
    Tunnel -->|Proxy traffic| App
    App -->|TCP:5432| DB
    Vol -.->|Mount| DB

    %% Styling
    classDef vm fill:#f3f4f6,stroke:#374151,stroke-width:2px;
    classDef docker fill:#e0f2fe,stroke:#0369a1,stroke-width:1.5px;
    classDef network fill:#fef3c7,stroke:#d97706,stroke-width:1px,stroke-dasharray: 5 5;
    classDef db fill:#dcfce7,stroke:#15803d,stroke-width:1px;
    
    class VM vm;
    class Docker docker;
    class Network network;
    class DB,Vol db;
```

See [ADR-010](ADR-010-oracle-cloud-deployment.md), [ADR-011](ADR-011-cloudflare-tunnel-ssl.md) for rationale and [DEPLOYMENT.md](DEPLOYMENT.md) for setup instructions.

---

## 8. Future Extension Points

These are explicitly designed-for but not yet implemented:

1. **Authentication** â€” Add Passport.js with Google OAuth strategy. The `users` table already has `google_id` and `auth_provider` columns ready. Add JWT/session middleware to protect API routes.
2. **Multi-user** â€” The PostgreSQL schema already includes `user_id` FKs on all user-scoped tables. The service layer needs tenant isolation (pass `userId` to all queries).
3. **State management** â€” If cross-page shared state becomes necessary (e.g., a global notification center), introduce Zustand. The `useApi` hook pattern is compatible.
4. **Additional data sources** â€” The service layer pattern makes it trivial to add new providers (e.g., Alpha Vantage for fundamentals, SEC EDGAR for filings).
5. **Mobile app** â€” The REST API is already clean enough to back a React Native or Flutter client.
6. **AI-powered insights** â€” The `/api/macro` and `/api/sentiment` endpoints already provide structured data suitable for LLM summarization.
7. **Backtesting** â€” The transaction-based model supports "what-if" analysis by replaying modified transaction sequences.

---

## 9. Known Limitations

- **No real after-hours data** â€” Yahoo Finance v8 provides limited pre/post-market quotes. The system reflects closing prices during off-hours.
- **Sentiment scoring is heuristic** â€” The composite score weights (40/40/20) are tuned empirically, not ML-trained.
- **No order execution** â€” GunVest is monitoring and advisory only. No broker integration for automatic trades.
- **Single timezone assumption** â€” Cron jobs and daily briefs assume UTC+7. Adjust in `cronJobs.js` if relocating.
- **PostgreSQL dependency** â€” Requires a running PostgreSQL instance. Mitigated by Docker Compose (production) which bundles PostgreSQL as a container alongside the app.
- **Geopolitical keyword classification is coarse** â€” The two-tier (keyword + Gemini) system is effective for broad categorisation but may misclassify ambiguous headlines. Gemini enrichment runs hourly, so new events show keyword-only scores for up to 59 minutes.
- **RSS feed reliability** â€” Government RSS feeds occasionally return 404/503 or change URLs without notice. Each source failure is logged and skipped gracefully; the system never fails globally due to one bad source.
- **Cramer picks require YouTube API key** â€” Without `YOUTUBE_API_KEY`, the Inverse Cramer page shows only the static seed data. The YouTube free tier (10,000 units/day) is sufficient for daily polling of one channel.
- **Truth Social mirror dependency** â€” `trumpstruth.org` is a third-party mirror. If it goes offline, Trump Social posts are unavailable; White House and Google News RSS still cover executive actions.
