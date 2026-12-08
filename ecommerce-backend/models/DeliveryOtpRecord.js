import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryOtpRecord = sequelize.define('DeliveryOtpRecord', {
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
  otpHash: {
    type: DataTypes.STRING(64),
    allowNull: false
  },
  expiresAt: {
    type: DataTypes.DATE(3),
    allowNull: false
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  maxAttempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 5
  },
  resendCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  verifiedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  verifiedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  verificationMethod: {
    type: DataTypes.STRING(60),
    allowNull: true
  },
  exceptionReason: {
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
