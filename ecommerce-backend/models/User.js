import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  fullName: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  username: {
    type: DataTypes.STRING(60),
    allowNull: true,
    unique: true
  },
  email: {
    type: DataTypes.STRING(191),
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  passwordHash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  mustChangePassword: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  role: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'customer'
  },
  roleId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  accountStatus: {
    type: DataTypes.ENUM('active', 'suspended'),
    allowNull: false,
    defaultValue: 'active'
  },
  failedLoginAttempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  loginLockoutLevel: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  lastFailedLoginAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  lockoutStartedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  lockoutUntil: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  shippingAddress: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  lastLoginAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE(3)
  },
  updatedAt: {
    type: DataTypes.DATE(3)
  }
}, {
  defaultScope: {
    attributes: { exclude: ['passwordHash'] }
  },
  scopes: {
    withPassword: {
      attributes: { include: ['passwordHash'] }
    }
  }
});

User.prototype.toSafeJSON = function toSafeJSON() {
  const safe = {
    id: this.id,
    fullName: this.fullName,
    username: this.username || null,
    email: this.email,
    mustChangePassword: Boolean(this.mustChangePassword),
    role: this.role,
    roleId: this.roleId || null,
    accountStatus: this.accountStatus,
    phone: this.phone || '',
    shippingAddress: this.shippingAddress || '',
    lastLoginAt: this.lastLoginAt || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
  if (this.employeeProfile) {
    safe.employeeProfile = this.employeeProfile;
  }
  return safe;
};
