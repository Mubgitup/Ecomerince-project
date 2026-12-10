import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const PRODUCT_ATTRIBUTE_TYPES = ['text', 'number', 'decimal', 'boolean', 'select', 'multi_select', 'measurement'];

export const ProductAttribute = sequelize.define('ProductAttribute', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  slug: { type: DataTypes.STRING(110), allowNull: false, unique: true },
  description: { type: DataTypes.STRING(500), allowNull: true },
  type: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'text' },
  unit: { type: DataTypes.STRING(30), allowNull: true },
  options: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ fields: ['isActive', 'name'] }]
});
