// -----------------------------------------------------------------------------
// The registry of the zones the user declared with the configuration buttons
// ("Add a zone", "Edit a zone", "Remove a zone"): no JSON to type, a plain
// form whose fields are checked here.
//
// A zone: { id, name, latitude, longitude, size, house }
//   - a square of `size` meters (250 to 5 000) centred on the point;
//   - `house`: the selector of a Gladys house when the zone follows it (its
//     coordinates are then read from Gladys at every start, the stored ones
//     are the last known), null for a point typed by the user.
//
// Stored through setConfig() under INTERNAL_KEYS.zones, a key outside the
// config_schema: the zones live in the Gladys database and follow its
// backups. A change is applied in memory only once Gladys saved it, and
// changes run one after the other: two quick buttons never lose a zone.
//
// Each zone gets a random identifier at creation (8 hex digits), kept for
// ever: it builds the external ids of its device, never its name.
// -----------------------------------------------------------------------------

import { randomBytes } from 'node:crypto';
import { INTERNAL_KEYS } from './config.js';
import { ZONE_SIZES, DEFAULT_ZONE_SIZE, parsePoint, isValidPoint } from './geo.js';

// Ten zones: 4 Statistical requests a day each stay far below the 10 000
// requests of the free plan, images included.
const MAX_ZONES = 10;
const NAME_MAX = 40;
const KEEP = 'keep';
const ID_PATTERN = /^[0-9a-f]{8}$/;

class ZoneError extends Error {
  /**
   * @param {string} key - The TEXTS key of the message.
   * @param {object} [params] - Its substitutions.
   */
  constructor(key, params = {}) {
    super(key);
    this.key = key;
    this.params = params;
  }
}

const isEmpty = (value) => value === undefined || value === null || String(value).trim() === '';

/**
 * @description Check a complete zone and return its normalized form.
 * @param {object} zone - The candidate.
 * @returns {object} The zone.
 * @throws {ZoneError} When a field is invalid.
 */
function validateZone(zone) {
  const name = typeof zone.name === 'string' ? zone.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length === 0 || name.length > NAME_MAX) {
    throw new ZoneError('errorName', { max: NAME_MAX });
  }
  if (!isValidPoint(zone.latitude, zone.longitude)) {
    throw new ZoneError('errorPoint');
  }
  if (!ZONE_SIZES.includes(zone.size)) {
    throw new ZoneError('errorSize');
  }
  const house = typeof zone.house === 'string' && zone.house ? zone.house : null;
  return {
    id: zone.id,
    name,
    latitude: Math.round(zone.latitude * 1e6) / 1e6,
    longitude: Math.round(zone.longitude * 1e6) / 1e6,
    size: zone.size,
    house,
  };
}

/**
 * @description Read the size select ("500"), or its default.
 * @param {unknown} raw - The value.
 * @param {number} fallback - The size kept when empty.
 * @returns {number} The size.
 * @throws {ZoneError} When it is not one of the sizes.
 */
function readSize(raw, fallback) {
  if (isEmpty(raw) || raw === KEEP) return fallback;
  const size = Number(raw);
  if (!ZONE_SIZES.includes(size)) {
    throw new ZoneError('errorSize');
  }
  return size;
}

/**
 * @description The place of a form: a typed point wins over a house.
 * @param {object} fields - The form values (`point`, `house`).
 * @param {Function} findHouse - `async (selector) => { latitude, longitude }|null`.
 * @returns {Promise<object|null>} `{ latitude, longitude, house }`, null when neither is given.
 * @throws {ZoneError} When the point is not a point, or the house has no location.
 */
async function placeOf(fields, findHouse) {
  if (!isEmpty(fields.point)) {
    const point = parsePoint(fields.point);
    if (!point) {
      throw new ZoneError('errorPoint');
    }
    return { ...point, house: null };
  }
  if (!isEmpty(fields.house)) {
    const house = await findHouse(String(fields.house));
    if (!house || !isValidPoint(house.latitude, house.longitude)) {
      throw new ZoneError('errorHouse');
    }
    return { latitude: house.latitude, longitude: house.longitude, house: String(fields.house) };
  }
  return null;
}

/**
 * @description Read the stored registry, dropping what is not a valid zone.
 * @param {*} stored - The stored value (an array, or its JSON).
 * @param {object} [logger] - Logger.
 * @returns {object[]} The zones.
 */
function parseZones(stored, logger) {
  let list = stored;
  if (typeof stored === 'string') {
    try {
      list = JSON.parse(stored);
    } catch {
      logger?.warn('Sentinel-2: the stored zones are not valid JSON, ignored');
      return [];
    }
  }
  if (!Array.isArray(list)) {
    return [];
  }
  const seen = new Set();
  const zones = [];
  for (const raw of list) {
    try {
      if (!raw || !ID_PATTERN.test(raw.id) || seen.has(raw.id)) {
        throw new ZoneError('invalid');
      }
      zones.push(validateZone(raw));
      seen.add(raw.id);
    } catch {
      logger?.warn(`Sentinel-2: stored zone ignored: ${JSON.stringify(raw)?.slice(0, 200)}`);
    }
  }
  return zones.slice(0, MAX_ZONES);
}

