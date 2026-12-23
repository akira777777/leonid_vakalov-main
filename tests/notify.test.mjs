import { test } from 'node:test';
import assert from 'node:assert/strict';
import notify from '../api/notify.mjs';

const token = 'c5b79051-2c96-4fe5-9d5a-45b745d6e301';
const api = 'https://site.test/api/notify';
const authorized = () => new Request(api, { headers: { authorization: 'Bearer test-secret' } });

test('Notification worker requires its own secret, batches delivery and retries errors without exposing data', async t => {
  const previous = process.env;
  process.env = { ...previous, CRON_SECRET: 'test-secret', SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEY: 'test-key', TELEGRAM_BOT_TOKEN: 'test-bot', TELEGRAM_CHAT_ID: 'test-chat' };
  t.after(() => { process.env = previous; });
  let count = 0, mode = 'ok', completion = true;
  const completed = [];
  const backend = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body);
    if (url === 'https://db.test/rest/v1/rpc/claim_booking_notifications') {
      assert.equal(options.headers.apikey, 'test-key');
      return Response.json({ count, token });
    }
    if (url === 'https://api.telegram.org/bottest-bot/sendMessage') {
      assert.equal(body.chat_id, 'test-chat');
      assert.match(body.text, /Новые заявки на сайте: 3/);
      assert.match(body.text, /\/admin\//);
      assert.deepEqual(Object.keys(body).sort(), ['chat_id', 'link_preview_options', 'text']);
      if (mode === 'timeout') throw new Error('test-bot timed out');
      if (mode === 'limited') return Response.json({ ok: false, parameters: { retry_after: 90 } }, { status: 429 });
      return Response.json({ ok: true });
    }
    if (url === 'https://db.test/rest/v1/rpc/finish_booking_notifications') {
      completed.push(body);
      return Response.json(completion);
    }
    throw new Error('Unexpected request');
  });
  assert.equal((await notify.fetch(new Request(api))).status, 401);
  assert.equal((await notify.fetch(new Request(api, { headers: { authorization: 'Bearer wrong' } }))).status, 401);
  assert.equal((await notify.fetch(new Request(api, { method: 'POST' }))).status, 405);
  assert.equal(backend.mock.callCount(), 0);
  assert.deepEqual(await (await notify.fetch(authorized())).json(), { ok: true, sent: 0 });
  assert.equal(backend.mock.callCount(), 1);
  count = 3;
  assert.deepEqual(await (await notify.fetch(authorized())).json(), { ok: true, sent: 3 });
  assert.deepEqual(completed.at(-1), { token, delivered: true, retry_seconds: 0 });
  mode = 'limited';
  assert.equal((await notify.fetch(authorized())).status, 503);
  assert.deepEqual(completed.at(-1), { token, delivered: false, retry_seconds: 90 });
  mode = 'timeout';
  const failed = await notify.fetch(authorized());
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { ok: false });
  assert.deepEqual(completed.at(-1), { token, delivered: false, retry_seconds: 0 });
  mode = 'ok';
  completion = false;
  assert.equal((await notify.fetch(authorized())).status, 503);
  delete process.env.TELEGRAM_BOT_TOKEN;
  const before = backend.mock.callCount();
  assert.equal((await notify.fetch(authorized())).status, 503);
  assert.equal(backend.mock.callCount(), before);
});
