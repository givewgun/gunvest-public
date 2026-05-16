# ADR-006: Geopolitical War Room — Free RSS + GDELT Monitoring with AI Impact Scoring

**Status:** Accepted
**Date:** 2026-03-28

## Context

Geopolitical events — executive orders, military escalations, sanctions, trade wars — are among the highest-impact drivers of market volatility. A portfolio dashboard that lacks geopolitical context forces the user to monitor news separately and manually connect events to market exposure.

The requirements were:
1. Near-real-time monitoring of US government actions (White House, Pentagon, State Department, Congress, Fed Reserve).
2. Dedicated Trump/White House monitoring given the outsized market impact of executive communications.
3. Global conflict and crisis tracking (Middle East, Iran, Europe/Ukraine, Asia-Pacific).
4. Automated Telegram alerts for high-severity events.
5. AI-powered market impact assessment (which sectors, which tickers, which direction).
6. Zero ongoing cost — no paid news API subscriptions.

Options evaluated:

1. **Paid news API** (Bloomberg, Reuters, NewsAPI Pro) — $300+/month. Rejected: disproportionate cost for a personal system.
2. **Web scraping** — violates terms of service and requires constant maintenance as sites change. Rejected.
3. **Free RSS feeds + GDELT** — `.gov` sites publish official RSS feeds; GDELT provides a free, machine-readable global conflict event database; major news outlets (BBC, Al Jazeera, NPR) publish open RSS. Accepted.

## Decision

Build a geopolitical monitoring engine with four layers:

### Layer 1 — RSS Ingestion

Poll free RSS feeds from US government sources and global news outlets on separate cron schedules:

| Group | Sources | Poll Interval |
|-------|---------|---------------|
| `gov` | White House, Pentagon, State Dept, Treasury (Google News proxy), Congress, Fed Reserve | 5 min |
| `trump` | trumpstruth.org (Truth Social mirror), Google News RSS (Trump query) | 15 min |
| `world` | Al Jazeera, BBC World, NPR, GDELT JSON API | 10 min |

### Layer 2 — Deduplication

Each event is SHA256-hashed on `title|source` and stored as `UNIQUE` in SQLite. Repeated RSS polls never insert duplicate rows — they silently fail with `INSERT OR IGNORE`. This eliminates noise without any stateful dedup bookkeeping.

### Layer 3 — Two-Tier Classification

**Tier 1 — Keyword classifier (synchronous, free):** A curated keyword→category/severity/region mapping runs on every ingested event title and assigns category (e.g., `trade`, `conflict`, `nuclear`, `us_executive`), severity (`low`/`medium`/`high`/`critical`), and region. Runs in <1ms with no external calls.

**Tier 2 — Gemini AI enrichment (hourly batch, free tier):** Once per hour, unanalyzed events are sent to Gemini in a single batch prompt requesting structured JSON: `impactScore (1-10)`, `marketDirection`, `affectedSectors[]`, `affectedTickers[]`, `timeHorizon`, `reasoning`. Results are stored in `event_impact_analysis`. Falls back gracefully to keyword-based impact estimation if Gemini is unavailable.

### Layer 4 — Threat Level

Computed on-demand from recent event counts: `score = critical×10 + high×5 + medium×2 + low×0.5`. Maps to five levels: LOW / ELEVATED / HIGH / SEVERE / CRITICAL. Displayed prominently in the War Room dashboard and included in Telegram morning briefs.

### Alert System

Telegram alerts are sent for events with impact score ≥ 7 (configurable via `GEO_ALERT_THRESHOLD` env var). The `geopolitical_alerts` table deduplicates alerts by `(event_id, channel)` — an event can never trigger more than one alert per channel, even across server restarts.

### War Room Dashboard

A dedicated `/war-room` page in the React frontend with four tabs:
- **Home** — sticky left filter panel (threat level, source group, region, category, severity) + paginated event feed showing all events
- **Trump Watch** — events from Trump-related sources only
- **World Events** — filterable world news feed
- **High Impact** — AI-scored events with market intelligence cards

## Consequences

**Advantages:**
- Zero ongoing cost. All sources are free and require no API keys (Gemini free tier is sufficient for hourly batching of ~50 events).
- Graceful degradation at every layer: a single RSS feed failure does not affect other sources; Gemini unavailability falls back to keywords; keyword failure shows raw event data.
- SHA256 dedup means the poller can run aggressively (every 5 minutes for gov sources) without database bloat.
- The two-tier classification means events are immediately usable (keyword scores) while AI enrichment adds depth within the hour.
- GDELT provides a quantified conflict database with global coverage that no single news source matches.

**Trade-offs:**
- RSS feeds are not truly real-time — they are typically updated every 5–15 minutes by the publisher. Breaking events may lag 5–20 minutes vs. a paid wire service.
- `trumpstruth.org` is a third-party Truth Social mirror. It may go offline or change its feed URL without warning.
- Treasury RSS moved to a Google News proxy after the official URL returned 404. Google News RSS is unofficially supported and could break.
- Gemini AI impact scoring runs hourly; new events show only keyword scores for up to 59 minutes before AI enrichment runs.
- Keyword classification is heuristic and can misclassify ambiguous headlines (e.g., "Strike" could be labour or military).

**Mitigation:**
- All source URLs are configurable via environment variables (`WHITEHOUSE_RSS`, `PENTAGON_RSS`, etc.) so broken URLs can be patched without a code deploy.
- If `trumpstruth.org` dies, White House RSS and the Google News Trump query still provide executive action coverage.
- The hourly Gemini batch can be made more frequent if free-tier limits allow.

## Notes

This design intentionally separates concerns: ingestion (Layer 1) knows nothing about analysis (Layer 3); classification (Tier 1) is independent of AI (Tier 2). Each layer can be upgraded or replaced independently. For example, if a paid geopolitical API (e.g., PredictIt, Babel Street) becomes available, it can plug into Layer 1 without changing layers 2–4.
