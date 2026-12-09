import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const WebsiteContentState = sequelize.define('WebsiteContentState', {
  contentKey: {
    type: DataTypes.STRING(40),
    primaryKey: true,
    defaultValue: 'main'
  },
  draftContent: {
    type: DataTypes.JSON,
    allowNull: false
  },
  publishedContent: {
    type: DataTypes.JSON,
    allowNull: false
  },
  draftUpdatedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  publishedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  publishedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  version: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
});
