import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const SupportMessage = sequelize.define('SupportMessage', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  ticketId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  senderId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  senderName: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  senderRole: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'customer'
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  isInternalNote: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
