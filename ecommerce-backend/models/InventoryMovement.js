import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const INVENTORY_MOVEMENT_TYPES = [
  'Incoming',
  'Sale',
  'Adjustment',
  'Return',
  'Damaged',
  'Expired',
  'Missing',
  'CancellationRestore'
];

export const InventoryMovement = sequelize.define('InventoryMovement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  variantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  movementType: {
    type: DataTypes.STRING(40),
    allowNull: false
  },
  quantityDelta: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  previousStock: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  newStock: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  referenceType: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  referenceId: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  reason: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  performedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
