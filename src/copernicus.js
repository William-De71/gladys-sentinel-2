// -----------------------------------------------------------------------------
// HTTP client of the Sentinel Hub APIs of the Copernicus Data Space
// Ecosystem (https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/).
//
//   - token       POST identity.dataspace.copernicus.eu/.../token, OAuth2
//                 client credentials of an OAuth client the user creates in
//                 the Sentinel Hub dashboard. The token lifetime is in its
//                 `exp` claim: it is reused until a minute before.
//   - statistics  POST sh.dataspace.copernicus.eu/statistics/v1, JSON.
//   - process     POST sh.dataspace.copernicus.eu/process/v1, image bytes.
//
// A 401 of the APIs drops the token and asks a new one, once. Every failure
// becomes a CopernicusError of one kind, so the app knows what to tell the
// user and when to try again:
//   credentials  the OAuth client was refused (wrong id or secret, deleted or
//                expired client)
//   quota        403: monthly processing units or requests spent, or access
//                refused
//   rate         429: too many requests per minute (Retry-After honoured)
//   request      another 4xx: a request Sentinel Hub cannot run
//   server       5xx
//   network      no answer, timeout
//
// The free plan of a Copernicus General user: 10 000 processing units and
// 10 000 requests a month, 300 of each per minute (Quotas & Limitations page).
// The client counts the requests of the month for the diagnostic.
// -----------------------------------------------------------------------------

const TOKEN_URL =
  'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';
const API_URL = 'https://sh.dataspace.copernicus.eu';
const TIMEOUT_MS = 60_000;
const TOKEN_MARGIN_MS = 60_000;

