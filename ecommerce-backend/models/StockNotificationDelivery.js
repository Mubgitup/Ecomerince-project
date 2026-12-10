import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const StockNotificationDelivery = sequelize.define('StockNotificationDelivery', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  eventId: { type: DataTypes.UUID, allowNull: false },
  subscriptionId: { type: DataTypes.UUID, allowNull: false },
  channel: { type: DataTypes.STRING(16), allowNull: false },
  status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'pending' },
  attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lastError: { type: DataTypes.STRING(500), allowNull: true },
  sentAt: { type: DataTypes.DATE(3), allowNull: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ unique: true, fields: ['eventId', 'subscriptionId', 'channel'] }, { fields: ['status', 'createdAt'] }]
});
