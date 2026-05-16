/**
 * Reset the database: drop all tables and recreate schema.
 * Run: npm run db:reset (also re-seeds after reset)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { query, initSchema, closePool } = require('./database');

async function reset() {
  console.log('Dropping all tables...');

  // Drop in reverse dependency order
  const tables = [
    'geopolitical_alerts',
    'event_impact_analysis',
    'geopolitical_events',
    'cramer_picks',
    'trade_journal',
    'alerts_log',
    'holdings_cache',
    'portfolio_snapshots',
    'transactions',
    'watchlist',
    'cash_accounts',
    'users',
  ];

  for (const table of tables) {
    await query(`DROP TABLE IF EXISTS ${table} CASCADE`);
  }

  console.log('Recreating schema...');
  await initSchema();

  console.log('✅ Database reset complete');
  await closePool();
}

reset().catch((err) => {
  console.error('❌ Reset failed:', err);
  process.exit(1);
});
