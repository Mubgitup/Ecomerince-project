import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const StockNotificationEvent = sequelize.define('StockNotificationEvent', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  productId: { type: DataTypes.UUID, allowNull: false },
  variantId: { type: DataTypes.UUID, allowNull: true },
  inventoryMovementId: { type: DataTypes.UUID, allowNull: false, unique: true },
  previousStock: { type: DataTypes.INTEGER, allowNull: false },
  newStock: { type: DataTypes.INTEGER, allowNull: false },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['productId', 'variantId', 'createdAt'] }]
});
