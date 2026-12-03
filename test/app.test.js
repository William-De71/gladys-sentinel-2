// The whole integration against the fake Gladys of the SDK and the fake
// Copernicus: configuration buttons, readings, events, images, widgets.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent, validateWidgetImage } from '@gladysassistant/integration-sdk';

import { createApp, ACTIONS, SCENE_ACTIONS, CHECK_EVERY_MS } from '../src/app.js';
import { createFakeCopernicus, SQUARE } from './helpers/fake-copernicus.js';
import { TOKEN_URL, API_URL } from '../src/copernicus.js';

const HOUSES = [
  { id: 'h1', name: 'Maison', selector: 'maison', latitude: 45.764, longitude: 4.8357 },
];
const CONFIG = { client_id: 'sh-test', client_secret: 'secret', language: 'fr' };

/** A clear summer, then what the test puts in `fake.days`. */
const PAST = [
  { date: '2026-06-01', cloud: 0.02, ndvi: 0.7, ndmi: 0.35 },
  { date: '2026-06-06', cloud: 0.9, ndvi: 0.2, ndmi: 0 },
  { date: '2026-06-11', cloud: 0.05, ndvi: 0.68, ndmi: 0.3 },
];

async function setup(t, { config = CONFIG, days = PAST } = {}) {
  let time = Date.parse('2026-06-12T12:00:00Z');
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-2-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const copernicus = createFakeCopernicus({ now: () => time, days: () => days });
  const gladys = createFakeGladys({ config: { ...config }, houses: HOUSES });
  const app = createApp(gladys, {
    fetch: (url, init) => copernicus.fetch(url, init),
    now: () => time,
    dir,
    timezone: 'Europe/Paris',
    sleep: async () => {},
    timers: false,
  });
  t.after(() => app.stop());
  await gladys.connect();
  await app.whenReady();
  return {
    gladys,
    app,
    copernicus,
    dir,
    advance: (ms) => (time += ms),
    setDays: (next) => (copernicus.days = () => next),
  };
}

const ok = (ack) => {
  assert.equal(ack.success, true, JSON.stringify(ack));
  // A configuration button's answer comes back as `data.message`.
  return ack.data?.message ?? ack.data;
};

/** Add a zone, read it, create its device like the user does. */
async function addGarden(context) {
  const { gladys, app } = context;
  const message = ok(
    await gladys.fake.action(ACTIONS.ADD, { name: 'Jardin', house: 'maison', size: '250' }),
  );
  assert.match(message.fr, /Zone n° 1 « Jardin » ajoutée : 250 m autour de 45\.76400, 4\.83570/);
  await app.checkZones(); // the reading the button started is queued: wait for it
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(device);
  return device;
}

test('without an OAuth client: the status says what to fill, nothing is asked', async (t) => {
  const { gladys, copernicus } = await setup(t, { config: { language: 'en' } });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /client ID and the client secret/);
  const ack = await gladys.fake.action(ACTIONS.TEST);
  assert.equal(ack.success, false);
  assert.match(ack.error, /client ID/);
  assert.equal(copernicus.calls.length, 0);
});

test('a zone: added on the house, read on its year, its device created with states and camera image', async (t) => {
  const context = await setup(t);
  const { gladys, copernicus } = context;
  const device = await addGarden(context);
  assert.equal(device.name, 'Jardin (satellite)');
  assert.equal(device.features[1].name, 'Végétation (NDVI)');

  // One Statistical request over the past 370 days, one camera image.
  assert.equal(copernicus.statistics.length, 1);
  assert.equal(copernicus.statistics[0].aggregation.timeRange.from, '2025-06-07T00:00:00Z');
  assert.equal(copernicus.images.length, 1);
  assert.deepEqual(
    copernicus.images[0].input.data[0].dataFilter.timeRange.from,
    '2026-06-11T00:00:00Z',
  );

  const id = device.external_id;
  assert.equal(gladys.fake.lastState(`${id}:ndvi`), 0.68);
  assert.equal(gladys.fake.lastState(`${id}:ndmi`), 0.3);
  assert.equal(gladys.fake.lastState(`${id}:cloud_cover`), 5);
  assert.equal(gladys.fake.lastState(`${id}:days_since_clear`), 1);
  assert.equal(gladys.fake.cameraImages.length, 1);
  assert.equal(gladys.fake.cameraImages[0].image, `image/jpg;base64,${SQUARE.toString('base64')}`);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  // The first reading is a reference: no scene event.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('the next passes: the overlap, a new clear image, the transitions, once', async (t) => {
  const context = await setup(t);
  const { gladys, copernicus, app, advance, setDays } = context;
  const device = await addGarden(context);
  setDays([
    { date: '2026-06-11', cloud: 0.05, ndvi: 0.68, ndmi: 0.3 },
    { date: '2026-06-16', cloud: 0.03, ndvi: 0.52, ndmi: 0.12 },
  ]);
  advance(CHECK_EVERY_MS - 60_000);
  assert.equal((await app.checkZones()).read, 0, 'not due yet');
  advance(60_000);
  assert.equal((await app.checkZones()).read, 1);
  assert.equal(
    copernicus.statistics.at(-1).aggregation.timeRange.from,
    '2026-06-08T00:00:00Z',
    'three days of overlap',
  );
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key ?? event.type),
    ['new_image', 'vegetation_change', 'moisture_level_changed'],
  );
  const [image, vegetation] = gladys.fake.sceneEvents;
  assert.equal(image.data.device, device.external_id);
  assert.equal(image.data.date, '2026-06-16');
  assert.equal(vegetation.data.direction, 'decline');
  assert.equal(vegetation.data.change, -0.16);
  assert.equal(gladys.fake.cameraImages.length, 2);
  assert.equal(gladys.fake.lastState(`${device.external_id}:ndvi`), 0.52);
  assert.ok(gladys.fake.widgetRefreshes.length > 0);

  // Read again: nothing new, nothing fired.
  advance(CHECK_EVERY_MS);
  await app.checkZones();
  assert.equal(gladys.fake.sceneEvents.length, 3);
});

