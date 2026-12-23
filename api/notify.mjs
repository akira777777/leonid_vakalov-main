import { timingSafeEqual } from 'node:crypto';
import { SITE_CONFIG } from '../config.js';

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const reply = (status, data = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', Allow: 'GET' },
});

function authorized(request, secret) {
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get('authorization') || '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function rpc(name, data, { url, key }) {
  const response = await fetch(url + '/rest/v1/rpc/' + name, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal: AbortSignal.timeout(4000), redirect: 'error',
  });
  if (!response.ok) throw new Error('RPC failed');
  return response.json();
}

export default {
  async fetch(request) {
    if (request.method !== 'GET') return reply(405);
    const secret = process.env.CRON_SECRET;
    if (!authorized(request, secret)) return reply(401);
    const db = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY };
    const bot = process.env.TELEGRAM_BOT_TOKEN;
    const chat = process.env.TELEGRAM_CHAT_ID;
    if (!db.url || !db.key || !bot || !chat) return reply(503, { ok: false });
    try {
      const batch = await rpc('claim_booking_notifications', {}, db);
      if (!Number.isInteger(batch?.count) || batch.count < 0 || batch.count > 30 || !uuid.test(batch.token)) {
        return reply(503, { ok: false });
      }
      if (!batch.count) return reply(200, { ok: true, sent: 0 });
      let delivered = false;
      let retrySeconds = 0;
      try {
        const telegram = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chat,
            text: `Новые заявки на сайте: ${batch.count}\n${new URL('/admin/', SITE_CONFIG.siteUrl)}`,
            link_preview_options: { is_disabled: true },
          }),
          signal: AbortSignal.timeout(4000), redirect: 'error',
        });
        const result = await telegram.json();
        delivered = telegram.ok && result.ok === true;
        if (Number.isInteger(result.parameters?.retry_after)) retrySeconds = Math.max(0, Math.min(86400, result.parameters.retry_after));
      } catch {
        // The outbox remains independent of the customer's saved booking.
      }
      const finished = await rpc('finish_booking_notifications', {
        token: batch.token, delivered, retry_seconds: retrySeconds,
      }, db);
      if (finished !== true || !delivered) return reply(503, { ok: false });
      return reply(200, { ok: true, sent: batch.count });
    } catch {
      // Do not expose credentials, Telegram responses, or customer data.
      return reply(503, { ok: false });
    }
  },
};
