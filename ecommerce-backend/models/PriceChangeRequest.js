import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const PriceChangeRequest = sequelize.define('PriceChangeRequest', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  currentPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  proposedPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 0 }
  },
  proposedDiscountPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  reason: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  },
  requestedBy: {
    type: DataTypes.UUID,
    allowNull: false
  },
  reviewedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  reviewedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  reviewNotes: {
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
