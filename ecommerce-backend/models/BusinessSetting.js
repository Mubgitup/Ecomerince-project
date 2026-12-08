import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const BusinessSetting = sequelize.define('BusinessSetting', {
  settingKey: {
    type: DataTypes.STRING(80),
    primaryKey: true
  },
  settingValue: {
    type: DataTypes.JSON,
    allowNull: false
  },
  description: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  updatedBy: {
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
