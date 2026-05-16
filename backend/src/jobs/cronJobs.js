const cron = require('node-cron');
const logger = require('../utils/logger');
const portfolioService = require('../services/portfolio/portfolioService');
const telegramService  = require('../services/notifications/telegramService');
const newsService      = require('../services/news/newsService');
const macroService     = require('../services/macro/macroService');
const earningsService  = require('../services/earnings/earningsService');
const cramerService    = require('../services/cramer/cramerService');
const geopoliticalService   = require('../services/geopolitical/geopoliticalService');
const impactAnalysisService = require('../services/geopolitical/impactAnalysisService');

let scheduledJobs = [];

// ─────────────────────────────────────────────────────────────────────────────
// Every 5 min: price check, trim triggers, large portfolio drops
// ─────────────────────────────────────────────────────────────────────────────

const job5min = cron.schedule('*/5 * * * *', async () => {
  try {
    logger.debug('Cron 5min: price check');

    const [health, { dailyPL, dailyPLPct }] = await Promise.all([
      portfolioService.getHealthCheck(),
      portfolioService.getDailyChange(),
    ]);

    // Alert on critical health flags (trim triggers, stop-loss breaches)
    const criticalFlags = health.flags.filter(f => f.type === 'critical' && f.ticker);
    for (const flag of criticalFlags) {
      await telegramService.sendAlert(`${flag.message}`);
    }

    // Alert if total portfolio drops >5% intraday
    if (dailyPLPct < -5) {
      await telegramService.sendAlert(
        `Portfolio down ${Math.abs(dailyPLPct).toFixed(2)}% today ($${dailyPL.toFixed(0)})`
      );
    }

    // Broadcast update to connected WebSocket clients
    if (typeof global.broadcastPortfolioUpdate === 'function') {
      await global.broadcastPortfolioUpdate();
    }
  } catch (err) {
    logger.error('Cron 5min error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 15 min: news refresh, breaking-news Telegram samples
// ─────────────────────────────────────────────────────────────────────────────

const job15min = cron.schedule('*/15 * * * *', async () => {
  try {
    logger.debug('Cron 15min: news check');

    const marketNews = await newsService.getMarketNews();
    const snap = await portfolioService.getPortfolioSnapshot();
    const portfolioTickers = new Set(snap.positions.map(p => p.ticker));

    // Sample one significant news item related to Gun's holdings
    for (const article of marketNews.slice(0, 10)) {
      const related = (article.relatedTickers || []).find(t => portfolioTickers.has(t));
      if (related && article.sentiment !== 'neutral' && Math.random() < 0.15) {
        await telegramService.sendBreakingNews(article);
        break; // one notification per cycle
      }
    }
  } catch (err) {
    logger.error('Cron 15min error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Daily 9:00 AM Bangkok (02:00 UTC): Morning brief
// ─────────────────────────────────────────────────────────────────────────────

const jobMorningBrief = cron.schedule('0 2 * * *', async () => {
  try {
    logger.info('Cron morning brief');

    const [snap, macroSnap] = await Promise.all([
      portfolioService.getPortfolioSnapshot(),
      macroService.getMacroSnapshot(),
    ]);

    const sign = snap.dailyPLPct >= 0 ? '+' : '';
    let msg = '🌅 MORNING BRIEF (Bangkok 9 AM)\n━━━━━━━━━━━━━━━━━━\n\n';
    msg += `💼 Portfolio: $${snap.totalValue.toLocaleString()}\n`;
    msg += `📈 Today: ${sign}${snap.dailyPLPct.toFixed(2)}% ($${snap.dailyPL.toFixed(0)})\n`;
    msg += `📊 Total P/L: ${snap.unrealizedPLPct.toFixed(2)}%\n\n`;

    const { level, description } = macroSnap.riskEnvironment;
    msg += `🌍 Macro: ${level.toUpperCase()} RISK\n${description}\n\n`;
    msg += `VIX: ${macroSnap.indicators.vix.value.toFixed(1)} | 10Y: ${macroSnap.indicators.yields.ten_year.toFixed(2)}%\n\n`;

    // Geopolitical brief
    const threatLevel = await geopoliticalService.getThreatLevel();
    const levelEmoji = { LOW: '🟢', ELEVATED: '🟡', HIGH: '🟠', SEVERE: '🔴', CRITICAL: '⚫' };
    msg += `${levelEmoji[threatLevel.level] || '⚪'} Geopolitical: ${threatLevel.level}\n`;
    msg += threatLevel.description;

    await telegramService.enqueueMessage(msg);
  } catch (err) {
    logger.error('Cron morning brief error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Twice Daily: 10:30 PM & 6:30 AM Bangkok (15:30 & 23:30 UTC)
// ─────────────────────────────────────────────────────────────────────────────

const jobPostMarket = cron.schedule('30 15,23 * * *', async () => {
  try {
    logger.info('Cron market summary');

    const [snap, health] = await Promise.all([
      portfolioService.getPortfolioSnapshot(),
      portfolioService.getHealthCheck(),
    ]);

    const sign = snap.dailyPLPct >= 0 ? '+' : '';
    let msg = '📊 MARKET SUMMARY\n━━━━━━━━━━━━━━━━━━\n';
    msg += `Value: $${snap.totalValue.toLocaleString()}\n`;
    msg += `Today: ${sign}${snap.dailyPLPct.toFixed(2)}% ($${snap.dailyPL.toFixed(0)})\n`;
    msg += `Total P/L: ${snap.unrealizedPLPct >= 0 ? '+' : ''}${snap.unrealizedPLPct.toFixed(2)}%\n`;
    msg += `Goal: ${snap.goalProgress.toFixed(1)}% of $1M\n\n`;

    const criticals = health.flags.filter(f => f.type === 'critical');
    const warnings  = health.flags.filter(f => f.type === 'warning');
    if (criticals.length) {
      msg += `🚨 ACTION REQUIRED (${criticals.length}):\n`;
      criticals.forEach(f => { msg += `  • ${f.message}\n`; });
    }
    if (warnings.length) {
      msg += `⚠️ Warnings (${warnings.length}):\n`;
      warnings.slice(0, 3).forEach(f => { msg += `  • ${f.message}\n`; });
    }
    if (!criticals.length && !warnings.length) msg += '✅ Portfolio health: GOOD';

    await telegramService.enqueueMessage(msg);

    // Persist daily snapshot
    await portfolioService.saveSnapshot();
  } catch (err) {
    logger.error('Cron market summary error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Saturday 9:00 AM Bangkok (02:00 UTC): Weekly plan prep
// ─────────────────────────────────────────────────────────────────────────────

const jobWeeklyPlanning = cron.schedule('0 2 * * 6', async () => {
  try {
    logger.info('Cron weekly plan');

    const [snap, upcomingEarnings] = await Promise.all([
      portfolioService.getPortfolioSnapshot(),
      earningsService.getUpcomingEarnings(),
    ]);

    let msg = '📋 WEEKLY PLAN PREP (Sat 9 AM)\n━━━━━━━━━━━━━━━━━━\n\n';
    msg += `Portfolio: $${snap.totalValue.toLocaleString()}\n`;
    msg += `Return: ${snap.unrealizedPLPct >= 0 ? '+' : ''}${snap.unrealizedPLPct.toFixed(2)}%\n\n`;

    const thisWeek = upcomingEarnings.filter(e => e.daysUntil <= 7);
    if (thisWeek.length) {
      msg += '📅 Earnings this week:\n';
      thisWeek.forEach(e => { msg += `  • ${e.ticker}: ${e.date}\n`; });
      msg += '\n';
    }

    msg += '🎯 Checklist:\n';
    msg += '  1. Review watchlist for entries\n';
    msg += '  2. Check allocation drift\n';
    msg += '  3. Review lessons\n';
    msg += '  4. Plan trades (enter in system before buying)';

    await telegramService.enqueueMessage(msg);
  } catch (err) {
    logger.error('Cron weekly plan error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// First Sunday of Jan/Apr/Jul/Oct (02:00 UTC): Quarterly rebalance reminder
// ─────────────────────────────────────────────────────────────────────────────

const jobQuarterlyRebalance = cron.schedule('0 2 * * 0', async () => {
  try {
    const now = new Date();
    const month = now.getMonth(); // 0=Jan, 3=Apr, 6=Jul, 9=Oct
    const day   = now.getDate();
    if (![0, 3, 6, 9].includes(month) || day > 7) return; // not first Sunday of quarter

    logger.info('Cron quarterly rebalance');

    const snap = await portfolioService.getPortfolioSnapshot();

    let msg = '🔄 QUARTERLY REBALANCE REMINDER\n━━━━━━━━━━━━━━━━━━\n\n';
    msg += `Portfolio: $${snap.totalValue.toLocaleString()}\n\n`;
    msg += '📊 Category Allocation:\n';

    Object.entries(snap.categoryAllocPct).forEach(([cat, pct]) => {
      msg += `  ${cat}: ${pct.toFixed(1)}%\n`;
    });

    msg += '\n🎯 Action: Review drift vs targets. Rebalance if any category >3% off target.';

    await telegramService.enqueueMessage(msg);
  } catch (err) {
    logger.error('Cron quarterly rebalance error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 4 hours: refresh Inverse Cramer picks from YouTube
// ─────────────────────────────────────────────────────────────────────────────

const jobCramerRefresh = cron.schedule('0 */4 * * *', async () => {
  try {
    const count = await cramerService.refreshPicks();
    logger.info(`Cron Cramer refresh: ${count} picks updated`);
  } catch (err) {
    logger.error('Cron Cramer refresh error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 10 min: fetch US government geopolitical feeds
// ─────────────────────────────────────────────────────────────────────────────

const jobGeoGov = cron.schedule('*/10 * * * *', async () => {
  try {
    const items = await geopoliticalService.fetchAndStoreEvents('gov');
    if (items.length > 0) logger.debug(`Cron geo-gov: ${items.length} new events`);
  } catch (err) {
    logger.error('Cron geo-gov error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 3 min: fetch world news feeds (GDELT, Al Jazeera)
// ─────────────────────────────────────────────────────────────────────────────

const jobGeoWorld = cron.schedule('*/3 * * * *', async () => {
  try {
    const items = await geopoliticalService.fetchAndStoreEvents('world');
    if (items.length > 0) logger.debug(`Cron geo-world: ${items.length} new events`);
  } catch (err) {
    logger.error('Cron geo-world error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 15 min: fetch Trump news
// Every 5 min: fetch Trump Truth Social feed
// ─────────────────────────────────────────────────────────────────────────────

const jobGeoTrump = cron.schedule('*/15 * * * *', async () => {
  try {
    const items = await geopoliticalService.fetchAndStoreEvents('trumpGeo');
    if (items.length > 0) logger.debug(`Cron geo-trump: ${items.length} new events`);
  } catch (err) {
    logger.error('Cron geo-trump error:', err);
  }
}, { scheduled: false });

const jobTrumpTruth = cron.schedule('*/5 * * * *', async () => {
  try {
    const items = await geopoliticalService.fetchAndStoreEvents('trumpTruth');
    
    if (items.length > 0) {
      logger.info(`Cron geo-trump: ${items.length} new events`);
      
      for (const item of items) {
        const messageText = `**🤡New Trump Truth Social Post🤡**\n\n${item.title}\n\nLink: ${item.sourceUrl}`;
        
        // Use your existing telegram service method
        await telegramService.sendAlert(messageText);
      }
    }
  } catch (err) {
    logger.error('Cron geo-trump error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Every 20 min: run AI impact analysis on unanalyzed events + send alerts
// ─────────────────────────────────────────────────────────────────────────────

const jobGeoAnalysis = cron.schedule('*/20 * * * *', async () => {
  try {
    // Analyze unanalyzed events from the past 2 hours
    const unanalyzed = await geopoliticalService.getUnanalyzedEvents(2);
    if (unanalyzed.length > 0) {
      await impactAnalysisService.analyzeAndStore(unanalyzed);
    }

    // Send Telegram alerts for high-impact events not yet alerted
    const unalerted = await geopoliticalService.getUnalertedHighImpactEvents();
    for (const event of unalerted) {
      await telegramService.sendGeopoliticalAlert(event);
      await geopoliticalService.markAlertSent(event.id);
    }

    // Broadcast to WebSocket clients
    if (typeof global.broadcastGeopoliticalUpdate === 'function') {
      await global.broadcastGeopoliticalUpdate();
    }
  } catch (err) {
    logger.error('Cron geo-analysis error:', err);
  }
}, { scheduled: false });

// ─────────────────────────────────────────────────────────────────────────────
// Lifecycle
// ─────────────────────────────────────────────────────────────────────────────

function initializeCronJobs() {
  scheduledJobs = [job5min, job15min, jobMorningBrief, jobPostMarket, jobWeeklyPlanning, jobQuarterlyRebalance, jobCramerRefresh, jobGeoGov, jobGeoWorld, jobGeoTrump, jobTrumpTruth, jobGeoAnalysis];
  scheduledJobs.forEach(job => job.start());
  logger.info(`Initialized ${scheduledJobs.length} cron jobs`);
}

function stopAllCronJobs() {
  scheduledJobs.forEach(job => job.stop());
  scheduledJobs = [];
  logger.info('All cron jobs stopped');
}

module.exports = { initializeCronJobs, stopAllCronJobs };
