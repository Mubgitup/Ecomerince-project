import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const EmployeeProfile = sequelize.define('EmployeeProfile', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true
  },
  department: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  jobTitle: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  employeeCode: {
    type: DataTypes.STRING(40),
    allowNull: false,
    unique: true
  },
  isAvailableForDelivery: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdBy: {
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
