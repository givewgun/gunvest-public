# GunVest â€” Database Design Document

**Version:** 2.0 (PostgreSQL)
**Author:** Example User
**Last updated:** 2026-03-28

---

## 1. Overview

GunVest uses **PostgreSQL** as its primary data store. The schema is designed around a **transaction-based ledger** model â€” portfolio positions are never stored directly but always computed from the transaction history using FIFO cost basis. This ensures consistency and auditability.

The schema is **multi-user ready**: every user-owned table includes a `user_id` foreign key referencing the `users` table. Currently a single default user (id=1) is used, but the schema supports Google OAuth and multi-tenant isolation when authentication is added.

---

## 2. Connection & Configuration

| Parameter | Env Variable | Default |
|-----------|-------------|---------|
| Host | `DB_HOST` | `localhost` |
| Port | `DB_PORT` | `5432` |
| Database | `DB_NAME` | `gunvest` |
| User | `DB_USER` | `postgres` |
| Password | `DB_PASSWORD` | (required) |
| Pool Max | `DB_POOL_MAX` | `10` |

Connection pooling is managed by `node-postgres` (`pg.Pool`). The pool is initialized lazily on first query and shared across all services.

---

## 3. Entity-Relationship Diagram

```
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚     users        â”‚
â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
â”‚ id (PK)         â”‚â—„â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ email (UNIQUE)  â”‚                                        â”‚
â”‚ display_name    â”‚                                        â”‚
â”‚ google_id       â”‚                                        â”‚
â”‚ auth_provider   â”‚                                        â”‚
â”‚ is_active       â”‚                                        â”‚
â”‚ created_at      â”‚                                        â”‚
â”‚ updated_at      â”‚                                        â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜                                        â”‚
         â”‚                                                  â”‚
         â”‚ 1:N                                              â”‚
         â–¼                                                  â”‚
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚  transactions    â”‚    â”‚ portfolio_       â”‚    â”‚   watchlist        â”‚
â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚    â”‚ snapshots        â”‚    â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
â”‚ id (PK)         â”‚    â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚    â”‚ id (PK)           â”‚
â”‚ user_id (FK)    â”‚    â”‚ id (PK)          â”‚    â”‚ user_id (FK)      â”‚
â”‚ type            â”‚    â”‚ user_id (FK)     â”‚    â”‚ ticker (UQ w/user)â”‚
â”‚ ticker          â”‚    â”‚ date (UQ w/user) â”‚    â”‚ asset_type        â”‚
â”‚ asset_type      â”‚    â”‚ total_value_usd  â”‚    â”‚ thesis            â”‚
â”‚ shares          â”‚    â”‚ stocks_value     â”‚    â”‚ conviction (1-5)  â”‚
â”‚ price           â”‚    â”‚ crypto_value_usd â”‚    â”‚ category          â”‚
â”‚ fees            â”‚    â”‚ cash_usd         â”‚    â”‚ dip_threshold     â”‚
â”‚ amount          â”‚    â”‚ unrealized_pl    â”‚    â”‚ added_at          â”‚
â”‚ currency        â”‚    â”‚ snapshot_json    â”‚    â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
â”‚ notes           â”‚    â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
â”‚ date            â”‚
â”‚ created_at      â”‚          â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â””â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”˜          â”‚  cash_accounts    â”‚
         â”‚                   â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
         â”‚ 1:N (optional)    â”‚ id (PK)          â”‚
         â–¼                   â”‚ user_id (FK)     â”‚
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”          â”‚ currency         â”‚
â”‚  trade_journal   â”‚          â”‚ balance          â”‚
â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚          â”‚ updated_at       â”‚
â”‚ id (PK)         â”‚          â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
â”‚ user_id (FK)    â”‚
â”‚ transaction_id  â”‚          â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ ticker          â”‚          â”‚  alerts_log       â”‚
â”‚ emotion_score   â”‚          â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
â”‚ was_planned     â”‚          â”‚ id (PK)          â”‚
â”‚ stop_loss_set   â”‚          â”‚ user_id (FK)     â”‚
â”‚ thesis          â”‚          â”‚ type             â”‚
â”‚ outcome_notes   â”‚          â”‚ ticker           â”‚
â”‚ created_at      â”‚          â”‚ message          â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜          â”‚ severity         â”‚
                             â”‚ sent_telegram    â”‚
                             â”‚ created_at       â”‚
                             â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜

â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ cramer_picks     â”‚    â”‚ geopolitical_events   â”‚    â”‚ holdings_cache       â”‚
â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚    â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚    â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
â”‚ id (PK)         â”‚    â”‚ id (PK)              â”‚    â”‚ id (PK)             â”‚
â”‚ ticker          â”‚    â”‚ source               â”‚    â”‚ user_id (FK)        â”‚
â”‚ recommendation  â”‚    â”‚ source_url           â”‚    â”‚ ticker (UQ w/user)  â”‚
â”‚ inverse         â”‚    â”‚ title                â”‚    â”‚ asset_type          â”‚
â”‚ source_title    â”‚    â”‚ summary              â”‚    â”‚ shares              â”‚
â”‚ source_url      â”‚    â”‚ category             â”‚    â”‚ avg_cost            â”‚
â”‚ episode_date    â”‚    â”‚ severity             â”‚    â”‚ total_cost          â”‚
â”‚ fetched_at      â”‚    â”‚ region               â”‚    â”‚ realized_pl         â”‚
â”‚ UQ(ticker,date) â”‚    â”‚ published_at         â”‚    â”‚ dividends           â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜    â”‚ fetched_at           â”‚    â”‚ currency            â”‚
                       â”‚ dedup_hash (UNIQUE)  â”‚    â”‚ updated_at          â”‚
                       â”‚ raw_json (JSONB)     â”‚    â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                       â””â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
                               â”‚
                    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
                    â”‚ 1:1      â”‚              â”‚ 1:N
                    â–¼          â”‚              â–¼
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”      â”‚    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ event_impact_analysis  â”‚      â”‚    â”‚ geopolitical_alerts  â”‚
â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚      â”‚    â”‚â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”‚
â”‚ id (PK)               â”‚      â”‚    â”‚ id (PK)             â”‚
â”‚ event_id (FK, UNIQUE) â”‚â—„â”€â”€â”€â”€â”€â”˜    â”‚ event_id (FK)       â”‚
â”‚ impact_score (1-10)   â”‚           â”‚ channel             â”‚
â”‚ market_direction      â”‚           â”‚ sent_at             â”‚
â”‚ affected_sectors      â”‚           â”‚ UQ(event_id,channel)â”‚
â”‚ affected_tickers      â”‚           â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
â”‚ time_horizon          â”‚
â”‚ reasoning             â”‚
â”‚ analyzed_at           â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

---

## 4. Table Details

### 4.1 `users`

Multi-user identity table. Supports Google OAuth (via `google_id`) and local auth.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `SERIAL` | PK | Auto-incrementing user ID |
| `email` | `TEXT` | UNIQUE | User email address |
| `display_name` | `TEXT` | | Human-readable name |
| `avatar_url` | `TEXT` | | Profile picture URL |
| `google_id` | `TEXT` | UNIQUE | Google OAuth subject ID |
| `auth_provider` | `TEXT` | NOT NULL, DEFAULT 'local' | 'local', 'google' |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT true | Soft-delete flag |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT NOW() | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT NOW() | |

### 4.2 `transactions`

**Source of truth** for all portfolio positions. Positions are computed from this table â€” never cached directly in the database.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `SERIAL` | PK | |
| `user_id` | `INTEGER` | FK â†’ users, NOT NULL, DEFAULT 1 | Owner |
| `type` | `TEXT` | NOT NULL, CHECK IN list | BUY, SELL, DEPOSIT, WITHDRAW, DIVIDEND, SPLIT |
| `ticker` | `TEXT` | | Stock/crypto symbol (e.g., AAPL, BTC) |
| `asset_type` | `TEXT` | NOT NULL, DEFAULT 'stock', CHECK | stock, crypto, cash |
| `shares` | `NUMERIC(18,8)` | | Quantity (supports fractional crypto) |
| `price` | `NUMERIC(18,8)` | | Per-share price at execution |
| `fees` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Transaction fees |
| `amount` | `NUMERIC(18,8)` | | Total dollar amount (negative for buys) |
| `currency` | `TEXT` | NOT NULL, DEFAULT 'USD' | Transaction currency |
| `notes` | `TEXT` | | Human notes |
| `date` | `DATE` | NOT NULL, DEFAULT CURRENT_DATE | Transaction date |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT NOW() | Record creation time |

### 4.3 `portfolio_snapshots`

Daily portfolio value snapshots for historical charting. One row per user per day.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `SERIAL` | PK | |
| `user_id` | `INTEGER` | FK â†’ users, NOT NULL | |
| `date` | `DATE` | NOT NULL, UNIQUE(user_id, date) | Snapshot date |
| `total_value_usd` | `NUMERIC(18,2)` | NOT NULL | Total portfolio value |
| `stocks_value` | `NUMERIC(18,2)` | | Stock positions value |
| `crypto_value_usd` | `NUMERIC(18,2)` | | Crypto positions value |
| `cash_usd` | `NUMERIC(18,2)` | | Cash balance |
| `unrealized_pl` | `NUMERIC(18,2)` | | Unrealized P&L |
| `snapshot_json` | `JSONB` | | Full snapshot data |

### 4.4 `watchlist`

Tickers the user is watching but hasn't bought yet. Includes investment thesis and conviction level.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `SERIAL` | PK | |
| `user_id` | `INTEGER` | FK â†’ users, NOT NULL | |
| `ticker` | `TEXT` | NOT NULL, UNIQUE(user_id, ticker) | Symbol |
| `asset_type` | `TEXT` | NOT NULL, DEFAULT 'stock' | |
| `thesis` | `TEXT` | | Investment thesis |
| `conviction` | `INTEGER` | CHECK 1-5, DEFAULT 3 | 1=Low, 3=Medium, 5=High |
| `category` | `TEXT` | | Sector category |
| `dip_threshold` | `NUMERIC(5,4)` | DEFAULT 0.10 | Buy trigger (10% dip) |
| `added_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT NOW() | |

