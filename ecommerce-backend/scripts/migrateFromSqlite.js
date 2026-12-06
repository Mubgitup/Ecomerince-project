import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import initSqlJs from 'sql.js';
import { env } from '../config/env.js';
import {
  sequelize,
  User,
  Category,
  Product,
  DeliveryOption,
  Cart,
  CartItem,
  Order,
  OrderItem
} from '../models/index.js';
import { defaultProducts } from '../defaultData/defaultProducts.js';
import { defaultDeliveryOptions } from '../defaultData/defaultDeliveryOptions.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const sqlitePath = path.join(backendDir, 'database.sqlite');

const CATEGORY_DEFINITIONS = [
  { name: 'Apparel', slug: 'apparel', keywords: ['apparel', 'socks', 'tshirts', 'hoodies', 'sweaters', 'shorts', 'pants', 'dresses', 'shoes', 'footwear', 'swimwear', 'hats', 'beanies', 'sunglasses', 'accessories', 'jewelry', 'earrings', 'robe'] },
  { name: 'Sports & Outdoors', slug: 'sports-outdoors', keywords: ['sports', 'basketballs'] },
  { name: 'Kitchen & Dining', slug: 'kitchen-dining', keywords: ['kitchen', 'dining', 'toaster', 'appliances', 'plates', 'cookware', 'baking', 'coffee', 'coffeemakers', 'mixing bowls'] },
  { name: 'Home & Living', slug: 'home-living', keywords: ['bedroom', 'bathroom', 'washroom', 'home', 'curtains', 'towels', 'garbage', 'bins', 'cans', 'mirrors', 'umbrella'] },
  { name: 'Beauty & Personal Care', slug: 'beauty-personal-care', keywords: ['beauty'] }
];

function inferCategorySlug(keywords = []) {
  const lower = keywords.map((k) => String(k).toLowerCase());
  for (const cat of CATEGORY_DEFINITIONS) {
    if (lower.some((kw) => cat.keywords.includes(kw))) {
      return cat.slug;
    }
  }
  return 'home-living';
}

function parseSqliteKeywords(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return String(raw).split(',').map((k) => k.trim()).filter(Boolean);
}

function parseSqliteJson(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function querySqliteAll(db, sql) {
  try {
    const res = db.exec(sql);
    if (!res || res.length === 0) return [];
    const { columns, values } = res[0];
    return values.map((row) => {
      const obj = {};
      columns.forEach((col, i) => {
        obj[col] = row[i];
      });
      return obj;
    });
  } catch {
    return [];
  }
}

async function ensureDatabaseExists() {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password
  });

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.db.name.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await connection.end();
}

