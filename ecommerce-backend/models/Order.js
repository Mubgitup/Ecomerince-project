import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
export const PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Refunded'];

export const Order = sequelize.define('Order', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  orderTimeMs: {
    type: DataTypes.BIGINT,
    allowNull: false
  },
  subtotalCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  shippingCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  taxCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  totalCostCents: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  orderStatus: {
    type: DataTypes.ENUM(...ORDER_STATUSES),
    allowNull: false,
    defaultValue: 'Pending'
  },
  paymentStatus: {
    type: DataTypes.ENUM(...PAYMENT_STATUSES),
    allowNull: false,
    defaultValue: 'Pending'
  },
  deliveryName: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  deliveryAddress: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  deliveryPhone: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  deliveryNotes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  products: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: []
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
}, {
  defaultScope: {
    order: [['createdAt', 'ASC']]
  }
});
