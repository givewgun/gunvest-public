/**
 * Seed database with example transactions.
 * Run: npm run db:seed
 *
 * For real data, create `seed.local.js` in this directory exporting
 * `txns` and/or `watchlist` arrays. It is gitignored.
 */
require('dotenv').config();
const { query, withTransaction, initSchema, closePool } = require('./database');

const exampleTxns = [
  { type: 'BUY', ticker: 'AAPL', shares: 10, price: 150.00, date: '2025-01-15', notes: 'Example' },
  { type: 'BUY', ticker: 'MSFT', shares: 5,  price: 300.00, date: '2025-02-01', notes: 'Example' },
  { type: 'BUY', ticker: 'NVDA', shares: 8,  price: 120.00, date: '2025-03-01', notes: 'Example' },
  { type: 'BUY', ticker: 'GLD',  shares: 1,  price: 200.00, date: '2025-04-01', notes: 'Example hedge' },
  { type: 'BUY', ticker: 'BTC', asset_type: 'crypto', shares: 0.01, price: 60000, currency: 'USD', date: '2025-05-01', notes: 'Example DCA' },
];

const exampleWatchlist = [
  { ticker: 'AVGO', thesis: 'Custom AI chips', conviction: 5, category: 'Core AI', dip_threshold: 0.08 },
  { ticker: 'MU',   thesis: 'HBM supercycle',   conviction: 5, category: 'Semiconductor', dip_threshold: 0.08 },
];

let txns = exampleTxns;
let wl   = exampleWatchlist;
try {
  // eslint-disable-next-line global-require
  const local = require('./seed.local');
  if (Array.isArray(local.txns))      txns = local.txns;
  if (Array.isArray(local.watchlist)) wl   = local.watchlist;
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

async function seed() {
  await initSchema();

  await withTransaction(async (client) => {
    await client.query('DELETE FROM trade_journal');
    await client.query('DELETE FROM alerts_log');
    await client.query('DELETE FROM holdings_cache');
    await client.query('DELETE FROM portfolio_snapshots');
    await client.query('DELETE FROM transactions');
    await client.query('DELETE FROM watchlist');
    await client.query('DELETE FROM cash_accounts');

    await client.query(
      `INSERT INTO cash_accounts (user_id, currency, balance) VALUES (1, 'USD', 0)`
    );

    for (const txn of txns) {
      const computedAmount = txn.amount !== undefined ? txn.amount :
        (txn.type === 'BUY' ? -(txn.shares * txn.price) : txn.shares * txn.price);

      await client.query(
        `INSERT INTO transactions (user_id, type, ticker, asset_type, shares, price, fees, amount, currency, notes, date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          1,
          txn.type,
          txn.ticker || null,
          txn.asset_type || 'stock',
          txn.shares || null,
          txn.price || null,
          txn.fees || 0,
          computedAmount,
          txn.currency || 'USD',
          txn.notes || null,
          txn.date,
        ]
      );
    }

    for (const w of wl) {
      await client.query(
        `INSERT INTO watchlist (user_id, ticker, asset_type, thesis, conviction, category, dip_threshold)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id, ticker) DO NOTHING`,
        [1, w.ticker, w.asset_type || 'stock', w.thesis, w.conviction, w.category, w.dip_threshold]
      );
    }
  });

  const txnCount = await query('SELECT count(*) as n FROM transactions');
  const wlCount  = await query('SELECT count(*) as n FROM watchlist');

  console.log('Database seeded successfully');
  console.log(`   Transactions: ${txnCount.rows[0].n}`);
  console.log(`   Watchlist:    ${wlCount.rows[0].n}`);

  await closePool();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
