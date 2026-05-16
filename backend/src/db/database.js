const { Pool } = require('pg');
const config = require('../config');
const logger = require('../utils/logger');

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({
      host: config.db.host,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
      max: config.db.poolMax,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
    pool.on('error', (err) => {
      logger.error('Unexpected PostgreSQL pool error:', err);
    });
  }
  return pool;
}

/**
 * Run a single query against the pool.
 * @param {string} text - SQL query (use $1, $2, ... for parameters)
 * @param {Array} params - Parameter values
 * @returns {Promise<import('pg').QueryResult>}
 */
async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Get a client from the pool for transaction use.
 * Caller MUST call client.release() when done.
 */
async function getClient() {
  return getPool().connect();
}

/**
 * Run a function inside a database transaction.
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function withTransaction(fn) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Initialize the database schema. Creates all tables if they don't exist.
 * Should be called once at application startup.
 */
async function initSchema() {
  await query(`
    -- ══════════════════════════════════════════════════════════════════════
    -- Users (future: Google OAuth / multi-user)
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE,
      display_name TEXT,
      avatar_url TEXT,
      google_id TEXT UNIQUE,
      auth_provider TEXT NOT NULL DEFAULT 'local',
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Insert a default user for the current single-user setup
    INSERT INTO users (id, email, display_name, auth_provider)
    VALUES (1, 'default@gunvest.local', 'Gun', 'local')
    ON CONFLICT (id) DO NOTHING;

    -- ══════════════════════════════════════════════════════════════════════
    -- Cash accounts
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS cash_accounts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      currency TEXT NOT NULL DEFAULT 'USD',
      balance NUMERIC(18,8) NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- All portfolio transactions (source of truth for positions)
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('BUY','SELL','DEPOSIT','WITHDRAW','DIVIDEND','SPLIT')),
      ticker TEXT,
      asset_type TEXT NOT NULL DEFAULT 'stock' CHECK(asset_type IN ('stock','crypto','cash')),
      shares NUMERIC(18,8),
      price NUMERIC(18,8),
      fees NUMERIC(18,8) NOT NULL DEFAULT 0,
      amount NUMERIC(18,8),
      currency TEXT NOT NULL DEFAULT 'USD',
      notes TEXT,
      date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Portfolio snapshots (daily history for charts)
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS portfolio_snapshots (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      date DATE NOT NULL,
      total_value_usd NUMERIC(18,2) NOT NULL,
      stocks_value NUMERIC(18,2),
      crypto_value_usd NUMERIC(18,2),
      cash_usd NUMERIC(18,2),
      unrealized_pl NUMERIC(18,2),
      snapshot_json JSONB,
      UNIQUE(user_id, date)
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Watchlist
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS watchlist (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      ticker TEXT NOT NULL,
      asset_type TEXT NOT NULL DEFAULT 'stock',
      thesis TEXT,
      conviction INTEGER DEFAULT 3 CHECK(conviction BETWEEN 1 AND 5),
      category TEXT,
      dip_threshold NUMERIC(5,4) DEFAULT 0.10,
      added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, ticker)
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Trade journal
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS trade_journal (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
      ticker TEXT,
      emotion_score INTEGER CHECK(emotion_score BETWEEN 1 AND 10),
      was_planned BOOLEAN DEFAULT false,
      stop_loss_set BOOLEAN DEFAULT false,
      thesis TEXT,
      outcome_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Alerts log
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS alerts_log (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      ticker TEXT,
      message TEXT NOT NULL,
      severity TEXT DEFAULT 'info',
      sent_telegram BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Cramer picks (Inverse Cramer tracker)
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS cramer_picks (
      id SERIAL PRIMARY KEY,
      ticker TEXT NOT NULL,
      recommendation TEXT NOT NULL CHECK(recommendation IN ('BUY', 'SELL', 'HOLD')),
      inverse TEXT NOT NULL CHECK(inverse IN ('BUY', 'SELL', 'HOLD')),
      source_title TEXT,
      source_url TEXT,
      episode_date DATE,
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(ticker, episode_date)
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Geopolitical events
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS geopolitical_events (
      id SERIAL PRIMARY KEY,
      source TEXT NOT NULL,
      source_url TEXT,
      title TEXT NOT NULL,
      summary TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      severity TEXT NOT NULL DEFAULT 'low',
      region TEXT DEFAULT 'global',
      published_at TIMESTAMPTZ,
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      dedup_hash TEXT NOT NULL UNIQUE,
      raw_json JSONB
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- AI impact analysis
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS event_impact_analysis (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL UNIQUE REFERENCES geopolitical_events(id) ON DELETE CASCADE,
      impact_score INTEGER NOT NULL CHECK(impact_score BETWEEN 1 AND 10),
      market_direction TEXT CHECK(market_direction IN ('bullish', 'bearish', 'neutral')),
      affected_sectors JSONB,
      affected_tickers JSONB,
      time_horizon TEXT,
      reasoning TEXT,
      analyzed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Geopolitical alerts sent (dedup tracking)
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS geopolitical_alerts (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES geopolitical_events(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'telegram',
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(event_id, channel)
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Holdings cache (optional: materialized view of current positions)
    -- Populated by application logic, NOT source of truth
    -- ══════════════════════════════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS holdings_cache (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ticker TEXT NOT NULL,
      asset_type TEXT NOT NULL DEFAULT 'stock',
      shares NUMERIC(18,8) NOT NULL DEFAULT 0,
      avg_cost NUMERIC(18,8) NOT NULL DEFAULT 0,
      total_cost NUMERIC(18,8) NOT NULL DEFAULT 0,
      realized_pl NUMERIC(18,8) NOT NULL DEFAULT 0,
      dividends NUMERIC(18,8) NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, ticker)
    );

    -- ══════════════════════════════════════════════════════════════════════
    -- Indexes
    -- ══════════════════════════════════════════════════════════════════════
    CREATE INDEX IF NOT EXISTS idx_txn_user_id ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_txn_ticker ON transactions(ticker);
    CREATE INDEX IF NOT EXISTS idx_txn_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_txn_type ON transactions(type);
    CREATE INDEX IF NOT EXISTS idx_snapshots_user_date ON portfolio_snapshots(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_watchlist_user_id ON watchlist(user_id);
    CREATE INDEX IF NOT EXISTS idx_cramer_ticker ON cramer_picks(ticker);
    CREATE INDEX IF NOT EXISTS idx_cramer_date ON cramer_picks(episode_date);
    CREATE INDEX IF NOT EXISTS idx_geo_events_category ON geopolitical_events(category);
    CREATE INDEX IF NOT EXISTS idx_geo_events_severity ON geopolitical_events(severity);
    CREATE INDEX IF NOT EXISTS idx_geo_events_published ON geopolitical_events(published_at);
    CREATE INDEX IF NOT EXISTS idx_geo_events_region ON geopolitical_events(region);
    CREATE INDEX IF NOT EXISTS idx_geo_impact_score ON event_impact_analysis(impact_score);
    CREATE INDEX IF NOT EXISTS idx_holdings_cache_user ON holdings_cache(user_id);
    CREATE INDEX IF NOT EXISTS idx_alerts_log_user ON alerts_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_trade_journal_user ON trade_journal(user_id);

    -- Reset the users sequence to avoid conflict with default user
    SELECT setval('users_id_seq', GREATEST((SELECT MAX(id) FROM users), 1));
  `);
}

/**
 * Gracefully shut down the pool (for clean process exit).
 */
async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { getPool, query, getClient, withTransaction, initSchema, closePool };
