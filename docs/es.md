# Sentinel-2

## Presentación

Sentinel-2 trae a Gladys los satélites europeos Copernicus. Declaras zonas (tu jardín, un campo, una segunda residencia). Para cada zona, la integración sigue lo que ven los satélites:

- la última imagen de satélite despejada, como una cámara;
- la vegetación (NDVI) y el agua de las plantas (NDMI);
- la cobertura de nieve y las nubes del último paso;
- los días desde la última imagen despejada.

Sentinel-2A, 2B y 2C pasan sobre Europa cada 2 a 5 días, hacia las 10:30 hora local, con una resolución de 10 m por píxel. Las nubes ocultan muchos pasos: la integración solo usa los despejados.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Una cuenta gratuita en el [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) con un cliente OAuth. El plan gratuito da 10 000 peticiones y 10 000 unidades de procesamiento al mes: una zona necesita unas 130 peticiones al mes.
- Al menos una casa con ubicación en Gladys (Ajustes → Casas), o las coordenadas de tus zonas.

## Configuración

1. Crea una cuenta en [dataspace.copernicus.eu](https://dataspace.copernicus.eu/).
2. Abre el [panel de Sentinel Hub](https://shapps.dataspace.copernicus.eu/dashboard/#/account/settings) y luego **User settings → OAuth clients → Create**. Ponle un nombre, elige **Never expire** y copia el ID y el secreto del cliente. El secreto solo se muestra una vez.
3. En Gladys, abre la configuración de la integración, pega el ID y el secreto del cliente y guarda. **Probar la conexión** pide un token a Copernicus.
4. Pulsa **Añadir una zona**: un nombre, luego una casa de Gladys o un punto escrito como «latitud, longitud» (un clic derecho en Google Maps u OpenStreetMap lo copia), y un tamaño de 250 m a 5 km. Hasta 10 zonas.
5. Abre la pestaña **Descubrir** y añade el dispositivo de la zona.

| Ajuste                                  | Uso                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ID del cliente, secreto del cliente     | El cliente OAuth de tu cuenta Copernicus.                                                                          |
| Nubes admitidas en una imagen despejada | 5 a 50 % de la zona (20 % por defecto). Solo los pasos despejados actualizan los índices, la imagen y las escenas. |
| Cambio de NDVI que dispara una escena   | 0,05 a 0,20 (0,10 por defecto), para «Vegetación cambiada».                                                        |
| Colores de la imagen de cámara          | Colores naturales, falso color (vegetación en rojo) o un mapa NDVI.                                                |
| Idioma de los nombres de funciones      | Automático sigue el idioma de tu panel.                                                                            |

Los botones **Modificar una zona**, **Quitar una zona** y **Listar las zonas** toman una zona por su número en la lista o por su nombre. Un nuevo punto o tamaño reinicia el historial de la zona.

## Uso

### Dispositivos

Al añadir una zona, la integración lee su último año en una petición. Después, vuelve a leer la zona cada 6 horas.

| Función                         | Significado                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Imagen de satélite              | La última imagen despejada (cámara), 512 × 512 px.                                                                 |
| Vegetación (NDVI)               | -1 a 1: bajo 0,2 suelo desnudo o zona edificada, 0,2 a 0,4 escasa, 0,4 a 0,6 moderada, 0,6 o más vegetación densa. |
| Humedad de las plantas (NDMI)   | -1 a 1: bajo 0 muy seco, 0 a 0,2 seco, 0,2 a 0,4 normal, 0,4 o más húmedo.                                         |
| Cobertura de nieve              | % de lo que vio el satélite que es nieve.                                                                          |
| Nubes en el último paso         | % de la zona, paso despejado o no.                                                                                 |
| Días desde una imagen despejada | La edad de la imagen y de los índices.                                                                             |

Los índices describen la vegetación de todo el cuadrado: en una zona edificada se quedan bajos todo el año. Compara una zona consigo misma a lo largo del tiempo.

### Widgets del panel

- **Vista de satélite**: la última imagen despejada de una zona en colores naturales, falso color o mapa NDVI, con su vegetación, su humedad y su edad.
- **Temporada de vegetación**: el NDVI y/o el NDMI de una zona en 3, 6 o 12 meses.
- **Zonas de satélite**: todas las zonas en una tarjeta, con su vegetación y su último día despejado.

![Los tres widgets: vista de satélite de un jardín, el NDVI y el NDMI de un año, y tres zonas (ilustración generada, no es una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-sentinel-2/main/docs/assets/widgets.es.png)

### Escenas

Disparadores, todos con un filtro de zona opcional:

- **Nueva imagen de satélite despejada**: la imagen ya está en la cámara, así que la acción «enviar la imagen de la cámara» de Gladys puede enviarla.
- **Vegetación cambiada**: bajada o subida del NDVI más allá del umbral desde la imagen despejada anterior.
- **Humedad de las plantas cambiada**: el NDMI ha pasado a otro nivel.
- **Nieve aparecida o derretida**: al menos el 30 % de la zona es nieve, o ya no.

La acción **Leer una zona de satélite** da los últimos valores despejados de una zona a las siguientes acciones de la escena. Puede consultar Copernicus primero.

Ejemplos:

- Cuando la humedad del jardín pasa a «muy seco» → enviar el mensaje «El jardín tiene sed, riégalo esta tarde».
- Cuando llega una nueva imagen despejada del campo → enviar la imagen de la cámara por Telegram.
- Cuando se derrite la nieve en el chalet → poner la calefacción del chalet en antihielo.

### Transporte

Nube: la integración lee las API Sentinel Hub del Copernicus Data Space por Internet con tu cliente OAuth. Las coordenadas de tus zonas van a Copernicus. Las imágenes se guardan en el volumen /data de la integración: solo se descargan una vez.

### Licencia de los datos

Los datos Copernicus Sentinel son libres y abiertos. Los widgets muestran «Contains modified Copernicus Sentinel data [año]», la mención oficial. Esta integración no está afiliada a la Unión Europea, a la ESA ni al programa Copernicus.

## Solución de problemas

- **«Cliente OAuth rechazado»**: comprueba el ID y el secreto del cliente, y que no haya caducado (panel de Sentinel Hub, OAuth clients). Crea uno nuevo si hace falta.
- **«Cuota mensual agotada»**: el panel muestra tu consumo. La integración vuelve a intentarlo 6 horas después. Menos zonas, o más pequeñas, consumen menos.
- **Sin imagen desde hace días**: las nubes. La función «Nubes en el último paso» lo muestra; sube el límite de nubes si tu región suele estar cubierta.
- **Los índices parecen erróneos**: una zona hecha sobre todo de tejados, carreteras o agua tiene un NDVI bajo. Elige una zona más pequeña, centrada en el jardín o el campo.
- **Listar las zonas** muestra cada zona, su última imagen despejada y las peticiones del mes. Para avisar de un fallo, da esta lista, las versiones de Gladys y de la integración, y los registros (`DEBUG=gladys-integration-sdk` en modo desarrollador).
