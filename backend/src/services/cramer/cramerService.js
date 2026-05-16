'use strict';
const axios = require('axios');
const { query, withTransaction } = require('../../db/database');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');
const config = require('../../config');

const INVERSE_MAP = { BUY: 'SELL', SELL: 'BUY', HOLD: 'HOLD' };

// ── AI extraction (Gemini) ─────────────────────────────────────────────────

let _geminiClient = null;

function getGeminiClient() {
  if (!config.geminiApiKey) return null;
  if (!_geminiClient) {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    _geminiClient = new GoogleGenerativeAI(config.geminiApiKey);
  }
  return _geminiClient;
}

async function extractPicksFromText(text) {
  const client = getGeminiClient();
  if (!client) return [];

  try {
    const model = client.getGenerativeModel({ model: config.sentimentAiModel });
    const prompt = `You are analyzing content about Jim Cramer's Mad Money Lightning Round stock picks.
Extract all stock ticker symbols and Cramer's buy/sell/hold recommendations.

Signal rules:
- "Buy buy buy", "I like it", "don't sell", "stay with it", "backs it", "owns it", "bullish on" = BUY
- "Sell sell sell", "I don't like it", "get out", "too risky", "avoid", "no no no" = SELL
- "Hold", "wait", "too early", "speculative", "not yet" = HOLD
- Only include tickers WITH a CLEAR Cramer signal
- Ticker symbols: 1-5 uppercase letters (NYSE/NASDAQ), e.g. AAPL, NVDA, META

Return ONLY a JSON array: [{"ticker":"AAPL","recommendation":"BUY"},{"ticker":"TSLA","recommendation":"SELL"}]
Return [] if no picks found. No markdown, no explanation.

Content:
${text.slice(0, 5000)}`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim()
      .replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();

    const picks = JSON.parse(raw);
    if (!Array.isArray(picks)) return [];

    return picks
      .filter(p => p.ticker && ['BUY', 'SELL', 'HOLD'].includes(p.recommendation?.toUpperCase()))
      .map(p => ({ ticker: p.ticker.toUpperCase().trim(), recommendation: p.recommendation.toUpperCase() }));
  } catch (err) {
    logger.debug(`Cramer AI extraction failed: ${err}`);
    return [];
  }
}

// ── Source 1: YouTube ─────────────────────────────────────────────────────

async function getYouTubeTranscript(videoId) {
  try {
    const res = await axios.get(`https://www.youtube.com/api/timedtext`, {
      params: { v: videoId, lang: 'en', fmt: 'json3' },
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; gunvest/1.0)' },
      timeout: 8000,
    });
    const events = res.data?.events || [];
    return events
      .flatMap(e => (e.segs || []).map(s => s.utf8 || ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return '';
  }
}

async function fetchFromYouTube() {
  if (!config.youtubeApiKey) {
    logger.debug('No YOUTUBE_API_KEY — skipping YouTube source');
    return [];
  }

  const publishedAfter = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();

  let videoItems;
  try {
    const res = await axios.get('https://www.googleapis.com/youtube/v3/search', {
      params: {
        key: config.youtubeApiKey,
        q: '"lightning round" cramer',
        type: 'video',
        maxResults: 10,
        order: 'date',
        publishedAfter,
        relevanceLanguage: 'en',
      },
      timeout: 10000,
    });
    videoItems = res.data.items || [];
    logger.debug(`YouTube search: ${videoItems.length} results for "lightning round" cramer`);
  } catch (err) {
    logger.warn(`Cramer YouTube search failed: ${err.response?.status} ${err}`);
    return [];
  }

  if (!videoItems.length) return [];

  let videos;
  try {
    const ids = videoItems.map(i => i.id?.videoId).filter(Boolean).join(',');
    const res = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
      params: { key: config.youtubeApiKey, id: ids, part: 'snippet' },
      timeout: 10000,
    });
    videos = res.data.items || [];
  } catch (err) {
    logger.warn(`YouTube video detail failed: ${err}`);
    return [];
  }

  const allPicks = [];

  for (const video of videos) {
    const { title, description, publishedAt } = video.snippet;
    const titleLower = title.toLowerCase();
    if (!titleLower.includes('lightning round') && !titleLower.includes('cramer')) continue;

    const episodeDate = publishedAt?.slice(0, 10);
    logger.debug(`YouTube: processing "${title}"`);

    let text = '';
    const transcript = await getYouTubeTranscript(video.id);
    if (transcript.length > 200) {
      logger.debug(`YouTube: got transcript (${transcript.length} chars) for "${title}"`);
      text = `Title: ${title}\n\nTranscript:\n${transcript}`;
    } else {
      text = `Title: ${title}\n\nDescription:\n${description}`;
    }

    const picks = await extractPicksFromText(text);
    logger.debug(`YouTube: ${picks.length} picks from "${title}"`);

    for (const pick of picks) {
      allPicks.push({
        ...pick,
        sourceTitle: title,
        sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
        episodeDate,
      });
    }
  }

  return allPicks;
}

// ── Source 2: Reddit ──────────────────────────────────────────────────────

