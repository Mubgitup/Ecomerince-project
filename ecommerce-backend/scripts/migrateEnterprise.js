import { Op } from 'sequelize';
import { env } from '../config/env.js';
import { DEFAULT_ROLE_PERMISSIONS } from '../config/rbac.js';
import {
  sequelize,
  Role,
  Permission,
  RolePermission,
  User,
  Product,
  Order,
  Payment,
  OrderStatusHistory,
  DeliveryAssignment
} from '../models/index.js';
import { ensureRbacSeeded, resolveRoleId } from '../services/rbacService.js';
import { computeAvailabilityStatus } from '../services/inventoryService.js';

async function columnExists(tableName, columnName) {
  const [rows] = await sequelize.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = :db AND TABLE_NAME = :table AND COLUMN_NAME = :col`,
    {
      replacements: { db: env.db.name, table: tableName, col: columnName }
    }
  );
  return rows.length > 0;
}

async function getColumnType(tableName, columnName) {
  const [rows] = await sequelize.query(
    `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = :db AND TABLE_NAME = :table AND COLUMN_NAME = :col`,
    {
      replacements: { db: env.db.name, table: tableName, col: columnName }
    }
  );
  return rows[0]?.COLUMN_TYPE || '';
}

async function indexExists(tableName, indexName) {
  const [rows] = await sequelize.query(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = :db AND TABLE_NAME = :table AND INDEX_NAME = :indexName`,
    { replacements: { db: env.db.name, table: tableName, indexName } }
  );
  return rows.length > 0;
}

async function ensureColumn(tableName, columnName, definition) {
  if (await columnExists(tableName, columnName)) return;
  await sequelize.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
  console.log(`Added ${tableName}.${columnName}.`);
}

async function ensureJsonObjectColumn(tableName, columnName) {
  await ensureColumn(tableName, columnName, 'JSON NULL');
  await sequelize.query(
    `UPDATE \`${tableName}\` SET \`${columnName}\` = JSON_OBJECT() WHERE \`${columnName}\` IS NULL`
  );
  await sequelize.query(
    `ALTER TABLE \`${tableName}\` MODIFY COLUMN \`${columnName}\` JSON NOT NULL`
  );
}

async function dropLegacyCartUniqueIndex() {
  const [indexes] = await sequelize.query(
    `SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS indexedColumns, MAX(NON_UNIQUE) AS nonUnique
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = :db AND TABLE_NAME = 'CartItems'
     GROUP BY INDEX_NAME`,
    { replacements: { db: env.db.name } }
  );
  for (const index of indexes) {
    if (index.INDEX_NAME !== 'PRIMARY' && Number(index.nonUnique) === 0 && index.indexedColumns === 'cartId,productId') {
      await sequelize.query(`ALTER TABLE CartItems DROP INDEX \`${index.INDEX_NAME}\``);
    }
  }
}

