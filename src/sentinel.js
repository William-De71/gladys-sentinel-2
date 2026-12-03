// -----------------------------------------------------------------------------
// Sentinel-2 over a zone: the requests, and what their answers mean.
//
// One Statistical API request reads every passage of the satellites over a
// period, one interval per day: Sentinel-2A, 2B and 2C see a European zone
// every 2 to 5 days, the days without a passage come back without data (or
// not at all) and are skipped. A passage is kept when the satellite saw at
// least half of the zone (the edge of a swath leaves no data on the rest).
//
// An observation: { date, cloud, snow, ndvi, ndmi, coverage }
//   date      YYYY-MM-DD (UTC), the day of the passage
//   cloud     % of the zone under clouds or their shadow
//   snow      % of the zone seen without cloud that is snow, null when
//             everything was cloudy
//   ndvi      mean NDVI of the land without cloud or snow, -1 to 1, null
//             when less than 5 % of the zone was such land
//   ndmi      same, NDMI
//   coverage  % of the zone with data
// It is "clear" when its cloud cover is at most the user's limit: only clear
// observations update the indices, the camera image and the scene triggers.
// -----------------------------------------------------------------------------

import { bbox, resolution } from './geo.js';
import { STATISTICS, IMAGE_STYLES, DEFAULT_STYLE } from './evalscripts.js';

const CRS84 = 'http://www.opengis.net/def/crs/OGC/1.3/CRS84';
const COLLECTION = 'sentinel-2-l2a';
const MIN_COVERAGE = 0.5;
const MIN_LAND = 0.05;

// Camera image: the zone itself, square. Widget image: the 16:9 frame of the
// dashboard, the zone in the middle with its surroundings on both sides.
const CAMERA_SIZE = 512;
const WIDE_SIZE = { width: 800, height: 450 };

// NDVI classes (vegetation) and NDMI classes (water in the plants). The
// bounds are the common reading of the indices; on a built-up zone the
// classes read low all year: they speak of the vegetation only.
const VEGETATION_CLASSES = [
  { key: 'bare', below: 0.2 },
  { key: 'sparse', below: 0.4 },
  { key: 'moderate', below: 0.6 },
  { key: 'dense', below: Infinity },
];
const MOISTURE_LEVELS = [
  { key: 'very_dry', below: 0 },
  { key: 'dry', below: 0.2 },
  { key: 'normal', below: 0.4 },
  { key: 'wet', below: Infinity },
];
const MOISTURE_KEYS = MOISTURE_LEVELS.map((level) => level.key);
// Snow on the zone: at least this share of what the satellite saw.
const SNOW_THRESHOLD = 30;

/**
 * @description The day after a YYYY-MM-DD date.
 * @param {string} date - YYYY-MM-DD.
 * @param {number} [days] - Days to add.
 * @returns {string} YYYY-MM-DD.
 */
function addDays(date, days = 1) {
  const time = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/**
 * @description Whole days between two YYYY-MM-DD dates.
 * @param {string} from - YYYY-MM-DD.
 * @param {string} to - YYYY-MM-DD.
 * @returns {number} to - from, in days.
 */
function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * @description The Statistical API request of a zone over a period.
 * @param {object} zone - `{ latitude, longitude, size }`.
 * @param {string} from - First day, YYYY-MM-DD.
 * @param {number} now - Current time (ms): the end of the period.
 * @returns {object} The request.
 */
function statisticsRequest(zone, from, now) {
  return {
    input: {
      bounds: {
        bbox: bbox(zone.latitude, zone.longitude, zone.size),
        properties: { crs: CRS84 },
      },
      data: [{ type: COLLECTION, dataFilter: { mosaickingOrder: 'leastCC' } }],
    },
    aggregation: {
      timeRange: { from: `${from}T00:00:00Z`, to: new Date(now).toISOString() },
      aggregationInterval: { of: 'P1D' },
      lastIntervalBehavior: 'SHORTEN',
      evalscript: STATISTICS,
      ...resolution(zone.latitude),
    },
  };
}

/**
 * @description The Process API request of one image of a zone on a day.
 * @param {object} zone - `{ latitude, longitude, size }`.
 * @param {string} date - YYYY-MM-DD.
 * @param {object} [options] - `{ style, wide, quality }`.
 * @returns {object} The request.
 */
function imageRequest(zone, date, { style = DEFAULT_STYLE, wide = false, quality = 85 } = {}) {
  const size = wide ? WIDE_SIZE : { width: CAMERA_SIZE, height: CAMERA_SIZE };
  const width = wide ? (zone.size * size.width) / size.height : zone.size;
  return {
    input: {
      bounds: {
        bbox: bbox(zone.latitude, zone.longitude, width, zone.size),
        properties: { crs: CRS84 },
      },
      data: [
        {
          type: COLLECTION,
          dataFilter: {
            timeRange: { from: `${date}T00:00:00Z`, to: `${addDays(date)}T00:00:00Z` },
            mosaickingOrder: 'leastCC',
          },
          processing: { upsampling: 'BICUBIC' },
        },
      ],
    },
    output: {
      ...size,
      responses: [{ identifier: 'default', format: { type: 'image/jpeg', quality } }],
    },
    evalscript: IMAGE_STYLES[style] ?? IMAGE_STYLES[DEFAULT_STYLE],
  };
}

/**
 * @description The stats of one band of one output, or null.
 * @param {object} outputs - `interval.outputs`.
 * @param {string} output - Output id.
 * @param {string} band - Band name.
 * @returns {{ mean: number, count: number, total: number }|null} The stats.
 */
function bandStats(outputs, output, band) {
  const stats = outputs?.[output]?.bands?.[band]?.stats;
  if (!stats) return null;
  const total = Number(stats.sampleCount);
  const noData = Number(stats.noDataCount);
  const mean = Number(stats.mean);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(noData)) return null;
  return { mean, count: Math.max(0, total - noData), total };
}

