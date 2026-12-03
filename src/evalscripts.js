// -----------------------------------------------------------------------------
// The evalscripts run by Sentinel Hub on every pixel of a zone.
//
// Statistics (Statistical API, one interval per day, mosaicking SIMPLE: one
// image per day). The scene classification of Sen2Cor (SCL band) sorts the
// pixels:
//   0 no data, 1 saturated or defective   -> left out of everything
//   3 cloud shadow, 8 / 9 cloud (medium / high probability), 10 thin cirrus
//                                          -> "cloud"
//   11 snow or ice                         -> "snow"
//   every other class (vegetation, bare soil, water, dark area, unclassified)
//                                          -> "land", where the indices count
// Three outputs, each with its own mask (the `dataMask` output lists them in
// the same order):
//   - `cloud`   1 on a cloudy pixel, over the pixels with data: its mean is
//               the cloud cover of the zone that day;
//   - `snow`    1 on a snowy pixel, over the pixels without cloud: its mean
//               is the snow cover of what the satellite saw;
//   - `indices` NDVI = (B08 - B04) / (B08 + B04), vegetation vigour, and
//               NDMI = (B8A - B11) / (B8A + B11), water held by the plants,
//               over the pixels of land without cloud or snow.
//
// Images (Process API, JPEG): natural colours (B04, B03, B02), false colours
// (B08, B04, B03: vegetation in red) or the NDVI on a brown-to-green scale.
// -----------------------------------------------------------------------------

const STATISTICS = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "B8A", "B11", "SCL", "dataMask"] }],
    output: [
      { id: "indices", bands: ["ndvi", "ndmi"], sampleType: "FLOAT32" },
      { id: "snow", bands: ["snow"], sampleType: "FLOAT32" },
      { id: "cloud", bands: ["cloud"], sampleType: "FLOAT32" },
      { id: "dataMask", bands: ["indices", "snow", "cloud"] }
    ]
  };
}
function ratio(a, b) {
  var sum = a + b;
  return sum === 0 ? 0 : (a - b) / sum;
}
function evaluatePixel(s) {
  var valid = s.dataMask === 1 && s.SCL !== 0 && s.SCL !== 1;
  var cloud = s.SCL === 3 || s.SCL === 8 || s.SCL === 9 || s.SCL === 10;
  var snow = s.SCL === 11;
  var clear = valid && !cloud;
  var land = clear && !snow && s.B08 + s.B04 > 0 && s.B8A + s.B11 > 0;
  return {
    indices: [ratio(s.B08, s.B04), ratio(s.B8A, s.B11)],
    snow: [snow ? 1 : 0],
    cloud: [cloud ? 1 : 0],
    dataMask: [land ? 1 : 0, clear ? 1 : 0, valid ? 1 : 0]
  };
}`;

const TRUE_COLOR = `//VERSION=3
function setup() {
  return { input: ["B02", "B03", "B04", "dataMask"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  if (s.dataMask === 0) return [1, 1, 1];
  return [2.5 * s.B04, 2.5 * s.B03, 2.5 * s.B02];
}`;

const FALSE_COLOR = `//VERSION=3
function setup() {
  return { input: ["B03", "B04", "B08", "dataMask"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  if (s.dataMask === 0) return [1, 1, 1];
  return [2.5 * s.B08, 2.5 * s.B04, 2.5 * s.B03];
}`;

const NDVI_COLOR = `//VERSION=3
function setup() {
  return { input: ["B04", "B08", "SCL", "dataMask"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  if (s.dataMask === 0) return [1, 1, 1];
  if (s.SCL === 3 || s.SCL === 8 || s.SCL === 9 || s.SCL === 10) return [0.85, 0.85, 0.85];
  if (s.SCL === 11) return [0.9, 0.95, 1];
  if (s.SCL === 6) return [0.25, 0.45, 0.75];
  var sum = s.B08 + s.B04;
  var ndvi = sum === 0 ? 0 : (s.B08 - s.B04) / sum;
  return colorBlend(ndvi,
    [-0.2, 0, 0.2, 0.4, 0.6, 0.8],
    [[0.55, 0.4, 0.3], [0.75, 0.6, 0.4], [0.93, 0.87, 0.55], [0.6, 0.8, 0.35], [0.25, 0.6, 0.2], [0.05, 0.35, 0.05]]);
}`;

const IMAGE_STYLES = {
  true_color: TRUE_COLOR,
  false_color: FALSE_COLOR,
  ndvi: NDVI_COLOR,
};
const STYLE_KEYS = Object.keys(IMAGE_STYLES);
const DEFAULT_STYLE = 'true_color';

export { STATISTICS, IMAGE_STYLES, STYLE_KEYS, DEFAULT_STYLE };
