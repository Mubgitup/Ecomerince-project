import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const WebsitePublication = sequelize.define('WebsitePublication', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  version: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true
  },
  contentSnapshot: {
    type: DataTypes.JSON,
    allowNull: false
  },
  publishedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  publishedAt: {
    type: DataTypes.DATE(3),
    allowNull: false
  },
  restoredFromVersion: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
});