test('a restart keeps the history: no year read again, no event twice', async (t) => {
  const context = await setup(t);
  const { gladys, app, copernicus, dir } = context;
  await addGarden(context);
  const before = copernicus.statistics.length;
  app.stop();
  const restarted = createFakeGladys({
    config: { ...gladys.fake.config },
    houses: HOUSES,
    devices: gladys.fake.devices,
  });
  const again = createApp(restarted, {
    fetch: copernicus.fetch,
    now: () => Date.parse('2026-06-12T13:00:00Z'),
    dir,
    sleep: async () => {},
    timers: false,
  });
  t.after(() => again.stop());
  await restarted.connect();
  await again.whenReady();
  assert.equal(again.registry.list().length, 1, 'the zones come back from the Gladys config');
  assert.equal((await again.checkZones()).read, 0, 'read an hour ago: not due');
  await again.checkZones({ force: true });
  assert.equal(copernicus.statistics.length, before + 1);
  assert.equal(
    copernicus.statistics.at(-1).aggregation.timeRange.from,
    '2026-06-08T00:00:00Z',
    'not the year again',
  );
  assert.deepEqual(restarted.fake.sceneEvents, []);
});

test('failures: refused client, quota, rate limit set the status and pause', async (t) => {
  const context = await setup(t);
  const { gladys, app, copernicus, advance } = context;
  await addGarden(context);

  advance(CHECK_EVERY_MS);
  copernicus.failNext(`${API_URL}/statistics/v1`, 429, {}, { 'retry-after': '120' });
  const rate = await app.checkZones();
  assert.equal(rate.error.kind, 'rate');
  assert.match(gladys.fake.connectionStatus.message.fr, /Trop de requêtes/);
  assert.equal((await app.checkZones()).read, 0, 'waits for Retry-After');
  advance(121_000);
  assert.equal((await app.checkZones()).read, 1);
  assert.equal(gladys.fake.connectionStatus.connected, true);

  advance(CHECK_EVERY_MS);
  copernicus.failNext(`${API_URL}/statistics/v1`, 403, {
    error: { message: 'Out of processing units' },
  });
  assert.equal((await app.checkZones()).error.kind, 'quota');
  assert.match(gladys.fake.connectionStatus.message.en, /monthly quota/);

  await gladys.fake.configUpdated({ ...gladys.fake.config, client_secret: 'wrong' });
  await app.checkZones({ force: true });
  assert.match(gladys.fake.connectionStatus.message.de, /OAuth-Client abgelehnt/);
  const test = await gladys.fake.action(ACTIONS.TEST);
  assert.equal(test.success, false);
  assert.match(test.error, /Client OAuth refusé/);
  assert.ok(copernicus.calls.some((call) => call.url === TOKEN_URL));
});

