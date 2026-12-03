// -----------------------------------------------------------------------------
// Geometry of the watched zones.
//
// A zone is a square centred on a point, its side in meters (250 m to 5 km).
// Sentinel Hub takes the bounds in longitude / latitude (CRS84), and the
// resolution of the Statistical API in units of that CRS: degrees. The
// conversion uses a spherical Earth, plenty for squares of a few kilometers
// (the error stays under one Sentinel-2 pixel).
// -----------------------------------------------------------------------------

// Meters in one degree of latitude (mean Earth radius, 6 371 008.8 m).
const METERS_PER_DEGREE = (2 * Math.PI * 6371008.8) / 360;

// Side of a zone, in meters: the choices of the forms.
const ZONE_SIZES = [250, 500, 1000, 2000, 5000];
const DEFAULT_ZONE_SIZE = 500;

// Native resolution of the visible and near-infrared bands of Sentinel-2.
const PIXEL_METERS = 10;

/**
 * @description Meters in one degree of longitude at a latitude.
 * @param {number} latitude - Degrees.
 * @returns {number} Meters.
 */
function metersPerLongitudeDegree(latitude) {
  return METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
}

/**
 * @description The bounds of a rectangle centred on a point, in CRS84
 * order: [west, south, east, north].
 * @param {number} latitude - Centre latitude (degrees).
 * @param {number} longitude - Centre longitude (degrees).
 * @param {number} width - East-west side (meters).
 * @param {number} [height] - North-south side (meters), the width by default.
 * @returns {number[]} The bounding box.
 * @example
 * bbox(45.76, 4.83, 500); // -> [4.8268, 45.7578, 4.8332, 45.7622]
 */
function bbox(latitude, longitude, width, height = width) {
  const halfLat = height / 2 / METERS_PER_DEGREE;
  const halfLon = width / 2 / metersPerLongitudeDegree(latitude);
  const round = (value) => Math.round(value * 1e7) / 1e7;
  return [
    round(longitude - halfLon),
    round(latitude - halfLat),
    round(longitude + halfLon),
    round(latitude + halfLat),
  ];
}

/**
 * @description The Statistical API resolution of a zone, in degrees: one
 * Sentinel-2 pixel (10 m) on each axis.
 * @param {number} latitude - Degrees.
 * @returns {{ resx: number, resy: number }} The resolution.
 */
function resolution(latitude) {
  return {
    resx: PIXEL_METERS / metersPerLongitudeDegree(latitude),
    resy: PIXEL_METERS / METERS_PER_DEGREE,
  };
}

/**
 * @description Read one coordinate typed in a form: a dot or a comma as
 * decimal separator, an optional degree sign.
 * @param {unknown} raw - The typed value.
 * @returns {number|null} The number, null when it is not one.
 */
function readCoordinate(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const text = String(raw ?? '')
    .trim()
    .replace(/°$/, '')
    .replace(',', '.');
  if (!/^[+-]?\d{1,3}(\.\d+)?$/.test(text)) {
    return null;
  }
  return Number(text);
}

/**
 * @description Read a point typed in a form as "latitude, longitude", the
 * way map applications copy it ("45.7640, 4.8357", "45,7640 4,8357",
 * "45.7640;4.8357").
 * @param {unknown} raw - The typed text.
 * @returns {{ latitude: number, longitude: number }|null} The point, null when
 * the text is not a valid point.
 * @example
 * parsePoint('45.7640, 4.8357'); // -> { latitude: 45.764, longitude: 4.8357 }
 */
function parsePoint(raw) {
  const text = String(raw ?? '').trim();
  if (!text) {
    return null;
  }
  let pieces;
  if (text.includes(';')) {
    pieces = text.split(/\s*;\s*/); // "45,7640; 4,8357"
  } else if (/,\s/.test(text)) {
    pieces = text.split(/\s*,\s+/); // "45.7640, 4.8357", "45,7640, 4,8357"
  } else if (/\s/.test(text)) {
    pieces = text.split(/\s+/); // "45,7640 4,8357"
  } else if (text.includes('.')) {
    pieces = text.split(','); // "45.7640,4.8357"
  } else {
    return null;
  }
  if (pieces.length !== 2) {
    return null;
  }
  const latitude = readCoordinate(pieces[0]);
  const longitude = readCoordinate(pieces[1]);
  if (!isValidPoint(latitude, longitude)) {
    return null;
  }
  return { latitude, longitude };
}

/**
 * @description Whether a point exists and lies where Sentinel-2 looks:
 * the satellites cover the land between 56° S and 84° N.
 * @param {unknown} latitude - Degrees.
 * @param {unknown} longitude - Degrees.
 * @returns {boolean} True for a valid point.
 */
function isValidPoint(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -56 &&
    latitude <= 84 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * @description A point written for the user, 5 decimals (about 1 m).
 * @param {number} latitude - Degrees.
 * @param {number} longitude - Degrees.
 * @returns {string} "45.76400, 4.83570".
 */
const formatPoint = (latitude, longitude) => `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

export {
  METERS_PER_DEGREE,
  ZONE_SIZES,
  DEFAULT_ZONE_SIZE,
  PIXEL_METERS,
  bbox,
  resolution,
  readCoordinate,
  parsePoint,
  isValidPoint,
  formatPoint,
};
