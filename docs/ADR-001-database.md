# ADR-001: Use SQLite with Transaction-Based Portfolio Computation

**Status:** Superseded (database engine portion) by [ADR-008](ADR-008-postgres-migration.md). The transaction-based position model remains in effect.

## Context

GunVest is a single-user portfolio management application requiring persistent storage of investment transactions and real-time position calculation. The database must reliably track buy/sell events across multiple asset classes (stocks, crypto, options) and derive portfolio state from this transaction history.

Early prototypes considered PostgreSQL for scalability, JSON file storage for simplicity, and in-memory databases for speed. However, the single-user constraint and need for portable, zero-configuration deployment warranted a more pragmatic approach.

The critical architectural question was whether to store pre-computed positions (requiring cache invalidation logic) or derive them on-demand from immutable transactions (simpler state management, guaranteed consistency).

## Decision

Adopt SQLite as the primary database with the following characteristics:

1. **Synchronous API**: Use the better-sqlite3 npm package for blocking, synchronous queries rather than async pools. Single-user workload has no concurrency pressure.

2. **Transaction Model**: Never store computed positions. Instead, positions are always calculated at query time by summing BUY transactions, subtracting SELL transactions, and retrieving current lot assignments via FIFO cost basis.

3. **Durability**: Enable Write-Ahead Logging (WAL) mode to improve write performance and allow concurrent reads during writes.

4. **Portability**: Keep the SQLite file in the project root or data directory, enabling single-file backups and easy migration to new machines.

## Consequences

**Advantages:**
- Zero database configuration or external service required. The container and local development environment use identical setup.
- Single .db file is trivial to backup, version control, or archive.
- better-sqlite3 is thread-safe and significantly faster than node-sqlite3 for synchronous workloads.
- Computed positions eliminate stale-state bugs; the source of truth is always the transaction ledger.
- Clear migration path to PostgreSQL if multi-user authentication or complex sharing is added later.

**Trade-offs:**
- Position calculation CPU cost is non-negligible with >10k transactions. Benchmarks show ~50ms for full portfolio recalculation at 1000 transactions; acceptable for this use case.
- No built-in replication or clustering. Single points of failure exist, but acceptable for personal finance tool.
- Concurrent writes from multiple processes will serialize. Again, not a concern for single-user.

**Mitigation:**
- If CPU cost becomes prohibitive, add an in-memory cache layer (Memcached) or materialized view pattern without changing the SQLite schema.
- If multi-user is required, migrate to PostgreSQL, keeping the same transaction-based position model.

## Notes

The transaction-based approach is the core architectural decision. The choice of SQLite over PostgreSQL is a consequence of that decision, not the other way around.
