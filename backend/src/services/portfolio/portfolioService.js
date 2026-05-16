const { query } = require('../../db/database');
const { PROFILE: __PROFILE_PUB__ } = require('../../config/portfolio');
const { getStockPrices, getCryptoPrices } = require('../market/priceService');
const logger = require('../../utils/logger');
const dayjs = require('dayjs');

// THB/USD rate from env, with sensible default
const getTHBUSD = () => parseFloat(process.env.THB_USD_RATE || '33.5');

/**
 * Compute current open positions from transaction history (FIFO cost basis).
 * Returns raw position objects with no price data attached.
 */
async function computePositions() {
  const { rows: txns } = await query(`
    SELECT * FROM transactions
    WHERE type IN ('BUY','SELL','SPLIT','DIVIDEND')
      AND ticker IS NOT NULL
    ORDER BY date ASC, created_at ASC
  `);

  const positions = {};

  for (const t of txns) {
    if (!positions[t.ticker]) {
      positions[t.ticker] = {
        ticker: t.ticker,
        asset_type: t.asset_type,
        currency: t.currency,
        shares: 0,
        totalCost: 0,
        realizedPL: 0,
        dividends: 0,
      };
    }
    const p = positions[t.ticker];

    // pg returns NUMERIC as strings â€” coerce to numbers
    const shares = parseFloat(t.shares) || 0;
    const price = parseFloat(t.price) || 0;
    const fees = parseFloat(t.fees) || 0;
    const amount = parseFloat(t.amount) || 0;

    if (t.type === 'BUY') {
      p.totalCost += shares * price + fees;
      p.shares += shares;
    } else if (t.type === 'SELL') {
      const avgCost = p.shares > 0 ? p.totalCost / p.shares : 0;
      p.realizedPL += shares * price - fees - avgCost * shares;
      p.totalCost -= avgCost * shares;
      p.shares -= shares;
      if (p.shares <= 0.0001) { p.shares = 0; p.totalCost = 0; }
    } else if (t.type === 'DIVIDEND') {
      p.dividends += Math.abs(amount);
    }
    // SPLIT: not yet handled â€” extend here if needed
  }

  return Object.values(positions).filter(p => p.shares > 0.0001);
}

/**
 * Full portfolio snapshot with live prices.
 */
