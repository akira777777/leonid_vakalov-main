import { TRANSLATIONS } from '../i18n.js';
import { normalizeContact } from '../booking.js';

function validate(data) {
  if (!data || !Object.hasOwn(TRANSLATIONS, data.lang) || typeof data.lang !== 'string') return;
  const steps = TRANSLATIONS[data.lang].quiz.steps;
  if (typeof data.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.id)) return;
  if (!steps[0].options.some(o => o.value === data.service) ||
      !steps[1].options.some(o => o.value === data.location)) return;
  if (!Array.isArray(data.tasks) || data.tasks.length > steps[2].tasks.length ||
      data.tasks.some(task => !steps[2].tasks.includes(task))) return;
  const fields = {};
  for (const [key, limit] of Object.entries({ name: 100, contact: 40, dog: 200, note: 1000 })) {
    const value = data[key];
    if (typeof value !== 'string' || value.length > limit || value.includes('\0')) return;
    fields[key] = value.trim();
  }
  fields.contact = normalizeContact(fields.contact);
  if (!fields.contact || !fields.name) return;
  return {
    id: data.id, lang: data.lang, service: data.service, location: data.location,
    tasks: [...new Set(data.tasks)], ...fields,
  };
}

function reply(status) {
  return Response.json({ ok: status === 200 }, {
    status, headers: { 'Cache-Control': 'no-store', Allow: 'POST' },
  });
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403);
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415);
    if (Number(request.headers.get('content-length')) > 16384) return reply(413);
    let payload;
    try {
      const body = await request.text();
      if (body.length > 16384) return reply(413);
      payload = validate(JSON.parse(body));
    } catch {
      return reply(400);
    }
    if (!payload) return reply(400);

    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return reply(503);
    try {
      const result = await fetch(SUPABASE_URL + '/rest/v1/rpc/submit_booking', {
        method: 'POST',
        headers: { apikey: SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!result.ok) return reply(503);
      const outcome = await result.json();
      if (outcome === 'limited') return reply(429);
      return reply(outcome === 'received' ? 200 : 503);
    } catch {
      return reply(503);
    }
  },
};
