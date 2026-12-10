import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryTimeSlot = sequelize.define('DeliveryTimeSlot', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(80), allowNull: false },
  dayOfWeek: { type: DataTypes.TINYINT, allowNull: false, validate: { min: 0, max: 6 } },
  startMinute: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 0, max: 1439 } },
  endMinute: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 1440 } },
  capacity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['isActive', 'dayOfWeek'] }]
});
