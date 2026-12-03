// -----------------------------------------------------------------------------
// Dashboard widgets.
//
//   view    the last clear image of a zone in the 16:9 frame (the zone in the
//           middle, its surroundings on the sides), with its vegetation,
//           moisture and age; colours chosen in the settings
//   season  the NDVI and / or NDMI of a zone over 3, 6 or 12 months
//   zones   every zone on one card: its vegetation and its last clear day
//
// Contents are built from what the integration already read: a widget never
// calls the Statistical API. The image of `view` is downloaded once per zone,
// day and style (Process API), then served from /data. Every card carries
// the credit the Copernicus licence asks for.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { t, formatDay, formatDecimal, relativeDays } from './i18n.js';
import { vegetationClass, moistureLevel, hasSnow } from './sentinel.js';
import { STYLE_KEYS, DEFAULT_STYLE } from './evalscripts.js';

const WIDGETS = { VIEW: 'view', SEASON: 'season', ZONES: 'zones' };
const TTL = 3600;
const PERIODS = [3, 6, 12];
const DEFAULT_PERIOD = 6;
const INDEXES = ['ndvi', 'ndmi', 'both'];

const VEGETATION_COLORS = {
  bare: WIDGET_COLORS.NEUTRAL,
  sparse: WIDGET_COLORS.WARNING,
  moderate: WIDGET_COLORS.INFO,
  dense: WIDGET_COLORS.SUCCESS,
};
const MOISTURE_COLORS = {
  very_dry: WIDGET_COLORS.DANGER,
  dry: WIDGET_COLORS.WARNING,
  normal: WIDGET_COLORS.SUCCESS,
  wet: WIDGET_COLORS.INFO,
};

// Image keys: s2-<zone>-<yyyymmdd>-<style>, the style written short.
const STYLE_CODES = { true_color: 'tc', false_color: 'fc', ndvi: 'nd' };
const IMAGE_KEY = /^s2-([0-9a-f]{8})-(\d{4})(\d{2})(\d{2})-(tc|fc|nd)$/;

/**
 * @description The image key of a zone, day and style.
 * @param {string} zoneId - Zone id.
 * @param {string} date - YYYY-MM-DD.
 * @param {string} style - Image style.
 * @returns {string} The key.
 */
const imageKey = (zoneId, date, style) =>
  `s2-${zoneId}-${date.replaceAll('-', '')}-${STYLE_CODES[style]}`;

/**
 * @description Read an image key.
 * @param {string} key - The key.
 * @returns {{ zoneId: string, date: string, style: string }|null} Its parts.
 */
function parseImageKey(key) {
  const match = IMAGE_KEY.exec(String(key ?? ''));
  if (!match) return null;
  const style = Object.keys(STYLE_CODES).find((name) => STYLE_CODES[name] === match[5]);
  return { zoneId: match[1], date: `${match[2]}-${match[3]}-${match[4]}`, style };
}

const credit = (date, language) => ({
  type: 'text',
  variant: 'caption',
  text: t('credit', language, { year: (date ?? '').slice(0, 4) || new Date().getUTCFullYear() }),
});

