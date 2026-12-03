// -----------------------------------------------------------------------------
// What the integration keeps across restarts, under /data (the only writable
// place of the container):
//   - /data/sentinel-2.json
//       `zones`  per zone id: the observations (`history`, oldest first, one
//                year and a bit), when it was last read (`checkedAt`), the
//                last clear day with an image (`imageDate`) and what the scene
//                triggers already know (`seen`: the last day evaluated, the
//                moisture level, the snow); a restart never fires an event
//                twice and never reads the year again;
//       `usage`  the requests of the month (diagnostic).
//   - /data/images/<zone>-<date>-<style>-<frame>.jpg
//       the images already downloaded (the camera image and the widget image
//       of the last clear days), so a restart or a widget costs no
//       processing unit. The oldest are deleted.
// -----------------------------------------------------------------------------

import { readFile, writeFile, rename, mkdir, readdir, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const DEFAULT_DIR = '/data';
const FILE = 'sentinel-2.json';
const IMAGES = 'images';
// Two passages a week over 13 months.
const HISTORY_MAX = 400;
// The images of the 3 last days of each zone and frame.
const IMAGES_KEPT = 3;
const IMAGE_NAME = /^([0-9a-f]{8})-(\d{4}-\d{2}-\d{2})-([a-z_]+)-(square|wide)\.jpg$/;

const EMPTY_ZONE = () => ({
  history: [],
  checkedAt: 0,
  imageDate: null,
  seen: { date: null, moisture: null, snow: null },
});
const EMPTY = () => ({ zones: {}, usage: { month: '', requests: 0 } });

/**
 * @description The store.
 * @param {object} [options] - `{ dir, logger }`.
 * @returns {object} The store.
 */
function createStore({ dir = DEFAULT_DIR, logger } = {}) {
  const path = join(dir, FILE);
  const imageDir = join(dir, IMAGES);
  const imagePath = (zoneId, date, style, frame) =>
    join(imageDir, `${zoneId}-${date}-${style}-${frame}.jpg`);

  const store = {
    data: EMPTY(),

    /**
     * @description The record of a zone, created empty when absent.
     * @param {string} id - Zone id.
     * @returns {object} The record.
     */
    zone(id) {
      if (!store.data.zones[id]) {
        store.data.zones[id] = EMPTY_ZONE();
      }
      return store.data.zones[id];
    },

    /**
     * @description Forget the zones that no longer exist.
     * @param {string[]} ids - The ids of the current zones.
     */
    keepZones(ids) {
      for (const id of Object.keys(store.data.zones)) {
        if (!ids.includes(id)) delete store.data.zones[id];
      }
    },

    /**
     * @description Merge observations into the history of a zone: a day read
     * again replaces the old reading (late processing, reprocessing).
     * @param {string} id - Zone id.
     * @param {object[]} observations - Oldest first.
     * @returns {object[]} The history.
     */
    merge(id, observations) {
      const record = store.zone(id);
      const byDate = new Map(record.history.map((entry) => [entry.date, entry]));
      for (const observation of observations) {
        byDate.set(observation.date, observation);
      }
      record.history = [...byDate.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-HISTORY_MAX);
      return record.history;
    },

    /**
     * @description Read the file; an absent or broken file is an empty store.
     * @returns {Promise<void>}
     */
    async load() {
      try {
        const raw = JSON.parse(await readFile(path, 'utf8'));
        const data = EMPTY();
        if (raw?.usage && typeof raw.usage === 'object') {
          data.usage = {
            month: typeof raw.usage.month === 'string' ? raw.usage.month : '',
            requests: Number.isInteger(raw.usage.requests) ? raw.usage.requests : 0,
          };
        }
        for (const [id, zone] of Object.entries(raw?.zones ?? {})) {
          if (!/^[0-9a-f]{8}$/.test(id) || !zone || typeof zone !== 'object') continue;
          const base = EMPTY_ZONE();
          data.zones[id] = {
            history: Array.isArray(zone.history)
              ? zone.history.filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry?.date))
              : [],
            checkedAt: Number.isFinite(zone.checkedAt) ? zone.checkedAt : 0,
            imageDate: typeof zone.imageDate === 'string' ? zone.imageDate : null,
            seen: {
              ...base.seen,
              ...(zone.seen && typeof zone.seen === 'object' ? zone.seen : {}),
            },
          };
        }
        store.data = data;
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger?.warn(`Unable to read ${path}: ${err.message}`);
        }
        store.data = EMPTY();
      }
    },

    /**
     * @description Write the file (atomically: a temporary file, then a rename).
     * @returns {Promise<void>}
     */
    async save() {
      try {
        await mkdir(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        await writeFile(temporary, JSON.stringify(store.data));
        await rename(temporary, path);
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },

    /**
     * @description An image already downloaded.
     * @param {string} zoneId - Zone id.
     * @param {string} date - YYYY-MM-DD.
     * @param {string} style - Image style.
     * @param {'square'|'wide'} frame - Camera or widget frame.
     * @returns {Promise<Buffer|null>} The JPEG, null when absent.
     */
    async readImage(zoneId, date, style, frame) {
      try {
        return await readFile(imagePath(zoneId, date, style, frame));
      } catch {
        return null;
      }
    },

    /**
     * @description Keep an image, then delete the oldest of its zone and frame.
     * @param {string} zoneId - Zone id.
     * @param {string} date - YYYY-MM-DD.
     * @param {string} style - Image style.
     * @param {'square'|'wide'} frame - Camera or widget frame.
     * @param {Buffer} bytes - The JPEG.
     * @returns {Promise<void>}
     */
    async writeImage(zoneId, date, style, frame, bytes) {
      try {
        await mkdir(imageDir, { recursive: true });
        await writeFile(imagePath(zoneId, date, style, frame), bytes);
        await store.pruneImages();
      } catch (err) {
        logger?.warn(`Unable to keep an image: ${err.message}`);
      }
    },

    /**
     * @description Delete the images of removed zones and the oldest days.
     * @param {string[]} [zoneIds] - The current zones (all kept when absent).
     * @returns {Promise<void>}
     */
    async pruneImages(zoneIds) {
      let names;
      try {
        names = await readdir(imageDir);
      } catch {
        return;
      }
      const groups = new Map();
      const doomed = [];
      for (const name of names) {
        const match = IMAGE_NAME.exec(name);
        if (!match) continue;
        const [, zoneId, date, , frame] = match;
        if (zoneIds && !zoneIds.includes(zoneId)) {
          doomed.push(name);
          continue;
        }
        const key = `${zoneId}-${frame}`;
        if (!groups.has(key)) groups.set(key, new Set());
        groups.get(key).add(date);
      }
      for (const name of names) {
        const match = IMAGE_NAME.exec(name);
        if (!match || doomed.includes(name)) continue;
        const [, zoneId, date, , frame] = match;
        const dates = [...(groups.get(`${zoneId}-${frame}`) ?? [])].sort().reverse();
        if (dates.indexOf(date) >= IMAGES_KEPT) doomed.push(name);
      }
      await Promise.all(doomed.map((name) => unlink(join(imageDir, name)).catch(() => {})));
    },
  };
  return store;
}

export { DEFAULT_DIR, HISTORY_MAX, IMAGES_KEPT, createStore };
