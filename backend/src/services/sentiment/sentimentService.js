const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');
const config = require('../../config');

// ─────────────────────────────────────────────────────────────────────────────
// AI sentiment analysis — Gemini free tier, falls back to keywords on any failure
// ─────────────────────────────────────────────────────────────────────────────

let _aiClient = null;
function getAiClient() {
  if (!config.geminiApiKey) return null;
  if (!_aiClient) _aiClient = new GoogleGenerativeAI(config.geminiApiKey);
  return _aiClient;
}

/**
 * Keyword-based per-post sentiment (fallback when AI is unavailable).
 * Returns 'bullish' | 'bearish' | 'neutral'.
 */
const POS_WORDS = ['moon', 'bull', 'buy', 'calls', 'surge', 'gain', 'up', 'rocket', 'long', 'squeeze', 'upgrade', 'beat', 'strong', 'growth', 'profit', 'rally'];
const NEG_WORDS = ['bear', 'puts', 'crash', 'sell', 'drop', 'rug', 'down', 'short', 'dump', 'fade', 'downgrade', 'miss', 'weak', 'loss', 'decline', 'cut', 'fall'];

function keywordSentiment(text) {
  const lower = text.toLowerCase();
  const pos = POS_WORDS.filter(w => lower.includes(w)).length;
  const neg = NEG_WORDS.filter(w => lower.includes(w)).length;
  if (pos > neg) return 'bullish';
  if (neg > pos) return 'bearish';
  return 'neutral';
}

/**
 * AI-powered batch sentiment analysis using Gemini (free tier).
 * Switch model via SENTIMENT_AI_MODEL env var (e.g. gemini-1.5-pro for paid).
 * @param {Array<{title: string, body: string}>} posts
 * @returns {Promise<Array<'bullish'|'bearish'|'neutral'>|null>} null on any failure
 */
async function analyzePostsWithAI(posts) {
  const client = getAiClient();
  if (!client || !posts.length) return null;

  try {
    const model = client.getGenerativeModel({ model: config.sentimentAiModel });
    const numbered = posts.map((p, i) => `${i + 1}. ${p.title}`).join('\n');
    const result = await model.generateContent(
      `You are a stock market sentiment classifier. Classify each post title as "bullish", "bearish", or "neutral" based on the market/stock sentiment expressed.\n\n${numbered}\n\nReply with only a JSON array of strings in the same order, e.g. ["bullish","neutral","bearish"]. No explanation.`
    );

    const text = result.response.text().trim();
    // Strip markdown code fences if Gemini wraps the JSON
    const json = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    const sentiments = JSON.parse(json);
    if (!Array.isArray(sentiments) || sentiments.length !== posts.length) return null;

    return sentiments.map(s => (['bullish', 'bearish', 'neutral'].includes(s) ? s : 'neutral'));
  } catch (err) {
    logger.debug(`AI sentiment failed (${err}), falling back to keywords`);
    return null;
  }
}

const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
const FINNHUB = 'https://finnhub.io/api/v1';
const STOCKTWITS_BASE = 'https://api.stocktwits.com/api/2/streams/symbol';

// Browser-like headers to bypass Cloudflare bot checks on StockTwits
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin',
};

// ─────────────────────────────────────────────────────────────────────────────
// Source fetchers — all return scores in -1 to +1 range
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Finnhub news sentiment.
 * sentimentScore field is natively -1..+1 — return directly.
 */
async function fetchFinnhubScore(ticker) {
  if (!FINNHUB_KEY) return null;

  // Try premium news-sentiment endpoint first, fall back to free company-news
  try {
    const { data } = await axios.get(`${FINNHUB}/news-sentiment`, {
      params: { symbol: ticker, token: FINNHUB_KEY },
      timeout: 6000,
    });
    // companyNewsScore is 0..1 — normalize to -1..+1
    const raw = data?.companyNewsScore ?? data?.sentimentScore ?? null;
    if (raw != null) return parseFloat((raw * 2 - 1).toFixed(3));
  } catch (err) {
    logger.debug(`Finnhub news-sentiment failed for ${ticker} (${err.response?.status || err}), trying company-news fallback`);
  }

  // Free-tier fallback: use company news headlines + simple keyword scoring
  try {
    const now = Math.floor(Date.now() / 1000);
    const weekAgo = now - 7 * 86400;
    const { data: articles } = await axios.get(`${FINNHUB}/company-news`, {
      params: { symbol: ticker, from: new Date(weekAgo * 1000).toISOString().split('T')[0], to: new Date(now * 1000).toISOString().split('T')[0], token: FINNHUB_KEY },
      timeout: 6000,
    });
    if (!Array.isArray(articles) || !articles.length) return null;
    const POS = ['upgrade', 'buy', 'beat', 'surge', 'gain', 'bull', 'strong', 'record', 'growth', 'profit'];
    const NEG = ['downgrade', 'sell', 'miss', 'crash', 'drop', 'bear', 'weak', 'loss', 'decline', 'cut'];
    let pos = 0, neg = 0;
    articles.slice(0, 30).forEach(a => {
      const text = ((a.headline || '') + ' ' + (a.summary || '')).toLowerCase();
      pos += POS.filter(w => text.includes(w)).length;
      neg += NEG.filter(w => text.includes(w)).length;
    });
    const total = pos + neg;
    if (!total) return null;
    return parseFloat(((pos / total) * 2 - 1).toFixed(3));
  } catch (err) {
    logger.debug(`Finnhub company-news fallback failed for ${ticker}: ${err}`);
    return null;
  }
}