test('buttons: list, edit (a move starts again), remove', async (t) => {
  const context = await setup(t);
  const { gladys, app, copernicus } = context;
  await addGarden(context);
  const list = ok(await gladys.fake.action(ACTIONS.LIST));
  assert.match(
    list.fr,
    /N° 1 Jardin : 250 m autour de 45\.76400, 4\.83570 \(suit la maison\)\. Dernière image claire : 11 juin 2026, NDVI 0,68, NDMI 0,30\./,
  );
  assert.match(list.en, /requests to Copernicus this month/);

  const renamed = ok(
    await gladys.fake.action(ACTIONS.EDIT, { zone: '1', name: 'Pelouse', size: 'keep' }),
  );
  assert.doesNotMatch(renamed.en, /moved/);
  assert.equal(gladys.fake.discoveredDevices[0].name, 'Pelouse (satellite)');
  const reads = copernicus.statistics.length;
  const moved = ok(await gladys.fake.action(ACTIONS.EDIT, { zone: 'pelouse', point: '45.8, 4.9' }));
  assert.match(moved.en, /It moved: its history starts again/);
  await app.checkZones();
  assert.equal(copernicus.statistics.length, reads + 1);
  assert.equal(
    copernicus.statistics.at(-1).aggregation.timeRange.from,
    '2025-06-07T00:00:00Z',
    'the year again',
  );

  const error = await gladys.fake.action(ACTIONS.REMOVE, { zone: '7' });
  assert.equal(error.success, false);
  assert.equal(error.error, 'Aucune zone « 7 » : voir « Lister les zones ».');
  ok(await gladys.fake.action(ACTIONS.REMOVE, { zone: '1' }));
  assert.deepEqual(gladys.fake.discoveredDevices, []);
  assert.deepEqual(readdirSync(join(context.dir, 'images')), []);
  assert.match(ok(await gladys.fake.action(ACTIONS.LIST)).fr, /Aucune zone/);
});

test('scene action: the last values, or after a fresh reading', async (t) => {
  const context = await setup(t);
  const { gladys, copernicus } = context;
  const device = await addGarden(context);
  const { outputs: values } = ok(
    await gladys.fake.sceneAction(SCENE_ACTIONS.READ, { device: device.external_id }),
  );
  assert.deepEqual(values, {
    date: '2026-06-11',
    ndvi: 0.68,
    ndmi: 0.3,
    snow_cover: 0,
    cloud_cover: 5,
    days_since_clear: 1,
    moisture_level: 'normal',
    vegetation: 'dense',
  });
  const reads = copernicus.statistics.length;
  ok(
    await gladys.fake.sceneAction(SCENE_ACTIONS.READ, {
      device: device.external_id,
      refresh: true,
    }),
  );
  assert.equal(copernicus.statistics.length, reads + 1);
  const unknown = await gladys.fake.sceneAction(SCENE_ACTIONS.READ, {
    device: 'ext:test-integration:zone:ffffffff',
  });
  assert.equal(unknown.success, false);
});

test('widgets and their image, the camera on demand', async (t) => {
  const context = await setup(t);
  const { gladys, copernicus } = context;
  const device = await addGarden(context);
  for (const key of ['view', 'season', 'zones']) {
    const { content } = ok(
      await gladys.fake.widgetGet(key, { settings: { zone: device.external_id }, language: 'es' }),
    );
    assert.deepEqual(validateWidgetContent(content), [], key);
  }
  const { content: view } = ok(
    await gladys.fake.widgetGet('view', { settings: { style: 'false_color' }, language: 'en' }),
  );
  const { key } = view.components.find((component) => component.type === 'image');
  assert.equal(key, 's2-' + device.external_id.split(':').pop() + '-20260611-fc');
  const images = copernicus.images.length;
  const { image } = ok(await gladys.fake.widgetGetImage(key));
  assert.deepEqual(validateWidgetImage(image), []);
  assert.equal(copernicus.images.length, images + 1, 'a 16:9 image, downloaded once');
  ok(await gladys.fake.widgetGetImage(key));
  assert.equal(copernicus.images.length, images + 1, 'then served from /data');
  assert.equal(copernicus.images.at(-1).output.width, 800);
  assert.equal((await gladys.fake.widgetGetImage('s2-ffffffff-20260611-fc')).success, false);

  const camera = await gladys.fake.getImage(device);
  assert.equal(camera.success, true);
  assert.match(camera.data.image, /^image\/jpg;base64,/);
});

test('a too big camera image is asked again with a lower quality', async (t) => {
  const context = await setup(t);
  const { copernicus } = context;
  const big = Buffer.concat([SQUARE.subarray(0, 2), Buffer.alloc(160 * 1024), SQUARE.subarray(2)]);
  const plain = copernicus.fetch;
  copernicus.fetch = async (url, init) => {
    if (
      url.endsWith('/process/v1') &&
      JSON.parse(init.body).output.responses[0].format.quality === 85
    ) {
      await plain(url, init); // recorded
      return new Response(big, { status: 200 });
    }
    return plain(url, init);
  };
  await addGarden(context);
  assert.deepEqual(
    copernicus.images.map((request) => request.output.responses[0].format.quality),
    [85, 70],
  );
  assert.equal(context.gladys.fake.cameraImages.length, 1);
});