class CopernicusError extends Error {
  /**
   * @param {string} kind - credentials, quota, rate, request, server, network.
   * @param {string} message - What happened (English, for the logs).
   * @param {object} [details] - `{ status, retryAfter }` (retryAfter in ms).
   */
  constructor(kind, message, { status = null, retryAfter = null } = {}) {
    super(message);
    this.name = 'CopernicusError';
    this.kind = kind;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/**
 * @description The expiry of an access token, from its `exp` claim, else
 * from `expires_in`, else five minutes.
 * @param {object} body - The token response.
 * @param {number} now - Current time (ms).
 * @returns {number} Expiry time (ms).
 */
function tokenExpiry(body, now) {
  try {
    const payload = JSON.parse(
      Buffer.from(String(body.access_token).split('.')[1], 'base64url').toString('utf8'),
    );
    if (Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
  } catch {
    // An opaque token: fall back on expires_in.
  }
  const seconds = Number(body.expires_in);
  return now + (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
}

/**
 * @description The message of a Sentinel Hub error body
 * (`{ error: { status, reason, message, code } }`), or of an OAuth one
 * (`{ error, error_description }`), cut to 300 characters.
 * @param {string} text - The response body.
 * @returns {string} The message, empty when there is none.
 */
function errorMessage(text) {
  try {
    const body = JSON.parse(text);
    const error = body?.error;
    const message =
      typeof error === 'object' && error !== null
        ? [error.message, error.code].filter(Boolean).join(' ')
        : [error, body?.error_description].filter(Boolean).join(': ');
    return String(message).slice(0, 300);
  } catch {
    return String(text ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
  }
}

/**
 * @description Retry-After of a response, in ms (seconds or an HTTP date).
 * @param {object} response - The fetch response.
 * @param {number} now - Current time (ms).
 * @returns {number|null} The delay, null when absent.
 */
function retryAfter(response, now) {
  const raw = response.headers?.get?.('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

/**
 * @description The kind of a failed API response.
 * @param {number} status - HTTP status.
 * @returns {string} The kind.
 */
function kindOf(status) {
  if (status === 401) return 'credentials';
  if (status === 403) return 'quota';
  if (status === 429) return 'rate';
  if (status >= 500) return 'server';
  return 'request';
}

/**
 * @description The month of a time, "YYYY-MM" (UTC).
 * @param {number} time - ms.
 * @returns {string} The month.
 */
const monthOf = (time) => new Date(time).toISOString().slice(0, 7);

/**
 * @description The Copernicus client.
 * @param {object} options - Options.
 * @param {Function} options.credentials - `() => ({ clientId, clientSecret })`.
 * @param {Function} [options.fetch] - fetch (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {number} [options.timeout] - Request timeout (ms).
 * @param {object} [options.usage] - `{ month, requests }`, the counter to resume.
 * @returns {object} The client.
 */
function createCopernicusClient({
  credentials,
  fetch = globalThis.fetch,
  now = Date.now,
  timeout = TIMEOUT_MS,
  usage = {},
}) {
  let token = null; // { value, expires, key }
  let pending = null;
  const counter = {
    month: typeof usage.month === 'string' ? usage.month : monthOf(now()),
    requests: Number.isInteger(usage.requests) ? usage.requests : 0,
  };

  const count = () => {
    const month = monthOf(now());
    if (month !== counter.month) {
      counter.month = month;
      counter.requests = 0;
    }
    counter.requests += 1;
  };

  const send = async (url, init) => {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
    } catch (err) {
      const reason =
        err?.name === 'TimeoutError' ? `no answer within ${timeout / 1000} s` : err.message;
      throw new CopernicusError('network', `Copernicus Data Space unreachable: ${reason}`);
    }
  };

  const fetchToken = async () => {
    const { clientId, clientSecret } = credentials();
    if (!clientId || !clientSecret) {
      throw new CopernicusError('credentials', 'No OAuth client configured');
    }
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });
    const response = await send(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: body.toString(),
    });
    const text = await response.text();
    if (!response.ok) {
      // 400 invalid_client / unauthorized_client, 401: the client is refused.
      const kind =
        response.status === 400 || response.status === 401
          ? 'credentials'
          : kindOf(response.status);
      throw new CopernicusError(
        kind,
        `Token refused (HTTP ${response.status}): ${errorMessage(text)}`,
        {
          status: response.status,
          retryAfter: retryAfter(response, now()),
        },
      );
    }
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new CopernicusError('server', 'The token answer is not JSON');
    }
    if (typeof json.access_token !== 'string' || !json.access_token) {
      throw new CopernicusError('server', 'The token answer holds no access_token');
    }
    return {
      value: json.access_token,
      expires: tokenExpiry(json, now()),
      key: `${clientId}\u0000${clientSecret}`,
    };
  };

  const accessToken = async () => {
    const { clientId, clientSecret } = credentials();
    const key = `${clientId}\u0000${clientSecret}`;
    if (token && token.key === key && token.expires - TOKEN_MARGIN_MS > now()) {
      return token.value;
    }
    if (!pending) {
      pending = fetchToken().finally(() => {
        pending = null;
      });
    }
    token = await pending;
    return token.value;
  };

  /**
   * @description POST a JSON request to a Sentinel Hub API.
   * @param {string} path - "/statistics/v1" or "/process/v1".
   * @param {object} payload - The request body.
   * @param {string} accept - The Accept header.
   * @returns {Promise<object>} The fetch response (ok).
   */
  const post = async (path, payload, accept) => {
    for (let attempt = 0; ; attempt += 1) {
      const bearer = await accessToken();
      count();
      const response = await send(`${API_URL}${path}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${bearer}`,
          'content-type': 'application/json',
          accept,
        },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        return response;
      }
      const text = await response.text().catch(() => '');
      if (response.status === 401 && attempt === 0) {
        token = null; // expired or revoked early: one new token
        continue;
      }
      throw new CopernicusError(
        kindOf(response.status),
        `Sentinel Hub ${path} refused (HTTP ${response.status}): ${errorMessage(text)}`,
        { status: response.status, retryAfter: retryAfter(response, now()) },
      );
    }
  };

  return {
    /** @returns {Promise<void>} Resolves when the OAuth client gives a token. */
    async checkCredentials() {
      token = null;
      await accessToken();
    },

    /**
     * @description Run a Statistical API request.
     * @param {object} payload - The request.
     * @returns {Promise<object>} The JSON answer.
     */
    async statistics(payload) {
      const response = await post('/statistics/v1', payload, 'application/json');
      try {
        return await response.json();
      } catch {
        throw new CopernicusError('server', 'The statistics answer is not JSON');
      }
    },

    /**
     * @description Run a Process API request for one JPEG image.
     * @param {object} payload - The request.
     * @returns {Promise<Buffer>} The image bytes.
     */
    async process(payload) {
      const response = await post('/process/v1', payload, 'image/jpeg');
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
        throw new CopernicusError('server', 'The process answer is not a JPEG image');
      }
      return bytes;
    },

    /** @returns {{ month: string, requests: number }} The requests of the month. */
    usage: () => ({ month: counter.month, requests: counter.requests }),

    /**
     * @description Resume the counter kept in /data (same month only).
     * @param {object} [saved] - `{ month, requests }`.
     */
    restoreUsage(saved) {
      if (saved?.month === monthOf(now()) && Number.isInteger(saved.requests)) {
        counter.month = saved.month;
        counter.requests = Math.max(counter.requests, saved.requests);
      }
    },

    /** Forget the token (new credentials). */
    reset() {
      token = null;
    },
  };
}

export { TOKEN_URL, API_URL, CopernicusError, createCopernicusClient, tokenExpiry, errorMessage };
