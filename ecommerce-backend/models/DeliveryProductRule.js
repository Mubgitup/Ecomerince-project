import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const DeliveryProductRule = sequelize.define('DeliveryProductRule', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  productId: { type: DataTypes.UUID, allowNull: true },
  categoryId: { type: DataTypes.UUID, allowNull: true },
  isEligible: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  preparationMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  minimumLeadMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  handlingMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  handlingFeeCents: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  handlingFeePerKilogramCents: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  allowedWeekdays: { type: DataTypes.JSON, allowNull: false, defaultValue: [0, 1, 2, 3, 4, 5, 6] },
  serviceMethod: { type: DataTypes.STRING(80), allowNull: true },
  restrictions: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['productId', 'isActive'] }, { fields: ['categoryId', 'isActive'] }]
});
