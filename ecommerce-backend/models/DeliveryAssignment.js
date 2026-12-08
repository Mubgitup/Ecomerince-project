import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DELIVERY_STATUSES = [
  'Pending Assignment',
  'Assigned',
  'Accepted',
  'Picked Up',
  'Out for Delivery',
  'Delivery Attempted',
  'Delivered',
  'Failed',
  'Returned'
];

export const DeliveryAssignment = sequelize.define('DeliveryAssignment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true
  },
  deliveryUserId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  assignedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'Pending Assignment'
  },
  deliveryFeeCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  acceptedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  pickedUpAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  outForDeliveryAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  deliveredAt: {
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
