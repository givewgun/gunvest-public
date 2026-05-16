# GunVest API Reference

## Overview

The GunVest backend runs on Express.js and listens on port 3001. All endpoints return JSON responses. The API provides real-time portfolio management, market data, sentiment analysis, and financial news aggregation.

## Base URL

```
http://localhost:3001
```

## Response Format

All successful responses return JSON with appropriate HTTP status codes (200, 201, etc.). Error responses include an error message and relevant status code (400, 404, 500, etc.).

---

## Portfolio Endpoints

### GET /api/portfolio

Returns a complete snapshot of the investment portfolio with current valuations and performance metrics.

**Response:**
```json
{
  "positions": [
    {
      "ticker": "AAPL",
      "shares": 100,
      "avgCost": 150.25,
      "currentPrice": 182.45,
      "marketValue": 18245.00,
      "unrealizedPL": 3219.75,
      "unrealizedPLPct": 2.14,
      "dailyChangePct": 0.85,
      "weight": 0.25
    }
  ],
  "totalValue": 72980.50,
  "totalCost": 68500.00,
  "dailyPL": 412.50,
  "dailyPLPct": 0.57
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/portfolio
```

---

### GET /api/portfolio/health

Returns portfolio health check flags including risk alerts, concentration warnings, and other health metrics.

**Response:**
```json
{
  "flags": [
    {
      "type": "concentration",
      "message": "AAPL weight exceeds 25%",
      "ticker": "AAPL",
      "severity": "warning"
    },
    {
      "type": "drawdown",
      "message": "Portfolio down 8% from peak",
      "severity": "info"
    }
  ]
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/portfolio/health
```

---

### GET /api/portfolio/history

Returns historical portfolio value snapshots for charting and performance analysis.

**Response:**
```json
[
  {
    "date": "2026-03-20",
    "totalValue": 71234.50
  },
  {
    "date": "2026-03-21",
    "totalValue": 71856.25
  },
  {
    "date": "2026-03-27",
    "totalValue": 72980.50
  }
]
```

**Example Request:**
```bash
curl http://localhost:3001/api/portfolio/history
```

---

## Market Endpoints

### GET /api/market

Returns current market overview data for major indices and asset classes.

**Response:**
```json
{
  "sp500": {
    "price": 4782.50,
    "changePct": 0.45,
    "name": "S&P 500"
  },
  "nasdaq": {
    "price": 15023.75,
    "changePct": 0.62,
    "name": "NASDAQ"
  },
  "vix": {
    "price": 16.45,
    "changePct": -2.34,
    "name": "VIX"
  },
  "gold": {
    "price": 2045.30,
    "changePct": 0.15,
    "name": "Gold"
  },
  "oil": {
    "price": 78.50,
    "changePct": 1.22,
    "name": "WTI Crude"
  },
  "btc": {
    "price": 62450.00,
    "changePct": 3.45,
    "name": "Bitcoin"
  },
  "eth": {
    "price": 3215.75,
    "changePct": 2.89,
    "name": "Ethereum"
  },
  "dxy": {
    "price": 104.25,
    "changePct": -0.33,
    "name": "DXY Index"
  }
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/market
```

---

## News Endpoints

### GET /api/news

Returns aggregated market news from multiple sources with sentiment analysis.

**Response:**
```json
[
  {
    "headline": "Fed signals slower rate cuts ahead",
    "source": "Reuters",
    "datetime": "2026-03-27T10:30:00Z",
    "summary": "Federal Reserve officials indicated...",
    "url": "https://reuters.com/article/...",
    "sentiment": "neutral"
  }
]
```

**Example Request:**
```bash
curl http://localhost:3001/api/news
```

---

### GET /api/news/:ticker

Returns news articles specific to a given ticker symbol.

**Path Parameters:**
- `ticker` (string, required): Stock ticker symbol (e.g., AAPL, TSLA)

**Response:**
Same format as GET /api/news

**Example Request:**
```bash
curl http://localhost:3001/api/news/AAPL
```

---

### GET /api/news/macro/overview

Returns macroeconomic news and analysis.

**Response:**
Same format as GET /api/news