async function fetchFromReddit() {
  const allPicks = [];
  const headers = { 'User-Agent': 'gunvest-tracker/1.0 (personal finance app)' };

  const searches = [
    'https://www.reddit.com/search.json?q=%22lightning+round%22+cramer+picks&sort=new&limit=10&t=week',
    'https://www.reddit.com/r/stocks/search.json?q=cramer+%22lightning+round%22&sort=new&restrict_sr=1&limit=10&t=month',
    'https://www.reddit.com/r/wallstreetbets/search.json?q=cramer+lightning&sort=new&restrict_sr=1&limit=5&t=month',
  ];

  for (const url of searches) {
    try {
      const res = await axios.get(url, { headers, timeout: 8000 });
      const posts = (res.data?.data?.children || []).map(c => c.data);
      logger.debug(`Reddit: ${posts.length} posts from ${url.split('?')[0].split('/').slice(-2).join('/')}`);

      for (const post of posts.slice(0, 5)) {
        const combined = `${post.title}\n${post.selftext || ''}`.toLowerCase();
        if (!combined.includes('cramer') && !combined.includes('lightning round')) continue;

        const text = `Reddit post: ${post.title}\n\n${post.selftext || '(no body)'}`;
        const episodeDate = post.created_utc
          ? new Date(post.created_utc * 1000).toISOString().slice(0, 10)
          : null;

        logger.debug(`Reddit: extracting from "${post.title}"`);
        const picks = await extractPicksFromText(text);
        logger.debug(`Reddit: ${picks.length} picks from "${post.title}"`);

        const sourceUrl = `https://reddit.com${post.permalink}`;
        for (const pick of picks) {
          allPicks.push({
            ...pick,
            sourceTitle: `r/${post.subreddit}: ${post.title}`,
            sourceUrl,
            episodeDate,
          });
        }
      }
    } catch (err) {
      logger.debug(`Reddit Cramer fetch failed: ${err} — ${url}`);
    }
  }

  return allPicks;
}

// ── DB operations ──────────────────────────────────────────────────────────

async function upsertPicks(picks) {
  if (!picks.length) return;

  await withTransaction(async (client) => {
    for (const p of picks) {
      await client.query(
        `INSERT INTO cramer_picks (ticker, recommendation, inverse, source_title, source_url, episode_date)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (ticker, episode_date) DO UPDATE SET
           recommendation = EXCLUDED.recommendation,
           inverse = EXCLUDED.inverse,
           source_title = EXCLUDED.source_title,
           source_url = EXCLUDED.source_url`,
        [p.ticker, p.recommendation, INVERSE_MAP[p.recommendation],
         p.sourceTitle || null, p.sourceUrl || null, p.episodeDate || null]
      );
    }
  });
  logger.info(`Saved ${picks.length} Cramer picks to DB`);
}

async function queryPicks(ticker) {
  if (ticker) {
    const { rows } = await query(
      `SELECT * FROM cramer_picks WHERE ticker = $1
       ORDER BY episode_date DESC, fetched_at DESC LIMIT 30`,
      [ticker.toUpperCase()]
    );
    return rows;
  }
  const { rows } = await query(`
    SELECT * FROM cramer_picks
    WHERE episode_date >= CURRENT_DATE - INTERVAL '30 days' OR episode_date IS NULL
    ORDER BY episode_date DESC, fetched_at DESC
  `);
  return rows;
}

function mapRow(row) {
  return {
    id: row.id,
    ticker: row.ticker,
    recommendation: row.recommendation,
    inverse: row.inverse,
    sourceTitle: row.source_title,
    sourceUrl: row.source_url,
    episodeDate: row.episode_date,
    fetchedAt: row.fetched_at,
  };
}

// ── Public API ─────────────────────────────────────────────────────────────

async function refreshPicks() {
  logger.info('Refreshing Inverse Cramer picks...');

  const [ytPicks, redditPicks] = await Promise.all([
    fetchFromYouTube(),
    fetchFromReddit(),
  ]);

  logger.info(`Picks — YouTube: ${ytPicks.length}, Reddit: ${redditPicks.length}`);

  const allPicks = [...ytPicks, ...redditPicks];
  await upsertPicks(allPicks);
  cache.del('cramer:all');
  return allPicks.length;
}

async function getCramerPicks(ticker) {
  const cacheKey = ticker ? `cramer:${ticker.toUpperCase()}` : 'cramer:all';
  return cache.getOrFetch(cacheKey, async () => (await queryPicks(ticker)).map(mapRow), 3600);
}

async function getCramerStats() {
  const { rows } = await query(`
    SELECT recommendation, COUNT(*) as count FROM cramer_picks
    WHERE episode_date >= CURRENT_DATE - INTERVAL '30 days' OR episode_date IS NULL
    GROUP BY recommendation
  `);
  const stats = { BUY: 0, SELL: 0, HOLD: 0, total: 0 };
  for (const r of rows) { stats[r.recommendation] = parseInt(r.count); stats.total += parseInt(r.count); }
  return stats;
}

module.exports = { getCramerPicks, refreshPicks, getCramerStats };
