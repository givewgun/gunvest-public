# ADR-008: Migrate from SQLite to PostgreSQL

**Status:** Accepted
**Date:** 2026-03-28
**Supersedes:** ADR-001 (SQLite decision — database engine portion only; the transaction-based position model from ADR-001 is retained)

## Context

GunVest originally used SQLite (via better-sqlite3) as its primary database. This was appropriate for the initial single-user, zero-config prototype. However, as the system matured, several limitations became apparent:

1. **Deployment friction** — SQLite files in Docker volumes are fragile. PostgreSQL is a first-class citizen on every cloud platform (Render, Railway, Supabase, AWS RDS, etc.), making deployment and managed backups trivial.

2. **Migration support** — SQLite has no built-in migration tooling. Schema changes required a full database reset. PostgreSQL has a mature ecosystem of migration tools (`node-pg-migrate`, `knex`, Prisma).

3. **Multi-user readiness** — The planned addition of Google OAuth authentication and per-user data isolation requires a production-grade database with proper connection pooling, concurrent writes, and row-level security capabilities.

4. **Type safety** — SQLite stores everything as TEXT for dates and REAL for numbers. PostgreSQL's `TIMESTAMPTZ`, `DATE`, `NUMERIC`, and `JSONB` types provide correctness guarantees that eliminate entire classes of bugs.

5. **Future scalability** — While single-user SQLite was adequate, PostgreSQL supports concurrent connections, replication, partitioning, and full-text search without changing the application architecture.

## Decision

Migrate from SQLite (better-sqlite3, synchronous) to PostgreSQL (node-postgres `pg`, async pool) with the following characteristics:

### Database Engine

- **PostgreSQL** via the `pg` npm package with connection pooling (`pg.Pool`)
- Async/await throughout — all database operations return Promises
- Configurable via environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`)

### Schema Changes

- **All financial columns** changed from `REAL` to `NUMERIC(18,8)` for precision
- **All timestamps** changed from `TEXT` to `TIMESTAMPTZ` (timezone-aware)
- **All dates** changed from `TEXT` to `DATE`
- **JSON columns** changed from `TEXT` to `JSONB` (queryable, indexable)
- **Boolean columns** (`was_planned`, `stop_loss_set`, `sent_telegram`) changed from `INTEGER 0/1` to native `BOOLEAN`

### New Tables

- **`users`** — Multi-user identity table with Google OAuth support (`google_id`, `auth_provider`, `is_active`)
- **`holdings_cache`** — Optional materialized position cache (NOT source of truth) for future optimization

### Multi-User Preparation

- Every user-scoped table now includes `user_id INTEGER NOT NULL DEFAULT 1 REFERENCES users(id) ON DELETE CASCADE`
- A default user (id=1) is created at schema initialization for backward compatibility
- Unique constraints updated to be per-user: e.g., `UNIQUE(user_id, ticker)` on watchlist

### Retained from ADR-001

- **Transaction-based position model** — positions computed from ledger at query time, never cached in DB (core architectural principle)
- **FIFO cost basis** — unchanged algorithm, just async queries
- **Computed positions** — `computePositions()` function preserved, only its data access pattern changed

## Consequences

### Advantages

- **Production-ready deployment** — PostgreSQL is supported natively by all major cloud platforms with managed backups, monitoring, and failover
- **Type safety** — `NUMERIC` eliminates floating-point rounding in financial calculations; `TIMESTAMPTZ` ensures correct timezone handling
- **Concurrent access** — Connection pooling supports multiple simultaneous requests, cron jobs, and WebSocket handlers without serialization
- **JSONB querying** — Semi-structured data (event raw JSON, impact analysis arrays) is queryable with PostgreSQL operators
- **Migration path** — Can adopt `node-pg-migrate` or similar tools for future schema changes without data loss
- **Multi-user ready** — `user_id` FK on all tables enables per-user data isolation without schema changes

### Trade-offs

- **External dependency** — PostgreSQL must be installed and running. No longer zero-config. Mitigated by Docker Compose and clear setup instructions.
- **Async complexity** — All database calls are now async. Previously-synchronous route handlers updated to use `async/await`. Net positive for correctness but requires attention during development.
- **NUMERIC string coercion** — PostgreSQL returns `NUMERIC` columns as strings in node-postgres. Service layer must `parseFloat()` where arithmetic is needed.

### Migration Notes

| SQLite | PostgreSQL |
|--------|-----------|
| `INTEGER PRIMARY KEY AUTOINCREMENT` | `SERIAL PRIMARY KEY` |
| `datetime('now')` | `NOW()` |
| `date('now')` | `CURRENT_DATE` |
| `datetime('now', '-7 days')` | `NOW() - INTERVAL '7 days'` |
| `INSERT OR REPLACE INTO ...` | `INSERT ... ON CONFLICT (...) DO UPDATE SET ...` |
| `INSERT OR IGNORE INTO ...` | `INSERT ... ON CONFLICT (...) DO NOTHING` |
| `result.lastInsertRowid` | `RETURNING *` clause |
| `db.prepare(sql).all()` | `pool.query(sql, params)` → `result.rows` |
| `db.transaction(fn)()` | `BEGIN` / `COMMIT` / `ROLLBACK` via `withTransaction()` |

## Notes

The transaction-based position model (ADR-001's core decision) remains unchanged. This ADR supersedes only the _database engine_ choice from ADR-001. The principle that positions are computed, not stored, continues to hold.
