import express from 'express';
import cors from 'cors';
import { BILLING_CONFIG } from './config/constants.js';
import { getDatabaseStatus } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import productRoutes from './modules/products/product.routes.js';
import billRoutes from './modules/bills/bill.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  if (allowedOrigin) {
    app.use(
      cors({
        origin: allowedOrigin,
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      })
    );
  }

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => {
    const database = getDatabaseStatus();
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        storageMode: database.connected ? 'mongodb' : 'local_fallback',
        database,
        config: {
          gstRate: BILLING_CONFIG.GST_RATE,
          currencyCode: BILLING_CONFIG.CURRENCY_CODE,
          currencySymbol: BILLING_CONFIG.CURRENCY_SYMBOL,
          lowStockThreshold: BILLING_CONFIG.LOW_STOCK_THRESHOLD,
        },
      },
    });
  });

  // Core & Capstone REST API routes
  app.use('/api/products', productRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/analytics', analyticsRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
