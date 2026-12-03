// -----------------------------------------------------------------------------
// The Sentinel-2 integration: every handler, registered before connect().
//
// The rhythm. Each zone is read every 6 hours (a tick every 10 minutes looks
// for the zones due): ONE Statistical API request from three days before its
// last passage until now (the first time: the past 370 days), which gives the
// cloud cover, the snow and the indices of every passage. When a new clear
// day appears, ONE Process API request downloads its image for the camera;
// the widget image is downloaded the first time a widget shows it. With ten
// zones: about 1 300 requests a month, well under the 10 000 of the free
// plan; a few hundred processing units of the 10 000.
//
// Failures (CopernicusError kinds): a refused OAuth client or a quota stops
// the round and the status says why (the next round comes 6 hours later, or
// when the configuration changes); a rate limit waits for Retry-After; a
// network or server failure leaves the zone due for the next tick.
// -----------------------------------------------------------------------------

import { logger as defaultLogger } from '@gladysassistant/integration-sdk';
import {
  AUTO_LANGUAGE,
  INTERNAL_KEYS,
  normalizeConfig,
  guessLanguage,
  readLanguage,
} from './config.js';
import { createCopernicusClient, CopernicusError } from './copernicus.js';
import { buildZoneDevice, zoneIds, zoneIdOf, zoneSummary, zoneStates } from './device.js';
import { STYLE_KEYS, DEFAULT_STYLE } from './evalscripts.js';
import { TRIGGERS, evaluateZone, newImageData, zoneOutputs } from './events.js';
import { formatPoint } from './geo.js';
import { t, all, isLanguage, formatDay, formatDecimal, formatSize } from './i18n.js';
import { addDays, statisticsRequest, imageRequest, parseStatistics } from './sentinel.js';
import { createStore } from './store.js';
import {
  WIDGETS,
  parseImageKey,
  buildViewWidget,
  buildSeasonWidget,
  buildZonesWidget,
} from './widgets.js';
import { ZoneError, createZoneRegistry } from './zones.js';

const ACTIONS = {
  ADD: 'add_zone',
  EDIT: 'edit_zone',
  REMOVE: 'remove_zone',
  LIST: 'list_zones',
  TEST: 'test_connection',
};
const SCENE_ACTIONS = { READ: 'read_zone' };

const CHECK_EVERY_MS = 6 * 3600_000;
const TICK_MS = 10 * 60_000;
const FIRST_CHECK_DELAY_MS = 5_000;
const BETWEEN_ZONES_MS = 2_000;
const BACKFILL_DAYS = 370;
const OVERLAP_DAYS = 3;
const RATE_WAIT_MS = 2 * 60_000;
// Camera images: 150 KB at most. The JPEG quality steps down when needed.
const CAMERA_MAX_BYTES = 150 * 1024;
const WIDGET_MAX_BYTES = 300 * 1024;
const QUALITIES = [85, 70, 55, 40];

/**
 * @description The integration.
 * @param {object} gladys - SDK client.
 * @param {object} [options] - Options (tests).
 * @param {Function} [options.fetch] - fetch.
 * @param {Function} [options.now] - `() => ms`.
 * @param {string} [options.dir] - Writable directory (/data).
 * @param {string} [options.timezone] - IANA timezone (default: TZ).
 * @param {object} [options.logger] - Logger.
 * @param {Function} [options.sleep] - `(ms) => Promise` between zones.
 * @param {boolean} [options.timers] - Start the timers (false in tests).
 * @returns {object} The app.
 */
