import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  bbox,
  resolution,
  parsePoint,
  readCoordinate,
  isValidPoint,
  METERS_PER_DEGREE,
} from '../src/geo.js';
import {
  statisticsRequest,
  imageRequest,
  parseStatistics,
  addDays,
  daysBetween,
  vegetationClass,
  moistureLevel,
  hasSnow,
} from '../src/sentinel.js';
import { STATISTICS, IMAGE_STYLES } from '../src/evalscripts.js';
import { statisticsAnswer } from './helpers/fake-copernicus.js';

const ZONE = { latitude: 45.764, longitude: 4.8357, size: 500 };

test('a zone is a square of its size in meters around its centre', () => {
  const [west, south, east, north] = bbox(45.764, 4.8357, 500);
  const height = (north - south) * METERS_PER_DEGREE;
  const width = (east - west) * METERS_PER_DEGREE * Math.cos((45.764 * Math.PI) / 180);
  assert.ok(Math.abs(height - 500) < 0.5, `${height}`);
  assert.ok(Math.abs(width - 500) < 0.5, `${width}`);
  assert.ok(Math.abs((west + east) / 2 - 4.8357) < 1e-6);
  // One Sentinel-2 pixel (10 m) on each axis, in degrees.
  const { resx, resy } = resolution(45.764);
  assert.ok(Math.abs(resy * METERS_PER_DEGREE - 10) < 1e-9);
  assert.ok(resx > resy, 'a degree of longitude is shorter away from the equator');
});

test('points are read the way map applications copy them', () => {
  const expected = { latitude: 45.764, longitude: 4.8357 };
  for (const text of [
    '45.764, 4.8357',
    '45.764,4.8357',
    '45,764 4,8357',
    '45,764; 4,8357',
    ' 45.764 ; 4.8357 ',
    '45,764, 4,8357',
  ]) {
    assert.deepEqual(parsePoint(text), expected, text);
  }
  assert.deepEqual(parsePoint('-33.8688, 151.2093'), { latitude: -33.8688, longitude: 151.2093 });
  for (const text of ['', 'Lyon', '45.764', '45.764, 4.8357, 3', '91, 4', '-60.1, 4', '45, 200']) {
    assert.equal(parsePoint(text), null, text);
  }
  assert.equal(readCoordinate('4,8357°'), 4.8357);
  assert.equal(isValidPoint(84, 180), true);
  assert.equal(isValidPoint(84.1, 0), false, 'beyond the coverage of Sentinel-2');
});

test('the Statistical request: the zone, one day per interval, the evalscript with its three masks', () => {
  const request = statisticsRequest(ZONE, '2026-11-28', Date.parse('2026-12-03T12:00:00Z'));
  assert.equal(request.input.data[0].type, 'sentinel-2-l2a');
  assert.equal(request.input.bounds.properties.crs, 'http://www.opengis.net/def/crs/OGC/1.3/CRS84');
  assert.deepEqual(request.aggregation.timeRange, {
    from: '2026-11-28T00:00:00Z',
    to: '2026-12-03T12:00:00.000Z',
  });
  assert.deepEqual(request.aggregation.aggregationInterval, { of: 'P1D' });
  assert.equal(request.aggregation.lastIntervalBehavior, 'SHORTEN');
  assert.ok(request.aggregation.resx > 0 && request.aggregation.resy > 0);
  assert.equal(request.aggregation.evalscript, STATISTICS);
  assert.match(STATISTICS, /id: "dataMask", bands: \["indices", "snow", "cloud"\]/);
  assert.match(STATISTICS, /dataMask: \[land \? 1 : 0, clear \? 1 : 0, valid \? 1 : 0\]/);
});

test('the image request: one day, a square for the camera, 16:9 for the widget', () => {
  const square = imageRequest(ZONE, '2026-11-30', { style: 'ndvi' });
  assert.deepEqual(square.input.data[0].dataFilter.timeRange, {
    from: '2026-11-30T00:00:00Z',
    to: '2026-12-01T00:00:00Z',
  });
  assert.equal(square.output.width, 512);
  assert.equal(square.output.height, 512);
  assert.deepEqual(square.output.responses[0].format, { type: 'image/jpeg', quality: 85 });
  assert.equal(square.evalscript, IMAGE_STYLES.ndvi);
  const wide = imageRequest(ZONE, '2026-11-30', { wide: true, quality: 55 });
  assert.deepEqual([wide.output.width, wide.output.height], [800, 450]);
  const [west, south, east, north] = wide.input.bounds.bbox;
  const ratio = ((east - west) * Math.cos((45.764 * Math.PI) / 180)) / (north - south);
  assert.ok(Math.abs(ratio - 16 / 9) < 0.01, `${ratio}`);
  assert.equal(wide.evalscript, IMAGE_STYLES.true_color);
  assert.equal(
    imageRequest(ZONE, '2026-11-30', { style: 'nope' }).evalscript,
    IMAGE_STYLES.true_color,
  );
});

test('the answer becomes one observation per passage, oldest first', () => {
  const answer = statisticsAnswer([
    { date: '2026-11-30', cloud: 0.05, snow: 0, ndvi: 0.6234, ndmi: 0.2111 },
    { date: '2026-11-25', cloud: 0.8, ndvi: 0.4, ndmi: 0.1 },
    { date: '2026-11-27', coverage: 0 }, // no passage
    { date: '2026-11-28', coverage: 0.3, ndvi: 0.5 }, // edge of a swath
    { date: '2026-11-29', cloud: 0, snow: 1, land: 0 }, // snow everywhere
  ]);
  answer.data.push({
    interval: { from: '2026-11-26T00:00:00Z' },
    error: { type: 'EXECUTION_ERROR' },
  });
  assert.deepEqual(parseStatistics(answer), [
    { date: '2026-11-25', cloud: 80, snow: 0, ndvi: 0.4, ndmi: 0.1, coverage: 100 },
    { date: '2026-11-29', cloud: 0, snow: 100, ndvi: null, ndmi: null, coverage: 100 },
    { date: '2026-11-30', cloud: 5, snow: 0, ndvi: 0.623, ndmi: 0.211, coverage: 100 },
  ]);
  assert.deepEqual(parseStatistics({}), []);
  assert.deepEqual(parseStatistics({ data: [{ interval: { from: 'x' } }] }), []);
});

test('a passage all cloudy has no snow nor indices', () => {
  const [day] = parseStatistics(statisticsAnswer([{ date: '2026-11-30', cloud: 1 }]));
  assert.deepEqual(day, {
    date: '2026-11-30',
    cloud: 100,
    snow: null,
    ndvi: null,
    ndmi: null,
    coverage: 100,
  });
});

test('dates, classes and snow', () => {
  assert.equal(addDays('2026-12-31'), '2027-01-01');
  assert.equal(addDays('2026-03-01', -370), '2025-02-24');
  assert.equal(daysBetween('2026-11-28', '2026-12-03'), 5);
  assert.deepEqual([-0.1, 0.19, 0.2, 0.45, 0.6, 0.9].map(vegetationClass), [
    'bare',
    'bare',
    'sparse',
    'moderate',
    'dense',
    'dense',
  ]);
  assert.deepEqual([-0.3, 0, 0.19, 0.2, 0.4].map(moistureLevel), [
    'very_dry',
    'dry',
    'dry',
    'normal',
    'wet',
  ]);
  assert.equal(vegetationClass(null), null);
  assert.equal(hasSnow(30), true);
  assert.equal(hasSnow(29.9), false);
  assert.equal(hasSnow(null), false);
});
