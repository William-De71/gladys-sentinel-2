// -----------------------------------------------------------------------------
// Configuration of the Sentinel-2 integration.
//
// Fields of the config_schema:
//   - `client_id` / `client_secret`  the OAuth client of the Copernicus Data
//                    Space (Sentinel Hub dashboard, User settings);
//   - `max_cloud`    the highest cloud cover of a clear image (%);
//   - `ndvi_change`  the NDVI change that fires "Vegetation changed";
//   - `image_style`  the colours of the camera image of the zones;
//   - `language`     language of the texts Gladys does not ask for in a
//                    language (feature names): `auto` follows the language of
//                    the last widget request, and guesses it from the
//                    timezone of Gladys until a widget is shown.
//
// Internal keys, outside the config_schema (stored by setConfig in the
// Gladys database, so they follow the Gladys backups):
//   - `zones`          the registry of the zones (see zones.js);
//   - `last_language`  language of the last widget request.
// -----------------------------------------------------------------------------

import { isLanguage } from './i18n.js';
import { STYLE_KEYS, DEFAULT_STYLE } from './evalscripts.js';

const MAX_CLOUD = { options: [5, 10, 20, 30, 50], default: 20 };
const NDVI_CHANGE = { options: [0.05, 0.1, 0.15, 0.2], default: 0.1 };
const AUTO_LANGUAGE = 'auto';
const INTERNAL_KEYS = { zones: 'zones', language: 'last_language' };

/**
 * @description Read one of the options of a select, falling back on its default.
 * @param {unknown} raw - The raw value (options arrive as strings).
 * @param {{ options: number[], default: number }} choices - The choices.
 * @returns {number} The value.
 */
function readChoice(raw, choices) {
  const value = Number(raw);
  return choices.options.includes(value) ? value : choices.default;
}

/**
 * @description Normalize the raw config object from the host API.
 * @param {object} [rawConfig] - The raw config values.
 * @returns {object} `{ clientId, clientSecret, maxCloud, ndviChange, imageStyle, language }`.
 * @example
 * normalizeConfig({ client_id: 'sh-1234', max_cloud: '10' });
 */
function normalizeConfig(rawConfig = {}) {
  const config = rawConfig ?? {};
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  return {
    clientId: text(config.client_id),
    clientSecret: text(config.client_secret),
    maxCloud: readChoice(config.max_cloud, MAX_CLOUD),
    ndviChange: readChoice(config.ndvi_change, NDVI_CHANGE),
    imageStyle: STYLE_KEYS.includes(config.image_style) ? config.image_style : DEFAULT_STYLE,
    language: isLanguage(config.language) ? config.language : AUTO_LANGUAGE,
  };
}

// Timezones of the countries speaking one of the languages of the
// integration; any other one is English. A guess for the first devices only:
// the first widget shown gives the real language.
const TIMEZONE_LANGUAGES = {
  fr: [
    'Europe/Paris',
    'Europe/Monaco',
    'Europe/Brussels',
    'Europe/Luxembourg',
    'Indian/Reunion',
    'Indian/Mayotte',
    'America/Guadeloupe',
    'America/Martinique',
    'America/Cayenne',
    'America/Miquelon',
    'Pacific/Noumea',
    'Pacific/Tahiti',
    'America/Montreal',
    'Africa/Abidjan',
    'Africa/Dakar',
    'Africa/Casablanca',
    'Africa/Algiers',
    'Africa/Tunis',
  ],
  de: ['Europe/Berlin', 'Europe/Busingen', 'Europe/Vienna', 'Europe/Zurich', 'Europe/Vaduz'],
  es: [
    'Europe/Madrid',
    'Atlantic/Canary',
    'Africa/Ceuta',
    'America/Mexico_City',
    'America/Bogota',
    'America/Lima',
    'America/Santiago',
    'America/Caracas',
    'America/Montevideo',
    'America/Asuncion',
    'America/La_Paz',
    'America/Guayaquil',
    'America/Havana',
    'America/Panama',
    'America/Costa_Rica',
    'America/Guatemala',
    'America/El_Salvador',
    'America/Tegucigalpa',
    'America/Managua',
    'America/Santo_Domingo',
    'America/Puerto_Rico',
  ],
};

/**
 * @description The language of the texts guessed from a timezone, before
 * any widget was shown.
 * @param {string} timezone - IANA timezone of Gladys.
 * @returns {string} en, fr, de or es.
 * @example
 * guessLanguage('Europe/Paris'); // -> 'fr'
 */
function guessLanguage(timezone) {
  const zone = String(timezone ?? '');
  if (zone.startsWith('America/Argentina/')) return 'es';
  const found = Object.entries(TIMEZONE_LANGUAGES).find(([, zones]) => zones.includes(zone));
  return found ? found[0] : 'en';
}

/**
 * @description Read the stored language of the last widget request.
 * @param {object} [rawConfig] - The raw config values.
 * @param {string} fallback - The language to keep when nothing valid is stored.
 * @returns {string} The language.
 */
function readLanguage(rawConfig, fallback) {
  const language = (rawConfig ?? {})[INTERNAL_KEYS.language];
  return isLanguage(language) ? language : fallback;
}

export {
  MAX_CLOUD,
  NDVI_CHANGE,
  AUTO_LANGUAGE,
  INTERNAL_KEYS,
  normalizeConfig,
  guessLanguage,
  readLanguage,
};
