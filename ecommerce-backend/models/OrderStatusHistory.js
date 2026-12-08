import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const OrderStatusHistory = sequelize.define('OrderStatusHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  previousStatus: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  newStatus: {
    type: DataTypes.STRING(40),
    allowNull: false
  },
  changedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  reason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
