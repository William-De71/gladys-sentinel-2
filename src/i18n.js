// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names, widget contents, messages of the Configuration
// screen. Vocabulary of the Gladys interface: appareil / Gerät / dispositivo,
// scène / Szene / escena, Découverte / Entdecken / Descubrir.
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // device and features
  deviceName: {
    en: '{name} (satellite)',
    fr: '{name} (satellite)',
    de: '{name} (Satellit)',
    es: '{name} (satélite)',
  },
  featureImage: {
    en: 'Satellite image',
    fr: 'Image satellite',
    de: 'Satellitenbild',
    es: 'Imagen de satélite',
  },
  featureNdvi: {
    en: 'Vegetation (NDVI)',
    fr: 'Végétation (NDVI)',
    de: 'Vegetation (NDVI)',
    es: 'Vegetación (NDVI)',
  },
  featureNdmi: {
    en: 'Plant moisture (NDMI)',
    fr: 'Humidité des plantes (NDMI)',
    de: 'Pflanzenfeuchte (NDMI)',
    es: 'Humedad de las plantas (NDMI)',
  },
  featureSnow: {
    en: 'Snow cover',
    fr: 'Couverture neigeuse',
    de: 'Schneebedeckung',
    es: 'Cobertura de nieve',
  },
  featureCloud: {
    en: 'Clouds at the last pass',
    fr: 'Nuages au dernier passage',
    de: 'Wolken beim letzten Überflug',
    es: 'Nubes en el último paso',
  },
  featureDays: {
    en: 'Days since a clear image',
    fr: 'Jours depuis une image claire',
    de: 'Tage seit einem klaren Bild',
    es: 'Días desde una imagen despejada',
  },

  // classes
  vegetation_bare: { en: 'Bare', fr: 'Sol nu', de: 'Kahl', es: 'Suelo desnudo' },
  vegetation_sparse: { en: 'Sparse', fr: 'Clairsemée', de: 'Spärlich', es: 'Escasa' },
  vegetation_moderate: { en: 'Moderate', fr: 'Moyenne', de: 'Mäßig', es: 'Moderada' },
  vegetation_dense: { en: 'Dense', fr: 'Dense', de: 'Dicht', es: 'Densa' },
  moisture_very_dry: { en: 'Very dry', fr: 'Très sec', de: 'Sehr trocken', es: 'Muy seco' },
  moisture_dry: { en: 'Dry', fr: 'Sec', de: 'Trocken', es: 'Seco' },
  moisture_normal: { en: 'Normal', fr: 'Normal', de: 'Normal', es: 'Normal' },
  moisture_wet: { en: 'Moist', fr: 'Humide', de: 'Feucht', es: 'Húmedo' },
  style_true_color: {
    en: 'natural colours',
    fr: 'couleurs naturelles',
    de: 'natürliche Farben',
    es: 'colores naturales',
  },
  style_false_color: {
    en: 'false colours',
    fr: 'fausses couleurs',
    de: 'Falschfarben',
    es: 'falso color',
  },
  style_ndvi: { en: 'NDVI map', fr: 'carte NDVI', de: 'NDVI-Karte', es: 'mapa NDVI' },

  // relative days
  today: { en: 'Today', fr: 'Aujourd’hui', de: 'Heute', es: 'Hoy' },
  yesterday: { en: 'Yesterday', fr: 'Hier', de: 'Gestern', es: 'Ayer' },
  daysAgo: { en: '{n} days ago', fr: 'Il y a {n} jours', de: 'Vor {n} Tagen', es: 'Hace {n} días' },
  daysShort: { en: '{n} d', fr: '{n} j', de: '{n} T', es: '{n} d' },

  // widgets
  tileNdvi: { en: 'Vegetation', fr: 'Végétation', de: 'Vegetation', es: 'Vegetación' },
  tileNdmi: { en: 'Moisture', fr: 'Humidité', de: 'Feuchte', es: 'Humedad' },
  tileSnow: { en: 'Snow', fr: 'Neige', de: 'Schnee', es: 'Nieve' },
  tileImage: { en: 'Clear image', fr: 'Image claire', de: 'Klares Bild', es: 'Imagen clara' },
  tileClearCount: {
    en: 'Clear images',
    fr: 'Images claires',
    de: 'Klare Bilder',
    es: 'Imágenes claras',
  },
  imageAlt: {
    en: '{name} seen by Sentinel-2 on {date} ({style})',
    fr: '{name} vu par Sentinel-2 le {date} ({style})',
    de: '{name} von Sentinel-2 am {date} gesehen ({style})',
    es: '{name} visto por Sentinel-2 el {date} ({style})',
  },
  // The legal notice of the Copernicus Sentinel data, the same in every
  // language (its official wording).
  credit: {
    en: 'Contains modified Copernicus Sentinel data {year}',
    fr: 'Contains modified Copernicus Sentinel data {year}',
    de: 'Contains modified Copernicus Sentinel data {year}',
    es: 'Contains modified Copernicus Sentinel data {year}',
  },
  viewHeading: {
    en: '{name} · {date}',
    fr: '{name} · {date}',
    de: '{name} · {date}',
    es: '{name} · {date}',
  },
  seriesNdvi: { en: 'NDVI', fr: 'NDVI', de: 'NDVI', es: 'NDVI' },
  seriesNdmi: { en: 'NDMI', fr: 'NDMI', de: 'NDMI', es: 'NDMI' },
  seasonTitle: {
    en: '{name} · {months} months',
    fr: '{name} · {months} mois',
    de: '{name} · {months} Monate',
    es: '{name} · {months} meses',
  },
  zoneRow: {
    en: '{vegetation} · {date}',
    fr: '{vegetation} · {date}',
    de: '{vegetation} · {date}',
    es: '{vegetation} · {date}',
  },
  waiting: { en: 'Waiting', fr: 'En attente', de: 'Wartet', es: 'En espera' },
  snowRow: { en: 'Snow {n} %', fr: 'Neige {n} %', de: 'Schnee {n} %', es: 'Nieve {n} %' },
  emptyNoZone: {
    en: 'No zone yet: add one with “Add a zone” in the Configuration tab of the integration.',
    fr: 'Aucune zone pour l’instant : ajoutez-en une avec « Ajouter une zone » dans l’onglet Configuration de l’intégration.',
    de: 'Noch keine Zone: Füge eine mit „Zone hinzufügen“ im Tab Konfiguration der Integration hinzu.',
    es: 'Todavía no hay zonas: añade una con «Añadir una zona» en la pestaña Configuración de la integración.',
  },
  emptyNoDevice: {
    en: 'Choose a zone device in the settings of this widget.',
    fr: 'Choisissez un appareil zone dans les réglages de ce widget.',
    de: 'Wähle ein Zonen-Gerät in den Einstellungen dieses Widgets.',
    es: 'Elige un dispositivo de zona en los ajustes de este widget.',
  },
  emptyNoClear: {
    en: 'No clear image of {name} yet. Sentinel-2 passes every 2 to 5 days; the image comes on the first pass with few clouds.',
    fr: 'Pas encore d’image claire de {name}. Sentinel-2 passe tous les 2 à 5 jours ; l’image arrive au premier passage peu nuageux.',
    de: 'Noch kein klares Bild von {name}. Sentinel-2 überfliegt alle 2 bis 5 Tage; das Bild kommt beim ersten Überflug mit wenig Wolken.',
    es: 'Aún no hay imagen clara de {name}. Sentinel-2 pasa cada 2 a 5 días; la imagen llega en el primer paso con pocas nubes.',
  },
  emptyNoSeason: {
    en: 'No clear image of {name} over this period yet.',
    fr: 'Pas encore d’image claire de {name} sur cette période.',
    de: 'Noch kein klares Bild von {name} in diesem Zeitraum.',
    es: 'Aún no hay imagen clara de {name} en este periodo.',
  },
  emptyNoCredentials: {
    en: 'Fill in the OAuth client of the Copernicus Data Space in the Configuration tab of the integration.',
    fr: 'Renseignez le client OAuth du Copernicus Data Space dans l’onglet Configuration de l’intégration.',
    de: 'Trage den OAuth-Client des Copernicus Data Space im Tab Konfiguration der Integration ein.',
    es: 'Rellena el cliente OAuth del Copernicus Data Space en la pestaña Configuración de la integración.',
  },

  // connection status
  statusNoCredentials: {
    en: 'Fill in the client ID and the client secret of your OAuth client.',
    fr: 'Renseignez l’ID et le secret de votre client OAuth.',
    de: 'Trage die Client-ID und das Client-Secret deines OAuth-Clients ein.',
    es: 'Rellena el ID y el secreto de tu cliente OAuth.',
  },
  statusCredentials: {
    en: 'OAuth client refused: check its ID and secret, and that it has not expired.',
    fr: 'Client OAuth refusé : vérifiez son ID et son secret, et qu’il n’a pas expiré.',
    de: 'OAuth-Client abgelehnt: Prüfe ID und Secret und ob er nicht abgelaufen ist.',
    es: 'Cliente OAuth rechazado: comprueba su ID y su secreto, y que no haya caducado.',
  },
  statusQuota: {
    en: 'Copernicus refused the request (monthly quota spent or access refused). New try in 6 hours.',
    fr: 'Copernicus a refusé la requête (quota du mois épuisé ou accès refusé). Nouvel essai dans 6 heures.',
    de: 'Copernicus hat die Anfrage abgelehnt (Monatskontingent verbraucht oder Zugriff verweigert). Neuer Versuch in 6 Stunden.',
    es: 'Copernicus rechazó la petición (cuota mensual agotada o acceso denegado). Nuevo intento en 6 horas.',
  },
  statusRate: {
    en: 'Too many requests per minute: Copernicus asks to wait.',
    fr: 'Trop de requêtes par minute : Copernicus demande d’attendre.',
    de: 'Zu viele Anfragen pro Minute: Copernicus bittet zu warten.',
    es: 'Demasiadas peticiones por minuto: Copernicus pide esperar.',
  },
  statusServer: {
    en: 'Copernicus Data Space unavailable for now. New try later.',
    fr: 'Copernicus Data Space indisponible pour le moment. Nouvel essai plus tard.',
    de: 'Copernicus Data Space im Moment nicht verfügbar. Neuer Versuch später.',
    es: 'Copernicus Data Space no disponible por ahora. Nuevo intento más tarde.',
  },
  statusNetwork: {
    en: 'Copernicus Data Space unreachable: check the Internet access of Gladys.',
    fr: 'Copernicus Data Space injoignable : vérifiez l’accès à Internet de Gladys.',
    de: 'Copernicus Data Space nicht erreichbar: Prüfe den Internetzugang von Gladys.',
    es: 'Copernicus Data Space inalcanzable: comprueba el acceso a Internet de Gladys.',
  },
  statusRequest: {
    en: 'Copernicus refused a request: {message}',
    fr: 'Copernicus a refusé une requête : {message}',
    de: 'Copernicus hat eine Anfrage abgelehnt: {message}',
    es: 'Copernicus rechazó una petición: {message}',
  },

  // configuration buttons
  zoneAdded: {
    en: 'Zone #{number} “{name}” added: {size} around {point}. Its device is in the Discover tab; the past year is read within a minute.',
    fr: 'Zone n° {number} « {name} » ajoutée : {size} autour de {point}. Son appareil est dans l’onglet Découverte ; l’année passée est lue dans la minute.',
    de: 'Zone Nr. {number} „{name}“ hinzugefügt: {size} um {point}. Ihr Gerät ist im Tab Entdecken; das vergangene Jahr wird innerhalb einer Minute gelesen.',
    es: 'Zona n.º {number} «{name}» añadida: {size} alrededor de {point}. Su dispositivo está en la pestaña Descubrir; el último año se lee en un minuto.',
  },
  zoneEdited: {
    en: 'Zone “{name}” changed: {size} around {point}.',
    fr: 'Zone « {name} » modifiée : {size} autour de {point}.',
    de: 'Zone „{name}“ geändert: {size} um {point}.',
    es: 'Zona «{name}» modificada: {size} alrededor de {point}.',
  },
  zoneMoved: {
    en: 'It moved: its history starts again.',
    fr: 'Elle a bougé : son historique repart de zéro.',
    de: 'Sie wurde verschoben: Ihr Verlauf beginnt neu.',
    es: 'Se ha movido: su historial empieza de nuevo.',
  },
  zoneRemoved: {
    en: 'Zone “{name}” removed. Its device stays in Gladys until you delete it.',
    fr: 'Zone « {name} » retirée. Son appareil reste dans Gladys jusqu’à ce que vous le supprimiez.',
    de: 'Zone „{name}“ entfernt. Ihr Gerät bleibt in Gladys, bis du es löschst.',
    es: 'Zona «{name}» quitada. Su dispositivo sigue en Gladys hasta que lo borres.',
  },
  listEmpty: {
    en: 'No zone yet: add one with “Add a zone”.',
    fr: 'Aucune zone pour l’instant : ajoutez-en une avec « Ajouter une zone ».',
    de: 'Noch keine Zone: Füge eine mit „Zone hinzufügen“ hinzu.',
    es: 'Todavía no hay zonas: añade una con «Añadir una zona».',
  },
  listRow: {
    en: '#{number} {name}: {size} around {point}{house}. {state}',
    fr: 'N° {number} {name} : {size} autour de {point}{house}. {state}',
    de: 'Nr. {number} {name}: {size} um {point}{house}. {state}',
    es: 'N.º {number} {name}: {size} alrededor de {point}{house}. {state}',
  },
  listHouse: {
    en: ' (follows the house)',
    fr: ' (suit la maison)',
    de: ' (folgt dem Haus)',
    es: ' (sigue la casa)',
  },
  listState: {
    en: 'Last clear image: {date}, NDVI {ndvi}, NDMI {ndmi}.',
    fr: 'Dernière image claire : {date}, NDVI {ndvi}, NDMI {ndmi}.',
    de: 'Letztes klares Bild: {date}, NDVI {ndvi}, NDMI {ndmi}.',
    es: 'Última imagen clara: {date}, NDVI {ndvi}, NDMI {ndmi}.',
  },
  listNoState: {
    en: 'No clear image yet.',
    fr: 'Pas encore d’image claire.',
    de: 'Noch kein klares Bild.',
    es: 'Aún no hay imagen clara.',
  },
  listUsage: {
    en: '{requests} requests to Copernicus this month (free plan: 10 000).',
    fr: '{requests} requêtes à Copernicus ce mois-ci (offre gratuite : 10 000).',
    de: '{requests} Anfragen an Copernicus in diesem Monat (kostenloser Tarif: 10 000).',
    es: '{requests} peticiones a Copernicus este mes (plan gratuito: 10 000).',
  },
  testOk: {
    en: 'Connection OK: the OAuth client gives a token. {zones} zone(s) read again now.',
    fr: 'Connexion OK : le client OAuth donne un jeton. {zones} zone(s) relue(s) maintenant.',
    de: 'Verbindung OK: Der OAuth-Client liefert ein Token. {zones} Zone(n) werden jetzt neu gelesen.',
    es: 'Conexión OK: el cliente OAuth da un token. {zones} zona(s) se vuelven a leer ahora.',
  },

  // zone form errors
  errorName: {
    en: 'Give the zone a name of 1 to {max} characters.',
    fr: 'Donnez à la zone un nom de 1 à {max} caractères.',
    de: 'Gib der Zone einen Namen mit 1 bis {max} Zeichen.',
    es: 'Da a la zona un nombre de 1 a {max} caracteres.',
  },
  errorPoint: {
    en: 'Type the point as “latitude, longitude” in decimal degrees (e.g. 45.7640, 4.8357), between 56° S and 84° N.',
    fr: 'Tapez le point sous la forme « latitude, longitude » en degrés décimaux (ex. 45.7640, 4.8357), entre 56° S et 84° N.',
    de: 'Gib den Punkt als „Breite, Länge“ in Dezimalgrad ein (z. B. 45.7640, 4.8357), zwischen 56° S und 84° N.',
    es: 'Escribe el punto como «latitud, longitud» en grados decimales (p. ej. 45.7640, 4.8357), entre 56° S y 84° N.',
  },
  errorHouse: {
    en: 'This house has no location in Gladys: set it in Settings → Houses, or type a point.',
    fr: 'Cette maison n’a pas d’emplacement dans Gladys : réglez-le dans Paramètres → Maisons, ou tapez un point.',
    de: 'Dieses Haus hat keinen Standort in Gladys: Lege ihn unter Einstellungen → Häuser fest oder gib einen Punkt ein.',
    es: 'Esta casa no tiene ubicación en Gladys: defínela en Ajustes → Casas, o escribe un punto.',
  },
  errorNoPlace: {
    en: 'Choose a house or type a point.',
    fr: 'Choisissez une maison ou tapez un point.',
    de: 'Wähle ein Haus oder gib einen Punkt ein.',
    es: 'Elige una casa o escribe un punto.',
  },
  errorSize: {
    en: 'Choose one of the sizes of the list.',
    fr: 'Choisissez une des tailles de la liste.',
    de: 'Wähle eine der Größen der Liste.',
    es: 'Elige uno de los tamaños de la lista.',
  },
  errorFull: {
    en: '{max} zones at most: remove one first.',
    fr: '{max} zones au maximum : retirez-en une d’abord.',
    de: 'Höchstens {max} Zonen: Entferne zuerst eine.',
    es: '{max} zonas como máximo: quita una primero.',
  },
  errorTarget: {
    en: 'Type the number of the zone (see “List the zones”) or its name.',
    fr: 'Tapez le numéro de la zone (voir « Lister les zones ») ou son nom.',
    de: 'Gib die Nummer der Zone (siehe „Zonen auflisten“) oder ihren Namen ein.',
    es: 'Escribe el número de la zona (ver «Listar las zonas») o su nombre.',
  },
  errorAmbiguous: {
    en: 'Several zones are called “{query}” ({numbers}): type the number.',
    fr: 'Plusieurs zones s’appellent « {query} » ({numbers}) : tapez le numéro.',
    de: 'Mehrere Zonen heißen „{query}“ ({numbers}): Gib die Nummer ein.',
    es: 'Varias zonas se llaman «{query}» ({numbers}): escribe el número.',
  },
  errorNotFound: {
    en: 'No zone “{query}”: see “List the zones”.',
    fr: 'Aucune zone « {query} » : voir « Lister les zones ».',
    de: 'Keine Zone „{query}“: siehe „Zonen auflisten“.',
    es: 'Ninguna zona «{query}»: ver «Listar las zonas».',
  },
  errorZoneDevice: {
    en: 'Choose a zone device of the integration.',
    fr: 'Choisissez un appareil zone de l’intégration.',
    de: 'Wähle ein Zonen-Gerät der Integration.',
    es: 'Elige un dispositivo de zona de la integración.',
  },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} value - The value.
 * @returns {boolean} True for en, fr, de, es.
 */