async function getPortfolioSnapshot() {
  const rawPositions = await computePositions();

  const stockPositions = rawPositions.filter(p => p.asset_type === 'stock');
  const cryptoPositions = rawPositions.filter(p => p.asset_type === 'crypto');

  const stockTickers = stockPositions.map(p => p.ticker);
  const cryptoSymbols = [...new Set(cryptoPositions.map(p => p.ticker))];

  const [stockPrices, cryptoPrices] = await Promise.all([
    stockTickers.length ? getStockPrices(stockTickers) : {},
    cryptoSymbols.length ? getCryptoPrices(cryptoSymbols) : {},
  ]);

  let totalValue = 0, totalCost = 0, totalRealizedPL = 0, totalDayPL = 0;

  const positions = rawPositions.map(p => {
    let price = 0, change = 0, changePct = 0, marketCap = null, fiftyTwoWeekHigh = null;

    if (p.asset_type === 'stock') {
      const pd = stockPrices[p.ticker] || {};
      price = pd.price || 0;
      change = pd.change || 0;
      changePct = pd.changePct || 0;
      marketCap = pd.marketCap || null;
      fiftyTwoWeekHigh = pd.fiftyTwoWeekHigh || null;
    } else if (p.asset_type === 'crypto') {
      const cd = cryptoPrices[p.ticker] || {};
      price = cd.price || 0;
      changePct = cd.changePct || 0;
      change = cd.change || price * (changePct / 100);
    }

    const avgCost = p.shares > 0 ? p.totalCost / p.shares : 0;
    const value = p.shares * price;                         // market value
    const pl = value - p.totalCost;                        // unrealized P&L
    const plPct = p.totalCost > 0 ? (pl / p.totalCost) * 100 : 0;
    const dayPL = p.shares * change;                       // today's dollar P&L
    const trimPrice = avgCost * 2;
    const trimHit = price > 0 && price >= trimPrice;
    const nearTrim = !trimHit && price > 0 && price >= trimPrice * 0.85;

    totalValue += value;
    totalCost += p.totalCost;
    totalRealizedPL += p.realizedPL;
    totalDayPL += dayPL;

    return {
      ticker: p.ticker,
      asset_type: p.asset_type,
      shares: p.shares,
      avgCost,
      price,
      dailyPct: changePct,
      value,
      pl,
      plPct,
      dayPL,
      dividends: p.dividends,
      realizedPL: p.realizedPL,
      fiftyTwoWeekHigh,
      marketCap,
      trimPrice,
      trimHit,
      nearTrim,
      weight: 0,
    };
  });

  // Portfolio weight per position
  const safeTotal = totalValue || 1;
  positions.forEach(p => { p.weight = (p.value / safeTotal) * 100; });

  // Category allocation
  const categoryAlloc = {};
  const CATEGORY_MAP = {
    NFLX: 'Mega Growth', PLTR: 'AI/Defense', TSM: 'Semiconductor', NVDA: 'Semiconductor',
    AMD: 'Semiconductor', MSFT: 'Mega Tech', META: 'Mega Tech', GOOG: 'Mega Tech',
    AMZN: 'Mega Tech', RKLB: 'Speculative', ASTS: 'Speculative', NBIS: 'AI Infra',
    GLD: 'Gold Hedge', AVGO: 'Semiconductor', MU: 'Semiconductor',
    'HYPE': 'Crypto/DeFi', BTC: 'Crypto', ETH: 'Crypto', SOL: 'Crypto',
  };
  positions.forEach(p => {
    const cat = CATEGORY_MAP[p.ticker] || p.asset_type;
    categoryAlloc[cat] = (categoryAlloc[cat] || 0) + p.value;
  });
  const categoryAllocPct = Object.fromEntries(
    Object.entries(categoryAlloc).map(([k, v]) => [k, (v / safeTotal) * 100])
  );

  const GOAL = 1_000_000;
  const emergencyUSD = (__PROFILE_PUB__.emergencyFund || 0) / getTHBUSD();
  const unrealizedPL = totalValue - totalCost;
  const unrealizedPLPct = totalCost > 0 ? (unrealizedPL / totalCost) * 100 : 0;
  const prevTotalValue = totalValue - totalDayPL;
  const dailyPLPct = prevTotalValue > 0 ? (totalDayPL / prevTotalValue) * 100 : 0;

  return {
    totalValue,
    totalCost,
    dailyPL: totalDayPL,
    dailyPLPct,
    unrealizedPL,
    unrealizedPLPct,
    realizedPL: totalRealizedPL,
    goalProgress: ((totalValue + emergencyUSD) / GOAL) * 100,
    positions,
    categoryAlloc,
    categoryAllocPct,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Portfolio health flags.
 */
async function getHealthCheck() {
  const snap = await getPortfolioSnapshot();
  const flags = [];

  for (const p of snap.positions) {
    if (p.trimHit) {
      flags.push({
        type: 'critical',
        ticker: p.ticker,
        message: `${p.ticker} hit 2Ã— trim trigger at $${p.price.toFixed(2)} â€” consider scaling out 25%`,
      });
    } else if (p.nearTrim) {
      flags.push({
        type: 'warning',
        ticker: p.ticker,
        message: `${p.ticker} at 85% of 2Ã— trigger ($${p.trimPrice.toFixed(2)}) â€” prep trim plan`,
      });
    }
    if (p.dailyPct <= -5) {
      flags.push({
        type: 'warning',
        ticker: p.ticker,
        message: `${p.ticker} down ${p.dailyPct.toFixed(1)}% today â€” check thesis`,
      });
    }
    if (p.weight > 20) {
      flags.push({
        type: 'warning',
        ticker: p.ticker,
        message: `${p.ticker} is ${p.weight.toFixed(1)}% of portfolio â€” over 20% max`,
      });
    }
    if (p.plPct <= -25 && ['Speculative', 'AI/Defense'].includes(CATEGORY_MAP_FOR_HEALTH[p.ticker])) {
      flags.push({
        type: 'critical',
        ticker: p.ticker,
        message: `${p.ticker} down ${p.plPct.toFixed(1)}% unrealized â€” review stop-loss rule`,
      });
    }
  }

  if (snap.goalProgress < 10) {
    flags.push({
      type: 'info',
      ticker: null,
      message: `${snap.goalProgress.toFixed(1)}% of $1M goal â€” keep DCA running`,
    });
  }

  return {
    flags,
    position_count: snap.positions.length,
    timestamp: new Date().toISOString(),
  };
}

// Reused category map for health checks
const CATEGORY_MAP_FOR_HEALTH = {
  PLTR: 'AI/Defense', RKLB: 'Speculative', ASTS: 'Speculative',
};

/**
 * Portfolio value history from snapshots table.
 */
async function getHistory(days = 90) {
  const since = dayjs().subtract(days, 'day').format('YYYY-MM-DD');
  const { rows } = await query(
    `SELECT date, total_value_usd
     FROM portfolio_snapshots
     WHERE date >= $1
     ORDER BY date ASC`,
    [since]
  );
  return rows.map(r => ({ date: r.date, totalValue: parseFloat(r.total_value_usd) }));
}

/**
 * Today's aggregate P&L figures.
 */
async function getDailyChange() {
  const snap = await getPortfolioSnapshot();
  return {
    dailyPL: snap.dailyPL,
    dailyPLPct: snap.dailyPLPct,
  };
}

/**
 * Save today's snapshot to the portfolio_snapshots table (called by cron).
 */
async function saveSnapshot() {
  try {
    const snap = await getPortfolioSnapshot();
    const today = dayjs().format('YYYY-MM-DD');
    const stocksValue = snap.positions
      .filter(p => p.asset_type === 'stock')
      .reduce((s, p) => s + p.value, 0);
    const cryptoValue = snap.positions
      .filter(p => p.asset_type === 'crypto')
      .reduce((s, p) => s + p.value, 0);

    await query(
      `INSERT INTO portfolio_snapshots
        (user_id, date, total_value_usd, stocks_value, crypto_value_usd, unrealized_pl, snapshot_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, date) DO UPDATE SET
        total_value_usd = EXCLUDED.total_value_usd,
        stocks_value = EXCLUDED.stocks_value,
        crypto_value_usd = EXCLUDED.crypto_value_usd,
        unrealized_pl = EXCLUDED.unrealized_pl,
        snapshot_json = EXCLUDED.snapshot_json`,
      [
        1,
        today,
        snap.totalValue,
        stocksValue,
        cryptoValue,
        snap.unrealizedPL,
        JSON.stringify({ totalValue: snap.totalValue, unrealizedPL: snap.unrealizedPL }),
      ]
    );
    logger.info(`Snapshot saved: $${snap.totalValue.toFixed(0)}`);
  } catch (err) {
    logger.error('saveSnapshot failed:', err);
  }
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Transaction CRUD
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function getTransactions({ limit = 200, ticker, type } = {}) {
  let q = 'SELECT * FROM transactions WHERE 1=1';
  const params = [];
  let idx = 1;
  if (ticker) { q += ` AND ticker = $${idx++}`; params.push(ticker.toUpperCase()); }
  if (type)   { q += ` AND type = $${idx++}`;   params.push(type.toUpperCase()); }
  q += ` ORDER BY date DESC, created_at DESC LIMIT $${idx}`;
  params.push(limit);
  const { rows } = await query(q, params);
  return rows;
}

async function addTransaction(data) {
  const {
    type, ticker, asset_type = 'stock', shares, price,
    fees = 0, amount, currency = 'USD', notes, date,
  } = data;

  if (!type) throw new Error('type is required');

  const computed_amount = amount !== undefined
    ? amount
    : (type === 'BUY' ? -(shares * price) + fees : (shares || 0) * (price || 0) - fees);

  const { rows } = await query(
    `INSERT INTO transactions (user_id, type, ticker, asset_type, shares, price, fees, amount, currency, notes, date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      1,
      type.toUpperCase(),
      ticker ? ticker.toUpperCase() : null,
      asset_type,
      shares || null,
      price || null,
      fees,
      computed_amount,
      currency,
      notes || null,
      date || dayjs().format('YYYY-MM-DD'),
    ]
  );
  return rows[0];
}

async function updateTransaction(id, data) {
  const ALLOWED = ['type', 'ticker', 'asset_type', 'shares', 'price', 'fees', 'amount', 'currency', 'notes', 'date'];
  const fields = Object.keys(data).filter(k => ALLOWED.includes(k));
  if (!fields.length) throw new Error('No valid fields to update');

  const setClause = fields.map((f, i) => `${f} = $${i + 1}`).join(', ');
  const params = fields.map(f => data[f]);
  params.push(id);

  await query(`UPDATE transactions SET ${setClause} WHERE id = $${params.length}`, params);
  return getTransactionById(id);
}

async function deleteTransaction(id) {
  const result = await query('DELETE FROM transactions WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new Error(`Transaction ${id} not found`);
}

async function getTransactionById(id) {
  const { rows } = await query('SELECT * FROM transactions WHERE id = $1', [id]);
  return rows[0] || null;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Watchlist CRUD
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function getWatchlist() {
  const { rows } = await query('SELECT * FROM watchlist ORDER BY conviction DESC, ticker ASC');
  return rows;
}

async function addWatchlistItem(data) {
  const { ticker, thesis, conviction = 'MEDIUM', category = 'Other', asset_type = 'stock', dip_threshold = 0.10 } = data;

  if (!ticker) throw new Error('ticker is required');

  // Map string conviction to numeric (DB stores INTEGER 1-5)
  const convictionMap = { HIGH: 5, MEDIUM: 3, LOW: 1 };
  const convictionInt = typeof conviction === 'string'
    ? (convictionMap[conviction.toUpperCase()] ?? 3)
    : conviction;

  const { rows } = await query(
    `INSERT INTO watchlist (user_id, ticker, asset_type, thesis, conviction, category, dip_threshold)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id, ticker) DO UPDATE SET
       thesis = EXCLUDED.thesis,
       conviction = EXCLUDED.conviction,
       category = EXCLUDED.category,
       dip_threshold = EXCLUDED.dip_threshold
     RETURNING *`,
    [1, ticker.toUpperCase(), asset_type, thesis || null, convictionInt, category, dip_threshold]
  );

  return rows[0];
}

async function deleteWatchlistItem(ticker) {
  const result = await query('DELETE FROM watchlist WHERE ticker = $1', [ticker.toUpperCase()]);
  if (result.rowCount === 0) throw new Error(`Watchlist item '${ticker}' not found`);
}

module.exports = {
  computePositions,
  getPortfolioSnapshot,
  getHealthCheck,
  getHistory,
  getDailyChange,
  saveSnapshot,
  getTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getWatchlist,
  addWatchlistItem,
  deleteWatchlistItem,
};