export async function runMigration() {
  console.log(`Connecting to MySQL (${env.db.host}:${env.db.port}/${env.db.name})...`);
  await ensureDatabaseExists();
  await sequelize.authenticate();
  await sequelize.sync();
  console.log('MySQL schema synchronized safely (non-destructive).');

  // Ensure default categories exist
  const categoryMap = new Map();
  for (const def of CATEGORY_DEFINITIONS) {
    const [cat] = await Category.findOrCreate({
      where: { slug: def.slug },
      defaults: { name: def.name, slug: def.slug }
    });
    categoryMap.set(def.slug, cat.id);
  }

  let sqliteExists = fs.existsSync(sqlitePath);
  if (sqliteExists) {
    console.log(`Reading existing SQLite database: ${sqlitePath}`);
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(sqlitePath);
    const sqliteDb = new SQL.Database(fileBuffer);

    // 1. DeliveryOptions
    const sqliteDelivery = querySqliteAll(sqliteDb, 'SELECT * FROM DeliveryOptions');
    for (const opt of sqliteDelivery) {
      await DeliveryOption.findOrCreate({
        where: { id: String(opt.id) },
        defaults: {
          id: String(opt.id),
          deliveryDays: Number(opt.deliveryDays),
          priceCents: Number(opt.priceCents),
          createdAt: opt.createdAt ? new Date(opt.createdAt) : new Date(),
          updatedAt: opt.updatedAt ? new Date(opt.updatedAt) : new Date()
        }
      });
    }

    // 2. Users (preserve existing records, normalize role/status)
    const sqliteUsers = querySqliteAll(sqliteDb, 'SELECT * FROM Users');
    for (const u of sqliteUsers) {
      if (!u.email || !u.passwordHash) continue;
      await User.findOrCreate({
        where: { email: String(u.email).toLowerCase() },
        defaults: {
          id: u.id,
          fullName: u.fullName || 'Customer',
          email: String(u.email).toLowerCase(),
          passwordHash: u.passwordHash,
          role: u.role === 'admin' ? 'admin' : 'customer',
          accountStatus: u.isActive === 0 ? 'suspended' : 'active',
          createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
          updatedAt: u.updatedAt ? new Date(u.updatedAt) : new Date()
        }
      });
    }

    // 3. Products
    const sqliteProducts = querySqliteAll(sqliteDb, 'SELECT * FROM Products');
    const productLookup = new Map();
    for (const p of sqliteProducts) {
      const keywords = parseSqliteKeywords(p.keywords);
      const slug = inferCategorySlug(keywords);
      const [product] = await Product.findOrCreate({
        where: { id: p.id },
        defaults: {
          id: p.id,
          image: p.image,
          name: p.name,
          description: p.description || '',
          rating: parseSqliteJson(p.rating, { stars: 4.5, count: 0 }),
          priceCents: Number(p.priceCents),
          stockQuantity: p.stock !== undefined && p.stock !== null ? Number(p.stock) : 100,
          lowStockThreshold: 10,
          isActive: p.isActive === undefined || p.isActive === null ? true : Boolean(p.isActive),
          categoryId: categoryMap.get(slug) || null,
          keywords,
          createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
          updatedAt: p.updatedAt ? new Date(p.updatedAt) : new Date()
        }
      });
      productLookup.set(product.id, product);
    }

    // 4. Orders + OrderItems
    const sqliteOrders = querySqliteAll(sqliteDb, 'SELECT * FROM Orders');
    const validStatuses = new Set(['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled']);
    for (const o of sqliteOrders) {
      const itemsJson = parseSqliteJson(o.products, []);
      let linkedUserId = null;
      if (o.userId) {
        const userExists = await User.findByPk(o.userId);
        if (userExists) linkedUserId = userExists.id;
      }

      const [order, created] = await Order.findOrCreate({
        where: { id: o.id },
        defaults: {
          id: o.id,
          userId: linkedUserId,
          orderTimeMs: Number(o.orderTimeMs),
          totalCostCents: Number(o.totalCostCents),
          subtotalCents: Number(o.totalCostCents),
          shippingCents: 0,
          taxCents: 0,
          orderStatus: validStatuses.has(o.status) ? o.status : 'Pending',
          paymentStatus: 'Pending',
          products: itemsJson,
          createdAt: o.createdAt ? new Date(o.createdAt) : new Date(),
          updatedAt: o.updatedAt ? new Date(o.updatedAt) : new Date()
        }
      });

      const existingItemCount = await OrderItem.count({ where: { orderId: order.id } });
      if (created || existingItemCount === 0) {
        for (const item of itemsJson) {
          const prod = productLookup.get(item.productId) || (await Product.findByPk(item.productId));
          await OrderItem.create({
            orderId: order.id,
            productId: prod ? prod.id : null,
            productName: prod ? prod.name : 'Archived Product',
            productImage: prod ? prod.image : 'images/products/athletic-cotton-socks-6-pairs.jpg',
            quantity: Number(item.quantity) || 1,
            priceAtPurchaseCents: prod ? prod.priceCents : 0,
            deliveryOptionId: item.deliveryOptionId || null,
            estimatedDeliveryTimeMs: Number(item.estimatedDeliveryTimeMs) || Number(o.orderTimeMs)
          });
        }
      }
    }

    // 5. CartItems (preserve legacy/user cart items without colliding)
    const sqliteCartItems = querySqliteAll(sqliteDb, 'SELECT * FROM CartItems');
    if (sqliteCartItems.length > 0) {
      for (const ci of sqliteCartItems) {
        const prod = await Product.findByPk(ci.productId);
        const deliv = await DeliveryOption.findByPk(String(ci.deliveryOptionId));
        if (!prod || !deliv) continue;

        let targetCart = null;
        if (ci.userId) {
          const u = await User.findByPk(ci.userId);
          if (u) {
            [targetCart] = await Cart.findOrCreate({ where: { userId: u.id }, defaults: { userId: u.id } });
          }
        }
        if (!targetCart) {
          const guestKey = ci.guestSessionId || 'legacy-sqlite-cart';
          [targetCart] = await Cart.findOrCreate({ where: { guestId: guestKey }, defaults: { guestId: guestKey } });
        }

        await CartItem.findOrCreate({
          where: { cartId: targetCart.id, productId: prod.id },
          defaults: {
            cartId: targetCart.id,
            productId: prod.id,
            quantity: Number(ci.quantity) || 1,
            deliveryOptionId: deliv.id
          }
        });
      }
    }

    sqliteDb.close();
  }

  // Seed default delivery options & products only if MySQL is empty
  const deliveryCount = await DeliveryOption.count();
  if (deliveryCount === 0) {
    await DeliveryOption.bulkCreate(defaultDeliveryOptions);
  }

  const productCount = await Product.count();
  if (productCount === 0) {
    const timestamp = Date.now();
    await Product.bulkCreate(
      defaultProducts.map((p, index) => ({
        ...p,
        categoryId: categoryMap.get(inferCategorySlug(p.keywords)) || null,
        stockQuantity: 100,
        lowStockThreshold: 10,
        isActive: true,
        description: p.description || '',
        createdAt: new Date(timestamp + index),
        updatedAt: new Date(timestamp + index)
      }))
    );
  }

  const summary = {
    categories: await Category.count(),
    deliveryOptions: await DeliveryOption.count(),
    products: await Product.count(),
    users: await User.count(),
    orders: await Order.count(),
    orderItems: await OrderItem.count(),
    carts: await Cart.count(),
    cartItems: await CartItem.count()
  };

  console.log('MySQL migration verification counts:', summary);
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runMigration()
    .then(() => {
      console.log('Migration complete. database.sqlite was preserved untouched.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err.message || err);
      process.exit(1);
    });
}
