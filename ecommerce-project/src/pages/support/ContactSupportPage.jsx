import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Header } from '../../component/header.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  getPublicBusinessInfo,
  createSupportTicket,
  getSupportTickets,
  getSupportTicket,
  addSupportMessage,
  getErrorMessage
} from '../../api.js';
import '../auth/AuthPages.css';

const FAQ_ITEMS = [
  {
    q: 'How do I confirm my delivery?',
    a: 'When your order is Out for Delivery, a 6-digit verification OTP is generated. You can share it with the courier or enter it directly inside Your Orders.'
  },
  {
    q: 'When can I cancel an order?',
    a: 'Orders can be cancelled directly from Your Orders before they are packed (while Pending, Confirmed, or Processing).'
  },
  {
    q: 'How do returns and refunds work?',
    a: 'Click "Return / Refund" on any eligible order inside Your Orders. Our Finance and Management team reviews requests and updates your payment status.'
  }
];

export function ContactSupportPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();

  const [bizInfo, setBizInfo] = useState(null);
  const [category, setCategory] = useState(searchParams.get('category') || 'General');
  const [orderId, setOrderId] = useState(searchParams.get('orderId') || '');
  const [productId, setProductId] = useState(searchParams.get('productId') || '');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('Normal');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  const loadTickets = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await getSupportTickets();
      setTickets(res.tickets || []);
    } catch {
      // ignore silently
    }
  }, [isAuthenticated]);

  useEffect(() => {
    getPublicBusinessInfo().then(setBizInfo).catch(() => {});
    loadTickets();
  }, [loadTickets]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const created = await createSupportTicket({
        category,
        orderId: orderId.trim() || undefined,
        productId: productId.trim() || undefined,
        guestName: isAuthenticated ? undefined : guestName.trim(),
        guestEmail: isAuthenticated ? undefined : guestEmail.trim(),
        subject: subject.trim(),
        message: message.trim(),
        priority
      });
      setSuccess(`Support ticket ${created.ticketNumber} created. Our team will respond shortly.`);
      setSubject('');
      setMessage('');
      setOrderId('');
      setProductId('');
      if (isAuthenticated) {
        await loadTickets();
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit support inquiry.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function openTicket(ticketId) {
    try {
      const full = await getSupportTicket(ticketId);
      setSelectedTicket(full);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to open support ticket.'));
    }
  }

  async function handleReply(event) {
    event.preventDefault();
    if (!selectedTicket || replying || !replyText.trim()) return;
    setReplying(true);
    try {
      await addSupportMessage(selectedTicket.id, { message: replyText.trim() });
      setReplyText('');
      await openTicket(selectedTicket.id);
      await loadTickets();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to send reply.'));
    } finally {
      setReplying(false);
    }
  }

  return (
    <>
      <title>Customer Support | Ecommerce Project</title>
      <Header />
      <div className="account-page" style={{ maxWidth: '1080px' }}>
        <div className="account-header-card">
          <div>
            <h1 className="account-user-title">Customer Support &amp; Help Center</h1>
            <div className="account-user-meta">
              {bizInfo
                ? `${bizInfo.storeName} · ${bizInfo.supportEmail} · ${bizInfo.supportPhone} · ${bizInfo.businessHours}`
                : 'Reach our support team regarding orders, products, deliveries, or returns.'}
            </div>
          </div>
        </div>

        {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
        {success && <div className="auth-alert auth-alert-success" role="status">{success}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginBottom: '28px' }}>
          <div className="account-panel" style={{ maxWidth: '100%' }}>
            <h2 className="account-panel-title">Contact Us / Open a Support Ticket</h2>
            <p className="account-panel-subtitle">
              All inquiries receive a unique ticket number and are tracked in our support system.
            </p>

            <form className="auth-form" onSubmit={handleSubmit}>
              {!isAuthenticated && (
                <>
                  <div className="form-field">
                    <label className="form-label" htmlFor="sup-gname">Your Name</label>
                    <input
                      id="sup-gname"
                      className="form-input"
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor="sup-gemail">Your Email</label>
                    <input
                      id="sup-gemail"
                      className="form-input"
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="sup-cat">Inquiry Category</label>
                <select id="sup-cat" className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="General">General Inquiry</option>
                  <option value="Product">Product Question</option>
                  <option value="Order">Order Support</option>
                  <option value="Delivery">Delivery Complaint</option>
                  <option value="Return & Refund">Return &amp; Refund</option>
                </select>
              </div>

              {isAuthenticated && (
                <div className="form-field">
                  <label className="form-label" htmlFor="sup-oid">Order ID (optional)</label>
                  <input
                    id="sup-oid"
                    className="form-input"
                    type="text"
                    placeholder="Paste Order ID if related to an order"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                  />
                </div>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="sup-prio">Priority</label>
                <select id="sup-prio" className="form-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="Low">Low</option>
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="sup-subj">Subject</label>
                <input
                  id="sup-subj"
                  className="form-input"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="sup-msg">Message</label>
                <textarea
                  id="sup-msg"
                  className="form-textarea"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="auth-submit-btn" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="account-panel" style={{ maxWidth: '100%' }}>
              <h2 className="account-panel-title">Frequently Asked Questions</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' }}>
                {FAQ_ITEMS.map((item) => (
                  <div key={item.q} style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '4px' }}>{item.q}</div>
                    <div style={{ fontSize: '13px', color: '#64748b', lineHeight: 1.5 }}>{item.a}</div>
                  </div>
                ))}
              </div>
            </div>

            {isAuthenticated && (
              <div className="account-panel" style={{ maxWidth: '100%' }}>
                <h2 className="account-panel-title">My Support Tickets ({tickets.length})</h2>
                {tickets.length === 0 ? (
                  <p style={{ fontSize: '14px', color: '#64748b' }}>You have no support tickets yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                    {tickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTicket(t.id)}
                        style={{
                          textAlign: 'left',
                          padding: '12px',
                          borderRadius: '8px',
                          border: selectedTicket?.id === t.id ? '2px solid rgb(0, 191, 166)' : '1px solid #e2e8f0',
                          background: '#ffffff',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
                          <span>{t.ticketNumber} · {t.category}</span>
                          <strong>{t.status}</strong>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '4px' }}>{t.subject}</div>
                      </button>
                    ))}
                  </div>
                )}

                {selectedTicket && (
                  <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                    <h3 style={{ margin: '0 0 10px', fontSize: '16px' }}>
                      {selectedTicket.ticketNumber}: {selectedTicket.subject}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                      {(selectedTicket.messages || []).map((m) => (
                        <div
                          key={m.id}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: m.senderRole === 'customer' ? '#f8fafc' : '#ecfdf5',
                            border: '1px solid #e2e8f0',
                            fontSize: '13px'
                          }}
                        >
                          <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                            {m.senderName} <span style={{ fontWeight: 400, color: '#64748b' }}>({new Date(m.createdAt).toLocaleString()})</span>
                          </div>
                          <div>{m.message}</div>
                        </div>
                      ))}
                    </div>
                    {selectedTicket.status !== 'Closed' && (
                      <form onSubmit={handleReply} style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Write a reply..."
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          required
                        />
                        <button type="submit" className="button-primary" style={{ padding: '8px 16px' }} disabled={replying}>
                          Send
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
