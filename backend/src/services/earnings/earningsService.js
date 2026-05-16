const axios = require('axios');
const cache = require('../../utils/cache');
const logger = require('../../utils/logger');
const dayjs = require('dayjs');

const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
const FINNHUB = 'https://finnhub.io/api/v1';

// Gun's full watchable ticker list
const ALL_TICKERS = ['NFLX','PLTR','TSM','NVDA','AMD','MSFT','META','GOOG','RKLB','ASTS','NBIS','GLD',
                     'AVGO','MU','APP','ARM','VRT','CRWD','SMCI','KTOS','PL'];

async function getUpcomingEarnings(days = 60) {
  return cache.getOrFetch(`earnings:${days}`, async () => {
    const from = dayjs().format('YYYY-MM-DD');
    const to   = dayjs().add(days, 'day').format('YYYY-MM-DD');

    if (!FINNHUB_KEY) return getMockEarnings();

    try {
      const { data } = await axios.get(`${FINNHUB}/calendar/earnings`, {
        params: { from, to, token: FINNHUB_KEY }, timeout: 10000,
      });
      const earnings = (data?.earningsCalendar || [])
        .filter(e => ALL_TICKERS.includes(e.symbol))
        .map(e => ({
          ticker: e.symbol,
          date: e.date,
          daysUntil: dayjs(e.date).diff(dayjs(), 'day'),
          epsEstimate: e.epsEstimate,
          epsActual: e.epsActual,
          revenueEstimate: e.revenueEstimate,
          hour: e.hour,
          isPortfolioTicker: ['NFLX','PLTR','TSM','NVDA','AMD','MSFT','META','GOOG','RKLB','ASTS','NBIS'].includes(e.symbol),
        }))
        .sort((a, b) => a.daysUntil - b.daysUntil);
      return earnings;
    } catch (err) {
      logger.warn('Earnings fetch failed:', err);
      return getMockEarnings();
    }
  }, 3600);
}

function getMockEarnings() {
  const base = dayjs();
  return [
    { ticker:'NVDA', date: base.add(5,'day').format('YYYY-MM-DD'), daysUntil:5, epsEstimate:6.78, revenueEstimate:38500000000, hour:'amc', isPortfolioTicker:true },
    { ticker:'MSFT', date: base.add(12,'day').format('YYYY-MM-DD'), daysUntil:12, epsEstimate:3.10, revenueEstimate:61200000000, hour:'amc', isPortfolioTicker:true },
    { ticker:'META', date: base.add(14,'day').format('YYYY-MM-DD'), daysUntil:14, epsEstimate:5.28, revenueEstimate:42100000000, hour:'amc', isPortfolioTicker:true },
    { ticker:'GOOG', date: base.add(14,'day').format('YYYY-MM-DD'), daysUntil:14, epsEstimate:2.01, revenueEstimate:89500000000, hour:'amc', isPortfolioTicker:true },
    { ticker:'AMD',  date: base.add(28,'day').format('YYYY-MM-DD'), daysUntil:28, epsEstimate:1.25, revenueEstimate:7200000000, hour:'amc', isPortfolioTicker:true },
    { ticker:'AVGO', date: base.add(35,'day').format('YYYY-MM-DD'), daysUntil:35, epsEstimate:14.10, revenueEstimate:14100000000, hour:'amc', isPortfolioTicker:false },
    { ticker:'PLTR', date: base.add(42,'day').format('YYYY-MM-DD'), daysUntil:42, epsEstimate:0.13, revenueEstimate:866000000, hour:'bmo', isPortfolioTicker:true },
    { ticker:'MU',   date: base.add(45,'day').format('YYYY-MM-DD'), daysUntil:45, epsEstimate:8.85, revenueEstimate:8700000000, hour:'amc', isPortfolioTicker:false },
  ];
}

module.exports = { getUpcomingEarnings };
