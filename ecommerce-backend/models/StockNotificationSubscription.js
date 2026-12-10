import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const StockNotificationSubscription = sequelize.define('StockNotificationSubscription', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  productId: { type: DataTypes.UUID, allowNull: false },
  variantId: { type: DataTypes.UUID, allowNull: true },
  subscriptionKey: { type: DataTypes.STRING(80), allowNull: false, defaultValue: 'product' },
  emailAddress: { type: DataTypes.STRING(191), allowNull: false },
  status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'active' },
  notifiedAt: { type: DataTypes.DATE(3), allowNull: true },
  cancelledAt: { type: DataTypes.DATE(3), allowNull: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [
    { unique: true, fields: ['userId', 'productId', 'subscriptionKey', 'status'] },
    { fields: ['productId', 'variantId', 'status', 'createdAt'] }
  ]
});
