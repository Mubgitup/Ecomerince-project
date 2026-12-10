import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const ProductVariant = sequelize.define('ProductVariant', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  productId: { type: DataTypes.UUID, allowNull: false },
  sku: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  barcode: { type: DataTypes.STRING(100), allowNull: true, unique: true },
  combinationKey: { type: DataTypes.STRING(64), allowNull: false },
  attributeValues: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  priceCents: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0 } },
  discountPriceCents: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0 } },
  stockQuantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  reservedQuantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  lowStockThreshold: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10, validate: { min: 0 } },
  maxPerOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 99, validate: { min: 1, max: 99 } },
  availabilityStatus: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'In Stock' },
  image: { type: DataTypes.STRING(255), allowNull: true },
  weightGrams: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0 } },
  dimensions: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: { type: DataTypes.DATE(3) },
  updatedAt: { type: DataTypes.DATE(3) }
}, {
  indexes: [
    { fields: ['productId', 'isActive'] },
    { unique: true, fields: ['productId', 'combinationKey'] }
  ]
});