/**
 * StockTwits public stream.
 * Returns score -1..+1 and raw messages for social buzz.
 */
async function fetchStockTwits(ticker) {
  try {
    const { data } = await axios.get(`${STOCKTWITS_BASE}/${ticker}.json`, {
      timeout: 6000,
      headers: BROWSER_HEADERS,
    });
    const messages = data?.messages || [];
    const bullish = messages.filter(m => m.entities?.sentiment?.basic === 'Bullish').length;
    const bearish = messages.filter(m => m.entities?.sentiment?.basic === 'Bearish').length;
    const total = bullish + bearish;
    if (!total) return { score: null, bullish: 0, bearish: 0, totalMessages: messages.length, messages };
    // Normalize bull ratio (0..1) → (-1..+1)
    const score = parseFloat(((bullish / total) * 2 - 1).toFixed(3));
    return { score, bullish, bearish, totalMessages: messages.length, messages };
  } catch (err) {
    logger.debug(`StockTwits fetch failed for ${ticker}: ${err}`);
    return null;
  }
}

/**
 * Reddit sentiment score for a ticker.
 * Tries AI analysis first; falls back to keyword scoring.
 * Returns score -1..+1.
 */
async function fetchRedditScore(ticker) {
  try {
    const subreddits = config.redditSubreddits.join('+');
    const { data } = await axios.get(
      `https://www.reddit.com/r/${subreddits}/search.json?q=${encodeURIComponent(ticker)}&sort=new&limit=25&restrict_sr=1&type=link`,
      { headers: { 'User-Agent': 'GunVest/1.0' }, timeout: 6000 }
    );
    const posts = data?.data?.children || [];
    if (!posts.length) return null;

    const postTexts = posts.map(({ data: p }) => ({ title: p.title || '', body: p.selftext || '' }));

    const sentiments = (await analyzePostsWithAI(postTexts))
      ?? postTexts.map(p => keywordSentiment(p.title + ' ' + p.body));

    const pos = sentiments.filter(s => s === 'bullish').length;
    const neg = sentiments.filter(s => s === 'bearish').length;
    const total = pos + neg;
    if (!total) return null;
    return parseFloat(((pos / total) * 2 - 1).toFixed(3));
  } catch (err) {
    logger.debug(`Reddit fetch failed for ${ticker}: ${err}`);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Composite sentiment for a ticker.
 *
 * All scores are in -1..+1 range — matches SentimentBar's expected input.
 * Weighted average: Finnhub 40%, StockTwits 40%, Reddit 20%.
 *
 * Returns: { composite, finnhub, stocktwits, reddit, label, timestamp }
 */
async function getTickerSentiment(ticker) {
  return cache.getOrFetch(`sentiment:${ticker}`, async () => {
    const [finnhubScore, stocktwitsData, redditScore] = await Promise.all([
      fetchFinnhubScore(ticker),
      fetchStockTwits(ticker),
      fetchRedditScore(ticker),
    ]);

    const stocktwitsScore = stocktwitsData?.score ?? null;

    const WEIGHTS = { finnhub: 0.4, stocktwits: 0.4, reddit: 0.2 };
    const sources = [
      { key: 'finnhub', score: finnhubScore },
      { key: 'stocktwits', score: stocktwitsScore },
      { key: 'reddit', score: redditScore },
    ].filter(s => s.score !== null);

    let composite = 0;
    if (sources.length > 0) {
      const totalWeight = sources.reduce((s, x) => s + WEIGHTS[x.key], 0);
      const weighted = sources.reduce((s, x) => s + x.score * WEIGHTS[x.key], 0);
      composite = parseFloat((weighted / totalWeight).toFixed(3));
    }

    return {
      composite,
      finnhub: finnhubScore,
      stocktwits: stocktwitsScore,
      reddit: redditScore,
      label: scoreToLabel(composite),
      timestamp: new Date().toISOString(),
    };
  }, 600);
}

/**
 * Stock Market Fear & Greed Index from CNN.
 * Tries CNN's data endpoint with browser headers; falls back to composite sentinel.
 * Returns: { value (0-100), label, source, history }
 */
async function getStockFearGreed() {
  return cache.getOrFetch('stock:fear:greed', async () => {
    try {
      const { data } = await axios.get(
        'https://production.dataviz.cnn.io/index/fearandgreed/graphdata',
        {
          timeout: 8000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Referer': 'https://www.cnn.com/markets/fear-and-greed',
            'Origin': 'https://www.cnn.com',
          },
        }
      );
      const current = data?.fear_and_greed;
      if (!current?.score) throw new Error('unexpected CNN response shape');

      const history = (data?.fear_and_greed_historical?.data || [])
        .slice(0, 7)
        .map(d => ({
          value: Math.round(d.y),
          timestamp: new Date(d.x).toISOString().split('T')[0],
        }));

      return {
        value: Math.round(current.score),
        label: current.rating,
        source: 'CNN',
        history,
      };
    } catch (err) {
      logger.debug(`CNN Fear & Greed failed (${err}), using null`);
      return null;
    }
  }, 1800); // 30 min cache — CNN updates once per day
}

/**
 * Crypto Fear & Greed Index.
 * Returns: { value (0-100), label, history }
 * Frontend accesses fearGreedData.value directly (0-100 scale, not -1 to +1).
 */
async function getCryptoFearGreed() {
  return cache.getOrFetch('crypto:fear:greed', async () => {
    try {
      const { data } = await axios.get('https://api.alternative.me/fng/?limit=7', { timeout: 6000 });
      const history = (data?.data || []).map(d => ({
        value: parseInt(d.value, 10),
        label: d.value_classification,
        timestamp: new Date(parseInt(d.timestamp, 10) * 1000).toISOString().split('T')[0],
      }));
      const today = history[0] || { value: 50, label: 'Neutral' };
      return { value: today.value, label: today.label, history };
    } catch {
      return { value: 50, label: 'Neutral', history: [] };
    }
  }, 600);
}

/**
 * Social buzz from StockTwits — recent messages for a ticker.
 * Returns: { bullCount, bearCount, totalMessages, messages: [...] }
 */
async function getSocialBuzz(ticker) {
  return cache.getOrFetch(`social:${ticker}`, async () => {
    return getRedditBuzz(ticker);
  }, 300);
}

/**
 * Reddit thread buzz for a ticker.
 * Returns posts with url, subreddit, score, numComments fields.
 */
async function getRedditBuzz(ticker) {
  try {
    const subreddits = config.redditSubreddits.join('+');
    const { data } = await axios.get(
      `https://www.reddit.com/r/${subreddits}/search.json?q=${encodeURIComponent(ticker)}&sort=new&limit=50&restrict_sr=1&type=link`,
      { headers: { 'User-Agent': 'GunVest/1.0' }, timeout: 6000 }
    );
    const allPosts = data?.data?.children || [];
    if (!allPosts.length) return getMockSocialBuzz(ticker);

    // Filter to posts from the lookback window, sorted by upvote score descending
    const lookbackCutoff = Math.floor(Date.now() / 1000) - config.redditLookbackHours * 3600;
    const recentPosts = allPosts
      .filter(({ data: p }) => p.created_utc >= lookbackCutoff)
      .sort((a, b) => (b.data.score || 0) - (a.data.score || 0));

    // Fall back to newest 20 posts if nothing in the last 3 hrs
    const posts = recentPosts.length > 0 ? recentPosts : allPosts.slice(0, 20);

    const postTexts = posts.map(({ data: p }) => ({ title: p.title || '', body: p.selftext || '' }));
    const sentiments = (await analyzePostsWithAI(postTexts))
      ?? postTexts.map(p => keywordSentiment(p.title + ' ' + p.body));

    let bullCount = 0, bearCount = 0;
    const messages = posts.map(({ data: p }, i) => {
      const sentiment = sentiments[i] ?? 'neutral';
      if (sentiment === 'bullish') bullCount++;
      else if (sentiment === 'bearish') bearCount++;
      return {
        username: p.author || 'anonymous',
        sentiment,
        body: p.title || '',
        datetime: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : new Date().toISOString(),
        url: p.permalink ? `https://www.reddit.com${p.permalink}` : null,
        subreddit: p.subreddit_name_prefixed || p.subreddit || '',
        score: p.score || 0,
        numComments: p.num_comments || 0,
      };
    });

    return {
      bullCount,
      bearCount,
      totalMessages: posts.length,
      messages,
    };
  } catch (err) {
    logger.debug(`Reddit buzz failed for ${ticker}: ${err}`);
    return getMockSocialBuzz(ticker);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function scoreToLabel(score) {
  if (score <= -0.6) return 'Extreme Fear';
  if (score <= -0.2) return 'Fear';
  if (score <= 0.2)  return 'Neutral';
  if (score <= 0.6)  return 'Greed';
  return 'Extreme Greed';
}

function getMockSocialBuzz(ticker) {
  logger.debug(`Social buzz mock fallback for ${ticker}`);
  return {
    bullCount: 0,
    bearCount: 0,
    totalMessages: 0,
    messages: [],
  };
}

module.exports = { getTickerSentiment, getCryptoFearGreed, getStockFearGreed, getSocialBuzz };
