import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const Payment = sequelize.define('Payment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  amountCents: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  paymentMethod: {
    type: DataTypes.STRING(60),
    allowNull: false,
    defaultValue: 'Cash on Delivery'
  },
  status: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'Pending'
  },
  transactionReference: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  verifiedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  verifiedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  notes: {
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
