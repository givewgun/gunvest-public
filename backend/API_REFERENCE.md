# GunVest Backend API Reference

## Quick Start

```bash
# Install dependencies
npm install

# Create .env file (copy from .env.example and fill in your tokens)
cp .env.example .env

# Start development server with nodemon
npm run dev

# Or start production server
npm start
```

Server runs on `http://localhost:3001` (configurable via PORT in .env)

---

## API Endpoints

### Health & Status
- **GET** `/` - Server info
- **GET** `/api/health/status` - Simple health check

---

## Portfolio Endpoints

### Get Full Portfolio Snapshot
```
GET /api/portfolio
```
Returns: Market value, cost basis, P/L, allocation vs targets, all positions

### Get Portfolio Health Check
```
GET /api/portfolio/health
```
Returns: Overweight positions, trim triggers, stop-loss breaches, allocation drift warnings

### Get Daily Change
```
GET /api/portfolio/daily-change
```
Returns: Today's P/L and % change

### Get Portfolio History
```
GET /api/portfolio/history
```
Returns: Array of daily portfolio snapshots (date, value, P/L)

---

## Market Data Endpoints

### Get Market Overview
```
GET /api/market
```
Returns: S&P 500, Nasdaq, VIX, DXY, 10Y Treasury yield, BTC, ETH with prices and changes

---

## News Endpoints

### Get Market News
```
GET /api/news
```
Returns: Latest market news from Finnhub (20 most recent)

### Get Ticker News
```
GET /api/news/:ticker
```
Example: `GET /api/news/NFLX`
Returns: News specific to that ticker

### Get Macro News
```
GET /api/news/macro/overview
```
Returns: News filtered by Fed, tariffs, recession, inflation keywords

---

## Sentiment Endpoints

### Get Ticker Sentiment
```
GET /api/sentiment/:ticker
```
Example: `GET /api/sentiment/PLTR`
Returns: Sentiment score (0-100), label, sources (Finnhub + Reddit), trend

### Get Crypto Fear & Greed Index
```
GET /api/sentiment/crypto/fear-greed
```
Returns: Current Fear & Greed score and classification

### Get Social Buzz for Ticker
```
GET /api/sentiment/social/:ticker
```
Example: `GET /api/sentiment/social/ASTS`
Returns: Reddit WSB mention count, trend (rising/falling/stable)

---

## Earnings Calendar Endpoints

### Get Upcoming Earnings
```
GET /api/earnings
```
Returns: Upcoming earnings for Gun's portfolio tickers (60-day window)
- Flags earnings within 7 days as "upcoming"

---

## Macro Indicators Endpoints

### Get Macro Snapshot
```
GET /api/macro
```
Returns: All key indicators (VIX, yields, DXY, equities, crypto) with signals

### Get Fed Watch Data
```
GET /api/macro/fed-watch
```
Returns: Current Fed Funds rate, next meeting, probabilities (hike/hold/cut)

---

## Watchlist Endpoints

### Get Watchlist with Live Prices
```
GET /api/watchlist
```
Returns: Gun's watchlist with current prices, changes, buy signals

---

## Lessons & Rules Endpoints

### Get All Lessons
```
GET /api/lessons
```
Returns: 10 lessons learned, identity affirmations

### Get Pre-Trade Checklist
```
GET /api/checklist
```
Returns: Pre-trade behavioral checklist items with fatal flags

### Get Portfolio Rules
```
GET /api/rules
```
Returns: Portfolio rules (trim triggers, stop-loss, max position %) and allocation targets

---

## Trade Log Endpoints

### Get Trade History
```
GET /api/trade-log
```
Returns: Array of all logged trades with date, ticker, type (buy/sell), price, quantity

### Log a Trade
```
POST /api/trade-log
Content-Type: application/json

{
  "ticker": "NFLX",
  "type": "buy",
  "shares": 10,
  "price": 240.50,
  "date": "2026-03-26",
  "notes": "Added to Mega Growth allocation"
}
```
Returns: Logged trade with ID and timestamp

---

## WebSocket (Real-Time Updates)

### Connect
```javascript
const socket = io('http://localhost:3001');

// Request portfolio update
socket.emit('request_portfolio');
socket.on('portfolio_update', (snapshot) => {
  console.log('Portfolio updated:', snapshot);
});

// Request market update
socket.emit('request_market');
socket.on('market_update', (overview) => {
  console.log('Market updated:', overview);
});

// Request sentiment for a ticker
socket.emit('request_sentiment', 'NFLX');
socket.on('sentiment_update', (data) => {
  console.log('Sentiment for', data.ticker, ':', data.score);
});

// Listen for broadcasts
socket.on('portfolio_broadcast', (snapshot) => {
  console.log('Portfolio broadcast received');
});
```

---

## Cron Jobs (Automatic Tasks)

Running on server startup:

| Schedule | Task |
|----------|------|
| Every 5 min | Check prices, detect trim triggers, alert on >5% daily drop |
| Every 15 min | Refresh news, check for breaking news on Gun's tickers |
| Daily 9:00 AM Bangkok | Send morning market brief via Telegram |
| Daily 10:30 PM Bangkok | Send post-market summary + save history |
| Weekly Saturday 9:00 AM | Weekly planning prep |
| Quarterly (1st Sun of Q) | Rebalance reminder |

---

## Telegram Bot Commands

If configured with TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID:

- `/portfolio` - Get portfolio summary
- `/health` - Get health check with flags
- `/checklist` - Get pre-trade checklist
- `/lesson` - Get identity and key lessons

Automatic alerts sent for:
- Trim triggers hit (2x gains)
- Daily drops > 5%
- Breaking news on Gun's tickers
- Triggered lessons

---

## Response Format

### Success
```json
{
  "data": {...},
  "timestamp": "2026-03-26T10:30:00Z"
}
```

### Error
```json
{
  "error": "Error message",
  "status": 400
}
```

---

## Caching

Services implement intelligent caching with TTL:
- Stock prices: 60 seconds
- Market overview: 60 seconds
- News: 10 minutes
- Sentiment: 2 hours
- Earnings: 24 hours
- Crypto Fear & Greed: 2 hours
- Fed Watch: 24 hours

---

## Configuration

Create `.env` file in backend root:

```env
PORT=3001
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id
FINNHUB_API_KEY=your_free_key
ALPHA_VANTAGE_KEY=your_free_key
NEWSAPI_KEY=your_free_key
NODE_ENV=development
```

Note: Stock prices from Yahoo Finance and crypto prices from CoinGecko are free (no keys needed)

---

## Error Handling

All endpoints include:
- Try-catch blocks for resilience
- Detailed error logging via Winston
- Graceful fallback responses
- Rate limiting on Telegram (20 msg/min)
- Request validation

---

## Performance Notes

- All prices cached for 60 seconds
- Services use axios with 5-second timeouts
- Portfolio calculations optimized
- Cron jobs staggered to avoid overlaps
- Socket.IO broadcast only when data changes
- PNG logging rotates at 5MB per file

---

## Development

Watch logs:
```bash
tail -f logs/gunvest.log     # All logs
tail -f logs/error.log        # Errors only
```

The backend is production-ready with proper error handling, logging, caching, and graceful shutdown.