### 4.5 `holdings_cache`

**Optional materialized cache** of current positions. NOT the source of truth â€” always recomputed from `transactions`. Useful for fast dashboard loads without recomputing FIFO on every request.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `SERIAL` | PK | |
| `user_id` | `INTEGER` | FK â†’ users, NOT NULL | |
| `ticker` | `TEXT` | NOT NULL, UNIQUE(user_id, ticker) | |
| `asset_type` | `TEXT` | NOT NULL, DEFAULT 'stock' | |
| `shares` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Current share count |
| `avg_cost` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Average cost basis |
| `total_cost` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Total cost basis |
| `realized_pl` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Realized P&L |
| `dividends` | `NUMERIC(18,8)` | NOT NULL, DEFAULT 0 | Total dividends received |
| `currency` | `TEXT` | NOT NULL, DEFAULT 'USD' | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, DEFAULT NOW() | Last recomputation time |

### 4.6 `trade_journal`, `alerts_log`, `cash_accounts`

Supporting tables for trade psychology tracking, alert history, and cash balance management. See schema in [database.js](../backend/src/db/database.js) for full column definitions.

### 4.7 `cramer_picks`

Inverse Cramer tracker. Stores Jim Cramer's Lightning Round recommendations with their inverse signal.

- **Dedup:** `UNIQUE(ticker, episode_date)` â€” one pick per ticker per episode.
- **Upsert:** `ON CONFLICT ... DO UPDATE` overwrites if a newer extraction provides updated data.