**Example Request:**
```bash
curl http://localhost:3001/api/news/macro/overview
```

---

## Sentiment Endpoints

### GET /api/sentiment/:ticker

Returns composite sentiment analysis for a given ticker from multiple sources.

**Path Parameters:**
- `ticker` (string, required): Stock ticker symbol

**Response:**
```json
{
  "composite": 0.65,
  "label": "bullish",
  "ticker": "AAPL",
  "finnhub": 0.58,
  "stocktwits": 0.72,
  "reddit": 0.65
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/sentiment/AAPL
```

---

### GET /api/sentiment/crypto/fear-greed

Returns the Crypto Fear and Greed Index value.

**Response:**
```json
{
  "value": 72,
  "classification": "greed"
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/sentiment/crypto/fear-greed
```

---

### GET /api/sentiment/social/:ticker

Returns social media sentiment and discussion metrics for a ticker.

**Path Parameters:**
- `ticker` (string, required): Stock ticker symbol

**Response:**
```json
{
  "bullCount": 1245,
  "bearCount": 340,
  "totalMessages": 1585,
  "messages": [
    {
      "body": "AAPL earnings beat expectations!",
      "username": "user123",
      "sentiment": "bullish"
    }
  ]
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/sentiment/social/AAPL
```

---

## Earnings Endpoints

### GET /api/earnings

Returns upcoming earnings announcements for watched and portfolio companies.

**Response:**
```json
[
  {
    "ticker": "AAPL",
    "date": "2026-04-28",
    "timing": "after-market",
    "quarter": "Q2 2026",
    "epsEstimate": 1.85,
    "inPortfolio": true
  }
]
```

**Example Request:**
```bash
curl http://localhost:3001/api/earnings
```

---

## Macro Endpoints

### GET /api/macro

Returns current macroeconomic analysis including risk environment and key indicators.

**Response:**
```json
{
  "riskEnvironment": {
    "level": "moderate",
    "description": "Mixed signals with elevated geopolitical risks",
    "signals": ["inflation_cooling", "growth_stable", "geopolitical_risks"]
  },
  "indicators": {
    "vix": 16.45,
    "yields": {
      "two_year": 4.28,
      "ten_year": 4.15
    }
  },
  "macroAnalysis": "Current environment favors selective risk-taking..."
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/macro
```

---

### GET /api/macro/fed-watch

Returns Federal Reserve meeting probabilities and analysis.

**Response:**
```json
{
  "probabilities": {
    "rate_cut_may": 0.42,
    "rate_hold_may": 0.58,
    "rate_cut_june": 0.65
  },
  "analysis": "Market expects the Fed to hold steady in May with a 65% probability of a cut by June..."
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/macro/fed-watch
```

---

## Watchlist Endpoints

### GET /api/watchlist

Returns the watchlist with live market prices and conviction levels.

**Response:**
```json
[
  {
    "ticker": "NVDA",
    "thesis": "AI infrastructure leader with strong growth",
    "conviction": 0.85,
    "category": "tech",
    "currentPrice": 892.45,
    "changePct": 2.34
  }
]
```

**Example Request:**
```bash
curl http://localhost:3001/api/watchlist
```

---

### GET /api/watchlist/db

Returns the watchlist stored in the database (may differ from real-time).

**Response:**
Same format as GET /api/watchlist

**Example Request:**
```bash
curl http://localhost:3001/api/watchlist/db
```

---

### POST /api/watchlist/db

Adds a new item to the watchlist.

**Request Body:**
```json
{
  "ticker": "NVDA",
  "thesis": "AI infrastructure leader with strong growth",
  "conviction": 0.85,
  "category": "tech"
}
```

**Response:**
```json
{
  "id": 42,
  "ticker": "NVDA",
  "thesis": "AI infrastructure leader with strong growth",
  "conviction": 0.85,
  "category": "tech"
}
```

**Example Request:**
```bash
curl -X POST http://localhost:3001/api/watchlist/db \
  -H "Content-Type: application/json" \
  -d '{
    "ticker": "NVDA",
    "thesis": "AI infrastructure leader",
    "conviction": 0.85,
    "category": "tech"
  }'
```

---

