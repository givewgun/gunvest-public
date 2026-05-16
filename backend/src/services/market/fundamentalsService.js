const axios = require('axios');
const https = require('https');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');

// Yahoo Finance homepage sends huge response headers that overflow Node's default
// 16 KB parser limit. Use a custom agent with a higher maxHeaderSize.
const largeHeaderAgent = new https.Agent({ maxHeaderSize: 81920 });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ─── Crumb auth ───────────────────────────────────────────────────────────────

let crumbCache = null; // { crumb, cookie, expiresAt }

async function getYahooCrumb() {
  if (crumbCache && Date.now() < crumbCache.expiresAt) return crumbCache;

  // Try a few lightweight Yahoo URLs to collect the required cookies.
  // The full homepage often returns too many headers even at 80 KB.
  const seedUrls = [
    'https://finance.yahoo.com/quote/AAPL/',
    'https://finance.yahoo.com/',
  ];

  for (const url of seedUrls) {
    try {
      const homeRes = await axios.get(url, {
        timeout: 12000,
        httpsAgent: largeHeaderAgent,
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        maxRedirects: 5,
      });

      const rawCookies = homeRes.headers['set-cookie'] ?? [];
      if (!rawCookies.length) continue;
      const cookie = rawCookies.map(c => c.split(';')[0]).join('; ');

      const crumbRes = await axios.get(
        'https://query2.finance.yahoo.com/v1/test/getcrumb',
        {
          timeout: 8000,
          httpsAgent: largeHeaderAgent,
          headers: { 'User-Agent': UA, Cookie: cookie },
        }
      );

      const crumb = crumbRes.data;
      if (!crumb || typeof crumb !== 'string' || crumb.includes('<') || crumb.length > 20) {
        logger.debug(`Unexpected crumb value from ${url}`);
        continue;
      }

      crumbCache = { crumb, cookie, expiresAt: Date.now() + 50 * 60 * 1000 };
      logger.debug(`Yahoo crumb refreshed via ${url}`);
      return crumbCache;
    } catch (err) {
      logger.debug(`Crumb seed failed (${url}): ${err}`);
    }
  }

  logger.warn('Yahoo crumb fetch failed — all seed URLs exhausted');
  return null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function raw(obj, key) {
  return obj?.[key]?.raw ?? null;
}

// ─── v10 quoteSummary (full fundamentals) ────────────────────────────────────

const MODULES = 'summaryDetail,financialData,defaultKeyStatistics,assetProfile';

async function fetchQuoteSummary(ticker) {
  const auth = await getYahooCrumb();
  if (!auth) return null;

  for (const host of ['query1', 'query2']) {
    try {
      const { data } = await axios.get(
        `https://${host}.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}`,
        {
          params: { modules: MODULES, crumb: auth.crumb },
          timeout: 12000,
          httpsAgent: largeHeaderAgent,
          headers: { 'User-Agent': UA, Cookie: auth.cookie },
        }
      );

      const result = data?.quoteSummary?.result?.[0];
      if (!result) continue;

      const { summaryDetail: sd, financialData: fd, defaultKeyStatistics: ks, assetProfile: ap } = result;

      return {
        // Valuation
        trailingPE:    raw(sd, 'trailingPE'),
        forwardPE:     raw(sd, 'forwardPE'),
        pegRatio:      raw(ks, 'pegRatio'),
        priceToSales:  raw(sd, 'priceToSalesTrailing12Months'),
        priceToBook:   raw(sd, 'priceToBook'),
        evToEbitda:    raw(ks, 'enterpriseToEbitda'),
        evToRevenue:   raw(ks, 'enterpriseToRevenue'),
        // Per share
        trailingEps:   raw(ks, 'trailingEps'),
        forwardEps:    raw(ks, 'forwardEps'),
        // Growth
        revenueGrowth:   raw(fd, 'revenueGrowth'),
        earningsGrowth:  raw(fd, 'earningsGrowth'),
        // Margins / returns
        grossMargins:     raw(fd, 'grossMargins'),
        operatingMargins: raw(fd, 'operatingMargins'),
        profitMargins:    raw(fd, 'profitMargins') ?? raw(ks, 'profitMargins'),
        returnOnEquity:   raw(fd, 'returnOnEquity'),
        returnOnAssets:   raw(fd, 'returnOnAssets'),
        // Balance sheet
        debtToEquity: raw(fd, 'debtToEquity'),
        currentRatio: raw(fd, 'currentRatio'),
        quickRatio:   raw(fd, 'quickRatio'),
        // Size
        totalRevenue:    raw(fd, 'totalRevenue'),
        freeCashflow:    raw(fd, 'freeCashflow'),
        marketCap:       raw(sd, 'marketCap'),
        enterpriseValue: raw(ks, 'enterpriseValue'),
        // Risk / dividends
        beta:          raw(sd, 'beta'),
        dividendYield: raw(sd, 'dividendYield'),
        dividendRate:  raw(sd, 'dividendRate'),
        // Profile
        sector:   ap?.sector   ?? null,
        industry: ap?.industry ?? null,
      };
    } catch (err) {
      logger.debug(`quoteSummary (${host}) failed for ${ticker}: ${err}`);
      if (err.response?.status === 401 || err.response?.status === 403) crumbCache = null;
    }
  }
  return null;
}

// ─── Finnhub basic metrics fallback ──────────────────────────────────────────
// Finnhub /stock/metric returns basic fundamentals like P/E, P/B, etc.
// and is already authorised via FINNHUB_API_KEY used elsewhere in this project.

async function fetchFinnhubMetrics(ticker) {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) return null;

  try {
    const [metricRes, profileRes] = await Promise.allSettled([
      axios.get('https://finnhub.io/api/v1/stock/metric', {
        params: { symbol: ticker, metric: 'all', token: apiKey },
        timeout: 8000,
      }),
      axios.get('https://finnhub.io/api/v1/stock/profile2', {
        params: { symbol: ticker, token: apiKey },
        timeout: 8000,
      }),
    ]);

    const m = metricRes.status === 'fulfilled' ? metricRes.value.data?.metric ?? {} : {};
    const p = profileRes.status === 'fulfilled' ? profileRes.value.data ?? {} : {};

    // Finnhub returns direct numbers, not { raw } wrappers
    const n = (v) => (v == null || v === 0 ? null : v);

    // Helper: Finnhub returns percentages as numbers (e.g. 49.52 = 49.52%), convert to decimal
    const pct = (key) => n(m[key]) != null ? m[key] / 100 : null;

    return {
      // peBasicExclExtraTTM = trailing P/E (TTM), forwardPE = forward P/E (direct field)
      trailingPE:       n(m['peBasicExclExtraTTM']),
      forwardPE:        n(m['forwardPE']),
      // pegTTM is the correct PEG field; pegAnnual does not exist in the API response
      pegRatio:         n(m['pegTTM']),
      priceToSales:     n(m['psTTM']),
      priceToBook:      n(m['pbAnnual']),
      evToEbitda:       n(m['evEbitdaTTM']),
      evToRevenue:      n(m['evRevenueTTM']),
      trailingEps:      n(m['epsBasicExclExtraItemsTTM']),
      revenueGrowth:    pct('revenueGrowthTTMYoy'),
      earningsGrowth:   pct('epsGrowthTTMYoy'),
      grossMargins:     pct('grossMarginTTM'),
      operatingMargins: pct('operatingMarginTTM'),
      profitMargins:    pct('netProfitMarginTTM'),
      returnOnEquity:   pct('roeTTM'),
      returnOnAssets:   pct('roaTTM'),
      // Finnhub returns D/E as a decimal (e.g. 0.051); Yahoo returns * 100 — keep Yahoo scale
      debtToEquity:     n(m['totalDebt/totalEquityAnnual']) != null
        ? m['totalDebt/totalEquityAnnual'] * 100
        : null,
      currentRatio:  n(m['currentRatioAnnual']),
      quickRatio:    n(m['quickRatioAnnual']),
      beta:          n(m['beta']),
      // Absolute revenue/FCF not available in /stock/metric — would need financials endpoint
      totalRevenue:  null,
      freeCashflow:  null,
      marketCap:       n(m['marketCapitalization']) != null ? m['marketCapitalization'] * 1e6 : null,
      enterpriseValue: n(m['enterpriseValue'])       != null ? m['enterpriseValue']       * 1e6 : null,
      dividendYield: n(m['currentDividendYieldTTM']) != null ? m['currentDividendYieldTTM'] / 100 : null,
      dividendRate:  n(m['dividendPerShareTTM']),
      sector:   p.finnhubIndustry ?? null,
      industry: null,
    };
  } catch (err) {
    logger.debug(`Finnhub metrics failed for ${ticker}: ${err}`);
    return null;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

async function fetchFundamentals(ticker) {
  // 1. Finnhub (primary — reliable, no auth required)
  const finnhub = await fetchFinnhubMetrics(ticker);
  if (finnhub) return { ticker, ...finnhub };

  // 2. Yahoo Finance quoteSummary (fallback)
  const yahoo = await fetchQuoteSummary(ticker);
  if (yahoo) {
    logger.debug(`Using Yahoo Finance fallback for ${ticker}`);
    return { ticker, ...yahoo, _source: 'yahoo' };
  }

  logger.warn(`Failed to fetch fundamentals for ${ticker}`);
  return { ticker, error: 'Fundamentals unavailable' };
}

async function getFundamentals(ticker) {
  return cache.getOrFetch(`fundamentals:${ticker}`, () => fetchFundamentals(ticker), 600);
}

module.exports = { getFundamentals };
