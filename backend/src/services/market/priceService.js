const axios = require('axios');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');

const YF_BASE  = 'https://query1.finance.yahoo.com/v8/finance/chart';
const YF_BASE2 = 'https://query2.finance.yahoo.com/v8/finance/chart';
const MEXC_BASE = 'https://api.mexc.com/api/v3';

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Stock prices via Yahoo Finance
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function fetchYahoo(ticker, range = '5d', interval = '1d') {
  for (const base of [YF_BASE, YF_BASE2]) {
    try {
      const url = `${base}/${encodeURIComponent(ticker)}`
      const { data } = await axios.get(`${base}/${encodeURIComponent(ticker)}`, {
        params: {includePrePost: true },
        timeout: 8000,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      const result = data?.chart?.result?.[0];
      if (!result) continue;
      const meta = result.meta;
      const closes = result.indicators?.quote?.[0]?.close ?? [];
      const validCloses = closes.filter(v => v != null);
      return {
        ticker,
        price: meta.regularMarketPrice ?? validCloses.at(-1),
        previousClose: meta.chartPreviousClose ?? meta.previousClose ?? validCloses.at(-2),
        open: meta.regularMarketOpen,
        dayHigh: meta.regularMarketDayHigh,
        dayLow: meta.regularMarketDayLow,
        volume: meta.regularMarketVolume,
        marketCap: meta.marketCap,
        fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
        currency: meta.currency,
        exchangeName: meta.exchangeName,
        history: result.timestamp?.map((t, i) => ({
          date: new Date(t * 1000).toISOString().split('T')[0],
          close: validCloses[i],
        })).filter(d => d.close) ?? [],
      };
    } catch (err) {
      logger.debug(`Yahoo ${base} failed for ${ticker}: ${err}`);
    }
  }
  logger.warn(`Failed to fetch price for ${ticker}`);
  return { ticker, price: null, previousClose: null, history: [] };
}

async function getStockPrices(tickers) {
  const cacheKey = `prices:${[...tickers].sort().join(',')}`;
  return cache.getOrFetch(cacheKey, async () => {
    const results = await Promise.allSettled(tickers.map(t => fetchYahoo(t)));
    const map = {};
    results.forEach((r, i) => {
      const t = tickers[i];
      if (r.status === 'fulfilled' && r.value.price) {
        const d = r.value;
        const change = d.price - (d.previousClose || d.price);
        const changePct = d.previousClose ? (change / d.previousClose) * 100 : 0;
        map[t] = { ...d, change, changePct };
      } else {
        map[t] = { ticker: t, price: null, change: 0, changePct: 0 };
      }
    });
    return map;
  }, 90);
}

async function getSingleStockPrice(ticker) {
  return cache.getOrFetch(`price:${ticker}`, async () => {
    const d = await fetchYahoo(ticker, '1y', '1d');
    const change = d.price && d.previousClose ? d.price - d.previousClose : 0;
    const changePct = d.previousClose ? (change / d.previousClose) * 100 : 0;
    return { ...d, change, changePct };
  }, 90);
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Crypto prices via MEXC CEX API
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Normalize a portfolio crypto ticker to a MEXC spot symbol.
 * Handles Webull-style tickers like FOO123-USD â†’ HYPEUSDT
 * Standard tickers like BTC, ETH â†’ BTCUSDT, ETHUSDT
 */
function toMexcSymbol(ticker) {
  // Strip numeric IDs and any trailing -USD or -USDT suffix
  const base = ticker.replace(/\d+.*$/, '').replace(/[-\/].*$/, '').toUpperCase();
  return base + 'USDT';
}

/**
 * Map back from MEXC symbol to the original portfolio ticker for indexing.
 * We maintain a reverse map so getCryptoPrices returns data keyed by the original ticker.
 */
async function fetchMexcTicker(mexcSymbol) {
  try {
    const { data } = await axios.get(`${MEXC_BASE}/ticker/24hr`, {
      params: { symbol: mexcSymbol },
      timeout: 8000,
    });
    // MEXC 24hr response fields
    const price = parseFloat(data.lastPrice);
    const changePct = parseFloat(data.priceChangePercent); // already in percentage (e.g., 2.5 = 2.5%)
    const change = price * (changePct / 100);
    return { price, changePct, change };
  } catch (err) {
    logger.debug(`MEXC fetch failed for ${mexcSymbol}: ${err}`);
    return null;
  }
}

/**
 * Get prices for an array of crypto tickers (original portfolio ticker format).
 * Returns: { [ticker]: { price, changePct, change } }
 *
 * Fields are named consistently with getStockPrices so portfolioService
 * can treat crypto and stock data the same way.
 */
async function getCryptoPrices(tickers = []) {
  const uniqueTickers = [...new Set(tickers)];
  const cacheKey = `crypto:${uniqueTickers.join(',')}`;

  return cache.getOrFetch(cacheKey, async () => {
    const results = await Promise.allSettled(
      uniqueTickers.map(ticker => fetchMexcTicker(toMexcSymbol(ticker)))
    );

    const map = {};
    results.forEach((r, i) => {
      const ticker = uniqueTickers[i];
      if (r.status === 'fulfilled' && r.value && r.value.price) {
        map[ticker] = {
          ticker,
          price: r.value.price,
          changePct: r.value.changePct,
          change: r.value.change,
        };
      } else {
        map[ticker] = { ticker, price: null, changePct: 0, change: 0 };
      }
    });
    return map;
  }, 120);
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Market overview
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Market overview: S&P 500, NASDAQ, VIX, 10Y Treasury, Gold, Oil, DXY, BTC, ETH.
 *
 * All assets return { price, changePct, change } so the frontend can treat
 * every market row the same way (using .price and .changePct).
 */
async function getMarketOverview() {
  return cache.getOrFetch('market:overview', async () => {
    const indices = ['^GSPC', '^IXIC', '^VIX', '^TNX', 'GC=F', 'CL=F', 'DX-Y.NYB', 'BTC-USD', 'ETH-USD'];
    const [stockData, cryptoData] = await Promise.all([
      getStockPrices(indices),
      getCryptoPrices(['BTC', 'ETH']),
    ]);

    return {
      sp500:       stockData['^GSPC'],
      nasdaq:      stockData['^IXIC'],
      vix:         stockData['^VIX'],
      treasury10y: stockData['^TNX'],
      gold:        stockData['GC=F'],
      oil:         stockData['CL=F'],
      dxy:         stockData['DX-Y.NYB'],
      btc:         stockData['BTC-USD'],   // { price, changePct, change }
      eth:         stockData['ETH-USD'],   // { price, changePct, change }
      timestamp:   new Date().toISOString(),
    };
  }, 120);
}

module.exports = { getStockPrices, getSingleStockPrice, getCryptoPrices, getMarketOverview };
