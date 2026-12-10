import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Ready for Dispatch',
  'Assigned for Delivery',
  'Out for Delivery',
  'Delivered',
  'Delivery Failed',
  'Cancelled',
  'Returned'
];

export const PAYMENT_STATUSES = [
  'Pending',
  'Paid',
  'Failed',
  'Refunded',
  'Partially Refunded'
];

export const PAYMENT_METHODS = [
  'Cash on Delivery',
  'Bank Transfer',
  'Manual Verification'
];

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
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'Pending'
  },
  paymentStatus: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'Pending'
  },
  paymentMethod: {
    type: DataTypes.STRING(60),
    allowNull: false,
    defaultValue: 'Cash on Delivery'
  },
  paymentReference: {
    type: DataTypes.STRING(120),
    allowNull: true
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
  addressIdAtPurchase: {
    type: DataTypes.UUID,
    allowNull: true
  },
  deliveryAddressSnapshot: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: {}
  },
  deliveryDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  deliveryStartMinute: {
    type: DataTypes.SMALLINT,
    allowNull: true
  },
  deliveryEndMinute: {
    type: DataTypes.SMALLINT,
    allowNull: true
  },
  deliveryTimeZone: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  deliveryZoneId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  deliveryTimeSlotId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  deliverySnapshot: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: {}
  },
  cancellationReason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  cancelledAt: {
    type: DataTypes.DATE(3),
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