### DELETE /api/watchlist/db/:ticker

Removes an item from the watchlist.

**Path Parameters:**
- `ticker` (string, required): Stock ticker symbol

**Response:**
```json
{
  "success": true
}
```

**Example Request:**
```bash
curl -X DELETE http://localhost:3001/api/watchlist/db/NVDA
```

---

## Transaction Endpoints

### GET /api/transactions

Returns transaction history with optional filtering.

**Query Parameters:**
- `ticker` (string, optional): Filter by ticker symbol
- `type` (string, optional): Filter by transaction type (BUY, SELL, DIVIDEND)
- `limit` (number, optional): Maximum number of results to return (default: 200)

**Response:**
```json
[
  {
    "id": 1,
    "type": "BUY",
    "ticker": "AAPL",
    "shares": 100,
    "price": 150.25,
    "fees": 10.00,
    "date": "2025-06-15",
    "notes": "Initial position"
  }
]
```

**Example Request:**
```bash
curl 'http://localhost:3001/api/transactions?ticker=AAPL&type=BUY&limit=50'
```

---

### POST /api/transactions

Creates a new transaction record.

**Request Body:**
```json
{
  "type": "BUY",
  "ticker": "AAPL",
  "shares": 100,
  "price": 150.25,
  "fees": 10.00,
  "date": "2025-06-15",
  "notes": "Initial position"
}
```

**Response:**
```json
{
  "id": 1,
  "type": "BUY",
  "ticker": "AAPL",
  "shares": 100,
  "price": 150.25,
  "fees": 10.00,
  "date": "2025-06-15",
  "notes": "Initial position"
}
```

**Example Request:**
```bash
curl -X POST http://localhost:3001/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "type": "BUY",
    "ticker": "AAPL",
    "shares": 100,
    "price": 150.25,
    "fees": 10.00,
    "date": "2025-06-15",
    "notes": "Initial position"
  }'
```

---

### PUT /api/transactions/:id

Updates an existing transaction record.

**Path Parameters:**
- `id` (number, required): Transaction ID

**Request Body:**
Same format as POST /api/transactions

**Response:**
Same format as POST /api/transactions

**Example Request:**
```bash
curl -X PUT http://localhost:3001/api/transactions/1 \
  -H "Content-Type: application/json" \
  -d '{
    "type": "BUY",
    "ticker": "AAPL",
    "shares": 100,
    "price": 155.00,
    "fees": 10.00,
    "date": "2025-06-15",
    "notes": "Updated price"
  }'
```

---

### DELETE /api/transactions/:id

Deletes a transaction record.

**Path Parameters:**
- `id` (number, required): Transaction ID

**Response:**
```json
{
  "success": true
}
```

**Example Request:**
```bash
curl -X DELETE http://localhost:3001/api/transactions/1
```

---

## Reference Endpoints

### GET /api/lessons

Returns investment lessons and educational content.

**Response:**
```json
{
  "lessons": [
    {
      "id": 1,
      "title": "Position Sizing",
      "content": "..."
    }
  ],
  "identity": "Contrarian Value Investor"
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/lessons
```

---

### GET /api/checklist

Returns portfolio management checklist items.

**Response:**
```json
{
  "checklist": [
    {
      "id": 1,
      "task": "Review position concentrations",
      "completed": false
    }
  ]
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/checklist
```

---

### GET /api/rules

Returns investment rules and allocation targets.

**Response:**
```json
{
  "rules": [
    {
      "id": 1,
      "rule": "No single position above 25% of portfolio"
    }
  ],
  "allocationTargets": {
    "stocks": 0.80,
    "cash": 0.20
  }
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/rules
```

---

### GET /api/health/status

Returns backend health status and uptime information.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-03-27T14:30:00Z",
  "uptime": 86400
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/health/status
```

---

## WebSocket Events

The backend supports real-time updates via WebSocket. Connect to `ws://localhost:3001` to receive live data updates.

### Client → Server Events

#### `connect`
Establishes a WebSocket connection to the server. Fired automatically on connection.

#### `request_portfolio`
Requests an immediate portfolio snapshot.

#### `request_market`
Requests an immediate market data update.

