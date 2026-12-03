# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for the Copernicus Sentinel-2
satellites: a Node.js service (Node 22+, ESM, no build step) that runs in its
own sandboxed Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. It reads the Sentinel Hub APIs of the Copernicus
Data Space Ecosystem with the user's free account (an OAuth client, client
credentials grant):

- the Statistical API (`sh.dataspace.copernicus.eu/statistics/v1`) for the
  cloud cover, the snow and the indices (NDVI, NDMI) of every pass over a
  zone, one interval per day;
- the Process API (`sh.dataspace.copernicus.eu/process/v1`) for the JPEG
  images of the clear days (camera: 512 × 512, widget: 800 × 450).

The zones (a square of 250 m to 5 km on a house or a typed point, up to 10)
are declared with the configuration buttons. Transport: cloud only.
Docs: https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the reading rounds
src/copernicus.js       HTTP client: OAuth token (exp claim), statistics, process, error kinds
src/sentinel.js         the requests of a zone, the observations of an answer, the classes
src/evalscripts.js      the evalscripts (statistics with three masks, three image styles)
src/geo.js              squares in CRS84, the 10 m resolution in degrees, typed points
src/zones.js            the registry of the zones (configuration buttons, setConfig)
src/events.js           scene trigger transitions, payloads, scene action outputs
src/device.js           the zone device, its summary and its states
src/widgets.js          view, season and zones dashboard widgets
src/store.js            /data/sentinel-2.json (history, seen, usage) and /data/images
src/config.js           configuration (OAuth client, cloud limit, NDVI threshold, colours, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/           the fake Copernicus (token, statistics, process)
test/fixtures/          two tiny JPEG images, the 0.1.0 baseline
.github/scripts/release.mjs         version, changelog, bump (tested in test/)
```

## Rules

- **External ids are forever**, and so is every key users store: device and
  feature external ids (`zone:<8 hex digits>`, the random id of the zone given
  at its creation, never its name), feature `category` / `type` / `unit` /
  `min` / `max` / `step`, the keys of `config_schema`, `actions` (and their
  fields and option values), the widgets and their settings, scene triggers
  (fields, options, variables) and scene actions (fields, outputs), and the
  internal config keys `zones` (`[{ id, name, latitude, longitude, size,
house }]`) and `last_language`. `test/structure.test.js` compares them to
  `test/fixtures/discovery.baseline.json`: never update the baseline to make a
  test pass without a documented migration.
- **Category / type pairs.** The camera image is `camera` / `image`; the
  indices are `unknown` / `unknown` (-1..1, no unit: Gladys has no category for
  a vegetation index); the snow and the clouds `unknown` / `unknown` in
  percent (0..100); the age of the last clear image `duration` / `integer` in
  days (0..3650). A value the satellite could not read is not published (it
  keeps its previous state): never publish a 0 for "unknown".
- **`should_poll` stays false**: the integration reads on its own timer, a
  tick every 10 minutes for the zones due (each zone every 6 hours). A first
  reading takes the past 370 days in ONE Statistical request; the next ones
  start three days before the last pass (late processing). A widget or a scene
  action never calls the Statistical API, except "Read a zone" with "Ask
  Copernicus first".
- **Quota.** The free plan is 10 000 requests and 10 000 processing units a
  month, 300 a minute. Keep the budget written in `src/app.js` true: count
  every new request you add, and never call the Process API for an image that
  is already in /data (images are named by zone, day, style and frame).
- **Clear passes.** A pass is kept when the satellite saw at least half of the
  zone; it is clear when its cloud cover (Sen2Cor SCL 3, 8, 9, 10) is at most
  `max_cloud`. Only clear passes update the indices, the snow, the image and
  the scene triggers; the cloud feature follows every pass.
- **Events once.** `seen` (in /data) holds the last day evaluated and the last
  moisture and snow states. The first reading of a zone, or of a zone that
  moved, is a baseline: nothing fires. A day reprocessed later replaces its
  values but fires nothing. A scene action or a widget never fires an event.
- **Data licence.** Copernicus Sentinel data are free and open: keep the
  credit "Contains modified Copernicus Sentinel data [year]" on every widget,
  in the README, the docs and NOTICE. No ESA or EU emblem in the cover.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it. The names of the zones stay as typed.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `gladys_version` is `>=5.3.0` (widgets, scene triggers, catalog
  `keywords`). Transport: `["cloud"]`. Permission: `location` (the zones on a
  house). The client secret is a `secret` field, never logged.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (the fake Copernicus of
  `test/helpers/fake-copernicus.js`).
