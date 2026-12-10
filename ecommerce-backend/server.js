import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { env } from './config/env.js';
import { sequelize, Product, DeliveryOption } from './models/index.js';
import { ensureRbacSeeded } from './services/rbacService.js';
import { seedInitialManagementAccounts } from './scripts/seedManagementAccounts.js';
import { attachCurrentUser, requirePermission } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { apiLimiter } from './middleware/rateLimiters.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import adminRoutes from './routes/admin.js';
import storeRoutes from './routes/store.js';
import financeRoutes from './routes/finance.js';
import deliveryRoutes from './routes/delivery.js';
import supportRoutes from './routes/support.js';
import notificationRoutes from './routes/notifications.js';
import managementRoutes from './routes/management.js';
import productRoutes from './routes/products.js';
import deliveryOptionRoutes from './routes/deliveryOptions.js';
import cartItemRoutes from './routes/cartItems.js';
import orderRoutes from './routes/orders.js';
import resetRoutes from './routes/reset.js';
import paymentSummaryRoutes from './routes/paymentSummary.js';
import websiteContentRoutes from './routes/websiteContent.js';
import securityRoutes from './routes/security.js';
import stockNotificationRoutes from './routes/stockNotifications.js';

import { defaultProducts } from './defaultData/defaultProducts.js';
import { defaultDeliveryOptions } from './defaultData/defaultDeliveryOptions.js';
import { ensureWebsiteContentState } from './services/websiteContentService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!env.sessionSecret || env.sessionSecret.length < 32) {
  console.error('FATAL: SESSION_SECRET must be set in .env and at least 32 characters long.');
  process.exit(1);
}

const app = express();
const PORT = env.port;

if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

// Restricted CORS for cookie-based sessions
app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token']
  })
);

app.use(express.json({ limit: '1mb' }));
app.use('/api', apiLimiter);

// MySQL-backed server-side sessions
const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  createDatabaseTable: true,
  schema: {
    tableName: 'Sessions',
    columnNames: {
      session_id: 'session_id',
      expires: 'expires',
      data: 'data'
    }
  }
});

app.use(
  session({
    name: 'ecom.sid',
    secret: env.sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProduction,
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);

app.use(attachCurrentUser);
app.use('/api', csrfProtection);

// Delivery evidence is not public storefront media. Require authenticated
// delivery/support access before serving evidence files.
app.use(
  '/images/delivery-evidence',
  (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    return next();
  },
  requirePermission('delivery.assign', 'delivery.execute', 'delivery.exception', 'support.read'),
  express.static(path.join(__dirname, 'images', 'delivery-evidence'))
);

// Public product, brand and website assets
app.use('/images', express.static(path.join(__dirname, 'images')));

// API Routes
app.get('/api/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', database: 'mysql' });
  } catch {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/store', storeRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/management', managementRoutes);
app.use('/api/products', productRoutes);
app.use('/api/delivery-options', deliveryOptionRoutes);
app.use('/api/cart-items', cartItemRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reset', resetRoutes);
app.use('/api/payment-summary', paymentSummaryRoutes);
app.use('/api/website-content', websiteContentRoutes);
app.use('/api/security', securityRoutes);
app.use('/api/stock-notifications', stockNotificationRoutes);

// Serve static files from the dist folder if present
app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  const indexPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res.status(404).send('index.html not found');
});

// Consistent error handling middleware (never leaks stack traces or secrets)
/* eslint-disable no-unused-vars */
app.use((err, req, res, next) => {
  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err.message);
  if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      error: err.errors?.[0]?.message || 'Validation failed.'
    });
  }
  return res.status(err.statusCode || 500).json({
    error: err.statusCode ? err.message : 'An unexpected server error occurred.'
  });
});
/* eslint-enable no-unused-vars */

// Connect to MySQL and initialize schema & RBAC safely (never force: true)
try {
  await sequelize.authenticate();
  await sequelize.sync();
  await ensureRbacSeeded();
  await ensureWebsiteContentState();
  await seedInitialManagementAccounts({ skipDbInit: true });

  const deliveryCount = await DeliveryOption.count();
  if (deliveryCount === 0) {
    await DeliveryOption.bulkCreate(defaultDeliveryOptions);
  }

  const productCount = await Product.count();
  if (productCount === 0) {
    const timestamp = Date.now();
    await Product.bulkCreate(
      defaultProducts.map((product, index) => ({
        ...product,
        stockQuantity: 100,
        lowStockThreshold: 10,
        availabilityStatus: 'In Stock',
        isActive: true,
        description: product.description || '',
        createdAt: new Date(timestamp + index),
        updatedAt: new Date(timestamp + index)
      }))
    );
    console.log('Seeded default products into MySQL.');
  }

  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT} (MySQL: ${env.db.name})`);
  });
} catch (err) {
  console.error('Failed to start server. Ensure XAMPP MySQL is running and run `npm run db:migrate:enterprise`.');
  console.error(err.message || err);
  process.exit(1);
}