#### `request_sentiment`
Requests an immediate sentiment analysis update for watched tickers.

### Server → Client Events

#### `portfolio_broadcast`
Server broadcasts a complete portfolio snapshot.

**Payload:**
```json
{
  "positions": [...],
  "totalValue": 72980.50,
  "totalCost": 68500.00,
  "dailyPL": 412.50,
  "dailyPLPct": 0.57
}
```

#### `market_update`
Server broadcasts updated market data.

**Payload:**
```json
{
  "sp500": { "price": 4782.50, "changePct": 0.45, "name": "S&P 500" },
  "nasdaq": { ... },
  "vix": { ... },
  "gold": { ... },
  "oil": { ... },
  "btc": { ... },
  "eth": { ... },
  "dxy": { ... }
}
```

#### `sentiment_update`
Server broadcasts updated sentiment data for watched tickers.

**Payload:**
```json
{
  "ticker": "AAPL",
  "composite": 0.65,
  "label": "bullish",
  "finnhub": 0.58,
  "stocktwits": 0.72,
  "reddit": 0.65
}
```

---

## Inverse Cramer Endpoints

### GET /api/cramer

Returns all stored Jim Cramer Lightning Round picks with inverse signals and aggregate stats.

**Response:**
```json
{
  "picks": [
    {
      "id": 1,
      "ticker": "NVDA",
      "recommendation": "BUY",
      "inverseSignal": "SELL",
      "date": "2026-03-25",
      "source": "Mad Money Lightning Round",
      "sourceUrl": "https://www.youtube.com/watch?v=..."
    }
  ],
  "stats": {
    "total": 120,
    "byRecommendation": { "BUY": 72, "SELL": 38, "HOLD": 10 },
    "recentPicks": 15
  }
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/cramer
```

---

### GET /api/cramer/:ticker

Returns Cramer picks for a specific ticker symbol.

**Path Parameters:**
- `ticker` (string, required): Stock ticker symbol (e.g., NVDA, AAPL)

**Response:**
```json
{
  "picks": [
    {
      "id": 1,
      "ticker": "NVDA",
      "recommendation": "BUY",
      "inverseSignal": "SELL",
      "date": "2026-03-25"
    }
  ]
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/cramer/NVDA
```

---

### POST /api/cramer/refresh

Triggers a fresh fetch from YouTube/Gemini to pull the latest Lightning Round picks.

**Response:**
```json
{
  "success": true,
  "newPicks": 8
}
```

**Example Request:**
```bash
curl -X POST http://localhost:3001/api/cramer/refresh
```

---

## Geopolitical War Room Endpoints

### GET /api/geopolitical/events

Returns geopolitical events with optional filtering. Default limit 50.

**Query Parameters:**
- `category` (string, optional): Filter by category (e.g., `conflict`, `trade`, `nuclear`, `us_executive`, `sanctions`, `terrorism`, `crisis`, `general`)
- `severity` (string, optional): Filter by severity (`critical`, `high`, `medium`, `low`)
- `region` (string, optional): Filter by region (`us`, `middle_east`, `europe`, `asia_pacific`, `global`)
- `limit` (integer, optional): Max events to return (default 50, use 500 for all)
- `offset` (integer, optional): Pagination offset (default 0)

**Response:**
```json
[
  {
    "id": 42,
    "source": "whitehouse",
    "sourceUrl": "https://www.whitehouse.gov/...",
    "title": "Executive Order on Trade Tariffs",
    "summary": "President signs executive order imposing 25% tariffs...",
    "category": "trade",
    "severity": "high",
    "region": "us",
    "publishedAt": "2026-03-28T08:00:00Z",
    "fetchedAt": "2026-03-28T08:05:00Z",
    "impact": {
      "score": 8,
      "marketDirection": "bearish",
      "affectedSectors": ["technology", "consumer"],
      "affectedTickers": ["AAPL", "AMZN"],
      "timeHorizon": "short-term",
      "reasoning": "Tariff escalation historically pressures import-heavy sectors..."
    }
  }
]
```

**Example Request:**
```bash
curl "http://localhost:3001/api/geopolitical/events?severity=high&limit=20"
```

