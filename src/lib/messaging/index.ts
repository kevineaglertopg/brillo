/**
 * Alerts outside the app. Email is real once RESEND_API_KEY and EMAIL_FROM are set; WhatsApp is
 * always simulated (it needs a verified Meta business account and approved templates).
 */
import { DEMO_EMAILS } from '@/lib/demo-users';

export interface OutboundMessage {
  id: string;
  channel: 'email' | 'whatsapp';
  recipient: string;
  subject: string;
  body: string;
}

export interface SendResult {
  status: 'sent' | 'simulated';
  ref: string | null;
}

export type Sender = (m: OutboundMessage) => Promise<SendResult>;

export const emailIsReal = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

export const sendMessage: Sender = async (m) => {
  // demo accounts use made-up addresses on a domain that belongs to someone else
  if (m.channel !== 'email' || !emailIsReal() || DEMO_EMAILS.includes(m.recipient)) return { status: 'simulated', ref: null };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `naki-${m.id}` },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.recipient], subject: m.subject, text: m.body }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Correo rechazado (${res.status})`);
  const { id } = (await res.json()) as { id?: string };
  return { status: 'sent', ref: id ?? null };
};
