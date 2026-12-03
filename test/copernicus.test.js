import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createCopernicusClient,
  CopernicusError,
  TOKEN_URL,
  API_URL,
  tokenExpiry,
  errorMessage,
} from '../src/copernicus.js';
import { createFakeCopernicus, jwt } from './helpers/fake-copernicus.js';

const STATS = `${API_URL}/statistics/v1`;

function setup({
  clientId = 'sh-test',
  clientSecret = 'secret',
  start = Date.parse('2026-12-03T10:00:00Z'),
} = {}) {
  let time = start;
  const now = () => time;
  const fake = createFakeCopernicus({
    now,
    days: () => [{ date: '2026-12-01', cloud: 0, ndvi: 0.5 }],
  });
  const credentials = { clientId, clientSecret };
  const client = createCopernicusClient({ credentials: () => credentials, fetch: fake.fetch, now });
  return { fake, client, credentials, advance: (ms) => (time += ms) };
}

test('one token for many requests, a new one a minute before it expires', async () => {
  const { fake, client, advance } = setup();
  await client.statistics({});
  await client.statistics({});
  assert.equal(fake.tokens, 1);
  const token = fake.calls.find((call) => call.url === TOKEN_URL);
  assert.equal(token.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(new URLSearchParams(token.body).get('grant_type'), 'client_credentials');
  assert.match(fake.calls.at(-1).headers.authorization, /^Bearer /);
  advance(9 * 60_000 + 1);
  await client.statistics({});
  assert.equal(fake.tokens, 2);
  assert.equal(client.usage().requests, 3, 'the token requests do not count');
});

test('new credentials ask a new token', async () => {
  const { fake, client, credentials } = setup();
  await client.statistics({});
  credentials.clientSecret = 'wrong';
  await assert.rejects(
    client.statistics({}),
    (err) => err instanceof CopernicusError && err.kind === 'credentials',
  );
  credentials.clientSecret = 'secret';
  await client.statistics({});
  assert.equal(fake.tokens, 1, 'back to the first client: its token is still valid');
  credentials.clientId = 'sh-test';
  client.reset();
  await client.statistics({});
  assert.equal(fake.tokens, 2, 'reset() forgets the token');
});

test('missing credentials never reach the network', async () => {
  const { fake, client } = setup({ clientId: '' });
  await assert.rejects(client.checkCredentials(), { kind: 'credentials' });
  assert.equal(fake.calls.length, 0);
});

test('a 401 of the API asks one new token and retries once', async () => {
  const { fake, client } = setup();
  await client.statistics({});
  fake.failNext(STATS, 401, {
    error: { status: 401, reason: 'Unauthorized', message: 'Token expired' },
  });
  const answer = await client.statistics({});
  assert.equal(answer.status, 'OK');
  assert.equal(fake.tokens, 2);
  fake.failNext(STATS, 401, {});
  fake.failNext(STATS, 401, {});
  await assert.rejects(client.statistics({}), { kind: 'credentials', status: 401 });
});

test('quota, rate limit, bad request, server and network failures have their kind', async () => {
  const { fake, client } = setup();
  fake.failNext(STATS, 403, {
    error: { status: 403, reason: 'Forbidden', message: 'Out of processing units' },
  });
  await assert.rejects(client.statistics({}), (err) => {
    assert.equal(err.kind, 'quota');
    assert.match(err.message, /HTTP 403\): Out of processing units/);
    return true;
  });
  fake.failNext(STATS, 429, { error: { status: 429 } }, { 'retry-after': '42' });
  await assert.rejects(client.statistics({}), { kind: 'rate', retryAfter: 42_000 });
  fake.failNext(STATS, 400, {
    error: { status: 400, message: 'Invalid evalscript', code: 'RENDERER_EXCEPTION' },
  });
  await assert.rejects(client.statistics({}), /Invalid evalscript RENDERER_EXCEPTION/);
  fake.failNext(STATS, 503, {});
  await assert.rejects(client.statistics({}), { kind: 'server' });
  const offline = createCopernicusClient({
    credentials: () => ({ clientId: 'a', clientSecret: 'b' }),
    fetch: async () => {
      throw new TypeError('fetch failed');
    },
  });
  await assert.rejects(offline.checkCredentials(), { kind: 'network' });
});

test('process gives the JPEG bytes, refuses anything else', async () => {
  const { fake, client } = setup();
  const bytes = await client.process({ output: { width: 512, height: 512 } });
  assert.equal(bytes.readUInt16BE(0), 0xffd8);
  assert.equal(fake.calls.at(-1).headers.accept, 'image/jpeg');
  const broken = createCopernicusClient({
    credentials: () => ({ clientId: 'sh-test', clientSecret: 'secret' }),
    fetch: async (url, init) =>
      url === TOKEN_URL ? fake.fetch(url, init) : new Response('{"oops":1}', { status: 200 }),
  });
  await assert.rejects(broken.process({}), { kind: 'server' });
});

test('the token expiry comes from the exp claim, else expires_in', () => {
  assert.equal(tokenExpiry({ access_token: jwt(2_000_000_000) }, 0), 2_000_000_000_000);
  assert.equal(tokenExpiry({ access_token: 'opaque', expires_in: 600 }, 1000), 601_000);
  assert.equal(tokenExpiry({ access_token: 'opaque' }, 0), 300_000);
});

test('error messages are short and read both error formats', () => {
  assert.equal(
    errorMessage('{"error":"invalid_client","error_description":"Bad secret"}'),
    'invalid_client: Bad secret',
  );
  assert.equal(errorMessage('{"error":{"message":"Nope","code":"X"}}'), 'Nope X');
  assert.equal(errorMessage('<html>\n gateway  </html>'), '<html> gateway </html>');
  assert.equal(errorMessage('x'.repeat(500)).length, 300);
});

test('the counter of the month starts again in a new month and resumes from /data', () => {
  let time = Date.parse('2026-12-31T23:59:00Z');
  const fake = createFakeCopernicus({ now: () => time });
  const client = createCopernicusClient({
    credentials: () => ({ clientId: 'sh-test', clientSecret: 'secret' }),
    fetch: fake.fetch,
    now: () => time,
  });
  client.restoreUsage({ month: '2026-12', requests: 120 });
  client.restoreUsage({ month: '2026-11', requests: 999 });
  assert.deepEqual(client.usage(), { month: '2026-12', requests: 120 });
  return client.statistics({}).then(async () => {
    assert.equal(client.usage().requests, 121);
    time = Date.parse('2027-01-01T00:01:00Z');
    await client.statistics({});
    assert.deepEqual(client.usage(), { month: '2027-01', requests: 1 });
  });
});
