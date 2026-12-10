import { DataTypes } from 'sequelize';
import { sequelize } from './db.js';

export const Expense = sequelize.define('Expense', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  amountCents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 1, max: 2147483647 }
  },
  category: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  vendor: {
    type: DataTypes.STRING(160),
    allowNull: true
  },
  description: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  expenseDate: {
    type: DataTypes.DATE(3),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('Pending Approval', 'Approved', 'Rejected'),
    allowNull: false,
    defaultValue: 'Pending Approval'
  },
  recordedBy: {
    type: DataTypes.UUID,
    allowNull: false
  },
  approvedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  reviewedAt: {
    type: DataTypes.DATE(3),
    allowNull: true
  },
  reviewNotes: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  indexes: [{ fields: ['status', 'expenseDate'] }]
});
