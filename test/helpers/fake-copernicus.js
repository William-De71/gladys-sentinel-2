// The fake Copernicus Data Space of the tests: the token endpoint, the
// Statistical API and the Process API, answered from memory, in the formats
// of the Sentinel Hub documentation (no network).

import { readFileSync } from 'node:fs';
import { TOKEN_URL, API_URL } from '../../src/copernicus.js';

const SQUARE = readFileSync(new URL('../fixtures/square.jpg', import.meta.url));
const WIDE = readFileSync(new URL('../fixtures/wide.jpg', import.meta.url));

/**
 * @description A JWT whose `exp` claim is the given time (not signed: the
 * client only reads the claim).
 * @param {number} exp - Expiry, Unix seconds.
 * @returns {string} The token.
 */
function jwt(exp) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ exp, azp: 'sh-test' })}.signature`;
}

/**
 * @description The stats block of one band, like Sentinel Hub writes it.
 * @param {number} mean - The mean.
 * @param {number} total - Pixels of the bounding box.
 * @param {number} counted - Pixels the mask kept.
 * @returns {object} `{ stats }`.
 */
const band = (mean, total, counted) => ({
  stats: {
    min: mean,
    max: mean,
    mean: counted === 0 ? 'NaN' : mean,
    stDev: 0,
    sampleCount: total,
    noDataCount: total - counted,
  },
});

/**
 * @description A Statistical API answer for some days.
 * @param {object[]} days - `{ date, cloud, snow, ndvi, ndmi, coverage, land }`
 *   (fractions 0-1; coverage and land default to 1 and 1 - cloud - snow).
 * @returns {object} The answer.
 */
function statisticsAnswer(days) {
  const total = 2500;
  return {
    data: days.map((day) => {
      const valid = Math.round(total * (day.coverage ?? 1));
      const clear = Math.round(valid * (1 - (day.cloud ?? 0)));
      const land = Math.round(day.land ?? clear * (1 - (day.snow ?? 0)));
      return {
        interval: { from: `${day.date}T00:00:00Z`, to: `${day.date}T23:59:59Z` },
        outputs: {
          cloud: { bands: { cloud: band(day.cloud ?? 0, total, valid) } },
          snow: { bands: { snow: band(day.snow ?? 0, total, clear) } },
          indices: {
            bands: {
              ndvi: band(day.ndvi ?? 0, total, land),
              ndmi: band(day.ndmi ?? 0, total, land),
            },
          },
        },
      };
    }),
    status: 'OK',
  };
}

/**
 * @description The fake: a fetch and what it received.
 * @param {object} [options] - Options.
 * @param {Function} [options.days] - `(request) => days` of the next statistics answer.
 * @param {Function} [options.now] - `() => ms`, for the token expiry.
 * @returns {object} `{ fetch, calls, statistics, images, failNext, tokens }`.
 */
function createFakeCopernicus({ days = () => [], now = Date.now } = {}) {
  const calls = [];
  const failures = [];
  const fake = {
    calls,
    tokens: 0,
    get statistics() {
      return calls
        .filter((call) => call.url === `${API_URL}/statistics/v1`)
        .map((call) => call.body);
    },
    get images() {
      return calls.filter((call) => call.url === `${API_URL}/process/v1`).map((call) => call.body);
    },
    /**
     * @description Answer the next request of a URL with an error.
     * @param {string} url - TOKEN_URL or an API URL.
     * @param {number} status - HTTP status.
     * @param {object} [body] - JSON body.
     * @param {object} [headers] - Headers.
     */
    failNext(url, status, body = {}, headers = {}) {
      failures.push({ url, status, body, headers });
    },
    days,
    async fetch(url, init = {}) {
      const body =
        init.body && init.headers?.['content-type'] === 'application/json'
          ? JSON.parse(init.body)
          : init.body;
      calls.push({ url, method: init.method, headers: init.headers, body });
      const failure = failures.findIndex((entry) => entry.url === url);
      if (failure >= 0) {
        const [entry] = failures.splice(failure, 1);
        return new Response(JSON.stringify(entry.body), {
          status: entry.status,
          headers: { 'content-type': 'application/json', ...entry.headers },
        });
      }
      if (url === TOKEN_URL) {
        const form = new URLSearchParams(init.body);
        if (form.get('client_id') !== 'sh-test' || form.get('client_secret') !== 'secret') {
          return Response.json(
            { error: 'invalid_client', error_description: 'Invalid client credentials' },
            { status: 401 },
          );
        }
        fake.tokens += 1;
        return Response.json({
          access_token: jwt(Math.floor(now() / 1000) + 600),
          expires_in: 600,
          token_type: 'Bearer',
        });
      }
      if (!String(init.headers?.authorization ?? '').startsWith('Bearer ')) {
        return Response.json({ error: { status: 401, reason: 'Unauthorized' } }, { status: 401 });
      }
      if (url === `${API_URL}/statistics/v1`) {
        return Response.json(statisticsAnswer(fake.days(body)));
      }
      if (url === `${API_URL}/process/v1`) {
        const bytes = body.output.width === body.output.height ? SQUARE : WIDE;
        return new Response(bytes, { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      return new Response('not found', { status: 404 });
    },
  };
  return fake;
}

export { SQUARE, WIDE, jwt, statisticsAnswer, createFakeCopernicus };
