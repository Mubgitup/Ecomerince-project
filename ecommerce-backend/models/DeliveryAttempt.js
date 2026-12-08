import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DELIVERY_FAILURE_REASONS = [
  'Customer unavailable',
  'Incorrect address',
  'Customer refused package',
  'Could not locate customer',
  'Damaged package',
  'Other delivery problem'
];

export const DeliveryAttempt = sequelize.define('DeliveryAttempt', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  deliveryAssignmentId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  deliveryUserId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  outcome: {
    type: DataTypes.ENUM('Delivered', 'Failed'),
    allowNull: false
  },
  failureReason: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  evidenceImage: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  signatureText: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  attemptedAt: {
    type: DataTypes.DATE(3),
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
