// The manifest against the code: the keys it declares are the ones the code
// handles, the store limits hold, the transport and permissions are right.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS } from '../src/events.js';
import { SCENE_ACTIONS, ACTIONS } from '../src/app.js';
import { WIDGETS, PERIODS, INDEXES } from '../src/widgets.js';
import { MAX_CLOUD, NDVI_CHANGE, AUTO_LANGUAGE, INTERNAL_KEYS } from '../src/config.js';
import { STYLE_KEYS, DEFAULT_STYLE } from '../src/evalscripts.js';
import { ZONE_SIZES, DEFAULT_ZONE_SIZE } from '../src/geo.js';
import { MOISTURE_KEYS } from '../src/sentinel.js';
import { zoneOutputs } from '../src/events.js';
import { zoneSummary } from '../src/device.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Sentinel-2');
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-sentinel-2:${pkg.version}`);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/William-De71/gladys-sentinel-2/main/cover.jpg',
  );
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-sentinel-2');
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('declares the cloud transport only: the Copernicus Data Space', () => {
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.doesNotMatch(source('../src/app.js'), /publishTransports|GLADYS_PREFER_LOCAL/);
  const api = source('../src/copernicus.js');
  assert.match(
    api,
    /https:\/\/identity\.dataspace\.copernicus\.eu\/auth\/realms\/CDSE\/protocol\/openid-connect\/token/,
  );
  assert.match(api, /https:\/\/sh\.dataspace\.copernicus\.eu/);
});

test('requires the Gladys of widgets and scenes; asks for the location of the houses only', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['environment', 'leisure']);
  assert.equal(manifest.location, true);
  assert.match(source('../src/app.js'), /getHouses\(\)/);
  for (const key of ['network_wake', 'containers', 'network_discovery', 'webhooks', 'countries']) {
    assert.equal(manifest[key], undefined, key);
  }
  // A widget button form would need 5.2.0: none.
  assert.doesNotMatch(source('../src/widgets.js'), /type: 'button'/);
});

test('declares exactly the scene triggers, actions, buttons and widgets the code handles', () => {
  assert.deepEqual(
    manifest.scene_triggers.map((trigger) => trigger.key).sort(),
    Object.values(TRIGGERS).sort(),
  );
  assert.deepEqual(
    manifest.scene_actions.map((action) => action.key).sort(),
    Object.values(SCENE_ACTIONS).sort(),
  );
  assert.deepEqual(
    manifest.widgets.map((widget) => widget.key).sort(),
    Object.values(WIDGETS).sort(),
  );
  const app = source('../src/app.js');
  for (const key of Object.keys(WIDGETS)) {
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  }
  for (const key of Object.keys(SCENE_ACTIONS)) {
    assert.match(app, new RegExp(`onSceneAction\\(SCENE_ACTIONS\\.${key}`), key);
  }
  assert.deepEqual(
    manifest.actions.map((action) => action.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS)) {
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  }
});

test('the configuration of the code: an OAuth client, the thresholds, the colours', () => {
  const config = byKey(manifest.config_schema);
  assert.equal(config.get('client_id').type, 'string');
  assert.equal(config.get('client_secret').type, 'secret');
  assert.deepEqual(values(config.get('max_cloud')), MAX_CLOUD.options.map(String));
  assert.equal(config.get('max_cloud').default, String(MAX_CLOUD.default));
  assert.deepEqual(values(config.get('ndvi_change')), NDVI_CHANGE.options.map(String));
  assert.equal(config.get('ndvi_change').default, String(NDVI_CHANGE.default));
  assert.deepEqual(values(config.get('image_style')), STYLE_KEYS);
  assert.equal(config.get('image_style').default, DEFAULT_STYLE);
  for (const key of Object.values(INTERNAL_KEYS)) {
    assert.equal(config.get(key), undefined, `${key}: internal key, never shown`);
  }
  for (const field of manifest.config_schema) {
    assert.ok(!['text', 'password', 'number'].includes(field.type), `${field.key}: ${field.type}`);
    assert.equal(field.display_if, undefined, field.key);
  }
});

test('the zone forms: the sizes of the code, a house or a point', () => {
  const actions = byKey(manifest.actions);
  const add = byKey(actions.get(ACTIONS.ADD).fields);
  assert.deepEqual(values(add.get('size')), ZONE_SIZES.map(String));
  assert.equal(add.get('size').default, String(DEFAULT_ZONE_SIZE));
  assert.equal(add.get('house').source, 'houses');
  assert.equal(add.get('point').type, 'string', 'decimal number fields are unreliable');
  const edit = byKey(actions.get(ACTIONS.EDIT).fields);
  assert.deepEqual(values(edit.get('size')), ['keep', ...ZONE_SIZES.map(String)]);
  for (const key of [ACTIONS.EDIT, ACTIONS.REMOVE]) {
    assert.equal(byKey(actions.get(key).fields).get('zone').required, true, key);
  }
});

test('the trigger filters are the values the events carry', () => {
  const triggers = byKey(manifest.scene_triggers);
  for (const trigger of manifest.scene_triggers) {
    assert.equal(byKey(trigger.fields).get('device').source, 'devices', trigger.key);
  }
  assert.deepEqual(values(byKey(triggers.get(TRIGGERS.VEGETATION).fields).get('direction')), [
    'decline',
    'growth',
  ]);
  assert.deepEqual(
    values(byKey(triggers.get(TRIGGERS.MOISTURE).fields).get('level')),
    MOISTURE_KEYS,
  );
  assert.deepEqual(values(byKey(triggers.get(TRIGGERS.SNOW).fields).get('state')), [
    'appeared',
    'melted',
  ]);
  const outputs = manifest.scene_actions[0].outputs.map((output) => output.key).sort();
  assert.deepEqual(outputs, Object.keys(zoneOutputs(zoneSummary([], 20, '2026-12-03'))).sort());
  const season = byKey(byKey(manifest.widgets).get(WIDGETS.SEASON).settings);
  assert.deepEqual(values(season.get('months')), PERIODS.map(String));
  assert.deepEqual(values(season.get('index')), INDEXES);
});

test('limits of the store: counts, timeouts, sizes, no secret in widget settings', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  assert.ok(manifest.scene_triggers.length <= 20);
  assert.ok(manifest.scene_actions.length <= 20);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
    assert.ok(trigger.key.length <= 40);
  }
  for (const action of [...manifest.scene_actions, ...manifest.actions]) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
    assert.ok(
      (action.fields ?? []).length <= 10 && (action.outputs ?? []).length <= 20,
      action.key,
    );
  }
  for (const widget of manifest.widgets) {
    assert.ok((widget.settings ?? []).length <= 10);
    for (const setting of widget.settings ?? []) {
      assert.ok(!['secret', 'oauth2', 'account_link'].includes(setting.type));
    }
  }
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});

test('offers the languages of the code, automatic by default', () => {
  const field = byKey(manifest.config_schema).get('language');
  assert.deepEqual(values(field), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.equal(field.default, AUTO_LANGUAGE);
});

test('catalog keywords of Gladys 5.3.0, worldwide', () => {
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10, 'one to ten keywords');
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length, 'unique once trimmed and lowercased');
  // Sentinel-2 sees every land between 56° S and 84° N: no countries.
  assert.equal(manifest.countries, undefined);
});
