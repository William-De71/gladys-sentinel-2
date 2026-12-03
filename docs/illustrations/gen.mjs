// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) wired to the fake Gladys of the
// SDK and the fake Copernicus of the tests, on a FICTITIOUS year of passes
// (a green summer and a dry August over a garden, a field, a snowy chalet).
// The picture of the view widget is sample.jpg, a synthetic drawing made by
// sample.py: no satellite data. Written as JSON for render.js:
//   node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { createFakeCopernicus } = await load('test/helpers/fake-copernicus.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['view', 'season', 'zones'];
const NOW = Date.parse('2026-09-14T15:00:00Z');
const SAMPLE = readFileSync(join(repo, 'docs/illustrations/sample.jpg'));
const silent = { info() {}, warn() {}, error() {}, debug() {} };

/**
 * @description A year of passes every 3 days, cloudy one in three times.
 * @param {object} shape - `{ base, swing, dry, snow }`.
 * @returns {object[]} Days for the fake Statistical API.
 */
function year({ base, swing, dry = 0, snow = 0 }) {
  const days = [];
  for (let i = 0; i < 122; i += 1) {
    const time = NOW - (365 - i * 3) * 86_400_000;
    const date = new Date(time).toISOString().slice(0, 10);
    const month = Number(date.slice(5, 7));
    const season = Math.sin(((i - 30) / 122) * 2 * Math.PI);
    const drought = month === 8 || (month === 9 && Number(date.slice(8)) < 10) ? dry : 0;
    const wave = 0.02 * Math.sin(i * 1.7);
    days.push({
      date,
      cloud: i % 3 === 1 ? 0.7 : 0.04 + (i % 5) / 100,
      snow: month <= 3 || month === 12 ? snow : 0,
      ndvi: Math.round((base + swing * season - drought + wave) * 1000) / 1000,
      ndmi: Math.round((base - 0.35 + swing * season - drought * 1.2 + wave) * 1000) / 1000,
    });
  }
  return days;
}

const ZONES = [
  {
    name: 'Jardin',
    point: '47.3220, 5.0415',
    size: '250',
    days: year({ base: 0.62, swing: 0.12, dry: 0.18 }),
  },
  {
    name: 'Champ du haut',
    point: '47.3300, 5.0600',
    size: '2000',
    days: year({ base: 0.5, swing: 0.25, dry: 0.1 }),
  },
  {
    name: 'Chalet',
    point: '45.9200, 6.8700',
    size: '500',
    days: year({ base: 0.42, swing: 0.2, snow: 0.85 }),
  },
];

/**
 * @description One language: the three widgets and the image.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents and images.
 */
async function contents(language) {
  const dir = mkdtempSync(join(tmpdir(), 'sentinel-2-illustration-'));
  let days = [];
  const copernicus = createFakeCopernicus({ now: () => NOW, days: () => days });
  const plain = copernicus.fetch;
  const fetch = async (url, init) => {
    const response = await plain(url, init);
    return url.endsWith('/process/v1') && JSON.parse(init.body).output.width === 800
      ? new Response(SAMPLE, { status: 200 })
      : response;
  };
  const config = { client_id: 'sh-test', client_secret: 'secret', language, max_cloud: '20' };
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    fetch,
    now: () => NOW,
    dir,
    timers: false,
    logger: silent,
    sleep: async () => {},
  });
  await gladys.connect();
  await app.whenReady();
  for (const zone of ZONES) {
    days = zone.days;
    await gladys.fake.action('add_zone', { name: zone.name, point: zone.point, size: zone.size });
    await app.checkZones();
  }
  const [garden] = gladys.fake.discoveredDevices;
  const settings = {
    view: { zone: garden.external_id, style: 'true_color' },
    season: { zone: garden.external_id, months: '12', index: 'both' },
    zones: {},
  };
  const result = {};
  const images = {};
  for (const key of WIDGET_KEYS) {
    const content = (await gladys.fake.widgetGet(key, { settings: settings[key], language })).data
      .content;
    result[key] = content;
    for (const component of content.components.filter((c) => c.type === 'image')) {
      const answer = await gladys.fake.widgetGetImage(component.key);
      images[component.key] = `data:image/jpeg;base64,${answer.data.image}`;
    }
  }
  app.stop();
  await gladys.fake.shutdown();
  rmSync(dir, { recursive: true, force: true });
  return { result, images };
}

const all = {};
let images = {};
for (const language of LANGUAGES) {
  const { result, images: found } = await contents(language);
  all[language] = result;
  images = { ...images, ...found };
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    now: NOW,
    contents: all,
    images,
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
