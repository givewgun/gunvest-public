/**
 * Portfolio configuration â€” public example.
 *
 * This is the public template. Real positions belong in
 * `portfolio.local.js` (gitignored). If that file exists at runtime its
 * exports override the defaults here.
 */

const POSITIONS = {
  stocks: [
    { ticker: 'AAPL', shares: 10, avgCost: 150.00, category: 'Mega Tech',     trim2x: false, priority: 1 },
    { ticker: 'MSFT', shares: 5,  avgCost: 300.00, category: 'Mega Tech',     trim2x: false, priority: 2 },
    { ticker: 'NVDA', shares: 8,  avgCost: 120.00, category: 'Semiconductor', trim2x: false, priority: 3 },
    { ticker: 'GLD',  shares: 1,  avgCost: 200.00, category: 'Gold Hedge',    trim2x: false, priority: 4 },
  ],

  crypto: [
    { symbol: 'BTC', qty: 0.01, costThb: 30000, platform: 'Example', strategy: 'DCA' },
  ],

  watchlist: [
    { ticker: 'AVGO', thesis: 'Custom AI chips', conviction: 5, category: 'Core' },
    { ticker: 'MU',   thesis: 'HBM supercycle',   conviction: 5, category: 'Core' },
  ],

  cryptoWatchlist: [
    { symbol: 'SOL', thesis: 'L1 fundamentals', conviction: 4 },
  ],
};

const PROFILE = {
  name: 'Example User',
  age: 30,
  salary: { gross: 0, net: 0, currency: 'USD' },
  monthlyInvestable: 0,
  btcDcaDaily: 0,
  emergencyFund: 0,
  thbUsdRate: 35,
  goal: 1_000_000,
  pivotDate: '2099-01',
};

const ALLOCATION_TARGETS = {
  'Mega Tech':     0.25,
  'Mega Growth':   0.10,
  'Semiconductor': 0.25,
  'AI/Defense':    0.10,
  'Crypto/DeFi':   0.10,
  'Speculative':   0.10,
  'AI Infra':      0.05,
  'Gold Hedge':    0.05,
};

const RULES = {
  trimAt2x: true,
  profitTaking: [
    { gainPct: 0.25, sellPct: 0.25, label: 'Take 25% profit' },
    { gainPct: 0.50, sellPct: 0.25, label: 'Take another 25%' },
    { gainPct: 1.00, sellPct: 0.25, label: 'Take another 25% (2x)' },
    { gainPct: null,  sellPct: 0.25, label: 'Final 25% â€” trailing stop -15%' },
  ],
  maxPositionPct: 0.20,
  specMaxPct: 0.05,
  stopLossSpec: -0.25,
  dailyDropAlert: -0.05,
  btcLowAlert: 60_000,
  btcHighAlert: 90_000,
  rebalanceSchedule: 'quarterly',
};

let exports_ = { POSITIONS, PROFILE, ALLOCATION_TARGETS, RULES };
try {
  // eslint-disable-next-line global-require
  const local = require('./portfolio.local');
  exports_ = { ...exports_, ...local };
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

module.exports = exports_;
