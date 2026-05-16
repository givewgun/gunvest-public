const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const socketIO = require('socket.io');
const logger = require('./utils/logger');
const config = require('./config');
const apiRoutes = require('./routes/api');
const { initializeCronJobs, stopAllCronJobs } = require('./jobs/cronJobs');
const { initSchema, closePool } = require('./db/database');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// ═════════════════════════════════════════════════════════════════════
// MIDDLEWARE
// ═════════════════════════════════════════════════════════════════════

// Enable CORS
app.use(cors());

// Parse JSON and URL-encoded bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  logger.debug(`${req.method} ${req.path}`);
  next();
});

// ═════════════════════════════════════════════════════════════════════
// ROUTES
// ═════════════════════════════════════════════════════════════════════

// API routes
app.use('/api', apiRoutes);

// Serve frontend build (production) — fallback for React Router
const frontendDist = path.resolve(__dirname, '../frontend/dist');
logger.debug(`frontendDist path: ${frontendDist}`);
app.use(express.static(frontendDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
  res.sendFile(path.join(frontendDist, 'index.html'));
});

// ═════════════════════════════════════════════════════════════════════
// SOCKET.IO FOR REAL-TIME UPDATES
// ═════════════════════════════════════════════════════════════════════

io.on('connection', (socket) => {
  logger.info(`Client connected: ${socket.id}`);

  // Send portfolio update on connect
  socket.on('request_portfolio', async () => {
    try {
      const portfolioService = require('./services/portfolio/portfolioService');
      const snapshot = await portfolioService.getPortfolioSnapshot();
      socket.emit('portfolio_update', snapshot);
    } catch (err) {
      logger.error('Error sending portfolio update:', err);
    }
  });

  // Request market overview
  socket.on('request_market', async () => {
    try {
      const priceService = require('./services/market/priceService');
      const overview = await priceService.getMarketOverview();
      socket.emit('market_update', overview);
    } catch (err) {
      logger.error('Error sending market update:', err);
    }
  });

  // Request sentiment
  socket.on('request_sentiment', async (ticker) => {
    try {
      const sentimentService = require('./services/sentiment/sentimentService');
      const sentiment = await sentimentService.getTickerSentiment(ticker);
      socket.emit('sentiment_update', { ticker, ...sentiment });
    } catch (err) {
      logger.error('Error sending sentiment update:', err);
    }
  });

  // Request geopolitical events
  socket.on('request_geopolitical', async () => {
    try {
      const geopoliticalService = require('./services/geopolitical/geopoliticalService');
      const [events, threatLevel, stats] = await Promise.all([
        geopoliticalService.getLiveEvents(20),
        geopoliticalService.getThreatLevel(),
        geopoliticalService.getEventStats(),
      ]);
      socket.emit('geopolitical_update', { events, threatLevel, stats });
    } catch (err) {
      logger.error('Error sending geopolitical update:', err);
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    logger.info(`Client disconnected: ${socket.id}`);
  });
});

// Function to broadcast portfolio updates to all connected clients
async function broadcastPortfolioUpdate() {
  try {
    const portfolioService = require('./services/portfolio/portfolioService');
    const snapshot = await portfolioService.getPortfolioSnapshot();
    io.emit('portfolio_broadcast', snapshot);
  } catch (err) {
    logger.error('Error broadcasting portfolio update:', err);
  }
}

// Broadcast geopolitical updates to all connected clients
async function broadcastGeopoliticalUpdate() {
  try {
    const geopoliticalService = require('./services/geopolitical/geopoliticalService');
    const [events, threatLevel, stats] = await Promise.all([
      Promise.resolve(geopoliticalService.getLiveEvents(20)),
      Promise.resolve(geopoliticalService.getThreatLevel()),
      Promise.resolve(geopoliticalService.getEventStats()),
    ]);
    io.emit('geopolitical_broadcast', { events, threatLevel, stats });
  } catch (err) {
    logger.error('Error broadcasting geopolitical update:', err);
  }
}

// Export for use in cron jobs
global.broadcastPortfolioUpdate = broadcastPortfolioUpdate;
global.broadcastGeopoliticalUpdate = broadcastGeopoliticalUpdate;

// ═════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═════════════════════════════════════════════════════════════════════

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    path: req.path,
    method: req.method,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: config.nodeEnv === 'development' ? err : 'An error occurred',
  });
});

// ═════════════════════════════════════════════════════════════════════
// SERVER STARTUP
// ═════════════════════════════════════════════════════════════════════

const PORT = config.port || 3001;

async function startServer() {
  try {
    // Initialize database schema
    await initSchema();
    logger.info('PostgreSQL schema initialized');

    // Initialize cron jobs
    initializeCronJobs();

    // Start HTTP server
    server.listen(PORT, () => {
      logger.info(`🚀 GunVest Backend listening on port ${PORT}`);
      logger.info(`Environment: ${config.nodeEnv}`);
      logger.info(`API available at http://localhost:${PORT}`);
      logger.info(`WebSocket available at ws://localhost:${PORT}`);
    });
  } catch (err) {
    logger.error('Failed to start server:', err);
    process.exit(1);
  }
}

// ═════════════════════════════════════════════════════════════════════
// GRACEFUL SHUTDOWN
// ═════════════════════════════════════════════════════════════════════

async function gracefulShutdown() {
  logger.info('Shutting down gracefully...');

  // Stop cron jobs
  stopAllCronJobs();

  // Close Socket.IO connections
  io.close();

  // Close database pool
  await closePool();

  // Close HTTP server
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });

  // Force exit after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

// Handle signals
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
  gracefulShutdown();
});

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Rejection:', err);
  gracefulShutdown();
});

// ═════════════════════════════════════════════════════════════════════
// START SERVER
// ═════════════════════════════════════════════════════════════════════

startServer();

module.exports = { app, server, io };
