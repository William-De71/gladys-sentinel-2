// -----------------------------------------------------------------------------
// Entry point of the Sentinel-2 external integration.
//
// Brings the Copernicus Sentinel-2 satellites into Gladys, through the
// Sentinel Hub APIs of the Copernicus Data Space Ecosystem (free account and
// OAuth client): for each zone the user declares (a house, a garden, a field),
//   - a device: the last clear satellite image as a camera, the vegetation
//     (NDVI), the water in the plants (NDMI), the snow cover, the clouds of
//     the last pass and the age of the last clear image (src/device.js);
//   - scene triggers: new clear image, vegetation changed, moisture level
//     changed, snow appeared or melted;
//   - a scene action: read a zone;
//   - dashboard widgets: satellite view, season, zones.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const gladys = new GladysIntegration();
createApp(gladys);

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Sentinel-2 integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
