import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const TICKET_STATUSES = [
  'New',
  'Open',
  'Assigned',
  'Waiting for Customer',
  'Waiting for Management',
  'Resolved',
  'Closed'
];

export const SupportTicket = sequelize.define('SupportTicket', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  ticketNumber: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  guestName: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  guestEmail: {
    type: DataTypes.STRING(191),
    allowNull: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  category: {
    type: DataTypes.ENUM('General', 'Order', 'Delivery', 'Product', 'Return & Refund'),
    allowNull: false,
    defaultValue: 'General'
  },
  subject: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'New'
  },
  priority: {
    type: DataTypes.ENUM('Low', 'Normal', 'High', 'Urgent'),
    allowNull: false,
    defaultValue: 'Normal'
  },
  assignedTo: {
    type: DataTypes.UUID,
    allowNull: true
  },
  escalatedTo: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
