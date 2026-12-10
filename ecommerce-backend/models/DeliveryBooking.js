import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryBooking = sequelize.define('DeliveryBooking', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  orderId: { type: DataTypes.UUID, allowNull: false, unique: true },
  timeSlotId: { type: DataTypes.UUID, allowNull: false },
  zoneId: { type: DataTypes.UUID, allowNull: false },
  deliveryDate: { type: DataTypes.DATEONLY, allowNull: false },
  capacityUnits: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1 } },
  status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'confirmed' },
  feeCents: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0 } },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['timeSlotId', 'deliveryDate', 'status'] }, { fields: ['zoneId', 'deliveryDate'] }]
});
