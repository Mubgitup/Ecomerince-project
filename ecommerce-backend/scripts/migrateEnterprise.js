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

  // 2. Create any new tables safely (never force: true)
  await sequelize.sync();

  // 3. Seed RBAC roles, permissions, role_permissions, business_settings
  await ensureRbacSeeded();

  // 3b. Ensure core manager roles include all Section 3 Matrix default permissions
  for (const slug of ['super_admin', 'store_manager', 'order_delivery_manager', 'finance_manager', 'support_manager']) {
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