function isLanguage(value) {
  return LANGUAGES.includes(value);
}

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('daysAgo', 'fr', { n: 3 }); // -> 'Il y a 3 jours'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) {
    return key;
  }
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A day written in a language: "Nov 28, 2026" (short) or
 * "November 28, 2026" (long).
 * @param {string} iso - YYYY-MM-DD.
 * @param {string} language - The language.
 * @param {'long'|'short'} [style] - The style.
 * @returns {string} The text.
 */
function formatDay(iso, language, style = 'short') {
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(locale(language), {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * @description A decimal written in a language ("0,62", "0.62").
 * @param {number} value - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - Decimals.
 * @returns {string} The text.
 */
const formatDecimal = (value, language, digits = 2) =>
  new Intl.NumberFormat(locale(language), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

/**
 * @description A size in meters, "500 m" or "2 km".
 * @param {number} meters - The size.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
const formatSize = (meters, language) =>
  meters >= 1000
    ? `${new Intl.NumberFormat(locale(language)).format(meters / 1000)} km`
    : `${meters} m`;

/**
 * @description "Today", "Yesterday", "5 days ago".
 * @param {number} days - Days in the past.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function relativeDays(days, language) {
  if (days <= 0) return t('today', language);
  if (days === 1) return t('yesterday', language);
  return t('daysAgo', language, { n: days });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatDay, formatDecimal, formatSize, relativeDays };