/**
 * @description The registry of the zones.
 * @param {object} gladys - SDK client (setConfig).
 * @param {object} [options] - Options.
 * @param {object} [options.logger] - Logger.
 * @param {Function} [options.findHouse] - `async (selector) => house|null`.
 * @param {Function} [options.newId] - `() => string`, 8 hex digits (tests).
 * @returns {object} The registry.
 */
function createZoneRegistry(
  gladys,
  { logger, findHouse = async () => null, newId = () => randomBytes(4).toString('hex') } = {},
) {
  let zones = [];
  let writing = Promise.resolve();

  // One change at a time, computed from the previous one once it is saved.
  const serial = (change) => {
    const run = writing.then(async () => {
      const { next, result } = await change(zones);
      await gladys.setConfig({ [INTERNAL_KEYS.zones]: next });
      zones = next;
      return result;
    });
    writing = run.catch(() => {});
    return run;
  };

  const registry = {
    /** @param {object} config - `gladys.config`. @returns {object[]} The zones. */
    load(config) {
      zones = parseZones(config?.[INTERNAL_KEYS.zones], logger);
      return zones;
    },

    list: () => zones,

    /** @param {string} id - Identifier. @returns {object|undefined} The zone. */
    byId: (id) => zones.find((zone) => zone.id === id),

    /**
     * @description Find a zone by its number in the list (#2 or 2), its name
     * (any case) or its identifier.
     * @param {string} query - What the user typed.
     * @returns {object} The zone.
     * @throws {ZoneError} When none or several match.
     */
    find(query) {
      const value = String(query ?? '').trim();
      if (!value) {
        throw new ZoneError('errorTarget');
      }
      const number = /^#?(\d{1,2})$/.exec(value);
      if (number) {
        const zone = zones[Number(number[1]) - 1];
        if (zone) return zone;
      }
      const lower = value.toLocaleLowerCase();
      const byName = zones.filter((zone) => zone.name.toLocaleLowerCase() === lower);
      if (byName.length === 1) return byName[0];
      if (byName.length > 1) {
        throw new ZoneError('errorAmbiguous', {
          query: value,
          numbers: byName.map((zone) => `#${zones.indexOf(zone) + 1}`).join(', '),
        });
      }
      const byId = zones.find((zone) => zone.id === lower);
      if (byId) return byId;
      throw new ZoneError('errorNotFound', { query: value });
    },

    /**
     * @description Add a zone from the "Add a zone" form.
     * @param {object} fields - `{ name, point, house, size }`.
     * @returns {Promise<object>} The new zone.
     */
    add(fields) {
      return serial(async (current) => {
        if (current.length >= MAX_ZONES) {
          throw new ZoneError('errorFull', { max: MAX_ZONES });
        }
        const place = await placeOf(fields, findHouse);
        if (!place) {
          throw new ZoneError('errorNoPlace');
        }
        let id = newId();
        while (current.some((zone) => zone.id === id)) {
          id = newId();
        }
        const zone = validateZone({
          id,
          name: fields.name,
          ...place,
          size: readSize(fields.size, DEFAULT_ZONE_SIZE),
        });
        return { next: [...current, zone], result: zone };
      });
    },

    /**
     * @description Change a zone from the "Edit a zone" form: an empty field
     * (or "Unchanged") keeps the current value.
     * @param {object} fields - `{ zone, name, point, house, size }`.
     * @returns {Promise<{ before: object, after: object }>} The change.
     */
    edit(fields) {
      return serial(async (current) => {
        const before = registry.find(fields.zone);
        const place = await placeOf(fields, findHouse);
        const after = validateZone({
          ...before,
          ...(place ?? {}),
          name: isEmpty(fields.name) ? before.name : fields.name,
          size: readSize(fields.size, before.size),
        });
        return {
          next: current.map((zone) => (zone.id === before.id ? after : zone)),
          result: { before, after },
        };
      });
    },

    /**
     * @description Remove a zone.
     * @param {string} query - Its number, name or identifier.
     * @returns {Promise<object>} The removed zone.
     */
    remove(query) {
      return serial(async (current) => {
        const zone = registry.find(query);
        return { next: current.filter((other) => other.id !== zone.id), result: zone };
      });
    },

    /**
     * @description Move the zones following a house to its current
     * coordinates (read from Gladys at start), saved only when one moved.
     * @param {object[]} houses - `getHouses()`.
     * @returns {Promise<object[]>} The zones that moved.
     */
    async followHouses(houses) {
      const relocate = (current) => {
        const moved = [];
        const next = current.map((zone) => {
          const house = zone.house && houses.find((entry) => entry.selector === zone.house);
          if (!house || !isValidPoint(house.latitude, house.longitude)) return zone;
          const after = validateZone({
            ...zone,
            latitude: house.latitude,
            longitude: house.longitude,
          });
          if (after.latitude === zone.latitude && after.longitude === zone.longitude) return zone;
          moved.push(after);
          return after;
        });
        return { next, result: moved };
      };
      await writing;
      if (relocate(zones).result.length === 0) {
        return []; // nothing moved: nothing to save
      }
      return serial(async (current) => relocate(current));
    },
  };
  return registry;
}

export { MAX_ZONES, NAME_MAX, KEEP, ZoneError, parseZones, createZoneRegistry };
