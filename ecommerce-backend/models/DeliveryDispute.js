import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryDispute = sequelize.define('DeliveryDispute', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  deliveryAssignmentId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  disputeType: {
    type: DataTypes.ENUM(
      'Not Received',
      'Wrong Product',
      'Damaged Product',
      'Marked Complete Incorrectly'
    ),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('Open', 'Investigating', 'Escalated', 'Resolved'),
    allowNull: false,
    defaultValue: 'Open'
  },
  resolutionNotes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  handledBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  resolvedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
