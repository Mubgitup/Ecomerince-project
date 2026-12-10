import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryZone = sequelize.define('DeliveryZone', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  country: { type: DataTypes.STRING(100), allowNull: false },
  region: { type: DataTypes.STRING(100), allowNull: true },
  city: { type: DataTypes.STRING(100), allowNull: true },
  area: { type: DataTypes.STRING(120), allowNull: true },
  timeZone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: 'UTC' },
  feeCents: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  perKilogramCents: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  freeDeliveryThresholdCents: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0 } },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['isActive', 'country', 'region', 'city', 'area'] }]
});
