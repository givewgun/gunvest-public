const RssParser = require('rss-parser');
const axios = require('axios');
const crypto = require('crypto');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');
const config = require('../../config');
const { query, withTransaction } = require('../../db/database');

const rssParser = new RssParser({
  timeout: 15000,
  headers: {
    // Mimic a standard Windows Chrome browser to bypass basic WAF checks
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Keyword classification maps
// ─────────────────────────────────────────────────────────────────────────────

const CategoryKeywords = {
  us_executive: ['president', 'white house', 'executive order', 'oval office', 'biden', 'trump', 'administration', 'presidential'],
  us_military: ['pentagon', 'military', 'defense', 'troops', 'army', 'navy', 'air force', 'marines', 'nato', 'missile', 'weapons', 'drone'],
  us_diplomacy: ['state department', 'diplomacy', 'ambassador', 'embassy', 'diplomatic', 'foreign minister', 'secretary of state'],
  us_legislative: ['congress', 'senate', 'house of representatives', 'bill', 'legislation', 'vote', 'bipartisan', 'filibuster'],
  conflict: ['war', 'attack', 'invasion', 'bombing', 'airstrike', 'casualties', 'combat', 'offensive', 'ceasefire', 'cease-fire', 'militia'],
  sanctions: ['sanction', 'embargo', 'blacklist', 'asset freeze', 'export ban', 'trade restriction', 'ofac'],
  trade: ['tariff', 'trade war', 'trade deal', 'trade agreement', 'import duty', 'export', 'wto', 'trade deficit'],
  nuclear: ['nuclear', 'uranium', 'enrichment', 'warhead', 'icbm', 'nonproliferation', 'atomic', 'plutonium'],
  terrorism: ['terrorist', 'terrorism', 'extremist', 'isis', 'al-qaeda', 'hamas', 'hezbollah', 'insurgent'],
  crisis: ['crisis', 'emergency', 'disaster', 'refugee', 'humanitarian', 'evacuation', 'famine', 'pandemic'],
};

const SeverityKeywords = {
  critical: ['nuclear strike', 'declaration of war', 'invasion', 'missile launch', 'emergency declaration', 'martial law', 'assassination', 'coup', 'nuclear test'],
  high: ['airstrike', 'bombing', 'casualties', 'sanctions package', 'troop deployment', 'tariff increase', 'executive order', 'emergency', 'cease-fire', 'ceasefire broken'],
  medium: ['military exercise', 'diplomatic talks', 'trade negotiation', 'sanctions', 'protest', 'election', 'summit', 'policy change', 'tariff'],
};

const RegionKeywords = {
  us: ['united states', 'u.s.', 'america', 'washington', 'pentagon', 'congress', 'white house', 'trump', 'biden'],
  middle_east: ['iran', 'iraq', 'syria', 'yemen', 'israel', 'palestine', 'gaza', 'lebanon', 'saudi', 'qatar', 'dubai', 'uae'],
  europe: ['europe', 'eu ', 'nato', 'ukraine', 'russia', 'germany', 'france', 'uk ', 'britain', 'brussels'],
  asia_pacific: ['china', 'taiwan', 'japan', 'korea', 'india', 'pacific', 'south china sea', 'asean', 'beijing', 'tokyo'],
};

// Source → default category mapping
const SourceCategoryDefaults = {
  whitehouse: 'us_executive',
  pentagon: 'us_military',
  stateDept: 'us_diplomacy',
  treasury: 'sanctions',
  congress: 'us_legislative',
  fedReserve: 'sanctions',
  truthSocial: 'us_executive',
  trumpNews: 'us_executive',
};

// ─────────────────────────────────────────────────────────────────────────────
// Classification helpers
// ─────────────────────────────────────────────────────────────────────────────

function classifyCategory(text, sourceName) {
  const lower = text.toLowerCase();
  let bestCategory = SourceCategoryDefaults[sourceName] || 'general';
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CategoryKeywords)) {
    const score = keywords.filter(kw => lower.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }
  return bestCategory;
}

function classifySeverity(text) {
  const lower = text.toLowerCase();

  for (const kw of SeverityKeywords.critical) {
    if (lower.includes(kw)) return 'critical';
  }
  for (const kw of SeverityKeywords.high) {
    if (lower.includes(kw)) return 'high';
  }
  for (const kw of SeverityKeywords.medium) {
    if (lower.includes(kw)) return 'medium';
  }
  return 'low';
}

function classifyRegion(text) {
  const lower = text.toLowerCase();
  let bestRegion = 'global';
  let bestScore = 0;

  for (const [region, keywords] of Object.entries(RegionKeywords)) {
    const score = keywords.filter(kw => lower.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestRegion = region;
    }
  }
  return bestRegion;
}

function dedupHash(title, source) {
  return crypto.createHash('sha256').update(`${title}|${source}`).digest('hex');
}

// ─────────────────────────────────────────────────────────────────────────────
// RSS feed fetching
// ─────────────────────────────────────────────────────────────────────────────

async function fetchRssFeed(url, sourceName) {
  try {
    const feed = await rssParser.parseURL(url);
    return (feed.items || []).map(item => ({
      source: sourceName,
      sourceUrl: item.link || '',
      title: (item.title || '').trim(),
      summary: (item.contentSnippet || item.content || '').substring(0, 500).trim(),
      publishedAt: item.isoDate || item.pubDate || new Date().toISOString(),
      rawJson: JSON.stringify({ title: item.title, link: item.link, pubDate: item.pubDate }),
    }));
  } catch (err) {
    logger.debug(`RSS fetch failed for ${sourceName} (${url}): ${err}`);
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GDELT event fetching — free, no API key
// ─────────────────────────────────────────────────────────────────────────────

async function fetchGdeltEvents(q = 'theme:MILITARY OR theme:SANCTIONS OR theme:CRISISLEX') {
  try {
    const url = `${config.gdeltApiBase}/doc/doc`;
    const { data } = await axios.get(url, {
      params: {
        query: q,
        mode: 'artlist',
        maxrecords: 30,
        format: 'json',
        sort: 'DateDesc',
      },
      timeout: 15000,
    });

    const articles = data?.articles || [];
    return articles.map(art => ({
      source: 'gdelt',
      sourceUrl: art.url || '',
      title: (art.title || '').trim(),
      summary: (art.seendate || '').trim(),
      publishedAt: art.seendate ? new Date(
        art.seendate.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, '$1-$2-$3T$4:$5:$6')
      ).toISOString() : new Date().toISOString(),
      rawJson: JSON.stringify({ url: art.url, domain: art.domain, language: art.language }),
    }));
  } catch (err) {
    logger.debug(`GDELT fetch failed: ${err}`);
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Core: fetch, classify, deduplicate, store
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch from a set of sources and store new events in the database.
 * @param {'gov'|'world'|'trump'|'all'} group — which source group to fetch
 * @returns {Promise<any[]>} list of new events inserted
 */
async function fetchAndStoreEvents(group = 'all') {
  const sources = config.geopoliticalSources;
  const fetches = [];

  // Government sources
  if (group === 'gov' || group === 'all') {
    fetches.push(fetchRssFeed(sources.whitehouse, 'whitehouse'));
    fetches.push(fetchRssFeed(sources.pentagon, 'pentagon'));
    fetches.push(fetchRssFeed(sources.stateDept, 'stateDept'));
    fetches.push(fetchRssFeed(sources.treasury, 'treasury'));
    fetches.push(fetchRssFeed(sources.congress, 'congress'));
    fetches.push(fetchRssFeed(sources.fedReserve, 'fedReserve'));
  }

  // World news sources
  if (group === 'world' || group === 'all') {
    fetches.push(fetchRssFeed(sources.aljazeera, 'aljazeera'));
    fetches.push(fetchRssFeed(sources.bbc, 'bbc'));
    fetches.push(fetchRssFeed(sources.npr, 'npr'));
    fetches.push(fetchRssFeed(sources.reuter, 'reuter'));
    fetches.push(fetchRssFeed(sources.ft, 'financialTimes'));
    fetches.push(fetchRssFeed(sources.wsj, 'wallstreetJournal'));
    fetches.push(fetchRssFeed(sources.tg, 'theGuardian'));
    fetches.push(fetchRssFeed(sources.firstpost, 'firstPost'));
    fetches.push(fetchGdeltEvents());
  }

  // Trump / Truth Social — dedicated group
  if (group === 'trumpGeo' || group === 'all') {
    fetches.push(fetchRssFeed(sources.trumpNews, 'trumpNews'));
  }
  
  if (group === 'trumpTruth' || group === 'all') {
    fetches.push(fetchRssFeed(sources.truthSocial, 'truthSocial'));
  }

  const results = await Promise.allSettled(fetches);
  const allItems = results
    .filter(r => r.status === 'fulfilled')
    .flatMap(r => r.value)
    .filter(item => item.title);

  // For returning fetched item and count
  let newCount = 0;
  let newItems = [];

  await withTransaction(async (client) => {
    for (const item of allItems) {
      const combinedText = `${item.title} ${item.summary}`;
      const result = await client.query(
        `INSERT INTO geopolitical_events
          (source, source_url, title, summary, category, severity, region, published_at, dedup_hash, raw_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (dedup_hash) DO NOTHING`,
        [
          item.source,
          item.sourceUrl,
          item.title,
          item.summary,
          classifyCategory(combinedText, item.source),
          classifySeverity(combinedText),
          classifyRegion(combinedText),
          item.publishedAt,
          dedupHash(item.title, item.source),
          item.rawJson,
        ]
      );
      if (result.rowCount > 0){
        newItems.push(item);
      }
    }
  });

  if (newCount > 0) {
    logger.info(`Geopolitical: inserted ${newCount} new events from ${group} sources`);
  }
  return newItems;
}

// ─────────────────────────────────────────────────────────────────────────────
// Query helpers
// ─────────────────────────────────────────────────────────────────────────────

async function getRecentEvents({ category, severity, region, limit = 50, offset = 0 } = {}) {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (category) {
    conditions.push(`e.category = $${idx++}`);
    params.push(category);
  }
  if (severity) {
    conditions.push(`e.severity = $${idx++}`);
    params.push(severity);
  }
  if (region) {
    conditions.push(`e.region = $${idx++}`);
    params.push(region);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT e.*,
            ia.impact_score, ia.market_direction, ia.affected_sectors,
            ia.affected_tickers, ia.time_horizon, ia.reasoning
     FROM geopolitical_events e
     LEFT JOIN event_impact_analysis ia ON ia.event_id = e.id
     ${where}
     ORDER BY e.published_at DESC
     LIMIT $${idx++} OFFSET $${idx}`,
    [...params, limit, offset]
  );

  return rows.map(formatEvent);
}

async function getEventById(id) {
  const { rows } = await query(
    `SELECT e.*,
            ia.impact_score, ia.market_direction, ia.affected_sectors,
            ia.affected_tickers, ia.time_horizon, ia.reasoning
     FROM geopolitical_events e
     LEFT JOIN event_impact_analysis ia ON ia.event_id = e.id
     WHERE e.id = $1`,
    [id]
  );

  return rows[0] ? formatEvent(rows[0]) : null;
}

async function getLiveEvents(limit = 20) {
  return getRecentEvents({ limit });
}

async function getTrumpEvents(limit = 50) {
  const { rows } = await query(
    `SELECT e.*,
            ia.impact_score, ia.market_direction, ia.affected_sectors,
            ia.affected_tickers, ia.time_horizon, ia.reasoning
     FROM geopolitical_events e
     LEFT JOIN event_impact_analysis ia ON ia.event_id = e.id
     WHERE e.source IN ('truthSocial', 'trumpNews')
     ORDER BY e.published_at DESC
     LIMIT $1`,
    [limit]
  );

  return rows.map(formatEvent);
}

async function getHighImpactEvents(limit = 20) {
  const { rows } = await query(
    `SELECT e.*,
            ia.impact_score, ia.market_direction, ia.affected_sectors,
            ia.affected_tickers, ia.time_horizon, ia.reasoning
     FROM geopolitical_events e
     INNER JOIN event_impact_analysis ia ON ia.event_id = e.id
     WHERE ia.impact_score >= $1
     ORDER BY e.published_at DESC
     LIMIT $2`,
    [config.geopoliticalAlertThreshold, limit]
  );

  return rows.map(formatEvent);
}

async function getEventStats() {
  const [byCategoryRes, bySeverityRes, byRegionRes, todayRes, highImpactRes, activeCrisesRes] = await Promise.all([
    query(`
      SELECT category, COUNT(*) as count FROM geopolitical_events
      WHERE published_at >= NOW() - INTERVAL '7 days'
      GROUP BY category ORDER BY count DESC
    `),
    query(`
      SELECT severity, COUNT(*) as count FROM geopolitical_events
      WHERE published_at >= NOW() - INTERVAL '7 days'
      GROUP BY severity ORDER BY count DESC
    `),
    query(`
      SELECT region, COUNT(*) as count FROM geopolitical_events
      WHERE published_at >= NOW() - INTERVAL '7 days'
      GROUP BY region ORDER BY count DESC
    `),
    query(`
      SELECT COUNT(*) as count FROM geopolitical_events
      WHERE published_at >= NOW() - INTERVAL '1 day'
    `),
    query(`
      SELECT COUNT(*) as count FROM event_impact_analysis
      WHERE impact_score >= $1 AND analyzed_at >= NOW() - INTERVAL '7 days'
    `, [config.geopoliticalAlertThreshold]),
    query(`
      SELECT COUNT(*) as count FROM geopolitical_events
      WHERE severity IN ('critical', 'high') AND published_at >= NOW() - INTERVAL '2 days'
    `),
  ]);

  return {
    byCategory: byCategoryRes.rows,
    bySeverity: bySeverityRes.rows,
    byRegion: byRegionRes.rows,
    todayCount: parseInt(todayRes.rows[0].count),
    highImpactCount: parseInt(highImpactRes.rows[0].count),
    activeCrises: parseInt(activeCrisesRes.rows[0].count),
  };
}

async function getTimeline(days = 7) {
  const { rows } = await query(
    `SELECT published_at::DATE as day, category, severity, COUNT(*) as count
     FROM geopolitical_events
     WHERE published_at >= NOW() - ($1 || ' days')::INTERVAL
     GROUP BY day, category, severity
     ORDER BY day DESC`,
    [days]
  );
  return rows;
}

async function getRegionSummary() {
  const { rows } = await query(`
    SELECT region,
           COUNT(*) as total,
           SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
           SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high,
           SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END) as medium,
           SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END) as low
    FROM geopolitical_events
    WHERE published_at >= NOW() - INTERVAL '7 days'
    GROUP BY region
    ORDER BY total DESC
  `);
  return rows;
}

/**
 * Get unanalyzed events from the past N hours for AI batch processing.
 */
async function getUnanalyzedEvents(hoursBack = 2) {
  const { rows } = await query(
    `SELECT e.* FROM geopolitical_events e
     LEFT JOIN event_impact_analysis ia ON ia.event_id = e.id
     WHERE ia.id IS NULL
       AND e.published_at >= NOW() - ($1 || ' hours')::INTERVAL
     ORDER BY e.published_at DESC
     LIMIT 20`,
    [hoursBack]
  );
  return rows;
}

/**
 * Get events with high impact that haven't been alerted yet.
 */
async function getUnalertedHighImpactEvents() {
  const { rows } = await query(
    `SELECT e.*, ia.impact_score, ia.market_direction, ia.reasoning
     FROM geopolitical_events e
     INNER JOIN event_impact_analysis ia ON ia.event_id = e.id
     LEFT JOIN geopolitical_alerts ga ON ga.event_id = e.id AND ga.channel = 'telegram'
     WHERE ia.impact_score >= $1
       AND ga.id IS NULL
     ORDER BY ia.impact_score DESC
     LIMIT 5`,
    [config.geopoliticalAlertThreshold]
  );
  return rows;
}

async function markAlertSent(eventId, channel = 'telegram') {
  await query(
    `INSERT INTO geopolitical_alerts (event_id, channel)
     VALUES ($1, $2)
     ON CONFLICT (event_id, channel) DO NOTHING`,
    [eventId, channel]
  );
}

/**
 * Compute overall threat level from recent events.
 * Returns 'LOW' | 'ELEVATED' | 'HIGH' | 'SEVERE' | 'CRITICAL'
 */
async function getThreatLevel() {
  const { rows: recent } = await query(`
    SELECT severity, COUNT(*) as count
    FROM geopolitical_events
    WHERE published_at >= NOW() - INTERVAL '24 hours'
    GROUP BY severity
  `);

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const row of recent) {
    counts[row.severity] = parseInt(row.count);
  }

  // Weighted score: critical=10, high=5, medium=2, low=0.5
  const score = counts.critical * 10 + counts.high * 5 + counts.medium * 2 + counts.low * 0.5;

  if (score >= 50 || counts.critical >= 3) return { level: 'CRITICAL', score, description: 'Multiple critical-severity events in the last 24 hours. Maximum vigilance required.' };
  if (score >= 30 || counts.critical >= 1) return { level: 'SEVERE', score, description: 'Critical geopolitical events detected. Monitor closely for market impact.' };
  if (score >= 15) return { level: 'HIGH', score, description: 'Elevated geopolitical activity. Several significant events in progress.' };
  if (score >= 5) return { level: 'ELEVATED', score, description: 'Moderate geopolitical activity. Some events worth monitoring.' };
  return { level: 'LOW', score, description: 'Geopolitical landscape relatively calm. Normal monitoring.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Format helper
// ─────────────────────────────────────────────────────────────────────────────

function formatEvent(row) {
  return {
    id: row.id,
    source: row.source,
    sourceUrl: row.source_url,
    title: row.title,
    summary: row.summary,
    category: row.category,
    severity: row.severity,
    region: row.region,
    publishedAt: row.published_at,
    fetchedAt: row.fetched_at,
    impact: row.impact_score ? {
      score: row.impact_score,
      marketDirection: row.market_direction,
      affectedSectors: safeJsonParse(row.affected_sectors, []),
      affectedTickers: safeJsonParse(row.affected_tickers, []),
      timeHorizon: row.time_horizon,
      reasoning: row.reasoning,
    } : null,
  };
}

function safeJsonParse(val, fallback) {
  // pg returns JSONB columns as parsed objects already
  if (typeof val === 'object' && val !== null) return val;
  try { return JSON.parse(val); } catch { return fallback; }
}

module.exports = {
  fetchAndStoreEvents,
  getRecentEvents,
  getEventById,
  getLiveEvents,
  getTrumpEvents,
  getHighImpactEvents,
  getEventStats,
  getTimeline,
  getRegionSummary,
  getUnanalyzedEvents,
  getUnalertedHighImpactEvents,
  markAlertSent,
  getThreatLevel,
};
