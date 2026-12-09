import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const ApprovalRequest = sequelize.define('ApprovalRequest', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  requestType: {
    type: DataTypes.ENUM(
      'Price Change',
      'Refund',
      'Delivery Exception',
      'Stock Adjustment',
      'Account Change',
      'Expense'
    ),
    allowNull: false
  },
  entityType: {
    type: DataTypes.STRING(60),
    allowNull: false
  },
  entityId: {
    type: DataTypes.STRING(64),
    allowNull: false
  },
  requestedBy: {
    type: DataTypes.UUID,
    allowNull: false
  },
  requiredLevel: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 2
  },
  status: {
    type: DataTypes.ENUM('Pending', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending'
  },
  payload: {
    type: DataTypes.JSON,
    allowNull: true
  },
  reason: {
    type: DataTypes.STRING(500),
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