export async function runEnterpriseMigration() {
  console.log(`Running non-destructive enterprise migration on MySQL (${env.db.name})...`);
  await sequelize.authenticate();

  // 1. Safely widen existing ENUM columns on Users and Orders without touching rows
  const userRoleType = await getColumnType('Users', 'role');
  if (userRoleType.toLowerCase().startsWith('enum')) {
    await sequelize.query(`ALTER TABLE Users MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'customer'`);
    console.log('Widened Users.role from ENUM to VARCHAR(50).');
  }

  if (!(await columnExists('Users', 'username'))) {
    await sequelize.query(`ALTER TABLE Users ADD COLUMN username VARCHAR(60) NULL AFTER fullName`);
    await sequelize.query(`ALTER TABLE Users ADD UNIQUE INDEX idx_users_username (username)`);
    console.log('Added Users.username column.');
  }
  if (!(await columnExists('Users', 'mustChangePassword'))) {
    await sequelize.query(`ALTER TABLE Users ADD COLUMN mustChangePassword TINYINT(1) NOT NULL DEFAULT 0 AFTER passwordHash`);
    console.log('Added Users.mustChangePassword column.');
  }
  if (!(await columnExists('Users', 'roleId'))) {
    await sequelize.query(`ALTER TABLE Users ADD COLUMN roleId CHAR(36) NULL AFTER role`);
    console.log('Added Users.roleId column.');
  }
  if (!(await columnExists('Users', 'lastLoginAt'))) {
    await sequelize.query(`ALTER TABLE Users ADD COLUMN lastLoginAt DATETIME(3) NULL AFTER shippingAddress`);
    console.log('Added Users.lastLoginAt column.');
  }
  const loginSecurityColumns = [
    ['failedLoginAttempts', 'INT NOT NULL DEFAULT 0'],
    ['loginLockoutLevel', 'TINYINT NOT NULL DEFAULT 0'],
    ['lastFailedLoginAt', 'DATETIME(3) NULL'],
    ['lockoutStartedAt', 'DATETIME(3) NULL'],
    ['lockoutUntil', 'DATETIME(3) NULL']
  ];
  for (const [columnName, definition] of loginSecurityColumns) {
    if (!(await columnExists('Users', columnName))) {
      await sequelize.query(`ALTER TABLE Users ADD COLUMN \`${columnName}\` ${definition}`);
      console.log(`Added Users.${columnName} login-security column.`);
    }
  }
  if (!(await indexExists('Users', 'idx_users_lockout_until'))) {
    await sequelize.query('CREATE INDEX idx_users_lockout_until ON Users (lockoutUntil)');
  }
  if (!(await columnExists('ActivityLogs', 'ipAddress'))) {
    await sequelize.query('ALTER TABLE ActivityLogs ADD COLUMN ipAddress VARCHAR(45) NULL AFTER userRole');
    console.log('Added ActivityLogs.ipAddress.');
  }
  const approvalRequestType = await getColumnType('ApprovalRequests', 'requestType');
  if (approvalRequestType.toLowerCase().startsWith('enum') && !approvalRequestType.includes("'Expense'")) {
    await sequelize.query(`ALTER TABLE ApprovalRequests MODIFY COLUMN requestType ENUM('Price Change','Refund','Delivery Exception','Stock Adjustment','Account Change','Expense') NOT NULL`);
    console.log('Added Expense to ApprovalRequests.requestType.');
  }

  if (!(await columnExists('Categories', 'parentId'))) {
    await sequelize.query(`ALTER TABLE Categories ADD COLUMN parentId CHAR(36) NULL AFTER slug`);
    console.log('Added Categories.parentId column.');
  }

  // Products extensions
  if (!(await columnExists('Products', 'brand'))) {
    await sequelize.query(`ALTER TABLE Products ADD COLUMN brand VARCHAR(120) NULL AFTER name`);
  }
  if (!(await columnExists('Products', 'discountPriceCents'))) {
    await sequelize.query(`ALTER TABLE Products ADD COLUMN discountPriceCents INT NULL AFTER priceCents`);
  }
  if (!(await columnExists('Products', 'reservedQuantity'))) {
    await sequelize.query(`ALTER TABLE Products ADD COLUMN reservedQuantity INT NOT NULL DEFAULT 0 AFTER stockQuantity`);
    console.log('Added Products.reservedQuantity column.');
  }
  if (!(await columnExists('Products', 'availabilityStatus'))) {
    await sequelize.query(`ALTER TABLE Products ADD COLUMN availabilityStatus VARCHAR(40) NOT NULL DEFAULT 'In Stock' AFTER lowStockThreshold`);
  }
  if (!(await columnExists('Products', 'allowBackorder'))) {
    await sequelize.query(`ALTER TABLE Products ADD COLUMN allowBackorder TINYINT(1) NOT NULL DEFAULT 0 AFTER availabilityStatus`);
  }

  // Orders extensions
  const orderStatusType = await getColumnType('Orders', 'orderStatus');
  if (orderStatusType.toLowerCase().startsWith('enum')) {
    await sequelize.query(`ALTER TABLE Orders MODIFY COLUMN orderStatus VARCHAR(40) NOT NULL DEFAULT 'Pending'`);
  }
  const paymentStatusType = await getColumnType('Orders', 'paymentStatus');
  if (paymentStatusType.toLowerCase().startsWith('enum')) {
    await sequelize.query(`ALTER TABLE Orders MODIFY COLUMN paymentStatus VARCHAR(40) NOT NULL DEFAULT 'Pending'`);
  }
  if (!(await columnExists('Orders', 'paymentMethod'))) {
    await sequelize.query(`ALTER TABLE Orders ADD COLUMN paymentMethod VARCHAR(60) NOT NULL DEFAULT 'Cash on Delivery' AFTER paymentStatus`);
  }
  if (!(await columnExists('Orders', 'paymentReference'))) {
    await sequelize.query(`ALTER TABLE Orders ADD COLUMN paymentReference VARCHAR(120) NULL AFTER paymentMethod`);
  }
  if (!(await columnExists('Orders', 'cancellationReason'))) {
    await sequelize.query(`ALTER TABLE Orders ADD COLUMN cancellationReason VARCHAR(500) NULL AFTER deliveryNotes`);
  }
  if (!(await columnExists('Orders', 'cancelledAt'))) {
    await sequelize.query(`ALTER TABLE Orders ADD COLUMN cancelledAt DATETIME(3) NULL AFTER cancellationReason`);
  }

  // Product variants remain optional so existing catalog rows and carts keep working.
  await ensureColumn('CartItems', 'variantId', 'CHAR(36) NULL');
  await ensureColumn('CartItems', 'variantKey', "VARCHAR(80) NOT NULL DEFAULT 'legacy'");
  await dropLegacyCartUniqueIndex();
  if (!(await indexExists('CartItems', 'idx_cart_items_cart_product_variant'))) {
    await sequelize.query(
      'CREATE UNIQUE INDEX idx_cart_items_cart_product_variant ON CartItems (cartId, productId, variantKey)'
    );
  }

  await ensureColumn('InventoryMovements', 'variantId', 'CHAR(36) NULL');
  await ensureColumn('OrderItems', 'variantId', 'CHAR(36) NULL');
  await ensureColumn('OrderItems', 'skuAtPurchase', 'VARCHAR(100) NULL');
  await ensureColumn('OrderItems', 'lineTotalCents', 'INT NULL');
  await ensureColumn('OrderItems', 'deliveryDate', 'DATE NULL');
  await ensureColumn('OrderItems', 'deliveryStartMinute', 'SMALLINT NULL');
  await ensureColumn('OrderItems', 'deliveryEndMinute', 'SMALLINT NULL');
  await ensureJsonObjectColumn('OrderItems', 'attributesAtPurchase');

  await ensureColumn('Orders', 'addressIdAtPurchase', 'CHAR(36) NULL');
  await ensureColumn('Orders', 'deliveryDate', 'DATE NULL');
  await ensureColumn('Orders', 'deliveryStartMinute', 'SMALLINT NULL');
  await ensureColumn('Orders', 'deliveryEndMinute', 'SMALLINT NULL');
  await ensureColumn('Orders', 'deliveryTimeZone', 'VARCHAR(80) NULL');
  await ensureColumn('Orders', 'deliveryZoneId', 'CHAR(36) NULL');
  await ensureColumn('Orders', 'deliveryTimeSlotId', 'CHAR(36) NULL');
  await ensureJsonObjectColumn('Orders', 'deliveryAddressSnapshot');
  await ensureJsonObjectColumn('Orders', 'deliverySnapshot');

  // 2. Create any new tables safely (never force: true)
  await sequelize.sync();

  // 3. Seed RBAC roles, permissions, role_permissions, business_settings
  await ensureRbacSeeded();

  // 3b. Ensure core manager roles include all Section 3 Matrix default permissions
  for (const slug of ['super_admin', 'store_manager', 'order_delivery_manager', 'finance_manager', 'support_manager', 'general_manager', 'website_manager']) {
    const role = await Role.findOne({ where: { slug } });
    if (!role) continue;
    for (const code of DEFAULT_ROLE_PERMISSIONS[slug] || []) {
      const perm = await Permission.findOne({ where: { code } });
      if (perm) {
        await RolePermission.findOrCreate({
          where: { roleId: role.id, permissionId: perm.id },
          defaults: { roleId: role.id, permissionId: perm.id }
        });
      }
    }
  }

  // Remove legacy General Manager edit and staff-management permissions that
  // granted operational authority beyond cross-department supervision.
  const generalManager = await Role.findOne({ where: { slug: 'general_manager' } });
  if (generalManager) {
    const restrictedCodes = [
      'products.write', 'products.delete', 'prices.override',
      'inventory.adjust', 'orders.manage', 'support.reply', 'support.manage',
      'customers.manage', 'employees.manage', 'rbac.manage', 'settings.manage'
    ];
    const restrictedPermissions = await Permission.findAll({
      where: { code: { [Op.in]: restrictedCodes } },
      attributes: ['id']
    });
    if (restrictedPermissions.length) {
      await RolePermission.destroy({
        where: {
          roleId: generalManager.id,
          permissionId: { [Op.in]: restrictedPermissions.map((permission) => permission.id) }
        }
      });
    }
  }

  const storeManager = await Role.findOne({ where: { slug: 'store_manager' } });
  const directPricePermissions = await Permission.findAll({
    where: { code: { [Op.in]: ['prices.approve', 'prices.override'] } },
    attributes: ['id']
  });
  if (storeManager && directPricePermissions.length) {
    await RolePermission.destroy({
      where: {
        roleId: storeManager.id,
        permissionId: { [Op.in]: directPricePermissions.map((permission) => permission.id) }
      }
    });
    await storeManager.update({
      name: 'Store & Inventory Manager',
      description: 'Manages products, approved pricing limits, stock movements, and inventory reports.'
    });
  }

  const customerRelationsRole = await Role.findOne({ where: { slug: 'support_manager' } });
  const paymentsReadPermission = await Permission.findOne({ where: { code: 'payments.read' } });
  if (customerRelationsRole && paymentsReadPermission) {
    await RolePermission.destroy({ where: { roleId: customerRelationsRole.id, permissionId: paymentsReadPermission.id } });
    await customerRelationsRole.update({
      name: 'Customer Relations Manager',
      description: 'Handles customer records, inquiries, complaints, support cases, and return/refund coordination.'
    });
  }
  if (customerRelationsRole) {
    await customerRelationsRole.update({
      name: 'Customer Relations Manager',
      description: 'Handles customer records, inquiries, complaints, support cases, and return/refund coordination.'
    });
  }

  // 4. Normalize legacy 'admin' -> 'super_admin' and link Users.roleId
  await sequelize.query(`UPDATE Users SET role = 'super_admin' WHERE role = 'admin'`);
  const users = await User.findAll();
  for (const user of users) {
    const rId = await resolveRoleId(user.role);
    if (rId && user.roleId !== rId) {
      user.roleId = rId;
      await user.save();
    }
  }

  // 5. Sync Product availabilityStatus from current stock
  const products = await Product.findAll();
  for (const product of products) {
    const computed = computeAvailabilityStatus(product);
    if (product.availabilityStatus !== computed) {
      product.availabilityStatus = computed;
      await product.save();
    }
  }

  // 6. Ensure existing Orders have baseline Payment, OrderStatusHistory, and DeliveryAssignment records
  const orders = await Order.unscoped().findAll();
  for (const order of orders) {
    const payCount = await Payment.count({ where: { orderId: order.id } });
    if (payCount === 0) {
      await Payment.create({
        orderId: order.id,
        userId: order.userId,
        amountCents: order.totalCostCents,
        paymentMethod: order.paymentMethod || 'Cash on Delivery',
        status: order.paymentStatus || 'Pending',
        transactionReference: order.paymentReference || null
      });
    }

    const histCount = await OrderStatusHistory.count({ where: { orderId: order.id } });
    if (histCount === 0) {
      await OrderStatusHistory.create({
        orderId: order.id,
        previousStatus: null,
        newStatus: order.orderStatus || 'Pending',
        changedBy: order.userId || null,
        reason: 'Baseline order state'
      });
    }

    const delCount = await DeliveryAssignment.count({ where: { orderId: order.id } });
    if (delCount === 0) {
      const initialDeliveryStatus = order.orderStatus === 'Delivered'
        ? 'Delivered'
        : order.orderStatus === 'Cancelled'
          ? 'Returned'
          : 'Pending Assignment';
      await DeliveryAssignment.create({
        orderId: order.id,
        status: initialDeliveryStatus,
        deliveryFeeCents: order.shippingCents || 0
      });
    }
  }

  console.log('Enterprise MySQL migration completed cleanly without data loss.');
}

runEnterpriseMigration()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Enterprise migration failed:', err);
    process.exit(1);
  });
