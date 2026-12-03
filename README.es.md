# Gladys Sentinel-2

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-sentinel-2?sort=semver)](https://github.com/William-De71/gladys-sentinel-2/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-sentinel-2/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-sentinel-2/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Sentinel-2 para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para los satélites **Copernicus Sentinel-2**: una vista de satélite de tu jardín, un campo o una segunda residencia, con su vegetación (NDVI), el agua de sus plantas (NDMI), su nieve y sus nubes, como dispositivos, disparadores de escena y widgets. Lee las API Sentinel Hub del Copernicus Data Space Ecosystem con tu cuenta gratuita.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

> Integración comunitaria, no afiliada a la Unión Europea, a la Agencia Espacial Europea ni al programa Copernicus, ni respaldada por ellos.

## Funciones

- **Zonas** declaradas con botones de configuración (añadir, modificar, quitar, listar; hasta 10): un cuadrado de 250 m a 5 km centrado en una **casa de Gladys** (sigue a la casa) o en un punto escrito.
- **Un dispositivo por zona**: la última imagen despejada como **cámara** (colores naturales, falso color o mapa NDVI), la **vegetación (NDVI)**, la **humedad de las plantas (NDMI)**, la **cobertura de nieve**, las **nubes del último paso** y los **días desde una imagen despejada**.
- **Disparadores de escena**: nueva imagen de satélite despejada, vegetación cambiada (bajada o subida), nivel de humedad de las plantas cambiado, nieve aparecida o derretida.
- **Acción de escena**: leer una zona (sus últimos valores despejados, tras una lectura nueva si se pide).
- **Widgets**: vista de satélite, temporada de vegetación (NDVI y NDMI en 3 a 12 meses), zonas de satélite.
- **Ahorra cuota**: el último año leído en una petición, luego una petición por zona cada 6 horas; imágenes descargadas una vez y guardadas en `/data`.
- Inglés, francés, alemán y español en todas partes.

## Funcionamiento

![Arquitectura: Gladys habla con el contenedor de la integración, que lee las API Sentinel Hub del Copernicus Data Space por Internet (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[Gladys Assistant] <-->|REST /api/integration/v1/* + WebSocket| I[contenedor gladys-sentinel-2]
  I -->|HTTPS, client credentials| T[identity.dataspace.copernicus.eu<br/>token OAuth]
  I -->|HTTPS, token Bearer| S[sh.dataspace.copernicus.eu<br/>statistics/v1, process/v1]
  I --- D[(/data<br/>historial, eventos vistos, imágenes)]
```

Para cada zona, una petición a la **API Statistical** lee todos los pasos de los satélites en un periodo, un intervalo por día: el evalscript clasifica los píxeles con la clasificación de escena de Sen2Cor (nubes y sus sombras, nieve, el resto) y calcula tres salidas con sus propias máscaras: la nubosidad de la zona, la nieve sobre lo visto y la media del **NDVI** `(B08 − B04) / (B08 + B04)` y del **NDMI** `(B8A − B11) / (B8A + B11)` sobre la tierra sin nubes ni nieve. Un paso cuenta cuando el satélite vio al menos la mitad de la zona, y está **despejado** cuando sus nubes quedan bajo tu límite. Para un nuevo día despejado, una petición a la **API Process** descarga un JPEG de la zona para su cámara; el widget pide una imagen 16:9 de la zona y sus alrededores la primera vez que la muestra. Un nuevo día despejado se compara con el anterior para disparar las escenas.

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant C as Copernicus Data Space
  U->>G: «Añadir una zona» (casa o punto, tamaño)
  G->>I: acción add_zone
  I->>G: dispositivo descubierto «Jardín (satélite)»
  I->>C: estadísticas, últimos 370 días (una petición)
  I->>C: imagen del último día despejado
  U->>G: crea el dispositivo
  G->>I: device-created
  I->>G: estados (NDVI, NDMI, nieve, nubes, edad) + imagen de cámara
  loop cada 6 horas
    I->>C: estadísticas desde el último paso
    I->>C: imagen de un nuevo día despejado
    I->>G: estados, imagen de cámara, eventos de escena
  end
```

### Transporte

Solo nube (insignia «nube» del catálogo): la integración lee las API Sentinel Hub del Copernicus Data Space por Internet con tu cliente OAuth. Las coordenadas de tus zonas salen de tu red hacia Copernicus.

## Dispositivos y funciones

| Función                         | Categoría / tipo   | Unidad | Rango  |
| ------------------------------- | ------------------ | ------ | ------ |
| Imagen de satélite              | camera / image     |        |        |
| Vegetación (NDVI)               | unknown / unknown  |        | -1 a 1 |
| Humedad de las plantas (NDMI)   | unknown / unknown  |        | -1 a 1 |
| Cobertura de nieve              | unknown / unknown  | %      | 0-100  |
| Nubes en el último paso         | unknown / unknown  | %      | 0-100  |
| Días desde una imagen despejada | duration / integer | días   | 0-3650 |

Gladys no tiene categoría para un índice de vegetación: `unknown` muestra el valor con su nombre y su historial. Los índices y la nieve vienen del último paso despejado, las nubes del último paso; un valor que el satélite no pudo leer conserva su estado anterior.

## Disparadores, acciones de escena y widgets

![Los tres widgets: vista de satélite de un jardín, el NDVI y el NDMI de un año, y tres zonas (ilustración generada, no es una captura de pantalla)](docs/assets/widgets.es.png)

La imagen de la vista de satélite es un dibujo sintético (`docs/illustrations/sample.py`), no datos de satélite; los valores son ficticios.

- **Nueva imagen de satélite despejada** (`new_image`): zona, día, NDVI, NDMI, nieve, nubes. La imagen ya está en la cámara: la acción «enviar la imagen de la cámara» de Gladys puede enviarla.
- **Vegetación cambiada** (`vegetation_change`, filtro bajada / subida): el NDVI se movió el umbral configurado desde la imagen despejada anterior; NDVI anterior, cambio, días entre ambas.
- **Humedad de las plantas cambiada** (`moisture_level_changed`, filtro muy seco / seco / normal / húmedo).
- **Nieve aparecida o derretida** (`snow_changed`): al menos el 30 % de lo que vio el satélite.
- **Leer una zona de satélite** (acción de escena `read_zone`): día, NDVI, NDMI, nieve, nubes, días desde una imagen despejada, nivel de humedad, clase de vegetación.
- Widgets **Vista de satélite**, **Temporada de vegetación**, **Zonas de satélite**; cada uno lleva la mención «Contains modified Copernicus Sentinel data [año]».

Ejemplos: cuando la humedad del jardín pasa a «muy seco» → enviar «El jardín tiene sed»; cuando llega una nueva imagen despejada del campo → enviar la imagen de la cámara por Telegram; cuando se derrite la nieve en el chalet → antihielo para su calefacción.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (widgets y disparadores de las integraciones externas, palabras clave del catálogo). Las instancias más antiguas no pueden instalar la integración.
- Una cuenta gratuita en el [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) y un **cliente OAuth** (panel de Sentinel Hub → User settings → OAuth clients). El plan gratuito (10 000 peticiones y unidades de procesamiento al mes) cubre unas 75 zonas; la integración permite 10.

## Instalación

- **Desde la tienda** de Gladys (Integraciones → Integraciones externas), en un clic, una vez indexada.
- **Desde la URL del repositorio**: `https://github.com/William-De71/gladys-sentinel-2`.
- **Modo desarrollador**: construye la imagen en local (`docker build -t gladys-sentinel-2 .`) e instálala desde Gladys.

La integración pide la **ubicación de las casas** (para centrar una zona en una casa).

## Configuración

| Campo                                   | Descripción                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| ID del cliente, secreto del cliente     | El cliente OAuth de tu cuenta Copernicus (el secreto no se vuelve a mostrar). |
| Nubes admitidas en una imagen despejada | 5, 10, 20 (por defecto), 30 o 50 % de la zona.                                |
| Cambio de NDVI que dispara una escena   | 0,05, 0,10 (por defecto), 0,15 o 0,20.                                        |
| Colores de la imagen de cámara          | Colores naturales (por defecto), falso color o mapa NDVI.                     |
| Idioma de los nombres de funciones      | Automático (el idioma del panel), inglés, francés, alemán, español.           |

Botones: **Añadir una zona** (nombre, casa o punto «latitud, longitud», tamaño), **Modificar una zona** (campos vacíos sin cambios; un nuevo punto o tamaño reinicia el historial), **Quitar una zona**, **Listar las zonas** (cada zona, su última imagen despejada y las peticiones del mes) y **Probar la conexión**.

## Uso

1. Pega el ID y el secreto del cliente, guarda y pulsa **Probar la conexión**.
2. Pulsa **Añadir una zona**; su último año se lee en un minuto.
3. En la pestaña **Descubrir**, crea el dispositivo «… (satélite)».
4. Añade los widgets a un panel y crea escenas con los disparadores anteriores.

## Desarrollo

```bash
npm install
npm test                       # node --test, nunca toca la red
npm run lint && npm run format:check
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR`; `DEBUG=gladys-integration-sdk` muestra los registros del SDK y comprueba cada contenido de widget. Las pruebas ejecutan toda la integración contra el Gladys falso del SDK y un Copernicus falso (`test/helpers/fake-copernicus.js`: token, estadísticas e imágenes en los formatos de la documentación de Sentinel Hub). Las reglas del proyecto están en [CLAUDE.md](CLAUDE.md).

## Proceso de publicación

![Pipeline de publicación (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y luego calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de publicación, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbelo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edites `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar nada.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La publicación sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la publicación los llama, o lánzalos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una publicación.
- Tras la primera publicación, haz público el paquete de `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Ver [docs/es.md](docs/es.md#solución-de-problemas). Informa de los problemas con las versiones de Gladys y de la integración, la respuesta de **Listar las zonas** y los registros de la integración.

## Contribuir

Las issues y pull requests son bienvenidas. Ejecuta `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y mantén sin cambios todos los identificadores externos y las claves guardadas (ver [CLAUDE.md](CLAUDE.md)).

## Seguridad

Ver [SECURITY.md](SECURITY.md): informa de las vulnerabilidades en privado. El secreto del cliente es un campo secreto de Gladys, nunca escrito en los registros; la integración se ejecuta en solo lectura y sin root en su contenedor.

## Capturas por venir

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png`, `discovery.png`, `device.png`, `camera.png`, `scene.png`.

## Licencia

[Licencia Apache 2.0](LICENSE) — ver también [NOTICE](NOTICE). Contiene datos Copernicus Sentinel modificados, leídos del Copernicus Data Space Ecosystem: los datos Copernicus Sentinel son libres y abiertos, y cada widget lleva esta mención. Gracias a la documentación y al SDK de Gladys, y al programa Copernicus por abrir estos datos.
