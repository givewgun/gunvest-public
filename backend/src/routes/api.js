const express = require('express');
const logger = require('../utils/logger');

const router = express.Router();

const portfolioService    = require('../services/portfolio/portfolioService');
const priceService        = require('../services/market/priceService');
const fundamentalsService = require('../services/market/fundamentalsService');
const newsService         = require('../services/news/newsService');
const sentimentService = require('../services/sentiment/sentimentService');
const earningsService  = require('../services/earnings/earningsService');
const macroService     = require('../services/macro/macroService');
const cramerService       = require('../services/cramer/cramerService');
const geopoliticalService = require('../services/geopolitical/geopoliticalService');
const { PRE_TRADE_CHECKLIST, LESSONS, IDENTITY } = require('../config/lessons');
const { RULES, ALLOCATION_TARGETS } = require('../config/portfolio');

// ─────────────────────────────────────────────────────────────────────────────
// PORTFOLIO
// ─────────────────────────────────────────────────────────────────────────────

router.get('/portfolio', async (req, res) => {
  try {
    res.json(await portfolioService.getPortfolioSnapshot());
  } catch (err) {
    logger.error('GET /portfolio:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/portfolio/health', async (req, res) => {
  try {
    res.json(await portfolioService.getHealthCheck());
  } catch (err) {
    logger.error('GET /portfolio/health:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/portfolio/history', async (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 90;
    res.json(await portfolioService.getHistory(days));
  } catch (err) {
    logger.error('GET /portfolio/history:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// MARKET
// ─────────────────────────────────────────────────────────────────────────────

router.get('/market', async (req, res) => {
  try {
    res.json(await priceService.getMarketOverview());
  } catch (err) {
    logger.error('GET /market:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STOCKS — fundamentals / financial data
// ─────────────────────────────────────────────────────────────────────────────

router.get('/stocks/:ticker/fundamentals', async (req, res) => {
  try {
    res.json(await fundamentalsService.getFundamentals(req.params.ticker.toUpperCase()));
  } catch (err) {
    logger.error(`GET /stocks/${req.params.ticker}/fundamentals:`, err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// NEWS — static paths MUST come before parameterised :ticker
// ─────────────────────────────────────────────────────────────────────────────

router.get('/news/macro/overview', async (req, res) => {
  try {
    res.json(await newsService.getMacroNews());
  } catch (err) {
    logger.error('GET /news/macro/overview:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/news/:ticker', async (req, res) => {
  try {
    res.json(await newsService.getTickerNews(req.params.ticker.toUpperCase()));
  } catch (err) {
    logger.error(`GET /news/${req.params.ticker}:`, err);
    res.status(500).json({ error: err });
  }
});

router.get('/news', async (req, res) => {
  try {
    res.json(await newsService.getMarketNews());
  } catch (err) {
    logger.error('GET /news:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SENTIMENT — static paths MUST come before parameterised :ticker
// ─────────────────────────────────────────────────────────────────────────────

router.get('/sentiment/crypto/fear-greed', async (req, res) => {
  try {
    res.json(await sentimentService.getCryptoFearGreed());
  } catch (err) {
    logger.error('GET /sentiment/crypto/fear-greed:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/sentiment/stock/fear-greed', async (req, res) => {
  try {
    res.json(await sentimentService.getStockFearGreed());
  } catch (err) {
    logger.error('GET /sentiment/stock/fear-greed:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/sentiment/social/:ticker', async (req, res) => {
  try {
    res.json(await sentimentService.getSocialBuzz(req.params.ticker.toUpperCase()));
  } catch (err) {
    logger.error(`GET /sentiment/social/${req.params.ticker}:`, err);
    res.status(500).json({ error: err });
  }
});

router.get('/sentiment/:ticker', async (req, res) => {
  try {
    res.json(await sentimentService.getTickerSentiment(req.params.ticker.toUpperCase()));
  } catch (err) {
    logger.error(`GET /sentiment/${req.params.ticker}:`, err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// EARNINGS
// ─────────────────────────────────────────────────────────────────────────────

router.get('/earnings', async (req, res) => {
  try {
    res.json(await earningsService.getUpcomingEarnings());
  } catch (err) {
    logger.error('GET /earnings:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// MACRO — static /macro/fed-watch before parameterised if any
// ─────────────────────────────────────────────────────────────────────────────

router.get('/macro/fed-watch', async (req, res) => {
  try {
    res.json(await macroService.getFedWatchData());
  } catch (err) {
    logger.error('GET /macro/fed-watch:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/macro', async (req, res) => {
  try {
    res.json(await macroService.getMacroSnapshot());
  } catch (err) {
    logger.error('GET /macro:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// WATCHLIST
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/watchlist — DB watchlist enriched with live prices.
 * This is the primary endpoint the Watchlist.jsx page reads.
 */
router.get('/watchlist', async (req, res) => {
  try {
    const items = await portfolioService.getWatchlist();
    if (!items.length) return res.json([]);

    const tickers = items.map(i => i.ticker);
    const prices = await priceService.getStockPrices(tickers);

    // Map numeric conviction (1-5) to string labels for the frontend
    const convictionLabel = (v) => {
      if (v >= 5) return 'HIGH';
      if (v >= 3) return 'MEDIUM';
      return 'LOW';
    };

    const result = items.map(item => {
      const pd = prices[item.ticker] || {};
      return {
        ticker: item.ticker,
        thesis: item.thesis || '',
        conviction: convictionLabel(item.conviction),
        category: item.category || 'Other',
        currentPrice: pd.price || 0,
        changePct: pd.changePct || 0,
      };
    });

    res.json(result);
  } catch (err) {
    logger.error('GET /watchlist:', err);
    res.status(500).json({ error: err });
  }
});

/**
 * GET /api/watchlist/db — Raw DB rows (no price enrichment).
 */
router.get('/watchlist/db', async (req, res) => {
  try {
    res.json(await portfolioService.getWatchlist());
  } catch (err) {
    logger.error('GET /watchlist/db:', err);
    res.status(500).json({ error: err });
  }
});

/**
 * POST /api/watchlist/db — Add ticker to watchlist.
 * Body: { ticker, thesis, conviction: 'HIGH'|'MEDIUM'|'LOW', category }
 */
router.post('/watchlist/db', async (req, res) => {
  try {
    const item = await portfolioService.addWatchlistItem(req.body);
    res.status(201).json(item);
  } catch (err) {
    logger.error('POST /watchlist/db:', err);
    res.status(400).json({ error: err });
  }
});

/**
 * DELETE /api/watchlist/db/:ticker — Remove by ticker symbol.
 */
router.delete('/watchlist/db/:ticker', async (req, res) => {
  try {
    await portfolioService.deleteWatchlistItem(req.params.ticker.toUpperCase());
    res.json({ success: true });
  } catch (err) {
    logger.error(`DELETE /watchlist/db/${req.params.ticker}:`, err);
    res.status(400).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// TRANSACTIONS CRUD
// ─────────────────────────────────────────────────────────────────────────────

router.get('/transactions', async (req, res) => {
  try {
    const { ticker, type, limit } = req.query;
    res.json(await portfolioService.getTransactions({
      ticker,
      type,
      limit: limit ? parseInt(limit, 10) : 200,
    }));
  } catch (err) {
    logger.error('GET /transactions:', err);
    res.status(500).json({ error: err });
  }
});

router.post('/transactions', async (req, res) => {
  try {
    res.status(201).json(await portfolioService.addTransaction(req.body));
  } catch (err) {
    logger.error('POST /transactions:', err);
    res.status(400).json({ error: err });
  }
});

router.put('/transactions/:id', async (req, res) => {
  try {
    const result = await portfolioService.updateTransaction(parseInt(req.params.id, 10), req.body);
    res.json(result);
  } catch (err) {
    logger.error(`PUT /transactions/${req.params.id}:`, err);
    res.status(400).json({ error: err });
  }
});

router.delete('/transactions/:id', async (req, res) => {
  try {
    await portfolioService.deleteTransaction(parseInt(req.params.id, 10));
    res.json({ success: true });
  } catch (err) {
    logger.error(`DELETE /transactions/${req.params.id}:`, err);
    res.status(400).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// INVERSE CRAMER — static paths before parameterised :ticker
// ─────────────────────────────────────────────────────────────────────────────

router.get('/cramer', async (_req, res) => {
  try {
    const [picks, stats] = await Promise.all([
      cramerService.getCramerPicks(),
      cramerService.getCramerStats(),
    ]);
    res.json({ picks, stats });
  } catch (err) {
    logger.error('GET /cramer:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/cramer/:ticker', async (req, res) => {
  try {
    const picks = await cramerService.getCramerPicks(req.params.ticker.toUpperCase());
    res.json({ picks });
  } catch (err) {
    logger.error(`GET /cramer/${req.params.ticker}:`, err);
    res.status(500).json({ error: err });
  }
});

router.post('/cramer/refresh', async (_req, res) => {
  try {
    const count = await cramerService.refreshPicks();
    res.json({ success: true, newPicks: count });
  } catch (err) {
    logger.error('POST /cramer/refresh:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GEOPOLITICAL — War Room data
// ─────────────────────────────────────────────────────────────────────────────

router.get('/geopolitical/events/live', async (req, res) => {
  try {
    res.json(await geopoliticalService.getLiveEvents(parseInt(req.query.limit, 10) || 20));
  } catch (err) {
    logger.error('GET /geopolitical/events/live:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/events/trump', async (req, res) => {
  try {
    res.json(await geopoliticalService.getTrumpEvents(parseInt(req.query.limit, 10) || 50));
  } catch (err) {
    logger.error('GET /geopolitical/events/trump:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/events/high-impact', async (req, res) => {
  try {
    res.json(await geopoliticalService.getHighImpactEvents(parseInt(req.query.limit, 10) || 20));
  } catch (err) {
    logger.error('GET /geopolitical/events/high-impact:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/stats', async (req, res) => {
  try {
    res.json(await geopoliticalService.getEventStats());
  } catch (err) {
    logger.error('GET /geopolitical/stats:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/threat-level', async (req, res) => {
  try {
    res.json(await geopoliticalService.getThreatLevel());
  } catch (err) {
    logger.error('GET /geopolitical/threat-level:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/timeline', async (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 7;
    res.json(await geopoliticalService.getTimeline(days));
  } catch (err) {
    logger.error('GET /geopolitical/timeline:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/regions', async (req, res) => {
  try {
    res.json(await geopoliticalService.getRegionSummary());
  } catch (err) {
    logger.error('GET /geopolitical/regions:', err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/events/:id', async (req, res) => {
  try {
    const event = await geopoliticalService.getEventById(parseInt(req.params.id, 10));
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json(event);
  } catch (err) {
    logger.error(`GET /geopolitical/events/${req.params.id}:`, err);
    res.status(500).json({ error: err });
  }
});

router.get('/geopolitical/events', async (req, res) => {
  try {
    const { category, severity, region, limit, offset } = req.query;
    res.json(await geopoliticalService.getRecentEvents({
      category,
      severity,
      region,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
    }));
  } catch (err) {
    logger.error('GET /geopolitical/events:', err);
    res.status(500).json({ error: err });
  }
});

router.post('/geopolitical/refresh', async (req, res) => {
  try {
    const group = req.query.group || 'all';
    const items = await geopoliticalService.fetchAndStoreEvents(group);
    res.json({ success: true, newEvents: items.length });
  } catch (err) {
    logger.error('POST /geopolitical/refresh:', err);
    res.status(500).json({ error: err });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE (static config — no async needed)
// ─────────────────────────────────────────────────────────────────────────────

router.get('/lessons', (req, res) => {
  res.json({ lessons: LESSONS, identity: IDENTITY });
});

router.get('/checklist', (req, res) => {
  res.json({ checklist: PRE_TRADE_CHECKLIST, identity: IDENTITY });
});

router.get('/rules', (req, res) => {
  res.json({ rules: RULES, allocationTargets: ALLOCATION_TARGETS });
});

router.get('/health/status', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

module.exports = router;