### 4.8 `geopolitical_events` + `event_impact_analysis` + `geopolitical_alerts`

Geopolitical War Room tables. Events are ingested from RSS/GDELT, deduplicated via SHA-256 hash, analyzed by AI for market impact, and alerted via Telegram.

- **Dedup:** `dedup_hash = SHA256(title|source)` stored as `UNIQUE`.
- **JSONB columns:** `raw_json`, `affected_sectors`, `affected_tickers` use PostgreSQL's native JSONB for efficient querying.
- **Cascade deletes:** Impact analysis and alerts are cascade-deleted when the parent event is removed.

---

## 5. Design Decisions

### 5.1 Transaction-Based Position Model

Positions are **never stored** â€” they are always computed at query time from the `transactions` table using FIFO cost basis. This eliminates stale-state bugs and ensures the transaction ledger is always the single source of truth.

**Trade-off:** CPU cost scales with transaction count (~50ms for 1000 transactions). For the current scale (<100 transactions), this is negligible. The `holdings_cache` table exists as an escape hatch for when this becomes a concern.

### 5.2 NUMERIC Over REAL/FLOAT

All financial values use `NUMERIC(18,8)` instead of `REAL`/`FLOAT` to avoid floating-point rounding errors that can compound in portfolio calculations. This is critical for accurate P&L tracking.

