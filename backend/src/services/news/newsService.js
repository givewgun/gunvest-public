const axios = require('axios');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');

const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
const FINNHUB = 'https://finnhub.io/api/v1';

const POS_WORDS = ['surge', 'rally', 'beat', 'record', 'gain', 'growth', 'profit', 'bullish', 'upgrade', 'buy', 'breakthrough', 'strong', 'boom'];
const NEG_WORDS = ['crash', 'fall', 'drop', 'loss', 'miss', 'bear', 'recession', 'tariff', 'layoff', 'downgrade', 'sell', 'risk', 'warn', 'decline', 'plunge'];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function scoreSentiment(text) {
  const lower = (text || '').toLowerCase();
  const pos = POS_WORDS.filter(w => lower.includes(w)).length;
  const neg = NEG_WORDS.filter(w => lower.includes(w)).length;
  if (pos > neg) return 'positive';
  if (neg > pos) return 'negative';
  return 'neutral';
}

/**
 * Normalise a Finnhub article to the shape News.jsx expects.
 * Frontend accesses: article.headline, article.source, article.datetime,
 *                    article.sentiment, article.summary, article.url
 *
 * Finnhub datetime is a Unix timestamp (seconds) — convert to ISO string.
 */
function normaliseFinnhub(n) {
  return {
    id: n.id,
    headline: n.headline || 'Untitled',
    summary: n.summary || '',
    source: n.source || 'Unknown',
    url: n.url || '',
    imageUrl: n.image || '',
    // Convert unix seconds → ISO string so `new Date(article.datetime)` works
    datetime: n.datetime ? new Date(n.datetime * 1000).toISOString() : new Date().toISOString(),
    sentiment: scoreSentiment((n.headline || '') + ' ' + (n.summary || '')),
    category: n.category || 'general',
    relatedTickers: [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * General market news (for the "Market" tab).
 */
async function getMarketNews(limit = 30) {
  return cache.getOrFetch('news:market', async () => {
    if (!FINNHUB_KEY) return getMockNews();
    try {
      const { data } = await axios.get(`${FINNHUB}/news`, {
        params: { category: 'general', token: FINNHUB_KEY },
        timeout: 8000,
      });
      return (data || []).slice(0, limit).map(normaliseFinnhub);
    } catch (err) {
      logger.warn('Finnhub market news failed:', err);
      return getMockNews();
    }
  }, 300);
}

/**
 * Ticker-specific news (for the "Ticker" tab).
 */
async function getTickerNews(ticker, limit = 20) {
  return cache.getOrFetch(`news:${ticker}`, async () => {
    if (!FINNHUB_KEY) return [];
    const from = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];
    const to   = new Date().toISOString().split('T')[0];
    try {
      const { data } = await axios.get(`${FINNHUB}/company-news`, {
        params: { symbol: ticker, from, to, token: FINNHUB_KEY },
        timeout: 8000,
      });
      return (data || []).slice(0, limit).map(n => ({
        ...normaliseFinnhub(n),
        ticker,
      }));
    } catch (err) {
      logger.warn(`Ticker news for ${ticker} failed:`, err);
      return [];
    }
  }, 300);
}

/**
 * Macro-focused news: Fed, tariffs, inflation, recession (for the "Macro" tab).
 * Filters general news to macro-relevant categories, or falls back to general news.
 */
async function getMacroNews(limit = 20) {
  return cache.getOrFetch('news:macro', async () => {
    if (!FINNHUB_KEY) return getMockMacroNews();
    try {
      // Finnhub's 'forex' category covers macro topics; also pull 'general' and filter
      const [general, forex] = await Promise.allSettled([
        axios.get(`${FINNHUB}/news`, { params: { category: 'general', token: FINNHUB_KEY }, timeout: 8000 }),
        axios.get(`${FINNHUB}/news`, { params: { category: 'forex', token: FINNHUB_KEY }, timeout: 8000 }),
      ]);

      const MACRO_KEYWORDS = ['fed', 'federal reserve', 'fomc', 'inflation', 'cpi', 'pce', 'tariff',
                              'recession', 'gdp', 'unemployment', 'interest rate', 'treasury',
                              'powell', 'yield', 'dollar', 'dxy', 'macro'];

      const generalItems = general.status === 'fulfilled' ? (general.value.data || []) : [];
      const forexItems   = forex.status === 'fulfilled'   ? (forex.value.data || [])   : [];
      const combined     = [...forexItems, ...generalItems];

      const macroFiltered = combined.filter(n => {
        const text = ((n.headline || '') + ' ' + (n.summary || '')).toLowerCase();
        return MACRO_KEYWORDS.some(kw => text.includes(kw));
      });

      const source = macroFiltered.length >= 5 ? macroFiltered : combined;
      return source.slice(0, limit).map(normaliseFinnhub);
    } catch (err) {
      logger.warn('Macro news fetch failed:', err);
      return getMockMacroNews();
    }
  }, 300);
}

// ─────────────────────────────────────────────────────────────────────────────
// Mock fallbacks
// ─────────────────────────────────────────────────────────────────────────────

function getMockNews() {
  const now = new Date();
  return [
    { id: 1, headline: 'NVDA Reports Record AI Revenue, Shares Surge 8%', summary: 'Nvidia posted its best quarter driven by data center demand. Blackwell ramp exceeding expectations.', source: 'Bloomberg', url: '#', imageUrl: '', datetime: new Date(now - 3600000).toISOString(), sentiment: 'positive', category: 'stock', relatedTickers: ['NVDA'] },
    { id: 2, headline: 'Fed Holds Rates; Signals Two Cuts in 2026', summary: 'Federal Reserve kept rates at 5.25-5.50% but opened the door to two cuts this year.', source: 'Reuters', url: '#', imageUrl: '', datetime: new Date(now - 7200000).toISOString(), sentiment: 'positive', category: 'macro', relatedTickers: [] },
    { id: 3, headline: 'BTC Holds $70K Despite Market Volatility', summary: 'Bitcoin consolidating after recent rally, bulls targeting $80K next resistance.', source: 'CoinDesk', url: '#', imageUrl: '', datetime: new Date(now - 10800000).toISOString(), sentiment: 'neutral', category: 'crypto', relatedTickers: ['BTC'] },
    { id: 4, headline: 'AMD MI300X Gains Ground Against NVIDIA H100', summary: 'AMD closing the gap in AI accelerators, winning key cloud contracts from Azure.', source: 'The Verge', url: '#', imageUrl: '', datetime: new Date(now - 14400000).toISOString(), sentiment: 'positive', category: 'stock', relatedTickers: ['AMD', 'NVDA'] },
    { id: 5, headline: 'Trump Tariffs: New 15% Levy on Semiconductors Announced', summary: 'Markets react negatively as new tariffs hit chip imports from Taiwan and South Korea.', source: 'WSJ', url: '#', imageUrl: '', datetime: new Date(now - 18000000).toISOString(), sentiment: 'negative', category: 'macro', relatedTickers: ['TSM', 'NVDA', 'AMD'] },
  ];
}

function getMockMacroNews() {
  const now = new Date();
  return [
    { id: 10, headline: 'Fed Signals Patient Approach to Rate Cuts Amid Sticky Inflation', summary: 'FOMC minutes reveal policymakers want more evidence inflation is sustainably at 2% before easing.', source: 'Reuters', url: '#', imageUrl: '', datetime: new Date(now - 3600000).toISOString(), sentiment: 'neutral', category: 'macro', relatedTickers: [] },
    { id: 11, headline: 'US CPI Comes in Hot at 3.5% — Rate Cut Timeline Pushed Back', summary: 'Consumer prices rose more than expected in March, dimming hopes for a June cut.', source: 'Bloomberg', url: '#', imageUrl: '', datetime: new Date(now - 7200000).toISOString(), sentiment: 'negative', category: 'macro', relatedTickers: [] },
    { id: 12, headline: 'Treasury Yields Spike as Bond Market Prices Out Cuts', summary: '10Y yield hits 4.8%, highest since November. Tech stocks under pressure.', source: 'FT', url: '#', imageUrl: '', datetime: new Date(now - 10800000).toISOString(), sentiment: 'negative', category: 'macro', relatedTickers: [] },
    { id: 13, headline: 'Dollar Strengthens as Fed Holds Firm; Emerging Markets Under Pressure', summary: 'DXY up 0.6% this week. EM currencies and commodities feeling the squeeze.', source: 'WSJ', url: '#', imageUrl: '', datetime: new Date(now - 14400000).toISOString(), sentiment: 'neutral', category: 'macro', relatedTickers: [] },
  ];
}

module.exports = { getMarketNews, getTickerNews, getMacroNews };
