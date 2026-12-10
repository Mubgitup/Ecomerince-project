import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryBlackoutDate = sequelize.define('DeliveryBlackoutDate', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  date: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
  reason: { type: DataTypes.STRING(250), allowNull: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
});
