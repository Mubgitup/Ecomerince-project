import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const CartItem = sequelize.define('CartItem', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  cartId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  variantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  variantKey: {
    type: DataTypes.STRING(80),
    allowNull: false,
    defaultValue: 'legacy'
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      min: 1
    }
  },
  deliveryOptionId: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: '1'
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
}, {
  indexes: [
    {
      name: 'idx_cart_items_cart_product_variant',
      unique: true,
      fields: ['cartId', 'productId', 'variantKey']
    }
  ],
  defaultScope: {
    order: [['createdAt', 'ASC']]
  }
});
