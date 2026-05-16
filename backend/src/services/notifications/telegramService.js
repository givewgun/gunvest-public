const TelegramBot = require('node-telegram-bot-api');
const logger = require('../../utils/logger');
const config = require('../../config');

class TelegramService {
  constructor() {
    this.bot = null;
    this.chatId = config.telegramChatId;
    this.lastMessageTime = 0;
    this.messageQueue = [];
    this.processingQueue = false;

    if (config.telegramBotToken && config.telegramChatId) {
      try {
        this.bot = new TelegramBot(config.telegramBotToken, { polling: true });
        this.setupCommandHandlers();
        logger.info('Telegram bot initialized');
      } catch (err) {
        logger.error('Failed to initialize Telegram bot:', err);
      }
    } else {
      logger.warn('Telegram credentials not configured');
    }
  }

  /**
   * Rate limiting: max 20 messages per minute
   */
  isRateLimited() {
    const now = Date.now();
    const timeSinceLastMessage = now - this.lastMessageTime;
    const minIntervalMs = 60000 / 20; // 3 seconds per message for 20/min
    return timeSinceLastMessage < minIntervalMs;
  }

  /**
   * Send alert message
   */
  async sendAlert(message) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured, cannot send alert');
      return false;
    }
    return this.enqueueMessage(`🚨 ALERT\n\n${message}`);
  }

  /**
   * Send portfolio summary.
   * snapshot: result of portfolioService.getPortfolioSnapshot()
   * health:   result of portfolioService.getHealthCheck() — shape: { flags, position_count }
   */
  async sendPortfolioSummary(snapshot, health) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured');
      return false;
    }

    try {
      const flags = health?.flags || [];
      const isHealthy = flags.filter(f => f.type !== 'info').length === 0;
      const criticalFlags = flags.filter(f => f.type === 'critical');
      const warningFlags = flags.filter(f => f.type === 'warning');

      const goalProgress = snapshot.goalProgress ?? 0;

      let message = `📊 PORTFOLIO SUMMARY\n━━━━━━━━━━━━━━━━━━\n`;
      message += `Market Value: $${snapshot.totalValue.toLocaleString()}\n`;
      message += `Cost Basis:   $${snapshot.totalCost.toLocaleString()}\n`;
      message += `Unrealized P/L: $${snapshot.unrealizedPL.toLocaleString()} (${snapshot.unrealizedPLPct.toFixed(2)}%)\n`;
      message += `Goal Progress: ${goalProgress.toFixed(1)}% toward $1M\n\n`;
      message += isHealthy ? '✅ Portfolio Health: GOOD' : '⚠️ Portfolio Health: ISSUES DETECTED';

      if (criticalFlags.length > 0) {
        message += `\n\n🎯 Critical (${criticalFlags.length}):\n`;
        criticalFlags.forEach(f => { message += `  • ${f.message}\n`; });
      }
      if (warningFlags.length > 0) {
        message += `\n⚠️ Warnings (${warningFlags.length}):\n`;
        warningFlags.forEach(f => { message += `  • ${f.message}\n`; });
      }

      return this.enqueueMessage(message);
    } catch (err) {
      logger.error('Error formatting portfolio summary:', err);
      return false;
    }
  }

  /**
   * Send breaking news alert
   */
  async sendBreakingNews(newsItem) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured');
      return false;
    }

    try {
      const sentimentEmoji = { positive: '📈', negative: '📉', neutral: '📊' };
      const message = `${sentimentEmoji[newsItem.sentiment] || '📰'} BREAKING NEWS\n\n${newsItem.title}\n\nSource: ${newsItem.source}\nTime: ${new Date(newsItem.datetime).toLocaleString()}\n${newsItem.url ? `\nRead more: ${newsItem.url}` : ''}`;
      return this.enqueueMessage(message);
    } catch (err) {
      logger.error('Error sending breaking news:', err);
      return false;
    }
  }

  /**
   * Send URGENT trim alert
   */
  async sendTrimAlert(ticker, currentPrice, triggerPrice) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured');
      return false;
    }

    const gainPct = ((currentPrice - triggerPrice) / triggerPrice) * 100;
    const message = `🎯 TRIM TRIGGER HIT!\n\nTicker: ${ticker}\nCurrent Price: $${currentPrice.toFixed(2)}\nTrigger (2x): $${triggerPrice.toFixed(2)}\nGain: ${gainPct.toFixed(1)}%\n\nACTION: Consider scaling out 25% per the profit-taking plan.`;
    return this.enqueueMessage(message);
  }

  /**
   * Send geopolitical event alert (high-impact events)
   */
  async sendGeopoliticalAlert(event) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured');
      return false;
    }

    try {
      const severityEmoji = { critical: '🔴', high: '🟠', medium: '🟡', low: '⚪' };
      const directionEmoji = { bearish: '📉', bullish: '📈', neutral: '📊' };

      const emoji = severityEmoji[event.severity] || '⚪';
      const impact = event.impact_score ? ` | Impact: ${event.impact_score}/10` : '';
      const direction = event.market_direction ? ` ${directionEmoji[event.market_direction] || ''}` : '';
      const sectors = event.affected_sectors ? `\nSectors: ${event.affected_sectors}` : '';
      const reasoning = event.reasoning ? `\n\n💡 ${event.reasoning}` : '';

      const message = `${emoji} GEOPOLITICAL ALERT${direction}\n━━━━━━━━━━━━━━━━━━\n\n${event.title}\n\nSource: ${event.source}${impact}${sectors}${reasoning}\n${event.source_url ? `\n🔗 ${event.source_url}` : ''}`;
      return this.enqueueMessage(message);
    } catch (err) {
      logger.error('Error sending geopolitical alert:', err);
      return false;
    }
  }

  /**
   * Send geopolitical summary (for morning brief / on-demand)
   */
  async sendGeopoliticalSummary(threatLevel, stats, topEvents) {
    if (!this.bot || !this.chatId) return false;

    try {
      const levelEmoji = { LOW: '🟢', ELEVATED: '🟡', HIGH: '🟠', SEVERE: '🔴', CRITICAL: '⚫' };

      let msg = `🌐 GEOPOLITICAL BRIEF\n━━━━━━━━━━━━━━━━━━\n\n`;
      msg += `${levelEmoji[threatLevel.level] || '⚪'} Threat Level: ${threatLevel.level}\n`;
      msg += `${threatLevel.description}\n\n`;
      msg += `📊 Last 24h: ${stats.todayCount} events\n`;
      msg += `🔴 Active crises: ${stats.activeCrises}\n`;
      msg += `⚡ High-impact: ${stats.highImpactCount}\n`;

      if (topEvents.length > 0) {
        msg += `\n📌 Top Events:\n`;
        topEvents.slice(0, 5).forEach(e => {
          const score = e.impact?.score ? ` [${e.impact.score}/10]` : '';
          msg += `  • ${e.title.substring(0, 80)}${score}\n`;
        });
      }

      return this.enqueueMessage(msg);
    } catch (err) {
      logger.error('Error sending geopolitical summary:', err);
      return false;
    }
  }

  /**
   * Send lesson reminder when triggered
   */
  async sendLessonReminder(lesson) {
    if (!this.bot || !this.chatId) {
      logger.warn('Telegram bot not configured');
      return false;
    }

    const severityEmoji = { critical: '🚫', warning: '⚠️', info: 'ℹ️' };
    const message = `${severityEmoji[lesson.severity] || 'ℹ️'} LESSON REMINDER\n\n${lesson.lesson}\n\nContext: ${lesson.story.substring(0, 150)}...\n\nRemember: You paid $100K for these lessons. Don't pay twice.`;
    return this.enqueueMessage(message);
  }

  /**
   * Queue message with rate limiting
   */
  async enqueueMessage(text) {
    if (!this.bot || !this.chatId) return false;
    return new Promise((resolve) => {
      this.messageQueue.push({ text, resolve });
      this.processQueue();
    });
  }

  /**
   * Process message queue with rate limiting
   */
  async processQueue() {
    if (this.processingQueue || this.messageQueue.length === 0) return;
    this.processingQueue = true;

    while (this.messageQueue.length > 0) {
      if (this.isRateLimited()) {
        await new Promise(resolve => setTimeout(resolve, 100));
        continue;
      }

      const { text, resolve } = this.messageQueue.shift();
      try {
        await this.bot.sendMessage(this.chatId, text);
        this.lastMessageTime = Date.now();
        logger.debug('Telegram message sent');
        resolve(true);
      } catch (err) {
        logger.error('Failed to send Telegram message:', err);
        resolve(false);
      }
    }

    this.processingQueue = false;
  }

  /**
   * Setup command handlers
   */
  setupCommandHandlers() {
    if (!this.bot) return;

    this.bot.onText(/\/portfolio/, async (msg) => {
      try {
        const portfolioService = require('../portfolio/portfolioService');
        const [snapshot, health] = await Promise.all([
          portfolioService.getPortfolioSnapshot(),
          portfolioService.getHealthCheck(),
        ]);
        await this.sendPortfolioSummary(snapshot, health);
      } catch (err) {
        logger.error('Error handling /portfolio command:', err);
      }
    });

    this.bot.onText(/\/health/, async (msg) => {
      try {
        const portfolioService = require('../portfolio/portfolioService');
        const health = await portfolioService.getHealthCheck();
        const flags = health.flags || [];
        const isHealthy = flags.filter(f => f.type !== 'info').length === 0;

        let response = '📋 PORTFOLIO HEALTH CHECK\n━━━━━━━━━━━━━━━━━━\n';
        response += isHealthy ? '✅ Status: GOOD\n' : '⚠️ Status: ISSUES DETECTED\n';

        const criticalFlags = flags.filter(f => f.type === 'critical');
        const warningFlags = flags.filter(f => f.type === 'warning');
        const infoFlags = flags.filter(f => f.type === 'info');

        if (criticalFlags.length > 0) {
          response += `\n🔴 CRITICAL (${criticalFlags.length}):\n`;
          criticalFlags.forEach(f => { response += `  • ${f.message}\n`; });
        }
        if (warningFlags.length > 0) {
          response += `\n⚠️ WARNINGS (${warningFlags.length}):\n`;
          warningFlags.forEach(f => { response += `  • ${f.message}\n`; });
        }
        if (infoFlags.length > 0) {
          response += `\nℹ️ INFO:\n`;
          infoFlags.forEach(f => { response += `  • ${f.message}\n`; });
        }

        this.enqueueMessage(response.trim() || '✅ No issues detected. Portfolio is healthy.');
      } catch (err) {
        logger.error('Error handling /health command:', err);
      }
    });

    this.bot.onText(/\/checklist/, (msg) => {
      const { PRE_TRADE_CHECKLIST } = require('../../config/lessons');
      let response = '✅ PRE-TRADE CHECKLIST\n━━━━━━━━━━━━━━━━━━\n\n';
      PRE_TRADE_CHECKLIST.forEach(item => {
        response += `${item.fatal ? '🔴' : '🟡'} ${item.question}\n`;
      });
      this.enqueueMessage(response);
    });

    this.bot.onText(/\/events/, async (msg) => {
      try {
        const geopoliticalService = require('../geopolitical/geopoliticalService');
        const threatLevel = geopoliticalService.getThreatLevel();
        const stats = geopoliticalService.getEventStats();
        const topEvents = geopoliticalService.getHighImpactEvents(5);
        await this.sendGeopoliticalSummary(threatLevel, stats, topEvents);
      } catch (err) {
        logger.error('Error handling /events command:', err);
      }
    });

    this.bot.onText(/\/lesson/, (msg) => {
      const { IDENTITY } = require('../../config/lessons');
      let response = `🎓 YOUR IDENTITY\n━━━━━━━━━━━━━━━━━━\n${IDENTITY.title}\n"${IDENTITY.mantra}"\n\n`;
      response += `${IDENTITY.identity}\n\n`;
      response += `💪 ${IDENTITY.survival}`;
      this.enqueueMessage(response);
    });
  }
}

// Singleton instance
let instance = null;

function getTelegramService() {
  if (!instance) {
    instance = new TelegramService();
  }
  return instance;
}

module.exports = getTelegramService();
