// -----------------------------------------------------------------------------
// One device per zone, external id `zone:<8 hex digits>` (the random id of the
// zone, never its name).
//
// Features (keys, category / type / unit, bounds — all forever):
//   image             camera / image                         the last clear image
//   ndvi              unknown / unknown, -1..1               vegetation vigour
//   ndmi              unknown / unknown, -1..1               water held by the plants
//   snow_cover        unknown / unknown, percent, 0..100     snow on what was seen
//   cloud_cover       unknown / unknown, percent, 0..100     clouds at the last pass
//   days_since_clear  duration / integer, days, 0..3650      age of the last clear image
//
// Gladys has no category for a vegetation index: `unknown` shows the value
// with its feature name, the history chart included. The indices, the snow
// come from the last CLEAR passage; the clouds from the last passage, clear
// or not; a value the satellite could not read (snow everywhere, a zone of
// water) keeps its previous state.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { t } from './i18n.js';
import { daysBetween } from './sentinel.js';

const FEATURES = [
  {
    key: 'image',
    name: 'featureImage',
    category: CATEGORIES.CAMERA,
    type: TYPES.CAMERA.IMAGE,
    min: 0,
    max: 0,
  },
  {
    key: 'ndvi',
    name: 'featureNdvi',
    category: CATEGORIES.UNKNOWN,
    type: TYPES.UNKNOWN.UNKNOWN,
    min: -1,
    max: 1,
  },
  {
    key: 'ndmi',
    name: 'featureNdmi',
    category: CATEGORIES.UNKNOWN,
    type: TYPES.UNKNOWN.UNKNOWN,
    min: -1,
    max: 1,
  },
  {
    key: 'snow_cover',
    name: 'featureSnow',
    category: CATEGORIES.UNKNOWN,
    type: TYPES.UNKNOWN.UNKNOWN,
    unit: UNITS.PERCENT,
    min: 0,
    max: 100,
  },
  {
    key: 'cloud_cover',
    name: 'featureCloud',
    category: CATEGORIES.UNKNOWN,
    type: TYPES.UNKNOWN.UNKNOWN,
    unit: UNITS.PERCENT,
    min: 0,
    max: 100,
  },
  {
    key: 'days_since_clear',
    name: 'featureDays',
    category: CATEGORIES.DURATION,
    type: TYPES.DURATION.INTEGER,
    unit: UNITS.DAYS,
    min: 0,
    max: 3650,
  },
];

/**
 * @description The external ids of a zone.
 * @param {object} gladys - SDK client.
 * @param {string} zoneId - The zone id.
 * @returns {{ device: string, feature: Function }} The ids.
 */
const zoneIds = (gladys, zoneId) => gladys.externalIds('zone', zoneId);

/**
 * @description The zone id of a device external id, or null.
 * @param {object} gladys - SDK client.
 * @param {string} externalId - A device external id.
 * @returns {string|null} The zone id.
 */
function zoneIdOf(gladys, externalId) {
  const prefix = gladys.externalId('zone:');
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) return null;
  const id = externalId.slice(prefix.length);
  return /^[0-9a-f]{8}$/.test(id) ? id : null;
}

/**
 * @description The discovered device of a zone.
 * @param {object} gladys - SDK client.
 * @param {object} zone - The zone.
 * @param {string} language - Language of the names.
 * @returns {object} The device.
 */
function buildZoneDevice(gladys, zone, language) {
  const ids = zoneIds(gladys, zone.id);
  return {
    name: t('deviceName', language, { name: zone.name }),
    external_id: ids.device,
    should_poll: false,
    params: [
      { name: 'ZONE', value: zone.id },
      { name: 'CENTER', value: `${zone.latitude}, ${zone.longitude}` },
      { name: 'SIZE_M', value: String(zone.size) },
    ],
    features: FEATURES.map((feature) => ({
      name: t(feature.name, language),
      external_id: ids.feature(feature.key),
      category: feature.category,
      type: feature.type,
      ...(feature.unit ? { unit: feature.unit } : {}),
      min: feature.min,
      max: feature.max,
      read_only: true,
      has_feedback: false,
    })),
  };
}

/**
 * @description The last observation of a history matching a test.
 * @param {object[]} history - Oldest first.
 * @param {Function} test - `(observation) => boolean`.
 * @returns {object|null} The observation.
 */
function lastWhere(history, test) {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (test(history[index])) return history[index];
  }
  return null;
}

/**
 * @description What the zone looks like now: the last passage, the last
 * clear one, the last values of each index.
 * @param {object[]} history - Observations, oldest first.
 * @param {number} maxCloud - Highest cloud cover of a clear image (%).
 * @param {string} today - YYYY-MM-DD.
 * @returns {object} `{ last, clear, ndvi, ndmi, snow, daysSinceClear }`.
 */
function zoneSummary(history, maxCloud, today) {
  const clear = (entry) => entry.cloud <= maxCloud;
  const last = history.length ? history[history.length - 1] : null;
  const lastClear = lastWhere(history, clear);
  const ndvi = lastWhere(history, (entry) => clear(entry) && entry.ndvi !== null);
  const ndmi = lastWhere(history, (entry) => clear(entry) && entry.ndmi !== null);
  const snow = lastWhere(history, (entry) => clear(entry) && entry.snow !== null);
  return {
    last,
    clear: lastClear,
    ndvi: ndvi ? ndvi.ndvi : null,
    ndmi: ndmi ? ndmi.ndmi : null,
    snow: snow ? snow.snow : null,
    daysSinceClear: lastClear ? Math.max(0, daysBetween(lastClear.date, today)) : null,
  };
}

/**
 * @description The states of a zone device (values not read yet are left out).
 * @param {object} gladys - SDK client.
 * @param {string} zoneId - The zone id.
 * @param {object} summary - zoneSummary().
 * @returns {Array<{ device_feature_external_id: string, state: number }>} The states.
 */
function zoneStates(gladys, zoneId, summary) {
  const ids = zoneIds(gladys, zoneId);
  const values = {
    ndvi: summary.ndvi,
    ndmi: summary.ndmi,
    snow_cover: summary.snow,
    cloud_cover: summary.last ? summary.last.cloud : null,
    days_since_clear:
      summary.daysSinceClear === null ? null : Math.min(3650, summary.daysSinceClear),
  };
  return Object.entries(values)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}

export { FEATURES, zoneIds, zoneIdOf, buildZoneDevice, zoneSummary, zoneStates };
