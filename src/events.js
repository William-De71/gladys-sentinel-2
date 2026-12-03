// -----------------------------------------------------------------------------
// Scene triggers: what changed between two clear passages over a zone.
//
//   new_image               a clear image of the zone arrived (once per
//                           reading: the newest clear day)
//   vegetation_change       the NDVI moved by at least the threshold of the
//                           configuration since the previous clear passage
//                           (direction: decline / growth)
//   moisture_level_changed  the NDMI crossed into another level (very_dry,
//                           dry, normal, wet)
//   snow_changed            snow appeared on the zone or melted away
//                           (at least SNOW_THRESHOLD % of what was seen)
//
// `seen` (kept in /data) holds the last day evaluated and the last level of
// moisture and snow: a day is evaluated once, a restart never fires twice.
// The first reading of a zone (its past year) is a baseline: nothing fires.
// A day reprocessed later by Copernicus replaces its values but fires
// nothing. A scene action or a widget never fires an event.
// -----------------------------------------------------------------------------

import { isClear, moistureLevel, vegetationClass, hasSnow, daysBetween } from './sentinel.js';

const TRIGGERS = {
  NEW_IMAGE: 'new_image',
  VEGETATION: 'vegetation_change',
  MOISTURE: 'moisture_level_changed',
  SNOW: 'snow_changed',
};

/**
 * @description Evaluate the new days of a zone and update what it has seen.
 * @param {object} record - The store record of the zone (`seen` is updated).
 * @param {object} context - `{ zone, device, maxCloud, ndviChange }`.
 * @returns {{ events: Array<{ key: string, data: object }>, newestClear: object|null }}
 *   The events to fire, and the newest clear observation not seen before
 *   (its image is the new image).
 */
function evaluateZone(record, { zone, device, maxCloud, ndviChange }) {
  const history = record.history;
  const seen = record.seen;
  const latest = history.length ? history[history.length - 1].date : null;
  if (latest === null) {
    return { events: [], newestClear: null };
  }
  const clearDays = history.filter((entry) => isClear(entry, maxCloud));

  if (seen.date === null) {
    // First reading: the past is the reference.
    const lastMoisture = [...clearDays].reverse().find((entry) => moistureLevel(entry.ndmi));
    const lastSnow = [...clearDays].reverse().find((entry) => entry.snow !== null);
    record.seen = {
      date: latest,
      moisture: lastMoisture ? moistureLevel(lastMoisture.ndmi) : null,
      snow: lastSnow ? hasSnow(lastSnow.snow) : null,
    };
    return { events: [], newestClear: null };
  }

  const fresh = clearDays.filter((entry) => entry.date > seen.date);
  const events = [];
  const base = { device, zone: zone.name };
  for (const entry of fresh) {
    const previous = [...clearDays]
      .reverse()
      .find((other) => other.date < entry.date && other.ndvi !== null);
    if (entry.ndvi !== null && previous) {
      const change = Math.round((entry.ndvi - previous.ndvi) * 1000) / 1000;
      if (Math.abs(change) >= ndviChange - 1e-9) {
        events.push({
          key: TRIGGERS.VEGETATION,
          data: {
            ...base,
            direction: change < 0 ? 'decline' : 'growth',
            date: entry.date,
            ndvi: entry.ndvi,
            previous_ndvi: previous.ndvi,
            change,
            days_between: daysBetween(previous.date, entry.date),
          },
        });
      }
    }
    const level = moistureLevel(entry.ndmi);
    if (level) {
      if (seen.moisture && level !== seen.moisture) {
        events.push({
          key: TRIGGERS.MOISTURE,
          data: {
            ...base,
            level,
            previous_level: seen.moisture,
            date: entry.date,
            ndmi: entry.ndmi,
          },
        });
      }
      seen.moisture = level;
    }
    if (entry.snow !== null) {
      const snow = hasSnow(entry.snow);
      if (seen.snow !== null && snow !== seen.snow) {
        events.push({
          key: TRIGGERS.SNOW,
          data: {
            ...base,
            state: snow ? 'appeared' : 'melted',
            date: entry.date,
            snow_cover: entry.snow,
          },
        });
      }
      seen.snow = snow;
    }
  }
  seen.date = latest > seen.date ? latest : seen.date;
  return { events, newestClear: fresh.length ? fresh[fresh.length - 1] : null };
}

/**
 * @description The data of a new_image event.
 * @param {object} context - `{ zone, device }`.
 * @param {object} observation - The clear observation.
 * @returns {object} The event data.
 */
function newImageData({ zone, device }, observation) {
  return {
    device,
    zone: zone.name,
    date: observation.date,
    ndvi: observation.ndvi,
    ndmi: observation.ndmi,
    snow_cover: observation.snow,
    cloud_cover: observation.cloud,
  };
}

/**
 * @description The outputs of the "Read a zone" scene action.
 * @param {object} summary - zoneSummary().
 * @returns {object} The outputs.
 */
function zoneOutputs(summary) {
  return {
    date: summary.clear ? summary.clear.date : '',
    ndvi: summary.ndvi,
    ndmi: summary.ndmi,
    snow_cover: summary.snow,
    cloud_cover: summary.last ? summary.last.cloud : null,
    days_since_clear: summary.daysSinceClear,
    moisture_level: moistureLevel(summary.ndmi) ?? '',
    vegetation: vegetationClass(summary.ndvi) ?? '',
  };
}

export { TRIGGERS, evaluateZone, newImageData, zoneOutputs };
