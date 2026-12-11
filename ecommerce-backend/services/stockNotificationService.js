import { Op } from 'sequelize';
import {
  Product,
  ProductVariant,
  StockNotificationDelivery,
  StockNotificationEvent,
  StockNotificationSubscription
} from '../models/index.js';
import { env } from '../config/env.js';
import { isEmailConfigured, sendEmail } from './emailService.js';

export const MAX_EMAIL_ATTEMPTS = 5;

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function variantLabel(variant) {
  if (!variant) return 'the product';
  if (variant.sku) return `variation ${variant.sku}`;
  return 'the selected variation';
}

export function buildBackInStockEmail({ product, variant }) {
  const target = variant ? `The ${variant.sku ? `${variant.sku} ` : ''}variation of ${product.name}` : product.name;
  const productUrl = `${env.frontendUrl.replace(/\/$/, '')}/products/${product.id}`;
  const subject = `${product.name} is back in stock`;
  const text = [
    `${target} is available again.`,
    '',
    'This notification does not reserve stock. Please complete checkout promptly if you still want the item.',
    '',
    `View the product: ${productUrl}`
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.55;color:#1f2937">
      <h2 style="margin:0 0 12px">Back in stock</h2>
      <p><strong>${escapeHtml(product.name)}</strong>${variant ? ` (${escapeHtml(variantLabel(variant))})` : ''} is available again.</p>
      <p>This notification does not reserve stock. Please complete checkout promptly if you still want the item.</p>
      <p><a href="${escapeHtml(productUrl)}" style="display:inline-block;padding:10px 16px;border-radius:6px;background:#008f7d;color:#ffffff;text-decoration:none">View product</a></p>
      <p style="font-size:12px;color:#64748b">You requested this notification from Ecomerince. You can cancel future restock requests from your account.</p>
    </div>
  `;
  return { subject, text, html };
}

async function loadDeliveryContext(deliveryId) {
  const delivery = await StockNotificationDelivery.findByPk(deliveryId, {
    include: [
      { model: StockNotificationSubscription, as: 'subscription' },
      {
        model: StockNotificationEvent,
        as: 'event',
        include: [
          { model: Product, as: 'product' },
          { model: ProductVariant, as: 'variant' }
        ]
      }
    ]
  });
  return delivery;
}

export async function attemptEmailDelivery(deliveryId) {
  const delivery = await loadDeliveryContext(deliveryId);
  if (!delivery) {
    const error = new Error('Notification delivery record not found.');
    error.statusCode = 404;
    throw error;
  }
  if (delivery.channel !== 'email') {
    const error = new Error('Only email notification deliveries can be retried.');
    error.statusCode = 400;
    throw error;
  }
  if (delivery.status === 'sent') {
    const error = new Error('This email has already been sent.');
    error.statusCode = 409;
    throw error;
  }
  if (delivery.attempts >= MAX_EMAIL_ATTEMPTS) {
    const error = new Error(`This email has reached the retry limit of ${MAX_EMAIL_ATTEMPTS} attempts.`);
    error.statusCode = 409;
    throw error;
  }
  if (!delivery.subscription?.emailAddress) {
    const error = new Error('The customer has no email address for this notification.');
    error.statusCode = 400;
    throw error;
  }
  if (!delivery.event?.product) {
    const error = new Error('The restock event for this notification is no longer available.');
    error.statusCode = 409;
    throw error;
  }

  // Claim the delivery atomically so a double-click or two workers cannot send
  // the same email twice.
  const [claimed] = await StockNotificationDelivery.update(
    { status: 'sending', attempts: delivery.attempts + 1 },
    {
      where: {
        id: delivery.id,
        channel: 'email',
        status: { [Op.in]: ['pending', 'failed', 'sending'] },
        attempts: delivery.attempts
      }
    }
  );
  if (!claimed) {
    const error = new Error('This notification is already being processed.');
    error.statusCode = 409;
    throw error;
  }

  const content = buildBackInStockEmail({
    product: delivery.event.product,
    variant: delivery.event.variant
  });

  try {
    await sendEmail({ to: delivery.subscription.emailAddress, ...content });
    await delivery.update({
      status: 'sent',
      sentAt: new Date(),
      lastError: null
    });
    return delivery;
  } catch (err) {
    const message = String(err.message || 'Email delivery failed.').slice(0, 500);
    await delivery.update({ status: 'failed', lastError: message });
    const error = new Error(message);
    error.statusCode = err.code === 'EMAIL_NOT_CONFIGURED' ? 503 : 502;
    throw error;
  }
}

export async function processPendingStockNotificationEmails(eventId) {
  const providerConfigured = isEmailConfigured();
  const deliveries = await StockNotificationDelivery.findAll({
    where: {
      eventId,
      channel: 'email',
      status: { [Op.in]: ['pending', 'failed'] },
      attempts: { [Op.lt]: MAX_EMAIL_ATTEMPTS }
    },
    order: [['createdAt', 'ASC']]
  });
  let sent = 0;
  let failed = 0;
  for (const delivery of deliveries) {
    try {
      await attemptEmailDelivery(delivery.id);
      sent += 1;
    } catch {
      failed += 1;
    }
  }
  return { attempted: sent + failed, sent, failed, providerConfigured };
}

export async function retryStockNotificationDelivery(deliveryId) {
  const delivery = await attemptEmailDelivery(deliveryId);
  return delivery;
}
