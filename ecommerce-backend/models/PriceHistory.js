import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const PriceHistory = sequelize.define('PriceHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  oldPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  newPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  oldDiscountPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  newDiscountPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  requestedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  approvedBy: {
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
