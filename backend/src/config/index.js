const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

const DefaultRedditSubreddits = [
  'stocks',
  'wallstreetbets',
  'investing',
  'StockMarket',
  'ValueInvesting',
  'dividendinvesting',
  'options',
];

const config = {
  // Server
  port: parseInt(process.env.PORT, 10) || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',

  // Database (PostgreSQL)
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME || 'gunvest',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    poolMax: parseInt(process.env.DB_POOL_MAX, 10) || 10,
  },

  // Telegram
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
  telegramChatId: process.env.TELEGRAM_CHAT_ID,

  // APIs
  finnhubApiKey: process.env.FINNHUB_API_KEY,
  alphaVantageKey: process.env.ALPHA_VANTAGE_KEY,
  newsApiKey: process.env.NEWSAPI_KEY,

  // Reddit — comma-separated list overridable via env var
  redditSubreddits: process.env.REDDIT_SUBREDDITS
    ? process.env.REDDIT_SUBREDDITS.split(',').map(s => s.trim()).filter(Boolean)
    : DefaultRedditSubreddits,
  redditLookbackHours: parseInt(process.env.REDDIT_LOOKBACK_HOURS, 10) || 12,

  // AI sentiment — set GEMINI_API_KEY to enable free-tier analysis; SENTIMENT_AI_MODEL to override
  geminiApiKey: process.env.GEMINI_API_KEY,
  sentimentAiModel: process.env.SENTIMENT_AI_MODEL || 'gemini-2.5-flash',

  // Inverse Cramer — set YOUTUBE_API_KEY (free, Google Cloud) to auto-fetch Lightning Round picks
  youtubeApiKey: process.env.YOUTUBE_API_KEY,

  // Geopolitical monitoring — all free RSS/JSON sources, no API keys needed
  geopoliticalSources: {
    whitehouse: process.env.WHITEHOUSE_RSS || 'https://www.whitehouse.gov/news/feed/',
    pentagon: process.env.PENTAGON_RSS || 'https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1',
    stateDept: process.env.STATE_DEPT_RSS || 'https://www.state.gov/rss-feed/press-releases/feed/',
    treasury: process.env.TREASURY_RSS || 'https://news.google.com/rss/search?q=site:home.treasury.gov+press+releases&ceid=US:en&hl=en-US&gl=US',
    congress: process.env.CONGRESS_RSS || 'https://www.congress.gov/rss/most-viewed-bills.xml',
    fedReserve: process.env.FED_RSS || 'https://www.federalreserve.gov/feeds/press_all.xml',
    aljazeera: process.env.ALJAZEERA_RSS || 'https://www.aljazeera.com/xml/rss/all.xml',
    bbc: process.env.BBC_RSS || 'https://feeds.bbci.co.uk/news/world/rss.xml',
    npr: process.env.NPR_RSS || 'https://feeds.npr.org/1004/rss.xml',
    reuter: process.env.REUTER_RSS || 'https://rss.noleron.com/reuters/world',
    reuterGoogle: process.env.REUTER_GOOGLE_RSS || 'https://news.google.com/rss/search?q=when:24h+allinurl:reuters.com&ceid=US:en&hl=en-US&gl=US',
    ft: process.env.FT_RSS || 'https://www.ft.com/world?format=rss',
    wsj: process.env.WSJ_RSS || 'https://feeds.content.dowjones.io/public/rss/RSSWorldNews',
    tg: process.env.TG_RSS || 'https://www.theguardian.com/world/rss',
    firstpost: process.env.FIRST_POST_RSS || 'https://www.firstpost.com/commonfeeds/v1/mfp/rss/world.xml',
    france24: process.env.FRANCE24_RSS || 'https://www.france24.com/en/rss',
    // Trump-dedicated sources
    truthSocial: process.env.TRUTH_SOCIAL_RSS || 'https://www.trumpstruth.org/feed',
    trumpNews: process.env.TRUMP_NEWS_RSS || 'https://news.google.com/rss/search?q=Trump+OR+%22White+House%22+when:1d&ceid=US:en&hl=en-US&gl=US',
  },
  geopoliticalAlertThreshold: parseInt(process.env.GEO_ALERT_THRESHOLD, 10) || 7,
  gdeltApiBase: process.env.GDELT_API_BASE || 'https://api.gdeltproject.org/api/v2',

  // Import portfolio and lessons config
  portfolio: require('./portfolio'),
  lessons: require('./lessons'),
};

module.exports = config;
