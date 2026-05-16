# ADR-003: RESTful API with Service-Layer Pattern and Graceful Degradation

**Status:** Accepted

## Context

GunVest requires integration with multiple external data sources: market pricing (Alpha Vantage), news feeds (Finnhub), sentiment data (StockTwits, Reddit), macroeconomic indicators (FRED API), and crypto data (CoinGecko). Each API has different reliability, rate limits, authentication requirements, and latency characteristics.

A naive approach would tightly couple route handlers to external API calls, creating brittle code that fails entirely when any single source is unavailable. Additionally, redundant calls to the same external API would exceed rate limits quickly.

The design must balance data completeness with robustness.

## Decision

Implement a RESTful API with the following architecture:

1. **Service Layer**: Create isolated service modules (`priceService.ts`, `newsService.ts`, `sentimentService.ts`, etc.). Each service owns caching logic, rate-limiting, and fallback to mock data.

2. **Route Pattern**: Routes are thin—they validate input, call the appropriate service, and return JSON. No business logic in routes.

3. **No Circular Dependencies**: Services may call other services, but only in one direction. A market price service may call an alert service, but never vice versa.

4. **Built-In Caching**: Each service implements TTL-based in-memory caching using a simple `Map` with expiration timestamps. For example, stock prices are cached for 60 seconds, news for 300 seconds.

5. **Graceful Degradation**: When an external API is unavailable or rate-limited, the service returns mock data (last known value or synthetic data) rather than erroring. The frontend receives complete responses with no network awareness.

6. **Transaction & Watchlist CRUD**: Only the transaction and watchlist endpoints access SQLite directly. All other endpoints route through services.

## Consequences

**Advantages:**
- Single external API failure is invisible to the frontend. A user with a watchlist still sees prices (yesterday's cached values) even if Alpha Vantage is down.
- Rate limiting is centralized in each service. Adding a new data source means writing a single new service file without touching existing code.
- Services are independently testable. Mock the external API calls and verify that caching and degradation work correctly.
- Clear separation of concerns reduces debugging time.

**Trade-offs:**
- Mock data is stale by definition. However, the frontend displays data freshness indicators (e.g., "prices updated 5 minutes ago"), informing users when real data is unavailable.
- In-memory caching is lost on server restart. Adding Redis would solve this but adds operational complexity.
- No API versioning. For a single-user app this is acceptable; versioning can be added when the API is public.

**Mitigation:**
- Implement service health checks (e.g., `/api/health` endpoint) that test each external API and report their status.
- Add structured logging so that cache misses and fallback activations are observable in production.
- If in-memory caching becomes a bottleneck, introduce Redis without changing the service interface.

## Notes

The service-layer pattern is borrowed from enterprise backend design but scaled down for single-user simplicity. The key insight is that graceful degradation prevents the UX from being held hostage by third-party API reliability.
