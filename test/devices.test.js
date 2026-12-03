// The discovered devices as the Gladys core checks them (section "pièges"
// of the integration guide): bounds and flags on every feature, known
// category / type / unit pairs, no polling.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';

import { buildZoneDevice, zoneSummary, zoneStates, zoneIdOf, FEATURES } from '../src/device.js';
import { LANGUAGES } from '../src/i18n.js';

const ZONE = {
  id: 'abcdef01',
  name: 'Jardin',
  latitude: 45.764,
  longitude: 4.8357,
  size: 500,
  house: null,
};

test('one device per zone, every feature complete, read only, never polled', async () => {
  const gladys = createFakeGladys();
  for (const language of LANGUAGES) {
    const device = buildZoneDevice(gladys, ZONE, language);
    assert.equal(device.external_id, 'ext:test-integration:zone:abcdef01');
    assert.equal(device.should_poll, false);
    assert.equal(device.poll_frequency, undefined);
    assert.ok(device.name.startsWith('Jardin ('), device.name);
    for (const feature of device.features) {
      for (const key of ['min', 'max'])
        assert.ok(Number.isFinite(feature[key]), `${feature.external_id}.${key}`);
      assert.equal(feature.read_only, true);
      assert.equal(feature.has_feedback, false);
      assert.ok(feature.name.length > 0);
    }
  }
  // The fake Gladys validates the discovery like the core does.
  await gladys.publishDiscoveredDevices([buildZoneDevice(gladys, ZONE, 'fr')]);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.deepEqual(
    gladys.fake.discoveredDevices[0].features.map((feature) => [
      feature.external_id.split(':').pop(),
      feature.category,
      feature.type,
    ]),
    [
      ['image', 'camera', 'image'],
      ['ndvi', 'unknown', 'unknown'],
      ['ndmi', 'unknown', 'unknown'],
      ['snow_cover', 'unknown', 'unknown'],
      ['cloud_cover', 'unknown', 'unknown'],
      ['days_since_clear', 'duration', 'integer'],
    ],
  );
  assert.equal(FEATURES.length, 6);
});

test('the zone of an external id', () => {
  const gladys = createFakeGladys();
  assert.equal(zoneIdOf(gladys, 'ext:test-integration:zone:abcdef01'), 'abcdef01');
  assert.equal(zoneIdOf(gladys, 'ext:other:zone:abcdef01'), null);
  assert.equal(zoneIdOf(gladys, 'ext:test-integration:zone:abc'), null);
  assert.equal(zoneIdOf(gladys, undefined), null);
});

test('states: indices of the last clear day, clouds of the last pass, unknown values left out', async () => {
  const gladys = createFakeGladys();
  const history = [
    { date: '2026-11-20', cloud: 2, snow: 0, ndvi: 0.61, ndmi: 0.22, coverage: 100 },
    { date: '2026-11-25', cloud: 10, snow: 100, ndvi: null, ndmi: null, coverage: 100 },
    { date: '2026-11-28', cloud: 85, snow: null, ndvi: null, ndmi: null, coverage: 100 },
  ];
  const summary = zoneSummary(history, 20, '2026-12-03');
  assert.equal(summary.clear.date, '2026-11-25');
  const states = Object.fromEntries(
    zoneStates(gladys, ZONE.id, summary).map((state) => [
      state.device_feature_external_id.split(':').pop(),
      state.state,
    ]),
  );
  assert.deepEqual(states, {
    ndvi: 0.61,
    ndmi: 0.22,
    snow_cover: 100,
    cloud_cover: 85,
    days_since_clear: 8,
  });
  await gladys.publishStates(zoneStates(gladys, ZONE.id, summary)); // accepted by the fake core
  assert.deepEqual(zoneStates(gladys, ZONE.id, zoneSummary([], 20, '2026-12-03')), []);
});
