import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const AVAILABILITY_STATUSES = [
  'In Stock',
  'Low Stock',
  'Out of Stock',
  'Coming Soon',
  'Discontinued',
  'Inactive'
];

export const Product = sequelize.define('Product', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  image: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  brand: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: ''
  },
  rating: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: { stars: 4.5, count: 0 }
  },
  priceCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      min: 0
    }
  },
  discountPriceCents: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 0
    }
  },
  stockQuantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 100,
    validate: {
      min: 0
    }
  },
  reservedQuantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  lowStockThreshold: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 10,
    validate: {
      min: 0
    }
  },
  availabilityStatus: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'In Stock'
  },
  allowBackorder: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  categoryId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  keywords: {
    type: DataTypes.STRING(500),
    allowNull: false,
    defaultValue: '',
    get() {
      const raw = this.getDataValue('keywords');
      if (!raw) return [];
      return raw.split(',').map((k) => k.trim()).filter(Boolean);
    },
    set(val) {
      if (Array.isArray(val)) {
        this.setDataValue('keywords', val.map((k) => String(k).trim()).filter(Boolean).join(','));
      } else if (typeof val === 'string') {
        this.setDataValue('keywords', val.split(',').map((k) => k.trim()).filter(Boolean).join(','));
      } else {
        this.setDataValue('keywords', '');
      }
    }
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
}, {
  defaultScope: {
    order: [['createdAt', 'ASC']]
  }
});
