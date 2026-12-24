import { normalizeContact } from '../booking.js';
import { readJson, RequestFailure } from '../lib/request.mjs';

const cookie = '__Host-lv_trainer';
const tables = { bookings: 'booking_requests', clients: 'clients', dogs: 'dogs' };
const validId = id => typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);

function reply(status, data = {}, session) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (session !== undefined) {
    const age = session ? Math.min(session.expires_in, 3600) : 0;
    headers['Set-Cookie'] = cookie + '=' + (session?.access_token || '') +
      '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;
  }
  return Response.json(data, { status, headers });
}

class Failure extends Error {
  constructor(status) {
    super();
    this.status = status;
  }
}

// Only the account lookup and initial password setup use server privileges.
// Reads and edits always run under the trainer's own Supabase session and RLS.
async function supabase(path, { method = 'POST', token, data, privileged = false, headers } = {}) {
  const key = privileged ? process.env.SUPABASE_SECRET_KEY : process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Failure(503);
  const response = await fetch(process.env.SUPABASE_URL + path, {
    method, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: {
      apikey: key, 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    if (response.status === 429) throw new Failure(429);
    if (path.startsWith('/auth/v1/token') && response.status === 400) throw new Failure(401);
    if ([401, 403].includes(response.status)) throw new Failure(401);
    if (response.status === 409) throw new Failure(409);
    if (response.status === 422) throw new Failure(422);
    if (path === '/rest/v1/rpc/link_booking') {
      const error = await response.json().catch(() => null);
      if (error?.code === 'P0002') throw new Failure(404);
    }
    throw new Failure(503);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function authorized(token) {
  if (!token || await supabase('/rest/v1/rpc/trainer_access', { token, data: {} }) !== true) {
    throw new Failure(401);
  }
}

async function login({ password, nextPassword }) {
  if (typeof password !== 'string' || !password || password.length > 128) throw new Failure(401);
  const email = await supabase('/rest/v1/rpc/trainer_login', { privileged: true, data: {} });
  if (!email) throw new Failure(503);
  const signIn = password => supabase('/auth/v1/token?grant_type=password', { data: { email, password } });
  let session = await signIn(password);
  if (session.user?.app_metadata?.lv_role === 'setup') {
    await supabase('/auth/v1/logout?scope=local', { token: session.access_token });
    if (!nextPassword) return reply(200, { setup: true }, null);
    if (typeof nextPassword !== 'string' || nextPassword.trim().length < 12 ||
        Buffer.byteLength(nextPassword) > 72 || nextPassword === password) throw new Failure(422);
    await supabase('/auth/v1/admin/users/' + session.user.id, {
      privileged: true, method: 'PUT',
      data: { password: nextPassword, app_metadata: { lv_role: 'trainer' } },
    });
    session = await signIn(nextPassword);
  }
  await authorized(session.access_token);
  return reply(200, { ok: true, expiresAt: session.expires_at }, session);
}

async function readAll(table, token) {
  const rows = [];
  for (;;) {
    const batch = await supabase('/rest/v1/' + table + '?order=created_at.desc,id.desc&limit=500&offset=' + rows.length,
      { method: 'GET', token });
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

function fields(table, input, editing) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Failure(400);
  const text = (key, max, required = false) => {
    const value = input[key];
    if (typeof value !== 'string' || value.length > max || value.includes('\0') ||
        (required && !value.trim())) throw new Failure(400);
    return value.trim();
  };
  const changes = {};
  if (Object.hasOwn(input, 'notes')) changes.notes = text('notes', 3000);
  if (table === 'booking_requests') {
    if (Object.hasOwn(input, 'status')) {
      if (!['new', 'contacted', 'closed'].includes(input.status)) throw new Failure(400);
      changes.status = input.status;
    }
    if (!Object.keys(changes).length) throw new Failure(400);
    return changes;
  }
  if (editing && Object.hasOwn(changes, 'notes') && !Object.hasOwn(input, 'name')) return changes;
  const name = text('name', 100, true);
  if (table === 'clients') {
    const contact = normalizeContact(text('contact', 40, true));
    if (!contact) throw new Failure(400);
    return { name, contact, ...changes };
  }
  if (!validId(input.client_id)) throw new Failure(400);
  return { name, client_id: input.client_id, details: text('details', 200), ...changes };
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403);
    let input;
    try {
      input = await readJson(request, 24576);
    } catch (error) {
      return reply(error instanceof RequestFailure ? error.status : 400);
    }
    if (!input || typeof input.action !== 'string') return reply(400);
    const token = request.headers.get('cookie')?.split(/;\s*/)
      .find(value => value.startsWith(cookie + '='))?.slice(cookie.length + 1);
    try {
      if (input.action === 'login') return await login(input);
      if (input.action === 'logout') {
        if (token) await supabase('/auth/v1/logout?scope=local', { token });
        return reply(200, {}, null);
      }
      await authorized(token);
      if (input.action === 'load') {
        const entries = await Promise.all(Object.entries(tables).map(async ([name, table]) =>
          [name, await readAll(table, token)]));
        // The token is already authorized by Supabase. Its expiry is only a UI hint,
        // never used to grant access.
        let expiresAt;
        try { expiresAt = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).exp; } catch { /* opaque token */ }
        return reply(200, { ...Object.fromEntries(entries), expiresAt });
      }
      const { id } = input;
      if (typeof input.table !== 'string' || !Object.hasOwn(tables, input.table)) return reply(400);
      const table = tables[input.table];
      if (id !== undefined && !validId(id)) return reply(400);
      if (input.action === 'link' && table === 'booking_requests' && id) {
        const clientId = await supabase('/rest/v1/rpc/link_booking',
          { token, data: { booking_id: id } });
        if (!validId(clientId)) throw new Failure(404);
        const get = async (name, value) =>
          (await supabase('/rest/v1/' + name + '?id=eq.' + value, { method: 'GET', token }))[0];
        const [row, client] = await Promise.all([get(table, id), get('clients', clientId)]);
        return row && client ? reply(200, { row, client }) : reply(404);
      }
      if (input.action !== 'save' || (!id && table === 'booking_requests')) {
        return reply(400);
      }
      const result = await supabase('/rest/v1/' + table + (id ? '?id=eq.' + id : ''), {
        token, data: fields(table, input.fields, Boolean(id)), method: id ? 'PATCH' : 'POST',
        headers: { Prefer: 'return=representation' },
      });
      return result.length ? reply(200, { row: result[0] }) : reply(404);
    } catch (error) {
      const code = error instanceof Failure ? error.status : 503;
      return reply(code, {}, code === 401 || input.action === 'logout' ? null : undefined);
    }
  },
};
