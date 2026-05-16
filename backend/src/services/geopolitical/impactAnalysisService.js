const { GoogleGenerativeAI } = require('@google/generative-ai');
const logger = require('../../utils/logger');
const config = require('../../config');
const { withTransaction } = require('../../db/database');

// ─────────────────────────────────────────────────────────────────────────────
// Gemini AI client (reuses same pattern as sentimentService)
// ─────────────────────────────────────────────────────────────────────────────

let _aiClient = null;
function getAiClient() {
  if (!config.geminiApiKey) return null;
  if (!_aiClient) _aiClient = new GoogleGenerativeAI(config.geminiApiKey);
  return _aiClient;
}

// ─────────────────────────────────────────────────────────────────────────────
// Keyword-based impact scoring (fallback when AI unavailable)
// ─────────────────────────────────────────────────────────────────────────────

const HighImpactKeywords = ['nuclear', 'invasion', 'war', 'missile', 'assassination', 'coup', 'martial law', 'emergency declaration'];
const MediumImpactKeywords = ['tariff', 'sanctions', 'airstrike', 'troops', 'embargo', 'trade war', 'executive order', 'cease-fire', 'interest rate'];
const SectorMap = {
  'oil': ['Energy'], 'gas': ['Energy'], 'opec': ['Energy'], 'petroleum': ['Energy'],
  'defense': ['Defense'], 'military': ['Defense'], 'weapon': ['Defense'],
  'semiconductor': ['Technology'], 'chip': ['Technology'], 'tech': ['Technology'], 'ai ': ['Technology'],
  'bank': ['Financials'], 'interest rate': ['Financials'], 'fed ': ['Financials'], 'treasury': ['Financials'],
  'gold': ['Commodities'], 'commodity': ['Commodities'], 'wheat': ['Commodities'], 'metal': ['Commodities'],
  'crypto': ['Crypto'], 'bitcoin': ['Crypto'], 'digital currency': ['Crypto'],
  'pharma': ['Healthcare'], 'drug': ['Healthcare'], 'health': ['Healthcare'],
};

function keywordImpactAnalysis(title, summary) {
  const text = `${title} ${summary}`.toLowerCase();

  // Impact score
  let score = 3;
  for (const kw of HighImpactKeywords) {
    if (text.includes(kw)) { score = Math.max(score, 8); break; }
  }
  for (const kw of MediumImpactKeywords) {
    if (text.includes(kw)) { score = Math.max(score, 5); break; }
  }

  // Affected sectors
  const sectors = new Set();
  for (const [keyword, sectorList] of Object.entries(SectorMap)) {
    if (text.includes(keyword)) {
      sectorList.forEach(s => sectors.add(s));
    }
  }

  // Market direction heuristic
  const bearishWords = ['war', 'attack', 'crash', 'crisis', 'sanctions', 'tariff', 'threat', 'bombing', 'invasion', 'missile'];
  const bullishWords = ['peace', 'deal', 'agreement', 'cease-fire', 'ceasefire', 'recovery', 'stimulus', 'cooperation', 'relief'];
  const bearish = bearishWords.filter(w => text.includes(w)).length;
  const bullish = bullishWords.filter(w => text.includes(w)).length;
  const direction = bearish > bullish ? 'bearish' : bullish > bearish ? 'bullish' : 'neutral';

  return {
    impactScore: score,
    marketDirection: direction,
    affectedSectors: [...sectors],
    affectedTickers: [],
    timeHorizon: score >= 7 ? 'immediate' : score >= 5 ? 'short-term' : 'long-term',
    reasoning: `Keyword-based analysis: ${direction} impact (score ${score}/10). Affected sectors: ${[...sectors].join(', ') || 'General market'}.`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Gemini AI batch analysis
// ─────────────────────────────────────────────────────────────────────────────

async function analyzeEventsWithAI(events) {
  const client = getAiClient();
  if (!client || !events.length) return null;

  try {
    const model = client.getGenerativeModel({ model: config.sentimentAiModel });
    const numbered = events.map((e, i) =>
      `${i + 1}. [${e.source}] ${e.title}${e.summary ? ` — ${e.summary.substring(0, 150)}` : ''}`
    ).join('\n');

    const result = await model.generateContent(
      `You are a geopolitical risk analyst assessing market impact of world events. For each event below, provide a JSON analysis.

${numbered}

Reply with only a JSON array (same order), each element:
{"impactScore":1-10,"marketDirection":"bullish"|"bearish"|"neutral","affectedSectors":["Energy","Tech",...],"affectedTickers":["AAPL","XOM",...],"timeHorizon":"immediate"|"short-term"|"long-term","reasoning":"one sentence"}

Rules:
- impactScore 1-3: minor/routine news
- impactScore 4-6: notable, some market sectors affected
- impactScore 7-8: significant, broad market impact likely
- impactScore 9-10: extreme, systemic risk or major geopolitical shift
- Focus on US market tickers for affectedTickers
- No explanation outside the JSON array.`
    );

    const text = result.response.text().trim();
    const json = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    const analyses = JSON.parse(json);

    if (!Array.isArray(analyses) || analyses.length !== events.length) return null;
    return analyses;
  } catch (err) {
    logger.debug(`AI impact analysis failed (${err}), falling back to keywords`);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Batch analyze and store
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Analyze unanalyzed events and store results.
 * Tries AI first, falls back to keyword analysis.
 * @param {Array} events — rows from geopolitical_events table
 * @returns {Promise<number>} count of events analyzed
 */
async function analyzeAndStore(events) {
  if (!events.length) return 0;

  // Try AI batch analysis first
  let aiResults = await analyzeEventsWithAI(events);

  let count = 0;
  await withTransaction(async (client) => {
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      const analysis = aiResults?.[i] || keywordImpactAnalysis(event.title, event.summary || '');

      // Clamp impact score to valid range
      const impactScore = Math.max(1, Math.min(10, analysis.impactScore || 3));

      const result = await client.query(
        `INSERT INTO event_impact_analysis
          (event_id, impact_score, market_direction, affected_sectors, affected_tickers, time_horizon, reasoning)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (event_id) DO NOTHING`,
        [
          event.id,
          impactScore,
          ['bullish', 'bearish', 'neutral'].includes(analysis.marketDirection) ? analysis.marketDirection : 'neutral',
          JSON.stringify(analysis.affectedSectors || []),
          JSON.stringify(analysis.affectedTickers || []),
          analysis.timeHorizon || 'short-term',
          (analysis.reasoning || '').substring(0, 500),
        ]
      );
      if (result.rowCount > 0) count++;
    }
  });

  logger.info(`Impact analysis: processed ${count} events (AI: ${aiResults ? 'yes' : 'fallback'})`);
  return count;
}

module.exports = {
  analyzeAndStore,
  keywordImpactAnalysis,
};
