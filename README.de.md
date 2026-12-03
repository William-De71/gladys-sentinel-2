# Gladys Sentinel-2

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-sentinel-2?sort=semver)](https://github.com/William-De71/gladys-sentinel-2/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-sentinel-2/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-sentinel-2/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Sentinel-2 für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com) zu den **Copernicus-Sentinel-2**-Satelliten: ein Satellitenblick auf deinen Garten, ein Feld oder ein Ferienhaus, mit Vegetation (NDVI), dem Wasser in den Pflanzen (NDMI), Schnee und Wolken, als Geräte, Szenenauslöser und Dashboard-Widgets. Sie liest die Sentinel-Hub-APIs des Copernicus Data Space Ecosystem mit deinem kostenlosen Konto.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Community-Integration, nicht mit der Europäischen Union, der Europäischen Weltraumorganisation oder dem Copernicus-Programm verbunden und nicht von ihnen unterstützt.

## Funktionen

- **Zonen**, angelegt über Konfigurationsschaltflächen (hinzufügen, bearbeiten, entfernen, auflisten; bis zu 10): ein Quadrat von 250 m bis 5 km um ein **Haus von Gladys** (es folgt dem Haus) oder um einen eingegebenen Punkt.
- **Ein Gerät pro Zone**: das letzte klare Bild als **Kamera** (natürliche Farben, Falschfarben oder NDVI-Karte), die **Vegetation (NDVI)**, die **Pflanzenfeuchte (NDMI)**, die **Schneebedeckung**, die **Wolken beim letzten Überflug** und die **Tage seit einem klaren Bild**.
- **Szenenauslöser**: neues klares Satellitenbild, Vegetation verändert (Rückgang oder Zunahme), Stufe der Pflanzenfeuchte verändert, Schnee gefallen oder geschmolzen.
- **Szenenaktion**: eine Zone lesen (ihre letzten klaren Werte, auf Wunsch nach einer frischen Abfrage).
- **Dashboard-Widgets**: Satellitenansicht, Vegetationssaison (NDVI und NDMI über 3 bis 12 Monate), Satellitenzonen.
- **Kontingentschonend**: das vergangene Jahr in einer Anfrage, danach eine Anfrage pro Zone alle 6 Stunden; Bilder einmal heruntergeladen und in `/data` gespeichert.
- Englisch, Französisch, Deutsch und Spanisch überall.

## Funktionsweise

![Architektur: Gladys spricht mit dem Container der Integration, der die Sentinel-Hub-APIs des Copernicus Data Space über das Internet liest (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[Container gladys-sentinel-2]
  I -->|HTTPS, Client Credentials| T[identity.dataspace.copernicus.eu<br/>OAuth-Token]
  I -->|HTTPS, Bearer-Token| S[sh.dataspace.copernicus.eu<br/>statistics/v1, process/v1]
  I --- D[(/data<br/>Verlauf, gesehene Ereignisse, Bilder)]
```

Für jede Zone liest eine Anfrage an die **Statistical API** alle Überflüge der Satelliten über einen Zeitraum, ein Intervall pro Tag: Das Evalscript sortiert die Pixel mit der Szenenklassifikation von Sen2Cor (Wolken und ihre Schatten, Schnee, der Rest) und berechnet drei Ausgaben mit eigenen Masken: die Bewölkung der Zone, den Schnee auf dem Gesehenen und den Mittelwert von **NDVI** `(B08 − B04) / (B08 + B04)` und **NDMI** `(B8A − B11) / (B8A + B11)` auf dem Land ohne Wolken und Schnee. Ein Überflug zählt, wenn der Satellit mindestens die Hälfte der Zone sah, und ist **klar**, wenn seine Wolken unter deiner Grenze bleiben. Für einen neuen klaren Tag lädt eine Anfrage an die **Process API** ein JPEG der Zone für ihre Kamera; das Widget fragt beim ersten Anzeigen ein 16:9-Bild der Zone mit Umgebung an. Ein neuer klarer Tag wird mit dem vorherigen verglichen, um die Szenenauslöser auszulösen.

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant C as Copernicus Data Space
  U->>G: „Zone hinzufügen“ (Haus oder Punkt, Größe)
  G->>I: Aktion add_zone
  I->>G: entdecktes Gerät „Garten (Satellit)“
  I->>C: Statistiken, letzte 370 Tage (eine Anfrage)
  I->>C: Bild des letzten klaren Tages
  U->>G: legt das Gerät an
  G->>I: device-created
  I->>G: Zustände (NDVI, NDMI, Schnee, Wolken, Alter) + Kamerabild
  loop alle 6 Stunden
    I->>C: Statistiken seit dem letzten Überflug
    I->>C: Bild eines neuen klaren Tages
    I->>G: Zustände, Kamerabild, Szenenereignisse
  end
```

### Transport

Nur Cloud (Badge „Cloud“ im Katalog): Die Integration liest die Sentinel-Hub-APIs des Copernicus Data Space über das Internet mit deinem OAuth-Client. Die Koordinaten deiner Zonen verlassen dein Netz in Richtung Copernicus.

## Geräte und Funktionen

| Funktion                     | Kategorie / Typ    | Einheit | Bereich  |
| ---------------------------- | ------------------ | ------- | -------- |
| Satellitenbild               | camera / image     |         |          |
| Vegetation (NDVI)            | unknown / unknown  |         | -1 bis 1 |
| Pflanzenfeuchte (NDMI)       | unknown / unknown  |         | -1 bis 1 |
| Schneebedeckung              | unknown / unknown  | %       | 0-100    |
| Wolken beim letzten Überflug | unknown / unknown  | %       | 0-100    |
| Tage seit einem klaren Bild  | duration / integer | Tage    | 0-3650   |

Gladys hat keine Kategorie für einen Vegetationsindex: `unknown` zeigt den Wert mit seinem Namen und seinem Verlauf. Indizes und Schnee stammen vom letzten klaren Überflug, die Wolken vom letzten Überflug; ein Wert, den der Satellit nicht lesen konnte, behält seinen vorherigen Zustand.

## Szenenauslöser, Aktionen und Widgets

![Die drei Widgets: Satellitenansicht eines Gartens, NDVI und NDMI über ein Jahr und drei Zonen (generierte Illustration, kein Screenshot)](docs/assets/widgets.de.png)

Das Bild der Satellitenansicht ist eine synthetische Zeichnung (`docs/illustrations/sample.py`), keine Satellitendaten; die Werte sind fiktiv.

- **Neues klares Satellitenbild** (`new_image`): Zone, Tag, NDVI, NDMI, Schnee, Wolken. Das Bild ist schon auf der Kamera: Die Gladys-Aktion „Kamerabild senden“ kann es verschicken.
- **Vegetation verändert** (`vegetation_change`, Filter Rückgang / Zunahme): Der NDVI hat sich seit dem vorherigen klaren Bild um die eingestellte Schwelle verändert; vorheriger NDVI, Änderung, Tage dazwischen.
- **Pflanzenfeuchte verändert** (`moisture_level_changed`, Filter sehr trocken / trocken / normal / feucht).
- **Schnee gefallen oder geschmolzen** (`snow_changed`): mindestens 30 % dessen, was der Satellit sah.
- **Satellitenzone lesen** (Szenenaktion `read_zone`): Tag, NDVI, NDMI, Schnee, Wolken, Tage seit einem klaren Bild, Feuchtestufe, Vegetationsklasse.
- Widgets **Satellitenansicht**, **Vegetationssaison**, **Satellitenzonen**; jedes trägt den Vermerk „Contains modified Copernicus Sentinel data [Jahr]“.

Beispiele: Wenn die Feuchte des Gartens „sehr trocken“ wird → „Der Garten hat Durst“ senden; wenn ein neues klares Bild des Feldes kommt → das Kamerabild per Telegram senden; wenn der Schnee am Ferienhaus schmilzt → Frostschutz für dessen Heizung.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (Widgets und Szenenauslöser externer Integrationen, Katalog-Schlüsselwörter). Ältere Instanzen können die Integration nicht installieren.
- Ein kostenloses Konto im [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) und ein **OAuth-Client** (Sentinel-Hub-Dashboard → User settings → OAuth clients). Der kostenlose Tarif (10 000 Anfragen und Verarbeitungseinheiten pro Monat) reicht für etwa 75 Zonen; die Integration erlaubt 10.

## Installation

- **Aus dem Store** von Gladys (Integrationen → Externe Integrationen), mit einem Klick, sobald indexiert.
- **Über die URL des Repositorys**: `https://github.com/William-De71/gladys-sentinel-2`.
- **Entwicklermodus**: Baue das Image lokal (`docker build -t gladys-sentinel-2 .`) und installiere es aus Gladys.

Die Integration fragt nach dem **Standort der Häuser** (um eine Zone auf ein Haus zu zentrieren).

## Konfiguration

| Feld                                  | Beschreibung                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| Client-ID, Client-Secret              | Der OAuth-Client deines Copernicus-Kontos (das Secret wird nie wieder angezeigt). |
| Erlaubte Wolken auf einem klaren Bild | 5, 10, 20 (Standard), 30 oder 50 % der Zone.                                      |
| NDVI-Änderung, die eine Szene auslöst | 0,05, 0,10 (Standard), 0,15 oder 0,20.                                            |
| Farben des Kamerabilds                | Natürliche Farben (Standard), Falschfarben oder NDVI-Karte.                       |
| Sprache der Funktionsnamen            | Automatisch (Sprache des Dashboards), Englisch, Französisch, Deutsch, Spanisch.   |

Schaltflächen: **Zone hinzufügen** (Name, Haus oder Punkt „Breite, Länge“, Größe), **Zone bearbeiten** (leere Felder unverändert; ein neuer Punkt oder eine neue Größe startet den Verlauf neu), **Zone entfernen**, **Zonen auflisten** (jede Zone, ihr letztes klares Bild und die Anfragen des Monats) und **Verbindung testen**.

## Verwendung

1. Füge Client-ID und Secret ein, speichere und drücke dann **Verbindung testen**.
2. Drücke **Zone hinzufügen**; ihr vergangenes Jahr wird innerhalb einer Minute gelesen.
3. Lege im Tab **Entdecken** das Gerät „… (Satellit)“ an.
4. Füge die Widgets einem Dashboard hinzu und baue Szenen mit den obigen Auslösern.

## Entwicklung

```bash
npm install
npm test                       # node --test, nie mit Netzwerk
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR`; `DEBUG=gladys-integration-sdk` zeigt die SDK-Protokolle und prüft jeden Widget-Inhalt. Die Tests lassen die ganze Integration gegen das Fake-Gladys des SDK und ein Fake-Copernicus laufen (`test/helpers/fake-copernicus.js`: Token, Statistiken und Bilder in den Formaten der Sentinel-Hub-Dokumentation). Die Regeln des Projekts stehen in [CLAUDE.md](CLAUDE.md).

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne etwas zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch erhält ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Mache nach dem ersten Release das Paket auf `ghcr.io` öffentlich (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, der Antwort von **Zonen auflisten** und den Protokollen der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe vor einem Pull Request `npm run format:check && npm run lint && npm test` aus und lass alle externen IDs und gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Das Client-Secret ist ein geheimes Feld von Gladys und wird nie protokolliert; die Integration läuft schreibgeschützt und ohne Root-Rechte in ihrem Container.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png`, `discovery.png`, `device.png`, `camera.png`, `scene.png`.

## Lizenz

[Apache-Lizenz 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Enthält veränderte Copernicus-Sentinel-Daten, gelesen aus dem Copernicus Data Space Ecosystem: Copernicus-Sentinel-Daten sind frei und offen, und jedes Widget trägt diesen Vermerk. Danke an die Dokumentation und das SDK von Gladys und an das Copernicus-Programm für die Öffnung dieser Daten.