const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * @description The observations of a Statistical API answer, oldest first.
 * @param {object} answer - The JSON answer.
 * @param {object} [logger] - Logger.
 * @returns {object[]} The observations.
 */
function parseStatistics(answer, logger) {
  const intervals = Array.isArray(answer?.data) ? answer.data : [];
  const byDate = new Map();
  for (const interval of intervals) {
    const date = String(interval?.interval?.from ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (interval.error) {
      logger?.debug?.(
        `Sentinel-2: ${date} skipped: ${JSON.stringify(interval.error).slice(0, 200)}`,
      );
      continue;
    }
    const cloud = bandStats(interval.outputs, 'cloud', 'cloud');
    if (
      !cloud ||
      cloud.count === 0 ||
      cloud.count / cloud.total < MIN_COVERAGE ||
      !Number.isFinite(cloud.mean)
    ) {
      continue; // no passage that day, or the edge of a swath
    }
    const snow = bandStats(interval.outputs, 'snow', 'snow');
    const ndvi = bandStats(interval.outputs, 'indices', 'ndvi');
    const ndmi = bandStats(interval.outputs, 'indices', 'ndmi');
    const enoughLand = (stats) =>
      stats && stats.count / stats.total >= MIN_LAND && Number.isFinite(stats.mean);
    byDate.set(date, {
      date,
      cloud: round(cloud.mean * 100, 1),
      snow: snow && snow.count > 0 && Number.isFinite(snow.mean) ? round(snow.mean * 100, 1) : null,
      ndvi: enoughLand(ndvi) ? round(ndvi.mean, 3) : null,
      ndmi: enoughLand(ndmi) ? round(ndmi.mean, 3) : null,
      coverage: round((cloud.count / cloud.total) * 100, 1),
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * @description Whether an observation is clear enough for the user.
 * @param {object} observation - The observation.
 * @param {number} maxCloud - Highest cloud cover allowed (%).
 * @returns {boolean} True when clear.
 */
const isClear = (observation, maxCloud) => observation.cloud <= maxCloud;

/**
 * @description The class of a value on a scale.
 * @param {number|null} value - The value.
 * @param {object[]} scale - `[{ key, below }]`, ascending.
 * @returns {string|null} The key, null without value.
 */
function classify(value, scale) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return scale.find((step) => value < step.below).key;
}

const vegetationClass = (ndvi) => classify(ndvi, VEGETATION_CLASSES);
const moistureLevel = (ndmi) => classify(ndmi, MOISTURE_LEVELS);
const hasSnow = (snow) => typeof snow === 'number' && snow >= SNOW_THRESHOLD;

export {
  COLLECTION,
  CAMERA_SIZE,
  WIDE_SIZE,
  VEGETATION_CLASSES,
  MOISTURE_LEVELS,
  MOISTURE_KEYS,
  SNOW_THRESHOLD,
  addDays,
  daysBetween,
  statisticsRequest,
  imageRequest,
  parseStatistics,
  isClear,
  vegetationClass,
  moistureLevel,
  hasSnow,
};
