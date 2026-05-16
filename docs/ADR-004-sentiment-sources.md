# ADR-004: Composite Sentiment Scoring from Three Free Sources

**Status:** Accepted

## Context

Market sentiment—particularly retail and institutional opinion—is a valuable signal for portfolio decisions. GunVest aims to surface sentiment data alongside traditional technicals and fundamentals.

The ideal source would be X (formerly Twitter) data, where retail investors actively discuss positions. However, X API access costs $100+ per month and requires approval. Alternatives must fill the gap.

The team evaluated several approaches:

1. Use only Finnhub's institutional news sentiment (free tier available).
2. Scrape Reddit and StockTwits (violates terms of service).
3. Combine multiple free APIs with weighted scoring to approximate institutional + retail consensus.

Option 3 balances data quality with cost and legal compliance.

## Decision

Implement a composite sentiment score calculated from three independent sources:

1. **Finnhub News Sentiment (40% weight)**: News-based sentiment from major financial publications. Represents institutional perspective.

2. **StockTwits Public API (40% weight)**: Community-driven sentiment from retail traders discussing individual tickers. High noise floor but most relevant to retail positioning.

3. **Reddit JSON API Keyword Analysis (20% weight)**: Keyword extraction and sentiment from subreddits (r/stocks, r/investing, r/wallstreetbets). Lower temporal resolution than StockTwits but broader participation.

For cryptocurrency, augment with the **Alternative.me Fear & Greed Index** (crypto-specific aggregate sentiment).

All scores are normalized to a -1 to +1 scale before weighting.

## Consequences

**Advantages:**
- No single API holds the application hostage. If StockTwits API breaks, sentiment degrades gracefully to Finnhub + Reddit opinions.
- Weights reflect the different constituencies: institutions (Finnhub), retail day traders (StockTwits), and retail long-term holders (Reddit).
- Free tier of all sources supports single-user rate limits.
- Composite score is more robust than any single source; a Reddit bot spam surge doesn't swing sentiment as badly if other sources disagree.

**Trade-offs:**
- No X/Twitter data, which is the largest venue for retail sentiment. This gap is accepted as a cost/benefit trade-off.
- Weights (40/40/20) are empirically chosen and somewhat arbitrary. Backtesting against historical sentiment vs. price movements could refine them.
- Reddit sentiment inference via keyword matching is noisy. Extracting "bullish" and "bearish" posts requires heuristics and is imperfect.
- StockTwits and Reddit APIs lack official support for detailed historical sentiment, so only recent sentiment is available (last 7 days of posts).

**Mitigation:**
- Expose weights as configuration parameters so users can tune based on their own empirical observations.
- If X API becomes affordable in the future, add it as a fourth source (25% weight each) without changing the composite logic.
- Consider adding a user-configurable sentiment weighting in settings (e.g., "value my retail opinion more").

## Notes

This approach acknowledges that perfect sentiment data is unavailable at the price point. The composite design makes the system robust to individual source failures and data quality variations. The weights can be tuned continuously as market behavior is observed.
