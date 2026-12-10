import { useCallback, useEffect, useState } from 'react';
import { createFinanceExpense, getErrorMessage, getFinanceExpenses } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { AdminLayout } from './AdminLayout.jsx';

function formatMoney(cents) {
  return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
}

export function ExpenseManagement() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('expenses.create');
  const [expenses, setExpenses] = useState([]);
  const [status, setStatus] = useState('all');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Supplies');
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getFinanceExpenses({ status });
      setExpenses(result.expenses || []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load expense records.'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { refresh(); }, [refresh]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const amountCents = Math.round(Number(amount) * 100);
      if (!Number.isSafeInteger(amountCents) || amountCents < 1) throw new Error('Enter a valid expense amount.');
      const result = await createFinanceExpense({ amountCents, category, vendor, description, expenseDate });
      setNotice(result.pendingApproval ? 'Expense recorded and sent for management approval.' : 'Expense recorded as approved.');
      setAmount('');
      setVendor('');
      setDescription('');
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not record this expense.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout title="Expenses">
      <title>Expenses | Finance</title>
      <div className="admin-toolbar">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>Expenses</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>Approved expense records are included in financial reports.</p>
        </div>
        <label className="admin-filters">Status
          <select className="admin-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="Pending Approval">Pending approval</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </label>
      </div>

      {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
      {notice && <div className="auth-alert auth-alert-success" role="status">{notice}</div>}

      {canCreate && (
        <section className="admin-card">
          <h3 className="admin-card-title">Record an expense</h3>
          <form className="admin-form-grid" onSubmit={handleSubmit} style={{ marginTop: 14 }}>
            <div className="form-field">
              <label className="form-label" htmlFor="expense-amount">Amount</label>
              <input id="expense-amount" className="form-input" type="number" min="0.01" max="21474836.47" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="expense-category">Category</label>
              <select id="expense-category" className="form-select" value={category} onChange={(event) => setCategory(event.target.value)}>
                {['Supplies', 'Utilities', 'Rent', 'Delivery', 'Payroll', 'Marketing', 'Equipment', 'Other'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="expense-vendor">Vendor (optional)</label>
              <input id="expense-vendor" className="form-input" value={vendor} onChange={(event) => setVendor(event.target.value)} maxLength="160" />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="expense-date">Expense date</label>
              <input id="expense-date" className="form-input" type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required />
            </div>
            <div className="form-field admin-form-full">
              <label className="form-label" htmlFor="expense-description">Description / reference</label>
              <textarea id="expense-description" className="form-textarea" rows="3" value={description} onChange={(event) => setDescription(event.target.value)} maxLength="500" required />
            </div>
            <div className="admin-form-full">
              <button className="admin-btn admin-btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Record expense'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-card">
        <h3 className="admin-card-title" style={{ marginBottom: 12 }}>Expense history</h3>
        {loading ? <div className="admin-skeleton" /> : expenses.length === 0 ? (
          <div className="admin-empty">No expenses match this status.</div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Date</th><th>Category / Description</th><th>Vendor</th><th>Amount</th><th>Status</th><th>Recorded by</th><th>Approved by</th></tr></thead>
              <tbody>{expenses.map((expense) => (
                <tr key={expense.id}>
                  <td>{new Date(expense.expenseDate).toLocaleDateString()}</td>
                  <td><strong>{expense.category}</strong><br /><small>{expense.description}</small></td>
                  <td>{expense.vendor || '—'}</td>
                  <td><strong>{formatMoney(expense.amountCents)}</strong></td>
                  <td><span className={`admin-badge ${expense.status === 'Approved' ? 'badge-green' : expense.status === 'Rejected' ? 'badge-red' : 'badge-yellow'}`}>{expense.status}</span></td>
                  <td>{expense.recorder?.fullName || '—'}</td>
                  <td>{expense.approver?.fullName || '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
