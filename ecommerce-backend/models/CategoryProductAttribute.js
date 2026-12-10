import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const CategoryProductAttribute = sequelize.define('CategoryProductAttribute', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  categoryId: { type: DataTypes.UUID, allowNull: false },
  attributeId: { type: DataTypes.UUID, allowNull: false },
  isRequired: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [{ unique: true, fields: ['categoryId', 'attributeId'] }]
});