### 5.3 Multi-User Ready Schema

Every user-scoped table includes a `user_id` FK with `DEFAULT 1` for backward compatibility. The `users` table supports Google OAuth (`google_id` column) and soft-delete (`is_active`). Adding authentication requires only a middleware layer â€” no schema changes.

### 5.4 JSONB for Semi-Structured Data

PostgreSQL JSONB is used for:
- `portfolio_snapshots.snapshot_json` â€” flexible snapshot metadata
- `geopolitical_events.raw_json` â€” raw RSS/GDELT source data
- `event_impact_analysis.affected_sectors/tickers` â€” variable-length arrays

This avoids the need for junction tables while maintaining queryability via PostgreSQL's `@>`, `?`, and `->` operators.

### 5.5 TIMESTAMPTZ Over TEXT

All timestamps use `TIMESTAMPTZ` (timestamp with timezone) instead of SQLite's TEXT dates. This ensures correct timezone handling across deployments and enables native PostgreSQL interval arithmetic (e.g., `NOW() - INTERVAL '7 days'`).

---

## 6. Indexes

| Index | Table | Columns | Purpose |
|-------|-------|---------|---------|
| `idx_txn_user_id` | transactions | user_id | Filter by user |
| `idx_txn_ticker` | transactions | ticker | Position lookup |
| `idx_txn_date` | transactions | date | Date range queries |
| `idx_txn_type` | transactions | type | Filter by transaction type |
| `idx_snapshots_user_date` | portfolio_snapshots | user_id, date | Chart queries |
| `idx_watchlist_user_id` | watchlist | user_id | User watchlist |
| `idx_cramer_ticker` | cramer_picks | ticker | Ticker lookup |
| `idx_cramer_date` | cramer_picks | episode_date | Date filtering |
| `idx_geo_events_category` | geopolitical_events | category | War Room filters |
| `idx_geo_events_severity` | geopolitical_events | severity | Severity queries |
| `idx_geo_events_published` | geopolitical_events | published_at | Recency queries |
| `idx_geo_events_region` | geopolitical_events | region | Region summaries |
| `idx_geo_impact_score` | event_impact_analysis | impact_score | High-impact filtering |
| `idx_holdings_cache_user` | holdings_cache | user_id | Holdings lookup |
| `idx_alerts_log_user` | alerts_log | user_id | Alert history |
| `idx_trade_journal_user` | trade_journal | user_id | Journal lookup |

---

## 7. Migration Path

### From SQLite

The migration from SQLite to PostgreSQL involved:

1. **Syntax changes:** `AUTOINCREMENT` â†’ `SERIAL`, `datetime('now')` â†’ `NOW()`, `INSERT OR REPLACE` â†’ `ON CONFLICT ... DO UPDATE`, `INSERT OR IGNORE` â†’ `ON CONFLICT ... DO NOTHING`
2. **Async conversion:** All database operations changed from synchronous (better-sqlite3) to async (pg Pool)
3. **Type upgrades:** `REAL` â†’ `NUMERIC(18,8)`, `TEXT` dates â†’ `TIMESTAMPTZ`/`DATE`, `TEXT` JSON â†’ `JSONB`
4. **Schema additions:** `users` table, `user_id` FKs, `holdings_cache` table

### Future Migrations

For future schema changes, consider adding a migrations framework like `node-pg-migrate` or `knex`. The current approach uses `CREATE TABLE IF NOT EXISTS` which is safe for additive changes but cannot handle column modifications.

---

## 8. Backup & Recovery

```bash
# Full database dump
pg_dump -U postgres gunvest > gunvest_backup.sql

# Restore from dump
psql -U postgres gunvest < gunvest_backup.sql

# Data-only dump (no schema)
pg_dump -U postgres --data-only gunvest > gunvest_data.sql
```

For production, configure `pg_basebackup` or use your hosting provider's automated backup (e.g., Render, Railway, Supabase).
