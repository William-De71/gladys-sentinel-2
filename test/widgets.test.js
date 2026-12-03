import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import {
  buildViewWidget,
  buildSeasonWidget,
  buildZonesWidget,
  imageKey,
  parseImageKey,
} from '../src/widgets.js';
import { zoneSummary } from '../src/device.js';
import { LANGUAGES } from '../src/i18n.js';

const TODAY = '2026-12-03';
const ZONE = {
  id: 'abcdef01',
  name: 'Jardin',
  latitude: 45.764,
  longitude: 4.8357,
  size: 500,
  house: null,
};
const FIELD = {
  id: 'abcdef02',
  name: 'Champ du haut',
  latitude: 46.1,
  longitude: 4.9,
  size: 2000,
  house: null,
};

/** A year of passages every 5 days, one in three cloudy, a green summer. */
function year() {
  const history = [];
  for (let i = 0; i < 73; i += 1) {
    const date = new Date(Date.parse('2025-12-05T00:00:00Z') + i * 5 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const season = Math.sin(((i - 18) / 73) * 2 * Math.PI);
    history.push({
      date,
      cloud: i % 3 === 0 ? 75 : 4,
      snow: i < 8 ? 45 : 0,
      ndvi: Math.round((0.45 + 0.25 * season) * 1000) / 1000,
      ndmi: Math.round((0.15 + 0.2 * season) * 1000) / 1000,
      coverage: 100,
    });
  }
  return history;
}

const clean = (content) =>
  assert.deepEqual(validateWidgetContent(content), [], JSON.stringify(content));

test('view: the image of the last clear day, its indices and the Copernicus credit', () => {
  const history = year();
  const summary = zoneSummary(history, 20, TODAY);
  for (const language of LANGUAGES) {
    const content = buildViewWidget({
      zones: [ZONE],
      configured: true,
      zone: ZONE,
      summary,
      style: 'ndvi',
      language,
    });
    clean(content);
    const image = content.components.find((component) => component.type === 'image');
    assert.equal(image.key, `s2-abcdef01-${summary.clear.date.replaceAll('-', '')}-nd`);
    assert.equal(content.components.filter((component) => component.type === 'value').length, 3);
    assert.equal(content.components.at(-1).text, 'Contains modified Copernicus Sentinel data 2026');
    assert.ok(content.ttl_seconds >= 10 && content.ttl_seconds <= 3600);
  }
});

test('view: snow adds a tile; the empty states explain what to do', () => {
  const summary = zoneSummary(
    [{ date: '2026-12-01', cloud: 0, snow: 80, ndvi: null, ndmi: null, coverage: 100 }],
    20,
    TODAY,
  );
  const content = buildViewWidget({
    zones: [ZONE],
    configured: true,
    zone: ZONE,
    summary,
    style: 'x',
    language: 'fr',
  });
  clean(content);
  assert.deepEqual(
    content.components.filter((c) => c.type === 'value').map((c) => [c.label, c.value]),
    [
      ['Image claire', '2 j'],
      ['Neige', 80],
    ],
  );
  assert.match(content.components.find((c) => c.type === 'image').key, /-tc$/);
  const texts = (c) => c.components.map((component) => component.text).join(' ');
  assert.match(
    texts(buildViewWidget({ zones: [ZONE], configured: false, zone: ZONE, language: 'en' })),
    /OAuth client/,
  );
  assert.match(
    texts(buildViewWidget({ zones: [], configured: true, zone: null, language: 'en' })),
    /Add a zone/,
  );
  assert.match(
    texts(buildViewWidget({ zones: [ZONE], configured: true, zone: null, language: 'en' })),
    /Choose a zone/,
  );
  const waiting = buildViewWidget({
    zones: [ZONE],
    configured: true,
    zone: ZONE,
    summary: zoneSummary([], 20, TODAY),
    language: 'de',
  });
  clean(waiting);
  assert.match(texts(waiting), /Noch kein klares Bild von Jardin/);
});

test('season: one or two curves of the clear days of the period', () => {
  const history = year();
  const summary = zoneSummary(history, 20, TODAY);
  for (const language of LANGUAGES) {
    const content = buildSeasonWidget({
      zones: [ZONE],
      configured: true,
      zone: ZONE,
      summary,
      history,
      maxCloud: 20,
      months: '6',
      index: 'both',
      language,
      today: TODAY,
    });
    clean(content);
    const chart = content.components.find((component) => component.type === 'chart');
    assert.deepEqual(
      chart.series.map((series) => series.name),
      ['NDVI', 'NDMI'],
    );
    const points = chart.series[0].points;
    assert.ok(
      points.every((point) => point.t >= '2026-06-03'),
      'six months',
    );
    assert.equal(
      points.length,
      history.filter((entry) => entry.cloud <= 20 && entry.date >= '2026-06-03').length,
    );
  }
  const one = buildSeasonWidget({
    zones: [ZONE],
    configured: true,
    zone: ZONE,
    summary,
    history,
    maxCloud: 20,
    months: '12',
    index: 'ndmi',
    language: 'en',
    today: TODAY,
  });
  assert.deepEqual(
    one.components.find((c) => c.type === 'chart').series.map((s) => s.name),
    ['NDMI'],
  );
  const none = buildSeasonWidget({
    zones: [ZONE],
    configured: true,
    zone: ZONE,
    summary,
    history: [],
    maxCloud: 20,
    language: 'en',
    today: TODAY,
  });
  clean(none);
  assert.match(none.components[0].text, /No clear image of Jardin over this period/);
});

test('zones: one row per zone, coloured by its vegetation', () => {
  const history = year();
  const summaries = {
    [ZONE.id]: zoneSummary(history, 20, TODAY),
    [FIELD.id]: zoneSummary([], 20, TODAY),
  };
  for (const language of LANGUAGES) {
    const content = buildZonesWidget({
      zones: [ZONE, FIELD],
      configured: true,
      summaries,
      language,
      today: TODAY,
    });
    clean(content);
    const [status] = content.components;
    assert.equal(status.items.length, 2);
    assert.equal(status.items[0].label, 'Jardin');
    assert.ok(status.items.every((item) => item.value.length <= 40));
  }
  const fr = buildZonesWidget({
    zones: [ZONE, FIELD],
    configured: true,
    summaries,
    language: 'fr',
    today: TODAY,
  });
  assert.equal(fr.components[0].items[1].value, 'En attente');
  clean(
    buildZonesWidget({ zones: [], configured: true, summaries: {}, language: 'es', today: TODAY }),
  );
});

test('image keys round-trip and match the format of the core', () => {
  const key = imageKey('abcdef01', '2026-11-30', 'false_color');
  assert.equal(key, 's2-abcdef01-20261130-fc');
  assert.match(key, /^[a-z0-9][a-z0-9-]{0,63}$/);
  assert.deepEqual(parseImageKey(key), {
    zoneId: 'abcdef01',
    date: '2026-11-30',
    style: 'false_color',
  });
  assert.equal(parseImageKey('s2-abcdef01-20261130-xx'), null);
  assert.equal(parseImageKey('../etc/passwd'), null);
});
