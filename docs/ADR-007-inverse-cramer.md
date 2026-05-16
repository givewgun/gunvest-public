# ADR-007: Inverse Cramer — YouTube + Gemini AI Pick Extraction

**Status:** Accepted
**Date:** 2026-03-28

## Context

Jim Cramer's Mad Money Lightning Round is a nightly segment where Cramer gives rapid-fire buy/sell/hold recommendations on viewer-requested stocks. A well-documented phenomenon ("Inverse Cramer") holds that trading against his recommendations has historically outperformed following them. Whether this edge is real or noise, the inverse signal is worth tracking as a contrarian indicator alongside fundamental analysis.

The challenge is that Lightning Round picks are not published in structured form. They are spoken on television, occasionally summarised in show notes, and referenced in YouTube video transcripts/descriptions.

Options evaluated:

1. **Manual data entry** — Impractical: Cramer covers 10–30 tickers per episode, 5 nights/week.
2. **Paid data service** — No known API exists specifically for Cramer picks at a reasonable price.
3. **YouTube Data API + AI transcript extraction** — YouTube provides free access to video metadata and captions for public videos. Gemini AI can extract structured ticker + recommendation pairs from unstructured text. Accepted.

## Decision

Build an automated pick extraction pipeline:

### Step 1 — YouTube Video Discovery

Use the YouTube Data API v3 to search for Mad Money Lightning Round videos published in the last 7 days on the CNBC channel. The search query targets Lightning Round specifically to avoid pulling full Mad Money episodes (which contain analysis, not just picks).

**Cost:** YouTube Data API uses a quota system (10,000 units/day free). A search costs 100 units; fetching video details costs ~3 units per video. Daily polling of ~5 videos costs ~115 units, well within the free tier.

### Step 2 — Text Extraction

Fetch video descriptions and auto-generated captions (where available) to build a text corpus for analysis.

### Step 3 — Gemini AI Pick Extraction

Send the text to Gemini with a structured prompt that:
- Defines buy/sell/hold signal keywords precisely (e.g., "buy buy buy", "I like it", "don't sell" → BUY; "sell sell sell", "get out", "avoid" → SELL)
- Requests output as a strict JSON array: `[{"ticker": "AAPL", "recommendation": "BUY"}]`
- Instructs the model to only include tickers with a *clear* Cramer signal (no guesses)

### Step 4 — Inverse Mapping + Dedup Storage

The inverse map is trivially simple: `BUY → SELL`, `SELL → BUY`, `HOLD → HOLD`. Each pick is stored in `cramer_picks` with a `dedup_hash = SHA256(ticker|date|recommendation)` as UNIQUE to prevent duplicate picks from re-runs or repeated API calls.

### Step 5 — Static Seed Fallback

When `YOUTUBE_API_KEY` is not configured, the service loads a static seed dataset of recent known picks. This ensures the page is functional immediately after setup, with live picks populating once the API key is added.

### Frontend

The `/inverse-cramer` page displays:
- All stored picks with inverse signal badges (colour-coded: BUY=green, SELL=red, HOLD=gray)
- Per-ticker history (multiple picks over time)
- Aggregate stats (total picks, BUY vs SELL distribution, recent picks count)
- Manual refresh button triggering `POST /api/cramer/refresh`

## Consequences

**Advantages:**
- Fully automated once `YOUTUBE_API_KEY` is set. No manual data entry.
- YouTube free tier (10,000 units/day) is ~86x the daily usage requirement.
- Gemini AI extraction is more accurate than regex parsing for spoken-word transcripts with colloquial phrases.
- SHA256 dedup means the refresh endpoint is safe to call repeatedly without bloating the database.
- The inverse signal computation is deterministic and transparent — the user can verify any pick.

**Trade-offs:**
- Auto-generated YouTube captions have transcription errors, especially for ticker symbols (e.g., "NVIDIA" vs "NVDA", "Apple" vs "AAPL"). Gemini is prompted to handle common name→ticker resolution but may miss obscure tickers.
- If CNBC changes its YouTube channel structure or video titling convention, the search query may return zero results until updated.
- The feature has an implicit dependency on CNBC continuing to publish Lightning Round content on YouTube.
- Gemini extraction can occasionally hallucinate tickers that were not mentioned, or miss picks buried in long transcripts. The prompt is tuned to be conservative (only clear signals), accepting some recall loss to minimise false positives.

**Mitigation:**
- The prompt explicitly instructs Gemini to return `[]` rather than guess, which minimises hallucinated picks.
- The YouTube search query and channel ID are configurable so they can be updated without a code change if CNBC reorganises its channel.
- A manual override exists: picks can be inserted directly into `cramer_picks` via SQLite if automated extraction misses an episode.

## Notes

The "Inverse Cramer" feature is intentionally framed as a *contrarian indicator*, not a trading signal. The dashboard presents it alongside other signals (sentiment, fundamentals, geopolitical context) so the user can form their own view. The inverse mapping is a heuristic; for any given stock, there may be fundamental reasons to agree with Cramer regardless of his track record.

The key architectural insight is that this is a pure data extraction problem — the investment logic ("do the inverse") is trivially simple. Complexity is concentrated in the extraction pipeline, where Gemini AI earns its place.
