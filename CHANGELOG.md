# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-03

### Added

- Watched zones declared with the configuration buttons (add, edit, remove, list, up to 10): a square of 250 m to 5 km centred on a house of Gladys (it follows the house) or on a typed point.
- One device per zone: the last clear Sentinel-2 image as a camera (natural colours, false colours or an NDVI map), the vegetation (NDVI), the water held by the plants (NDMI), the snow cover, the clouds of the last pass and the days since a clear image.
- The past year of each zone read in one request when it is added, then every 6 hours from the last pass; passes counted as clear under a cloud limit of your choice.
- Scene triggers: new clear satellite image, vegetation changed (decline or growth beyond a threshold), plant moisture level changed (very dry, dry, normal, moist), snow appeared or melted.
- Scene action: read a zone, with its last clear values, after a fresh reading if asked.
- Dashboard widgets: the satellite view of a zone with its indices, the season of a zone (NDVI and NDMI over 3 to 12 months) and all the zones on one card.
- Cloud transport: the Sentinel Hub APIs of the Copernicus Data Space Ecosystem with your free account and OAuth client; images kept in /data, a few hundred requests a month per zone at most.
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-sentinel-2/releases/tag/v0.1.0