---

### GET /api/geopolitical/events/live

Returns the most recent events across all sources (no filter).

**Query Parameters:**
- `limit` (integer, optional): Default 20

**Response:** Same format as GET /api/geopolitical/events

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/events/live
```

---

### GET /api/geopolitical/events/trump

Returns events from Trump-related sources (White House, Truth Social, Trump News).

**Query Parameters:**
- `limit` (integer, optional): Default 50

**Response:** Same format as GET /api/geopolitical/events

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/events/trump
```

---

### GET /api/geopolitical/events/high-impact

Returns events with AI-assessed impact score ≥ 7/10.

**Query Parameters:**
- `limit` (integer, optional): Default 20

**Response:** Same format as GET /api/geopolitical/events (all events include `impact` object)

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/events/high-impact
```

---

### GET /api/geopolitical/events/:id

Returns a single event by its database ID.

**Path Parameters:**
- `id` (integer, required): Event ID

**Response:** Single event object (same format as above). Returns 404 if not found.

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/events/42
```

---

### GET /api/geopolitical/stats

Returns aggregate statistics about stored geopolitical events.

**Response:**
```json
{
  "total": 342,
  "todayCount": 18,
  "activeCrises": 3,
  "highImpactCount": 12,
  "bySeverity": [
    { "severity": "critical", "count": 2 },
    { "severity": "high", "count": 18 },
    { "severity": "medium", "count": 89 },
    { "severity": "low", "count": 233 }
  ],
  "byCategory": [
    { "category": "trade", "count": 45 },
    { "category": "us_executive", "count": 38 }
  ],
  "bySource": [
    { "source": "whitehouse", "count": 72 }
  ]
}
```

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/stats
```

---

### GET /api/geopolitical/threat-level

Returns the current computed global threat level.

**Response:**
```json
{
  "level": "ELEVATED",
  "score": 22.5,
  "description": "Multiple high-severity events in last 24h. Monitor closely.",
  "breakdown": {
    "critical": 0,
    "high": 4,
    "medium": 6,
    "low": 12
  }
}
```

Threat levels: `LOW` | `ELEVATED` | `HIGH` | `SEVERE` | `CRITICAL`

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/threat-level
```

---

### GET /api/geopolitical/timeline

Returns event counts grouped by day for charting.

**Query Parameters:**
- `days` (integer, optional): Number of days to look back (default 7)

**Response:**
```json
[
  { "date": "2026-03-22", "count": 12, "critical": 0, "high": 2 },
  { "date": "2026-03-23", "count": 9, "critical": 1, "high": 3 }
]
```

**Example Request:**
```bash
curl "http://localhost:3001/api/geopolitical/timeline?days=14"
```

---

### GET /api/geopolitical/regions

Returns event counts grouped by region.

**Response:**
```json
[
  { "region": "us", "total": 98, "critical": 0, "high": 8 },
  { "region": "middle_east", "total": 44, "critical": 2, "high": 12 }
]
```

**Example Request:**
```bash
curl http://localhost:3001/api/geopolitical/regions
```

---

### POST /api/geopolitical/refresh

Triggers an immediate fetch from all or a specific source group.

**Query Parameters:**
- `group` (string, optional): `gov` | `world` | `trump` | `all` (default `all`)

**Response:**
```json
{
  "success": true,
  "newEvents": 14
}
```

**Example Request:**
```bash
curl -X POST "http://localhost:3001/api/geopolitical/refresh?group=trump"
```

---

## Error Handling

The API returns appropriate HTTP status codes and error messages:

- **400 Bad Request**: Invalid request parameters or body
- **404 Not Found**: Resource not found
- **500 Internal Server Error**: Server error occurred

Error responses include a message field with details:

```json
{
  "error": "Invalid ticker symbol"
}
```

---

## Rate Limiting

No explicit rate limiting is enforced on local deployments. In production, consider implementing rate limiting based on IP or API key.

---

## Authentication

Currently, the API does not require authentication for local development. In production, consider implementing API key or JWT-based authentication.

---

## CORS

CORS is enabled for development. In production, configure appropriate CORS headers to restrict access to trusted domains.