function createApp(
  gladys,
  {
    fetch = globalThis.fetch,
    now = Date.now,
    dir,
    timezone = process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
    logger = defaultLogger,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    timers = true,
  } = {},
) {
  let config = normalizeConfig({});
  let rawConfig = {};
  let houses = [];
  let lastStatus = null;
  let tickTimer = null;
  let firstTimer = null;
  let pausedUntil = 0;
  let stopped = false;
  let checking = Promise.resolve();
  const images = new Map(); // pending downloads by name

  const store = createStore({ ...(dir ? { dir } : {}), logger });
  const client = createCopernicusClient({
    credentials: () => ({ clientId: config.clientId, clientSecret: config.clientSecret }),
    fetch,
    now,
  });
  const registry = createZoneRegistry(gladys, {
    logger,
    findHouse: async (selector) => {
      await readHouses();
      return houses.find((house) => house.selector === selector) ?? null;
    },
  });

  const today = () => new Date(now()).toISOString().slice(0, 10);
  const configured = () => Boolean(config.clientId && config.clientSecret);

  // Language of the texts without a requested language (feature names,
  // messages of the buttons).
  const language = () => {
    if (config.language !== AUTO_LANGUAGE) return config.language;
    return readLanguage(rawConfig, guessLanguage(timezone));
  };

  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const isCreated = (zoneId) => createdIds().has(zoneIds(gladys, zoneId).device);

  const summaryOf = (zone) => zoneSummary(store.zone(zone.id).history, config.maxCloud, today());

  /**
   * @description The zone of a device external id (or of a scene field).
   * @param {string} externalId - Device external id.
   * @returns {object|null} The zone.
   */
  const zoneOfDevice = (externalId) => {
    const id = zoneIdOf(gladys, externalId);
    return id ? (registry.byId(id) ?? null) : null;
  };

  // --- Status ------------------------------------------------------------------------

  /**
   * @description Report the connection status, only when it changed.
   * @param {boolean} connected - Connected or not.
   * @param {object} [message] - Multi-language message.
   * @returns {Promise<void>}
   */
  async function reportStatus(connected, message) {
    const signature = JSON.stringify([connected, message ?? null]);
    if (signature === lastStatus || gladys.connected === false) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(connected, message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the connection status', err);
    }
  }

  /**
   * @description The status message of a Copernicus failure.
   * @param {Error} err - The failure.
   * @returns {object} The multi-language message.
   */
  function failureMessage(err) {
    switch (err?.kind) {
      case 'credentials':
        return configured() ? all('statusCredentials') : all('statusNoCredentials');
      case 'quota':
        return all('statusQuota');
      case 'rate':
        return all('statusRate');
      case 'server':
        return all('statusServer');
      case 'network':
        return all('statusNetwork');
      default:
        return all('statusRequest', { message: String(err?.message ?? err).slice(0, 120) });
    }
  }

  // --- Houses and devices ------------------------------------------------------------

  /**
   * @description Read the houses of Gladys (location permission).
   * @returns {Promise<void>}
   */
  async function readHouses() {
    try {
      const list = await gladys.getHouses();
      houses = Array.isArray(list) ? list : [];
    } catch (err) {
      logger.warn(`Unable to read the houses of Gladys: ${err.message}`);
    }
  }

  /**
   * @description Publish the discovered devices: one per zone.
   * @returns {Promise<void>}
   */
  async function publishDevices() {
    const lang = language();
    try {
      await gladys.publishDiscoveredDevices(
        registry.list().map((zone) => buildZoneDevice(gladys, zone, lang)),
      );
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the states of the created zone devices that changed.
   * @param {object[]} [zones] - The zones (all by default).
   * @returns {Promise<void>}
   */
  async function publishStates(zones = registry.list()) {
    const states = zones
      .filter((zone) => isCreated(zone.id))
      .flatMap((zone) => zoneStates(gladys, zone.id, summaryOf(zone)));
    if (states.length === 0 || gladys.connected === false) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: 12 * 3600_000 });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  const refreshWidgets = () => {
    for (const key of Object.values(WIDGETS)) {
      try {
        gladys.requestWidgetRefresh(key);
      } catch {
        // dropped while disconnected
      }
    }
  };

  // --- Images ------------------------------------------------------------------------

  /**
   * @description An image of a zone on a day: from /data, else downloaded
   * (one download at a time per image, quality lowered to fit).
   * @param {object} zone - The zone.
   * @param {string} date - YYYY-MM-DD, a clear day.
   * @param {string} style - Image style.
   * @param {'square'|'wide'} frame - Camera (square) or widget (16:9).
   * @returns {Promise<Buffer>} The JPEG.
   */
  function zoneImage(zone, date, style, frame) {
    const name = `${zone.id}-${date}-${style}-${frame}`;
    if (images.has(name)) return images.get(name);
    const run = (async () => {
      const kept = await store.readImage(zone.id, date, style, frame);
      if (kept) return kept;
      const limit = frame === 'square' ? CAMERA_MAX_BYTES : WIDGET_MAX_BYTES;
      let bytes = null;
      for (const quality of QUALITIES) {
        bytes = await client.process(
          imageRequest(zone, date, { style, wide: frame === 'wide', quality }),
        );
        if (bytes.length <= limit) break;
      }
      if (bytes.length > limit) {
        throw new Error(`The image of ${date} stays over ${Math.round(limit / 1024)} KB`);
      }
      await store.writeImage(zone.id, date, style, frame, bytes);
      return bytes;
    })().finally(() => images.delete(name));
    images.set(name, run);
    return run;
  }

  /**
   * @description Download the camera image of the last clear day of a zone
   * and push it to its camera (when the device exists).
   * @param {object} zone - The zone.
   * @returns {Promise<boolean>} True when an image was pushed.
   */
  async function pushCameraImage(zone) {
    const clear = summaryOf(zone).clear;
    if (!clear || !isCreated(zone.id) || gladys.connected === false) return false;
    const bytes = await zoneImage(zone, clear.date, config.imageStyle, 'square');
    await gladys.publishCameraImage(
      zoneIds(gladys, zone.id).device,
      `image/jpg;base64,${bytes.toString('base64')}`,
    );
    return true;
  }

  // --- Reading the zones -------------------------------------------------------------

  /**
   * @description Read one zone: the passages since the last one, then the
   * image of a new clear day, the scene events and the states.
   * @param {object} zone - The zone.
   * @returns {Promise<void>}
   * @throws {CopernicusError} When Copernicus fails.
   */
  async function checkZone(zone) {
    const record = store.zone(zone.id);
    const last = record.history.length ? record.history[record.history.length - 1].date : null;
    const from = last ? addDays(last, -OVERLAP_DAYS) : addDays(today(), -BACKFILL_DAYS);
    const answer = await client.statistics(statisticsRequest(zone, from, now()));
    const observations = parseStatistics(answer, logger);
    store.merge(zone.id, observations);
    record.checkedAt = now();
    store.data.usage = client.usage();
    const device = zoneIds(gladys, zone.id).device;
    const { events, newestClear } = evaluateZone(record, {
      zone,
      device,
      maxCloud: config.maxCloud,
      ndviChange: config.ndviChange,
    });
    await store.save();
    logger.info(
      `Sentinel-2: zone ${zone.name}: ${observations.length} passage(s) read since ${from}, ${events.length} event(s)`,
    );

    // The image of the newest clear day: for the camera, and the proof the
    // new_image event points to. A first reading downloads the image of the
    // last clear day of the year, without event.
    const clear = summaryOf(zone).clear;
    if (clear && record.imageDate !== clear.date) {
      try {
        await zoneImage(zone, clear.date, config.imageStyle, 'square');
        record.imageDate = clear.date;
        await store.save();
        await pushCameraImage(zone);
      } catch (err) {
        if (err instanceof CopernicusError && err.kind !== 'request') throw err;
        logger.warn(`Sentinel-2: no image for ${zone.name} on ${clear.date}: ${err.message}`);
      }
    }

    await publishStates([zone]);
    if (gladys.connected !== false) {
      const fired = newestClear
        ? [{ key: TRIGGERS.NEW_IMAGE, data: newImageData({ zone, device }, newestClear) }]
        : [];
      for (const event of [...fired, ...events]) {
        try {
          await gladys.publishSceneEvent(event.key, event.data);
        } catch (err) {
          logger.error(`Unable to fire ${event.key}`, err);
        }
      }
    }
  }

  /**
   * @description Read the zones that are due (or all of them), one after the
   * other, a pause between two. One round at a time.
   * @param {object} [options] - `{ force, zones }`.
   * @returns {Promise<{ read: number, error: Error|null }>} What happened.
   */
  function checkZones({ force = false, zones = null } = {}) {
    const run = checking.then(async () => {
      if (stopped || !configured()) {
        if (!configured()) await reportStatus(false, all('statusNoCredentials'));
        return { read: 0, error: null };
      }
      if (!force && now() < pausedUntil) {
        return { read: 0, error: null };
      }
      const due = (zones ?? registry.list()).filter(
        (zone) => force || now() - store.zone(zone.id).checkedAt >= CHECK_EVERY_MS,
      );
      let read = 0;
      for (const zone of due) {
        if (stopped) break;
        if (read > 0) await sleep(BETWEEN_ZONES_MS);
        try {
          await checkZone(zone);
          read += 1;
        } catch (err) {
          logger.warn(`Sentinel-2: zone ${zone.name} not read: ${err.message}`);
          await reportStatus(false, failureMessage(err));
          if (err.kind === 'rate') {
            pausedUntil = now() + (err.retryAfter ?? RATE_WAIT_MS);
          } else if (err.kind === 'credentials' || err.kind === 'quota') {
            pausedUntil = now() + CHECK_EVERY_MS;
          }
          if (read > 0) refreshWidgets();
          return { read, error: err };
        }
      }
      if (due.length) {
        pausedUntil = 0;
        await reportStatus(true);
        refreshWidgets();
      }
      // The age of the last clear image moves every day.
      await publishStates();
      return { read, error: null };
    });
    checking = run.catch(() => {});
    return run;
  }

  const tick = () => {
    checkZones().catch((err) => logger.error('Sentinel-2: reading round', err));
  };

  function startTimers() {
    if (!timers) return;
    clearInterval(tickTimer);
    clearTimeout(firstTimer);
    tickTimer = setInterval(tick, TICK_MS);
    firstTimer = setTimeout(tick, FIRST_CHECK_DELAY_MS);
  }

  // --- Configuration ------------------------------------------------------------------

  /**
   * @description Apply a new configuration.
   * @param {object} raw - The raw config.
   * @returns {{ credentials: boolean, style: boolean }} What changed.
   */
  function applyConfig(raw) {
    const before = config;
    rawConfig = raw ?? {};
    config = normalizeConfig(rawConfig);
    const credentials =
      before.clientId !== config.clientId || before.clientSecret !== config.clientSecret;
    if (credentials) {
      client.reset();
      pausedUntil = 0;
    }
    return { credentials, style: before.imageStyle !== config.imageStyle };
  }

  gladys.onConfigUpdated(async (raw) => {
    const changed = applyConfig(raw);
    if (changed.credentials) {
      lastStatus = null;
      if (configured()) {
        checkZones({ force: true }).catch(() => {});
      } else {
        await reportStatus(false, all('statusNoCredentials'));
      }
    }
    if (changed.style) {
      for (const zone of registry.list()) {
        pushCameraImage(zone).catch((err) =>
          logger.warn(`Sentinel-2: camera image: ${err.message}`),
        );
      }
      refreshWidgets();
    }
  });

  // --- Configuration buttons ----------------------------------------------------------

  /**
   * @description Run a button, turning a form error into a message in the
   * language of the integration (the core shows the error text as is).
   * @param {Function} work - `async () => message`.
   * @returns {Promise<object|string>} The message.
   */
  async function button(work) {
    try {
      return await work();
    } catch (err) {
      if (err instanceof ZoneError) {
        throw new Error(t(err.key, language(), err.params), { cause: err });
      }
      if (err instanceof CopernicusError) {
        throw new Error(failureMessage(err)[language()] ?? err.message, { cause: err });
      }
      throw err;
    }
  }

  const describe = (zone) => ({
    name: zone.name,
    point: formatPoint(zone.latitude, zone.longitude),
  });

  gladys.onAction(ACTIONS.ADD, (fields = {}) =>
    button(async () => {
      const zone = await registry.add(fields);
      await publishDevices();
      checkZones({ force: true, zones: [zone] }).catch(() => {});
      const number = registry.list().findIndex((entry) => entry.id === zone.id) + 1;
      return all((lang) =>
        t('zoneAdded', lang, { ...describe(zone), number, size: formatSize(zone.size, lang) }),
      );
    }),
  );

  gladys.onAction(ACTIONS.EDIT, (fields = {}) =>
    button(async () => {
      const { before, after } = await registry.edit(fields);
      const moved =
        before.latitude !== after.latitude ||
        before.longitude !== after.longitude ||
        before.size !== after.size;
      if (moved) {
        delete store.data.zones[after.id];
        await store.save();
        await store.pruneImages(registry.list().map((zone) => zone.id));
      }
      await publishDevices();
      if (moved) checkZones({ force: true, zones: [after] }).catch(() => {});
      return all((lang) =>
        [
          t('zoneEdited', lang, { ...describe(after), size: formatSize(after.size, lang) }),
          moved ? t('zoneMoved', lang) : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    }),
  );

  gladys.onAction(ACTIONS.REMOVE, (fields = {}) =>
    button(async () => {
      const zone = await registry.remove(fields.zone);
      store.keepZones(registry.list().map((entry) => entry.id));
      await store.save();
      await store.pruneImages(registry.list().map((entry) => entry.id));
      await publishDevices();
      refreshWidgets();
      return all('zoneRemoved', { name: zone.name });
    }),
  );

  gladys.onAction(ACTIONS.LIST, () =>
    button(async () => {
      const zones = registry.list();
      return all((lang) => {
        if (zones.length === 0) return t('listEmpty', lang);
        const rows = zones.map((zone, index) => {
          const summary = summaryOf(zone);
          const state = summary.clear
            ? t('listState', lang, {
                date: formatDay(summary.clear.date, lang),
                ndvi: summary.ndvi === null ? '—' : formatDecimal(summary.ndvi, lang),
                ndmi: summary.ndmi === null ? '—' : formatDecimal(summary.ndmi, lang),
              })
            : t('listNoState', lang);
          return t('listRow', lang, {
            number: index + 1,
            ...describe(zone),
            size: formatSize(zone.size, lang),
            house: zone.house ? t('listHouse', lang) : '',
            state,
          });
        });
        return [...rows, '', t('listUsage', lang, { requests: client.usage().requests })].join(
          '\n',
        );
      });
    }),
  );

  gladys.onAction(ACTIONS.TEST, () =>
    button(async () => {
      if (!configured()) {
        throw new Error(t('statusNoCredentials', language()));
      }
      await client.checkCredentials();
      pausedUntil = 0;
      await reportStatus(true);
      checkZones({ force: true }).catch(() => {});
      return all('testOk', { zones: registry.list().length });
    }),
  );

  // --- Scene action -------------------------------------------------------------------

  gladys.onSceneAction(SCENE_ACTIONS.READ, async (fields = {}) => {
    const zone = zoneOfDevice(fields.device);
    if (!zone) {
      throw new Error(t('errorZoneDevice', language()));
    }
    const refresh = fields.refresh === true || fields.refresh === 'true';
    if (refresh) {
      const { error } = await checkZones({ force: true, zones: [zone] });
      if (error) throw new Error(failureMessage(error)[language()] ?? error.message);
    }
    return zoneOutputs(summaryOf(zone));
  });

  // --- Devices ------------------------------------------------------------------------

  gladys.onScanRequest(async () => {
    await publishDevices();
  });

  gladys.onDeviceCreated(async (device) => {
    const zone = zoneOfDevice(device?.external_id);
    if (!zone) return;
    await publishStates([zone]);
    await pushCameraImage(zone).catch((err) =>
      logger.warn(`Sentinel-2: camera image: ${err.message}`),
    );
    refreshWidgets();
  });

  gladys.onGetImage(async (device) => {
    const zone = zoneOfDevice(device?.external_id);
    if (!zone) {
      throw new Error('Unknown zone');
    }
    const clear = summaryOf(zone).clear;
    if (!clear) {
      throw new Error(`No clear image of ${zone.name} yet`);
    }
    const bytes = await zoneImage(zone, clear.date, config.imageStyle, 'square');
    return `image/jpg;base64,${bytes.toString('base64')}`;
  });

  // --- Widgets ------------------------------------------------------------------------

  /**
   * @description Remember the language of the widgets (for the feature names
   * of the next devices), when it follows them.
   * @param {string} lang - The requested language.
   */
  function noteLanguage(lang) {
    if (config.language !== AUTO_LANGUAGE || !isLanguage(lang)) return;
    if (readLanguage(rawConfig, null) === lang) return;
    rawConfig = { ...rawConfig, [INTERNAL_KEYS.language]: lang };
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to keep the language: ${err.message}`));
  }

  /**
   * @description The zone of a widget: the device chosen in its settings,
   * else the first zone.
   * @param {object} settings - The widget settings.
   * @returns {object|null} The zone.
   */
  const widgetZone = (settings) => {
    if (settings?.zone) return zoneOfDevice(settings.zone);
    return registry.list()[0] ?? null;
  };

  gladys.onWidgetGet(WIDGETS.VIEW, async ({ settings = {}, language: lang } = {}) => {
    noteLanguage(lang);
    const zone = widgetZone(settings);
    return buildViewWidget({
      zones: registry.list(),
      configured: configured(),
      zone,
      summary: zone ? summaryOf(zone) : null,
      style: STYLE_KEYS.includes(settings.style) ? settings.style : config.imageStyle,
      language: lang,
    });
  });

  gladys.onWidgetGet(WIDGETS.SEASON, async ({ settings = {}, language: lang } = {}) => {
    noteLanguage(lang);
    const zone = widgetZone(settings);
    return buildSeasonWidget({
      zones: registry.list(),
      configured: configured(),
      zone,
      summary: zone ? summaryOf(zone) : null,
      history: zone ? store.zone(zone.id).history : [],
      maxCloud: config.maxCloud,
      months: settings.months,
      index: settings.index,
      language: lang,
      today: today(),
    });
  });

  gladys.onWidgetGet(WIDGETS.ZONES, async ({ language: lang } = {}) => {
    noteLanguage(lang);
    const zones = registry.list();
    return buildZonesWidget({
      zones,
      configured: configured(),
      summaries: Object.fromEntries(zones.map((zone) => [zone.id, summaryOf(zone)])),
      language: lang,
      today: today(),
    });
  });

  gladys.onWidgetGetImage(async (key) => {
    const parsed = parseImageKey(key);
    const zone = parsed && registry.byId(parsed.zoneId);
    if (!zone) {
      throw new Error(`Unknown image ${key}`);
    }
    const bytes = await zoneImage(zone, parsed.date, parsed.style ?? DEFAULT_STYLE, 'wide');
    return bytes.toString('base64');
  });

  // --- Connection lifecycle ----------------------------------------------------------
  // Each (re)connection resynchronizes; the promise lets the tests wait for it.
  let startup = Promise.resolve();
  gladys.on('connected', () => {
    startup = (async () => {
      applyConfig(gladys.config ?? {});
      lastStatus = null;
      await store.load();
      client.restoreUsage(store.data.usage);
      registry.load(gladys.config ?? {});
      await readHouses();
      try {
        const moved = await registry.followHouses(houses);
        for (const zone of moved) {
          delete store.data.zones[zone.id];
        }
      } catch (err) {
        logger.warn(`Unable to follow the houses: ${err.message}`);
      }
      store.keepZones(registry.list().map((zone) => zone.id));
      await store.pruneImages(registry.list().map((zone) => zone.id));
      await publishDevices();
      await publishStates();
      if (!configured()) {
        await reportStatus(false, all('statusNoCredentials'));
      }
      startTimers();
    })().catch((err) => logger.error('Startup', err));
  });

  // --- Graceful shutdown -------------------------------------------------------------
  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stopped = true;
    clearInterval(tickTimer);
    clearTimeout(firstTimer);
    await store.save();
  });

  return {
    store,
    client,
    registry,
    checkZones,
    publishStates,
    getConfig: () => config,
    whenReady: () => startup,
    stop() {
      stopped = true;
      clearInterval(tickTimer);
      clearTimeout(firstTimer);
    },
  };
}

export { createApp, ACTIONS, SCENE_ACTIONS, CHECK_EVERY_MS, BACKFILL_DAYS };
