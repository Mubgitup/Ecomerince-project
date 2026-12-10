import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const OrderItem = sequelize.define('OrderItem', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  orderId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  variantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  skuAtPurchase: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  attributesAtPurchase: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: {}
  },
  lineTotalCents: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: { min: 0 }
  },
  productName: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  productImage: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      min: 1
    }
  },
  priceAtPurchaseCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      min: 0
    }
  },
  deliveryOptionId: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  estimatedDeliveryTimeMs: {
    type: DataTypes.BIGINT,
    allowNull: false
  },
  deliveryDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  deliveryStartMinute: {
    type: DataTypes.SMALLINT,
    allowNull: true
  },
  deliveryEndMinute: {
    type: DataTypes.SMALLINT,
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
});
