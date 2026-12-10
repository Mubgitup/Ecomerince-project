import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const CustomerAddress = sequelize.define('CustomerAddress', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  label: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'Other' },
  recipientName: { type: DataTypes.STRING(120), allowNull: false },
  phone: { type: DataTypes.STRING(30), allowNull: false },
  country: { type: DataTypes.STRING(100), allowNull: false },
  region: { type: DataTypes.STRING(100), allowNull: true },
  city: { type: DataTypes.STRING(100), allowNull: false },
  area: { type: DataTypes.STRING(120), allowNull: true },
  street: { type: DataTypes.STRING(180), allowNull: false },
  building: { type: DataTypes.STRING(120), allowNull: true },
  houseNumber: { type: DataTypes.STRING(60), allowNull: true },
  landmark: { type: DataTypes.STRING(250), allowNull: true },
  deliveryInstructions: { type: DataTypes.STRING(500), allowNull: true },
  latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  zoneId: { type: DataTypes.UUID, allowNull: true },
  isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['userId', 'isDefault'] }, { fields: ['zoneId'] }]
});
