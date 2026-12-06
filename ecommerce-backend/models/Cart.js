import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const Cart = sequelize.define('Cart', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true,
    unique: true
  },
  guestId: {
    type: DataTypes.STRING(128),
    allowNull: true,
    unique: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
