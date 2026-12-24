import { test } from 'node:test';
import assert from 'node:assert/strict';
import trainer from '../api/trainer.mjs';
import booking from '../api/booking.mjs';

const origin = 'https://site.test';
const id = 'c5b79051-2c96-4fe5-9d5a-45b745d6e301';

function send(api, data, { cookie = false, ...headers } = {}) {
  return api.fetch(new Request(origin + '/api/test', {
    method: 'POST', headers: { origin, 'content-type': 'application/json',
      ...(cookie ? { cookie: '__Host-lv_trainer=token' } : {}), ...headers },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  }));
}

test('Both APIs validate actual UTF-8 bytes and reject malformed or cross-origin requests', async () => {
  for (const [api, limit] of [[booking, 16384], [trainer, 24576]]) {
    assert.equal((await send(api, '{broken')).status, 400);
    assert.equal((await send(api, {}, { origin: 'https://other.test' })).status, 403);
    assert.equal((await send(api, {}, { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await send(api, { data: '🐕'.repeat(Math.ceil(limit / 4)) })).status, 413);
    assert.equal((await send(api, {}, { 'content-length': String(limit + 1) })).status, 413);
  }
});

test('Trainer requires a session, activates once, and uses user-scoped credentials for data access', async t => {
  const previous = process.env;
  process.env = { ...previous, SUPABASE_URL: 'https://database.test',
    SUPABASE_SECRET_KEY: 'secret-key', SUPABASE_PUBLISHABLE_KEY: 'public-key' };
  t.after(() => { process.env = previous; });
  let activated = false;
  const backend = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    const { headers } = options;
    if (path === '/rest/v1/rpc/trainer_login') {
      assert.equal(headers.apikey, 'secret-key');
      return Response.json('trainer@example.test');
    }
    if (path === '/auth/v1/token') {
      assert.equal(headers.apikey, 'public-key');
      const { password } = JSON.parse(options.body);
      if (password !== (activated ? 'new-secret-password' : 'temporary')) return Response.json({}, { status: 400 });
      return Response.json({ access_token: 'token', expires_in: 3600, expires_at: 3000000000,
        user: { id, app_metadata: { lv_role: activated ? 'trainer' : 'setup' } } });
    }
    if (path === '/auth/v1/admin/users/' + id) {
      assert.equal(headers.apikey, 'secret-key');
      assert.equal(JSON.parse(options.body).password, 'new-secret-password');
      activated = true;
      return Response.json({ id });
    }
    assert.equal(headers.apikey, 'public-key');
    assert.equal(headers.Authorization, 'Bearer token');
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 });
    if (path === '/rest/v1/rpc/trainer_access') return Response.json(activated);
    if (options.method === 'GET') return Response.json([]);
    if (options.method === 'PATCH') return Response.json([{ id, ...JSON.parse(options.body) }]);
    throw new Error('Unexpected backend request');
  });
  assert.equal((await send(trainer, { action: 'load' })).status, 401);
  assert.equal(backend.mock.callCount(), 0);
  assert.equal((await send(trainer, { action: 'load' }, { cookie: true })).status, 401);
  assert.equal((await send(trainer, { action: 'login', password: 'bad' })).status, 401);
  const setup = await send(trainer, { action: 'login', password: 'temporary' });
  assert.deepEqual(await setup.json(), { setup: true });
  assert.match(setup.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await send(trainer, { action: 'login', password: 'temporary', nextPassword: 'weak' })).status, 422);
  const login = await send(trainer, { action: 'login', password: 'temporary', nextPassword: 'new-secret-password' });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await send(trainer, { action: 'load' }, { cookie: true })).status, 200);
  assert.equal((await send(trainer, { action: 'save', table: 'unknown', id, fields: {} }, { cookie: true })).status, 400);
  assert.equal((await send(trainer, { action: 'save', table: 'bookings', id, fields: { status: 'invalid' } }, { cookie: true })).status, 400);
  const save = await send(trainer, { action: 'save', table: 'bookings', id, fields: { status: 'closed', name: 'Ignored' } }, { cookie: true });
  assert.deepEqual(await save.json(), { row: { id, status: 'closed' } });
  const logout = await send(trainer, { action: 'logout' }, { cookie: true });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});

test('Trainer can relink a booking and gets 404 when it disappears', async t => {
  const previous = process.env;
  process.env = { ...previous, SUPABASE_URL: 'https://database.test', SUPABASE_PUBLISHABLE_KEY: 'public-key' };
  t.after(() => { process.env = previous; });
  const clientId = 'c5b79051-2c96-4fe5-9d5a-45b745d6e302';
  const row = { id, client_id: clientId };
  const client = { id: clientId, notes: 'Existing notes' };
  let linkError;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    assert.equal(options.headers.Authorization, 'Bearer token');
    assert.equal(options.headers.apikey, 'public-key');
    switch (path) {
      case '/rest/v1/rpc/trainer_access': return Response.json(true);
      case '/rest/v1/rpc/link_booking':
        assert.deepEqual(JSON.parse(options.body), { booking_id: id });
        return linkError ? Response.json({ code: linkError }, { status: 400 }) : Response.json(clientId);
      case '/rest/v1/booking_requests':
        return Response.json(options.method === 'PATCH' ? [] : [row]);
      case '/rest/v1/clients': return Response.json([client]);
      default: assert.fail('Unexpected backend request: ' + path);
    }
  });
  const link = () => send(trainer, { action: 'link', table: 'bookings', id }, { cookie: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await link();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { row, client });
  }
  linkError = 'P0002';
  const missing = await link();
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await missing.json(), {});
  linkError = 'XX000';
  assert.equal((await link()).status, 503);
  assert.equal((await send(trainer, { action: 'save', table: 'bookings', id, fields: { status: 'closed' } },
    { cookie: true })).status, 404);
});
