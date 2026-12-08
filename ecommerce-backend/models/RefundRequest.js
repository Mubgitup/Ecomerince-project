import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const RefundRequest = sequelize.define('RefundRequest', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  paymentId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  requestType: {
    type: DataTypes.ENUM('Refund', 'Return', 'Exchange'),
    allowNull: false,
    defaultValue: 'Refund'
  },
  amountCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 0 }
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('Pending', 'Approved', 'Rejected', 'Processed'),
    allowNull: false,
    defaultValue: 'Pending'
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
