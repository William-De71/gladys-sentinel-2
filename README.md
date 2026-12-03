# Gladys Sentinel-2

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-sentinel-2?sort=semver)](https://github.com/William-De71/gladys-sentinel-2/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-sentinel-2/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-sentinel-2/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Sentinel-2 for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for the **Copernicus Sentinel-2** satellites: a satellite view of your garden, a field or a holiday home, with its vegetation (NDVI), the water held by its plants (NDMI), its snow and its clouds, as devices, scene triggers and dashboard widgets. It reads the Sentinel Hub APIs of the Copernicus Data Space Ecosystem with your free account.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Community integration, not affiliated with nor endorsed by the European Union, the European Space Agency or the Copernicus programme.

## Features

- **Zones** declared with configuration buttons (add, edit, remove, list; up to 10): a square of 250 m to 5 km centred on a **house of Gladys** (it follows the house) or on a typed point.
- **One device per zone**: the last clear image as a **camera** (natural colours, false colours or NDVI map), the **vegetation (NDVI)**, the **plant moisture (NDMI)**, the **snow cover**, the **clouds of the last pass** and the **days since a clear image**.
- **Scene triggers**: new clear satellite image, vegetation changed (decline or growth), plant moisture level changed, snow appeared or melted.
- **Scene action**: read a zone (its last clear values, after a fresh reading if asked).
- **Dashboard widgets**: satellite view, vegetation season (NDVI and NDMI over 3 to 12 months), satellite zones.
- **Quota-friendly**: the past year read in one request, then one request per zone every 6 hours; images downloaded once and kept in `/data`.
- English, French, German and Spanish everywhere.

## How it works

![Architecture: Gladys talks to the integration container, which reads the Sentinel Hub APIs of the Copernicus Data Space over the internet (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[gladys-sentinel-2 container]
  I -->|HTTPS, client credentials| T[identity.dataspace.copernicus.eu<br/>OAuth token]
  I -->|HTTPS, Bearer token| S[sh.dataspace.copernicus.eu<br/>statistics/v1, process/v1]
  I --- D[(/data<br/>history, events seen, images)]
```

For each zone, one request to the **Statistical API** reads every pass of the satellites over a period, one interval per day: the evalscript sorts the pixels with the scene classification of Sen2Cor (clouds and their shadows, snow, the rest) and computes three outputs with their own masks: the cloud cover over the zone, the snow over what was seen, and the mean **NDVI** `(B08 − B04) / (B08 + B04)` and **NDMI** `(B8A − B11) / (B8A + B11)` over the land without cloud or snow. A pass counts when the satellite saw at least half of the zone, and is **clear** when its clouds stay under your limit. For a new clear day, one request to the **Process API** downloads a JPEG of the zone for its camera; the widget asks for a 16:9 picture of the zone with its surroundings the first time it shows it. A new clear day is compared with the previous one to fire the scene triggers.

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant C as Copernicus Data Space
  U->>G: "Add a zone" (house or point, size)
  G->>I: action add_zone
  I->>G: discovered device "Garden (satellite)"
  I->>C: statistics, past 370 days (one request)
  I->>C: image of the last clear day
  U->>G: creates the device
  G->>I: device-created
  I->>G: states (NDVI, NDMI, snow, clouds, age) + camera image
  loop every 6 hours
    I->>C: statistics since the last pass
    I->>C: image of a new clear day
    I->>G: states, camera image, scene events
  end
```

### Transport

Cloud only (badge "cloud" in the catalog): the integration reads the Sentinel Hub APIs of the Copernicus Data Space over the internet with your OAuth client. The coordinates of your zones leave your network for Copernicus.

## Devices and features

| Feature                  | Category / type    | Unit | Range   |
| ------------------------ | ------------------ | ---- | ------- |
| Satellite image          | camera / image     |      |         |
| Vegetation (NDVI)        | unknown / unknown  |      | -1 to 1 |
| Plant moisture (NDMI)    | unknown / unknown  |      | -1 to 1 |
| Snow cover               | unknown / unknown  | %    | 0-100   |
| Clouds at the last pass  | unknown / unknown  | %    | 0-100   |
| Days since a clear image | duration / integer | days | 0-3650  |

Gladys has no category for a vegetation index: `unknown` shows the value with its name and its history. The indices and the snow come from the last clear pass, the clouds from the last pass; a value the satellite could not read keeps its previous state.

## Scene triggers, actions and widgets

![The three widgets: satellite view of a garden, the NDVI and NDMI over a year, and three zones (generated illustration, not a screenshot)](docs/assets/widgets.en.png)

The image of the satellite view is a synthetic drawing (`docs/illustrations/sample.py`), not satellite data; the values are fictitious.

- **New clear satellite image** (`new_image`): zone, day, NDVI, NDMI, snow, clouds. The image is already on the camera: the "send camera image" action of Gladys can send it.
- **Vegetation changed** (`vegetation_change`, filter decline / growth): the NDVI moved by the configured threshold since the previous clear image; previous NDVI, change, days between.
- **Plant moisture changed** (`moisture_level_changed`, filter very dry / dry / normal / moist).
- **Snow appeared or melted** (`snow_changed`): at least 30 % of what the satellite saw.
- **Read a satellite zone** (scene action `read_zone`): day, NDVI, NDMI, snow, clouds, days since a clear image, moisture level, vegetation class.
- Widgets **Satellite view**, **Vegetation season**, **Satellite zones**; each carries the credit "Contains modified Copernicus Sentinel data [year]".

Examples: when the garden moisture becomes "very dry" → send "The garden is thirsty"; when a new clear image of the field arrives → send the camera image on Telegram; when the snow melts at the chalet → frost protection for its heating.

## Requirements

- Gladys Assistant **5.3.0** or later (widgets and scene triggers of external integrations, catalog keywords). Older instances cannot install the integration.
- A free account on the [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) and an **OAuth client** (Sentinel Hub dashboard → User settings → OAuth clients). The free plan (10 000 requests and processing units a month) covers about 75 zones; the integration allows 10.

## Installation

- **From the store** of Gladys (Integrations → External integrations), in one click, once indexed.
- **From the repository URL**: `https://github.com/William-De71/gladys-sentinel-2`.
- **Developer mode**: build the image locally (`docker build -t gladys-sentinel-2 .`) and install it from Gladys.

The integration asks for the **location of the houses** (to centre a zone on a house).

## Configuration

| Field                           | Description                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------ |
| Client ID, client secret        | The OAuth client of your Copernicus account (the secret is never shown again). |
| Clouds allowed on a clear image | 5, 10, 20 (default), 30 or 50 % of the zone.                                   |
| NDVI change that fires a scene  | 0.05, 0.10 (default), 0.15 or 0.20.                                            |
| Colours of the camera image     | Natural colours (default), false colours or an NDVI map.                       |
| Language of the feature names   | Automatic (the language of the dashboard), English, French, German, Spanish.   |

Buttons: **Add a zone** (name, house or point "latitude, longitude", size), **Edit a zone** (empty fields unchanged; a new point or size starts the history again), **Remove a zone**, **List the zones** (each zone, its last clear image and the requests of the month) and **Test the connection**.

## Usage

1. Paste the client ID and the secret, save, then press **Test the connection**.
2. Press **Add a zone**; its past year is read within a minute.
3. In the **Discover** tab, create the "… (satellite)" device.
4. Add the widgets to a dashboard and build scenes with the triggers above.

## Development

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR`; `DEBUG=gladys-integration-sdk` shows the SDK logs and checks every widget content. The tests run the whole integration against the fake Gladys of the SDK and a fake Copernicus (`test/helpers/fake-copernicus.js`: token, statistics and images in the formats of the Sentinel Hub documentation). The rules of the project are in [CLAUDE.md](CLAUDE.md).

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the answer of **List the zones** and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The client secret is a secret field of Gladys, never logged; the integration runs read-only, as a non-root user, in its container.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png`, `discovery.png`, `device.png`, `camera.png`, `scene.png`.

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). Contains modified Copernicus Sentinel data, read from the Copernicus Data Space Ecosystem: Copernicus Sentinel data are free and open, and every widget carries this credit. Thanks to the Gladys documentation and SDK, and to the Copernicus programme for opening these data.
