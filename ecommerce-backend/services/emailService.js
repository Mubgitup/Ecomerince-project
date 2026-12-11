import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

export function isEmailConfigured() {
  return Boolean(env.smtp.host && env.smtp.from);
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user
        ? { user: env.smtp.user, pass: env.smtp.pass }
        : undefined
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  const client = getTransporter();
  if (!client) {
    const error = new Error('Email provider is not configured. Set SMTP_HOST, SMTP_FROM and SMTP credentials.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  return client.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
    ...(html ? { html } : {})
  });
}
