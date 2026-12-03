import { test } from 'node:test';
import assert from 'node:assert/strict';

import { evaluateZone, newImageData, zoneOutputs, TRIGGERS } from '../src/events.js';
import { zoneSummary } from '../src/device.js';

const ZONE = { id: 'abcdef01', name: 'Jardin' };
const DEVICE = 'ext:test-integration:zone:abcdef01';
const context = { zone: ZONE, device: DEVICE, maxCloud: 20, ndviChange: 0.1 };
const day = (date, values = {}) => ({
  date,
  cloud: 0,
  snow: 0,
  ndvi: 0.6,
  ndmi: 0.3,
  coverage: 100,
  ...values,
});

function record(history, seen = { date: null, moisture: null, snow: null }) {
  return { history, seen, checkedAt: 0, imageDate: null };
}

test('the first reading is the reference: nothing fires', () => {
  const zone = record([
    day('2026-06-01', { ndmi: 0.5 }),
    day('2026-06-04', { cloud: 90, ndmi: -0.5 }),
  ]);
  const result = evaluateZone(zone, context);
  assert.deepEqual(result, { events: [], newestClear: null });
  assert.deepEqual(zone.seen, { date: '2026-06-04', moisture: 'wet', snow: false });
});

test('a new clear day: vegetation, moisture and snow transitions, once', () => {
  const zone = record(
    [day('2026-06-01'), day('2026-06-04', { ndvi: 0.45, ndmi: 0.15, snow: 40 })],
    {
      date: '2026-06-01',
      moisture: 'normal',
      snow: false,
    },
  );
  const { events, newestClear } = evaluateZone(zone, context);
  assert.equal(newestClear.date, '2026-06-04');
  assert.deepEqual(events, [
    {
      key: TRIGGERS.VEGETATION,
      data: {
        device: DEVICE,
        zone: 'Jardin',
        direction: 'decline',
        date: '2026-06-04',
        ndvi: 0.45,
        previous_ndvi: 0.6,
        change: -0.15,
        days_between: 3,
      },
    },
    {
      key: TRIGGERS.MOISTURE,
      data: {
        device: DEVICE,
        zone: 'Jardin',
        level: 'dry',
        previous_level: 'normal',
        date: '2026-06-04',
        ndmi: 0.15,
      },
    },
    {
      key: TRIGGERS.SNOW,
      data: {
        device: DEVICE,
        zone: 'Jardin',
        state: 'appeared',
        date: '2026-06-04',
        snow_cover: 40,
      },
    },
  ]);
  assert.deepEqual(zone.seen, { date: '2026-06-04', moisture: 'dry', snow: true });
  // Read again (a restart, the overlap of the next request): nothing new.
  assert.deepEqual(evaluateZone(zone, context), { events: [], newestClear: null });
});

test('cloudy days are skipped; the change is measured from the previous clear day', () => {
  const zone = record(
    [
      day('2026-06-01', { ndvi: 0.3 }),
      day('2026-06-03', { cloud: 60, ndvi: 0.9 }),
      day('2026-06-06', { ndvi: 0.42 }),
    ],
    { date: '2026-06-01', moisture: 'normal', snow: false },
  );
  const { events, newestClear } = evaluateZone(zone, context);
  assert.equal(newestClear.date, '2026-06-06');
  assert.deepEqual(
    events.map((event) => [
      event.key,
      event.data.direction,
      event.data.change,
      event.data.days_between,
    ]),
    [[TRIGGERS.VEGETATION, 'growth', 0.12, 5]],
  );
  assert.equal(zone.seen.date, '2026-06-06');
});

test('a change under the threshold, or no NDVI (snow everywhere), fires nothing', () => {
  const zone = record(
    [
      day('2026-06-01'),
      day('2026-06-04', { ndvi: 0.55 }),
      day('2026-06-07', { ndvi: null, snow: 20 }),
    ],
    {
      date: '2026-06-01',
      moisture: 'normal',
      snow: false,
    },
  );
  const { events, newestClear } = evaluateZone(zone, context);
  assert.deepEqual(events, []);
  assert.equal(newestClear.date, '2026-06-07');
});

test('only cloudy new days: no new image, the day is still marked seen', () => {
  const zone = record([day('2026-06-01'), day('2026-06-04', { cloud: 50 })], {
    date: '2026-06-01',
    moisture: 'normal',
    snow: false,
  });
  assert.deepEqual(evaluateZone(zone, context), { events: [], newestClear: null });
  assert.equal(zone.seen.date, '2026-06-04');
  assert.deepEqual(evaluateZone(record([]), context), { events: [], newestClear: null });
});

test('event payloads are flat scalars within the limits', () => {
  const data = newImageData({ zone: ZONE, device: DEVICE }, day('2026-06-04', { ndvi: null }));
  assert.deepEqual(data, {
    device: DEVICE,
    zone: 'Jardin',
    date: '2026-06-04',
    ndvi: null,
    ndmi: 0.3,
    snow_cover: 0,
    cloud_cover: 0,
  });
  for (const value of Object.values(data)) {
    assert.ok(value === null || ['string', 'number', 'boolean'].includes(typeof value));
  }
});

test('the outputs of "Read a zone"', () => {
  const history = [
    day('2026-06-01', { ndvi: 0.65, ndmi: 0.25, snow: 0 }),
    day('2026-06-04', { cloud: 70 }),
  ];
  assert.deepEqual(zoneOutputs(zoneSummary(history, 20, '2026-06-05')), {
    date: '2026-06-01',
    ndvi: 0.65,
    ndmi: 0.25,
    snow_cover: 0,
    cloud_cover: 70,
    days_since_clear: 4,
    moisture_level: 'normal',
    vegetation: 'dense',
  });
  assert.deepEqual(zoneOutputs(zoneSummary([], 20, '2026-06-05')), {
    date: '',
    ndvi: null,
    ndmi: null,
    snow_cover: null,
    cloud_cover: null,
    days_since_clear: null,
    moisture_level: '',
    vegetation: '',
  });
});
