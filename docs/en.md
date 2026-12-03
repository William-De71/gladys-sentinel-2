# Sentinel-2

## Overview

Sentinel-2 brings the European Copernicus satellites into Gladys. You declare zones (your garden, a field, a holiday home). For each zone, the integration follows what the satellites see:

- the last clear satellite image, as a camera;
- the vegetation (NDVI) and the water held by the plants (NDMI);
- the snow cover and the clouds of the last pass;
- the number of days since the last clear image.

Sentinel-2A, 2B and 2C pass over Europe every 2 to 5 days, at about 10:30 local time, with a resolution of 10 m per pixel. Clouds hide many passes, so the integration only uses the clear ones.

## Requirements

- Gladys Assistant 5.3.0 or later.
- A free account on the [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) with an OAuth client. The free plan gives 10 000 requests and 10 000 processing units a month: one zone needs about 130 requests a month.
- At least one house with a location in Gladys (Settings → Houses), or the coordinates of your zones.

## Configuration

1. Create an account on [dataspace.copernicus.eu](https://dataspace.copernicus.eu/).
2. Open the [Sentinel Hub dashboard](https://shapps.dataspace.copernicus.eu/dashboard/#/account/settings), then **User settings → OAuth clients → Create**. Give it a name, choose **Never expire**, and copy the client ID and the client secret. The secret is shown only once.
3. In Gladys, open the configuration of the integration, paste the client ID and the client secret, then save. **Test the connection** asks Copernicus for a token.
4. Press **Add a zone**: a name, then a house of Gladys or a point typed as "latitude, longitude" (right click on Google Maps or OpenStreetMap copies it), and a size from 250 m to 5 km. Up to 10 zones.
5. Open the **Discover** tab and add the device of the zone.

| Setting                         | Use                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Client ID, client secret        | The OAuth client of your Copernicus account.                                                             |
| Clouds allowed on a clear image | 5 to 50 % of the zone (20 % by default). Only clear passes update the indices, the image and the scenes. |
| NDVI change that fires a scene  | 0.05 to 0.20 (0.10 by default), for "Vegetation changed".                                                |
| Colours of the camera image     | Natural colours, false colours (vegetation in red) or an NDVI map.                                       |
| Language of the feature names   | Automatic follows the language of your dashboard.                                                        |

The buttons **Edit a zone**, **Remove a zone** and **List the zones** take a zone by its number in the list or by its name. A new point or size starts the history of the zone again.

## Usage

### Devices

When a zone is added, the integration reads its past year in one request. After that, it reads the zone every 6 hours.

| Feature                  | Meaning                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Satellite image          | The last clear image (camera), 512 × 512 px.                                                                           |
| Vegetation (NDVI)        | -1 to 1: under 0.2 bare soil or built-up area, 0.2 to 0.4 sparse, 0.4 to 0.6 moderate, 0.6 and above dense vegetation. |
| Plant moisture (NDMI)    | -1 to 1: under 0 very dry, 0 to 0.2 dry, 0.2 to 0.4 normal, 0.4 and above moist.                                       |
| Snow cover               | % of what the satellite saw that is snow.                                                                              |
| Clouds at the last pass  | % of the zone, clear pass or not.                                                                                      |
| Days since a clear image | Age of the image and of the indices.                                                                                   |

The indices describe the vegetation of the whole square: on a built-up zone they stay low all year. Compare a zone with itself over time.

### Dashboard widgets

- **Satellite view**: the last clear image of a zone in natural colours, false colours or an NDVI map, with its vegetation, its moisture and its age.
- **Vegetation season**: the NDVI and/or NDMI of a zone over 3, 6 or 12 months.
- **Satellite zones**: every zone on one card, with its vegetation and its last clear day.

![The three widgets: satellite view of a garden, the NDVI and NDMI over a year, and three zones (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-sentinel-2/main/docs/assets/widgets.en.png)

### Scenes

Triggers, all with an optional zone filter:

- **New clear satellite image**: the image is already on the camera, so the "send camera image" action of Gladys can send it.
- **Vegetation changed**: decline or growth of the NDVI beyond the threshold since the previous clear image.
- **Plant moisture changed**: the NDMI moved into another level.
- **Snow appeared or melted**: at least 30 % of the zone is snow, or no longer.

The action **Read a satellite zone** gives the last clear values of a zone to the next actions of the scene. It can ask Copernicus first.

Examples:

- When the garden moisture becomes "very dry" → send a message "The garden is thirsty, water it this evening".
- When a new clear image of the field arrives → send the camera image on Telegram.
- When the snow melts at the chalet → turn the heating of the chalet to frost protection.

### Transport

Cloud: the integration reads the Sentinel Hub APIs of the Copernicus Data Space over the internet with your OAuth client. The coordinates of your zones go to Copernicus. Images are kept in the /data volume of the integration, so they are downloaded only once.

### Data licence

Copernicus Sentinel data are free and open. The widgets show "Contains modified Copernicus Sentinel data [year]". This integration is not affiliated with the European Union, the ESA or the Copernicus programme.

## Troubleshooting

- **"OAuth client refused"**: check the client ID and secret, and that the client has not expired (Sentinel Hub dashboard, OAuth clients). Create a new one if needed.
- **"Monthly quota spent"**: the dashboard shows your usage. The integration tries again 6 hours later. Fewer or smaller zones use less.
- **No image for days**: clouds. The "Clouds at the last pass" feature shows it; raise the cloud limit if your region is often cloudy.
- **The indices look wrong**: a zone that is mostly roofs, roads or water has a low NDVI. Choose a smaller zone centred on the garden or the field.
- **List the zones** shows every zone, its last clear image and the requests of the month. For a bug report, give this list, the versions of Gladys and of the integration, and the logs (`DEBUG=gladys-integration-sdk` in developer mode).