const message = (text) => ({
  ttl_seconds: TTL,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description An index tile.
 * @param {string} label - TEXTS key of the label.
 * @param {number|null} value - The index.
 * @param {string|null} color - The colour.
 * @param {string} language - Language.
 * @returns {object|null} The tile, null without value.
 */
function indexTile(label, value, color, language) {
  if (value === null || value === undefined) return null;
  return {
    type: 'value',
    label: t(label, language),
    value: formatDecimal(value, language),
    ...(color ? { color } : {}),
  };
}

/**
 * @description What every widget needs before its own content: the reason it
 * has nothing to show, or the zone.
 * @param {object} context - `{ zones, configured, zone, language }`.
 * @returns {object|null} An empty-state content, or null when the zone is there.
 */
function emptyState({ zones, configured, zone, language }) {
  if (!configured) return message(t('emptyNoCredentials', language));
  if (zones.length === 0) return message(t('emptyNoZone', language));
  if (!zone) return message(t('emptyNoDevice', language));
  return null;
}

/**
 * @description The "view" widget.
 * @param {object} context - `{ zones, configured, zone, summary, style, language, today }`.
 * @returns {object} The content.
 */
function buildViewWidget({ zones, configured, zone, summary, style, language }) {
  const empty = emptyState({ zones, configured, zone, language });
  if (empty) return empty;
  const clear = summary?.clear;
  if (!clear) {
    return message(t('emptyNoClear', language, { name: zone.name }));
  }
  const imageStyle = STYLE_KEYS.includes(style) ? style : DEFAULT_STYLE;
  const vegetation = vegetationClass(summary.ndvi);
  const moisture = moistureLevel(summary.ndmi);
  const day = formatDay(clear.date, language);
  const components = [
    {
      type: 'text',
      variant: 'heading',
      text: t('viewHeading', language, { name: zone.name, date: day }),
    },
    indexTile('tileNdvi', summary.ndvi, vegetation && VEGETATION_COLORS[vegetation], language),
    indexTile('tileNdmi', summary.ndmi, moisture && MOISTURE_COLORS[moisture], language),
    {
      type: 'value',
      label: t('tileImage', language),
      value:
        summary.daysSinceClear <= 1
          ? relativeDays(summary.daysSinceClear, language)
          : t('daysShort', language, { n: summary.daysSinceClear }),
    },
    hasSnow(summary.snow)
      ? {
          type: 'value',
          label: t('tileSnow', language),
          value: Math.round(summary.snow),
          unit: '%',
        }
      : null,
    {
      type: 'image',
      key: imageKey(zone.id, clear.date, imageStyle),
      alt: t('imageAlt', language, {
        name: zone.name,
        date: day,
        style: t(`style_${imageStyle}`, language),
      }),
      fit: 'cover',
    },
    credit(clear.date, language),
  ];
  return { ttl_seconds: TTL, components: components.filter(Boolean) };
}

/**
 * @description The "season" widget.
 * @param {object} context - `{ zones, configured, zone, summary, history, maxCloud, months, index, language, today }`.
 * @returns {object} The content.
 */
function buildSeasonWidget({
  zones,
  configured,
  zone,
  summary,
  history,
  maxCloud,
  months,
  index,
  language,
  today,
}) {
  const empty = emptyState({ zones, configured, zone, language });
  if (empty) return empty;
  const period = PERIODS.includes(Number(months)) ? Number(months) : DEFAULT_PERIOD;
  const which = INDEXES.includes(index) ? index : 'ndvi';
  const start = new Date(Date.parse(`${today}T00:00:00Z`));
  start.setUTCMonth(start.getUTCMonth() - period);
  const from = start.toISOString().slice(0, 10);
  const clear = (history ?? []).filter((entry) => entry.cloud <= maxCloud && entry.date >= from);
  const series = [];
  for (const key of which === 'both' ? ['ndvi', 'ndmi'] : [which]) {
    const points = clear
      .filter((entry) => entry.date && entry[key] !== null && entry[key] !== undefined)
      .map((entry) => ({ t: `${entry.date}T00:00:00.000Z`, v: entry[key] }))
      .slice(-300);
    if (points.length) {
      series.push({ name: t(key === 'ndvi' ? 'seriesNdvi' : 'seriesNdmi', language), points });
    }
  }
  if (series.length === 0) {
    return message(t('emptyNoSeason', language, { name: zone.name }));
  }
  const vegetation = vegetationClass(summary?.ndvi);
  const moisture = moistureLevel(summary?.ndmi);
  const components = [
    indexTile(
      'tileNdvi',
      summary?.ndvi ?? null,
      vegetation && VEGETATION_COLORS[vegetation],
      language,
    ),
    indexTile('tileNdmi', summary?.ndmi ?? null, moisture && MOISTURE_COLORS[moisture], language),
    { type: 'value', label: t('tileClearCount', language), value: clear.length },
    {
      type: 'chart',
      chart_type: 'line',
      title: t('seasonTitle', language, { name: zone.name, months: period }).slice(0, 40),
      series,
    },
    credit(summary?.clear?.date ?? today, language),
  ];
  return { ttl_seconds: TTL, components: components.filter(Boolean) };
}

/**
 * @description The "zones" widget.
 * @param {object} context - `{ zones, configured, summaries, language, today }`.
 * @returns {object} The content.
 */
function buildZonesWidget({ zones, configured, summaries, language, today }) {
  if (!configured) return message(t('emptyNoCredentials', language));
  if (zones.length === 0) return message(t('emptyNoZone', language));
  const items = zones.slice(0, 10).map((zone) => {
    const summary = summaries[zone.id];
    const clear = summary?.clear;
    if (!clear) {
      return {
        label: zone.name,
        value: t('waiting', language),
        color: WIDGET_COLORS.NEUTRAL,
        icon: 'map-pin',
      };
    }
    const vegetation = vegetationClass(summary.ndvi);
    const date = formatDay(clear.date, language);
    const value = hasSnow(summary.snow)
      ? `${t('snowRow', language, { n: Math.round(summary.snow) })} · ${date}`
      : t('zoneRow', language, {
          vegetation: vegetation ? t(`vegetation_${vegetation}`, language) : '—',
          date,
        });
    return {
      label: zone.name,
      value: value.slice(0, 40),
      color: hasSnow(summary.snow)
        ? WIDGET_COLORS.INFO
        : vegetation
          ? VEGETATION_COLORS[vegetation]
          : WIDGET_COLORS.NEUTRAL,
      icon: 'map-pin',
    };
  });
  const latest = Object.values(summaries)
    .map((summary) => summary?.clear?.date)
    .filter(Boolean)
    .sort()
    .pop();
  return {
    ttl_seconds: TTL,
    components: [{ type: 'status', items }, credit(latest ?? today, language)],
  };
}

export {
  WIDGETS,
  TTL,
  PERIODS,
  INDEXES,
  imageKey,
  parseImageKey,
  buildViewWidget,
  buildSeasonWidget,
  buildZonesWidget,
};
