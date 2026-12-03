# Gladys Sentinel-2

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-sentinel-2?sort=semver)](https://github.com/William-De71/gladys-sentinel-2/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-sentinel-2/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-sentinel-2/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Sentinel-2 pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour les satellites **Copernicus Sentinel-2** : une vue satellite de votre jardin, d’un champ ou d’une résidence secondaire, avec sa végétation (NDVI), l’eau contenue dans ses plantes (NDMI), sa neige et ses nuages, en appareils, déclencheurs de scène et widgets. Elle lit les API Sentinel Hub du Copernicus Data Space Ecosystem avec votre compte gratuit.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Intégration communautaire, non affiliée à l’Union européenne, à l’Agence spatiale européenne ni au programme Copernicus, ni approuvée par eux.

## Fonctionnalités

- **Zones** déclarées par des boutons de configuration (ajouter, modifier, retirer, lister ; jusqu’à 10) : un carré de 250 m à 5 km centré sur une **maison de Gladys** (il suit la maison) ou sur un point tapé.
- **Un appareil par zone** : la dernière image claire en **caméra** (couleurs naturelles, fausses couleurs ou carte NDVI), la **végétation (NDVI)**, l’**humidité des plantes (NDMI)**, la **couverture neigeuse**, les **nuages du dernier passage** et les **jours depuis une image claire**.
- **Déclencheurs de scène** : nouvelle image satellite claire, végétation changée (baisse ou hausse), niveau d’humidité des plantes changé, neige apparue ou fondue.
- **Action de scène** : lire une zone (ses dernières valeurs claires, après une lecture fraîche si demandé).
- **Widgets** : vue satellite, saison de la végétation (NDVI et NDMI sur 3 à 12 mois), zones satellite.
- **Économe en quota** : l’année passée lue en une requête, puis une requête par zone toutes les 6 heures ; images téléchargées une fois et gardées dans `/data`.
- Anglais, français, allemand et espagnol partout.

## Fonctionnement

![Architecture : Gladys parle au conteneur de l’intégration, qui lit les API Sentinel Hub du Copernicus Data Space par Internet (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[conteneur gladys-sentinel-2]
  I -->|HTTPS, client credentials| T[identity.dataspace.copernicus.eu<br/>jeton OAuth]
  I -->|HTTPS, jeton Bearer| S[sh.dataspace.copernicus.eu<br/>statistics/v1, process/v1]
  I --- D[(/data<br/>historique, événements vus, images)]
```

Pour chaque zone, une requête à l’**API Statistical** lit tous les passages des satellites sur une période, un intervalle par jour : l’evalscript trie les pixels avec la classification de scène de Sen2Cor (nuages et leurs ombres, neige, le reste) et calcule trois sorties avec leurs propres masques : la couverture nuageuse de la zone, la neige sur ce qui a été vu, et la moyenne du **NDVI** `(B08 − B04) / (B08 + B04)` et du **NDMI** `(B8A − B11) / (B8A + B11)` sur les terres sans nuage ni neige. Un passage compte quand le satellite a vu au moins la moitié de la zone, et il est **clair** quand ses nuages restent sous votre limite. Pour un nouveau jour clair, une requête à l’**API Process** télécharge un JPEG de la zone pour sa caméra ; le widget demande une image 16:9 de la zone et de ses alentours la première fois qu’il l’affiche. Un nouveau jour clair est comparé au précédent pour déclencher les scènes.

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant C as Copernicus Data Space
  U->>G: « Ajouter une zone » (maison ou point, taille)
  G->>I: action add_zone
  I->>G: appareil découvert « Jardin (satellite) »
  I->>C: statistiques, 370 derniers jours (une requête)
  I->>C: image du dernier jour clair
  U->>G: crée l’appareil
  G->>I: device-created
  I->>G: états (NDVI, NDMI, neige, nuages, âge) + image caméra
  loop toutes les 6 heures
    I->>C: statistiques depuis le dernier passage
    I->>C: image d’un nouveau jour clair
    I->>G: états, image caméra, événements de scène
  end
```

### Transport

Cloud uniquement (badge « cloud » du catalogue) : l’intégration lit les API Sentinel Hub du Copernicus Data Space par Internet avec votre client OAuth. Les coordonnées de vos zones quittent votre réseau pour Copernicus.

## Appareils et fonctionnalités

| Fonctionnalité                | Catégorie / type   | Unité | Plage  |
| ----------------------------- | ------------------ | ----- | ------ |
| Image satellite               | camera / image     |       |        |
| Végétation (NDVI)             | unknown / unknown  |       | -1 à 1 |
| Humidité des plantes (NDMI)   | unknown / unknown  |       | -1 à 1 |
| Couverture neigeuse           | unknown / unknown  | %     | 0-100  |
| Nuages au dernier passage     | unknown / unknown  | %     | 0-100  |
| Jours depuis une image claire | duration / integer | jours | 0-3650 |

Gladys n’a pas de catégorie pour un indice de végétation : `unknown` montre la valeur avec son nom et son historique. Les indices et la neige viennent du dernier passage clair, les nuages du dernier passage ; une valeur que le satellite n’a pas pu lire garde son état précédent.

## Déclencheurs, actions de scène et widgets

![Les trois widgets : vue satellite d’un jardin, le NDVI et le NDMI sur un an, et trois zones (illustration générée, pas une capture d’écran)](docs/assets/widgets.fr.png)

L’image de la vue satellite est un dessin synthétique (`docs/illustrations/sample.py`), pas une donnée satellite ; les valeurs sont fictives.

- **Nouvelle image satellite claire** (`new_image`) : zone, jour, NDVI, NDMI, neige, nuages. L’image est déjà sur la caméra : l’action « envoyer l’image de la caméra » de Gladys peut l’envoyer.
- **Végétation changée** (`vegetation_change`, filtre baisse / hausse) : le NDVI a bougé du seuil configuré depuis l’image claire précédente ; NDVI précédent, variation, jours d’écart.
- **Humidité des plantes changée** (`moisture_level_changed`, filtre très sec / sec / normal / humide).
- **Neige apparue ou fondue** (`snow_changed`) : au moins 30 % de ce que le satellite a vu.
- **Lire une zone satellite** (action de scène `read_zone`) : jour, NDVI, NDMI, neige, nuages, jours depuis une image claire, niveau d’humidité, classe de végétation.
- Widgets **Vue satellite**, **Saison de la végétation**, **Zones satellite** ; chacun porte la mention « Contains modified Copernicus Sentinel data [année] ».

Exemples : quand l’humidité du jardin devient « très sec » → envoyer « Le jardin a soif » ; quand une nouvelle image claire du champ arrive → envoyer l’image de la caméra sur Telegram ; quand la neige fond au chalet → hors-gel pour son chauffage.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (widgets et déclencheurs des intégrations externes, mots-clés du catalogue). Les instances plus anciennes ne peuvent pas installer l’intégration.
- Un compte gratuit sur le [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) et un **client OAuth** (tableau de bord Sentinel Hub → User settings → OAuth clients). L’offre gratuite (10 000 requêtes et unités de traitement par mois) couvre environ 75 zones ; l’intégration en permet 10.

## Installation

- **Depuis le store** de Gladys (Intégrations → Intégrations externes), en un clic, une fois indexée.
- **Depuis l’URL du dépôt** : `https://github.com/William-De71/gladys-sentinel-2`.
- **Mode développeur** : construisez l’image en local (`docker build -t gladys-sentinel-2 .`) et installez-la depuis Gladys.

L’intégration demande l’**emplacement des maisons** (pour centrer une zone sur une maison).

## Configuration

| Champ                                     | Description                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| ID du client, secret du client            | Le client OAuth de votre compte Copernicus (le secret n’est jamais réaffiché).     |
| Nuages admis sur une image claire         | 5, 10, 20 (par défaut), 30 ou 50 % de la zone.                                     |
| Variation de NDVI qui déclenche une scène | 0,05, 0,10 (par défaut), 0,15 ou 0,20.                                             |
| Couleurs de l’image caméra                | Couleurs naturelles (par défaut), fausses couleurs ou carte NDVI.                  |
| Langue des noms de fonctionnalités        | Automatique (la langue du tableau de bord), anglais, français, allemand, espagnol. |

Boutons : **Ajouter une zone** (nom, maison ou point « latitude, longitude », taille), **Modifier une zone** (champs vides inchangés ; un nouveau point ou une nouvelle taille fait repartir l’historique), **Retirer une zone**, **Lister les zones** (chaque zone, sa dernière image claire et les requêtes du mois) et **Tester la connexion**.

## Utilisation

1. Collez l’ID et le secret du client, enregistrez, puis appuyez sur **Tester la connexion**.
2. Appuyez sur **Ajouter une zone** ; son année passée est lue dans la minute.
3. Dans l’onglet **Découverte**, créez l’appareil « … (satellite) ».
4. Ajoutez les widgets à un tableau de bord et créez des scènes avec les déclencheurs ci-dessus.

## Développement

```bash
npm install
npm test                       # node --test, ne touche jamais au réseau
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` ; `DEBUG=gladys-integration-sdk` affiche les journaux du SDK et vérifie chaque contenu de widget. Les tests font tourner toute l’intégration contre le faux Gladys du SDK et un faux Copernicus (`test/helpers/fake-copernicus.js` : jeton, statistiques et images aux formats de la documentation Sentinel Hub). Les règles du projet sont dans [CLAUDE.md](CLAUDE.md).

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version depuis les [Conventional Commits](https://www.conventionalcommits.org/) écrits depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). Ne modifiez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` montre la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le paquet `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez un problème avec les versions de Gladys et de l’intégration, la réponse de **Lister les zones** et les journaux de l’intégration.

## Contribuer

Les issues et pull requests sont bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés tous les identifiants externes et les clés stockées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. Le secret du client est un champ secret de Gladys, jamais écrit dans les journaux ; l’intégration tourne en lecture seule, sans être root, dans son conteneur.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png`, `discovery.png`, `device.png`, `camera.png`, `scene.png`.

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Contient des données Copernicus Sentinel modifiées, lues dans le Copernicus Data Space Ecosystem : les données Copernicus Sentinel sont libres et ouvertes, et chaque widget porte cette mention. Merci à la documentation et au SDK de Gladys, et au programme Copernicus d’ouvrir ces données.
