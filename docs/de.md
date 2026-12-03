# Sentinel-2

## Überblick

Sentinel-2 bringt die europäischen Copernicus-Satelliten in Gladys. Du legst Zonen an (deinen Garten, ein Feld, ein Ferienhaus). Für jede Zone verfolgt die Integration, was die Satelliten sehen:

- das letzte klare Satellitenbild, als Kamera;
- die Vegetation (NDVI) und das Wasser in den Pflanzen (NDMI);
- die Schneebedeckung und die Wolken beim letzten Überflug;
- die Tage seit dem letzten klaren Bild.

Sentinel-2A, 2B und 2C überfliegen Europa alle 2 bis 5 Tage gegen 10:30 Uhr Ortszeit, mit einer Auflösung von 10 m pro Pixel. Wolken verdecken viele Überflüge: Die Integration nutzt nur die klaren.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Ein kostenloses Konto im [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) mit einem OAuth-Client. Der kostenlose Tarif bietet 10 000 Anfragen und 10 000 Verarbeitungseinheiten pro Monat: Eine Zone braucht etwa 130 Anfragen pro Monat.
- Mindestens ein Haus mit Standort in Gladys (Einstellungen → Häuser) oder die Koordinaten deiner Zonen.

## Konfiguration

1. Lege ein Konto auf [dataspace.copernicus.eu](https://dataspace.copernicus.eu/) an.
2. Öffne das [Sentinel-Hub-Dashboard](https://shapps.dataspace.copernicus.eu/dashboard/#/account/settings), dann **User settings → OAuth clients → Create**. Gib einen Namen ein, wähle **Never expire** und kopiere Client-ID und Client-Secret. Das Secret wird nur einmal angezeigt.
3. Öffne in Gladys die Konfiguration der Integration, füge Client-ID und Client-Secret ein und speichere. **Verbindung testen** fragt Copernicus nach einem Token.
4. Drücke **Zone hinzufügen**: ein Name, dann ein Haus von Gladys oder ein Punkt im Format „Breite, Länge“ (ein Rechtsklick in Google Maps oder OpenStreetMap kopiert ihn) und eine Größe von 250 m bis 5 km. Bis zu 10 Zonen.
5. Öffne den Tab **Entdecken** und füge das Gerät der Zone hinzu.

| Einstellung                           | Zweck                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Client-ID, Client-Secret              | Der OAuth-Client deines Copernicus-Kontos.                                                                        |
| Erlaubte Wolken auf einem klaren Bild | 5 bis 50 % der Zone (standardmäßig 20 %). Nur klare Überflüge aktualisieren die Indizes, das Bild und die Szenen. |
| NDVI-Änderung, die eine Szene auslöst | 0,05 bis 0,20 (standardmäßig 0,10), für „Vegetation verändert“.                                                   |
| Farben des Kamerabilds                | Natürliche Farben, Falschfarben (Vegetation in Rot) oder eine NDVI-Karte.                                         |
| Sprache der Funktionsnamen            | Automatisch folgt der Sprache deines Dashboards.                                                                  |

Die Schaltflächen **Zone bearbeiten**, **Zone entfernen** und **Zonen auflisten** nehmen eine Zone über ihre Nummer in der Liste oder ihren Namen. Ein neuer Punkt oder eine neue Größe startet den Verlauf der Zone neu.

## Verwendung

### Geräte

Beim Hinzufügen einer Zone liest die Integration ihr vergangenes Jahr in einer Anfrage. Danach liest sie die Zone alle 6 Stunden.

| Funktion                     | Bedeutung                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Satellitenbild               | Das letzte klare Bild (Kamera), 512 × 512 px.                                                                            |
| Vegetation (NDVI)            | -1 bis 1: unter 0,2 kahler Boden oder bebaute Fläche, 0,2 bis 0,4 spärlich, 0,4 bis 0,6 mäßig, ab 0,6 dichte Vegetation. |
| Pflanzenfeuchte (NDMI)       | -1 bis 1: unter 0 sehr trocken, 0 bis 0,2 trocken, 0,2 bis 0,4 normal, ab 0,4 feucht.                                    |
| Schneebedeckung              | % dessen, was der Satellit sah, das Schnee ist.                                                                          |
| Wolken beim letzten Überflug | % der Zone, klarer Überflug oder nicht.                                                                                  |
| Tage seit einem klaren Bild  | Das Alter des Bildes und der Indizes.                                                                                    |

Die Indizes beschreiben die Vegetation des ganzen Quadrats: Auf einer bebauten Zone bleiben sie das ganze Jahr niedrig. Vergleiche eine Zone mit sich selbst über die Zeit.

### Dashboard-Widgets

- **Satellitenansicht**: das letzte klare Bild einer Zone in natürlichen Farben, Falschfarben oder als NDVI-Karte, mit Vegetation, Feuchte und Alter.
- **Vegetationssaison**: NDVI und/oder NDMI einer Zone über 3, 6 oder 12 Monate.
- **Satellitenzonen**: alle Zonen auf einer Karte, mit ihrer Vegetation und ihrem letzten klaren Tag.

![Die drei Widgets: Satellitenansicht eines Gartens, NDVI und NDMI über ein Jahr und drei Zonen (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-sentinel-2/main/docs/assets/widgets.de.png)

### Szenen

Auslöser, alle mit einem optionalen Zonenfilter:

- **Neues klares Satellitenbild**: Das Bild ist schon auf der Kamera, also kann die Gladys-Aktion „Kamerabild senden“ es verschicken.
- **Vegetation verändert**: Rückgang oder Zunahme des NDVI über die Schwelle seit dem vorherigen klaren Bild.
- **Pflanzenfeuchte verändert**: Der NDMI ist in eine andere Stufe gewechselt.
- **Schnee gefallen oder geschmolzen**: Mindestens 30 % der Zone sind Schnee, oder nicht mehr.

Die Aktion **Satellitenzone lesen** gibt die letzten klaren Werte einer Zone an die nächsten Aktionen der Szene weiter. Sie kann zuerst Copernicus abfragen.

Beispiele:

- Wenn die Feuchte des Gartens „sehr trocken“ wird → die Nachricht „Der Garten hat Durst, gieß ihn heute Abend“ senden.
- Wenn ein neues klares Bild des Feldes kommt → das Kamerabild per Telegram senden.
- Wenn der Schnee am Ferienhaus schmilzt → die Heizung des Ferienhauses auf Frostschutz stellen.

### Transport

Cloud: Die Integration liest die Sentinel-Hub-APIs des Copernicus Data Space über das Internet mit deinem OAuth-Client. Die Koordinaten deiner Zonen gehen an Copernicus. Die Bilder werden im Volume /data der Integration gespeichert und nur einmal heruntergeladen.

### Datenlizenz

Copernicus-Sentinel-Daten sind frei und offen. Die Widgets zeigen „Contains modified Copernicus Sentinel data [Jahr]“, den offiziellen Vermerk. Diese Integration ist nicht mit der Europäischen Union, der ESA oder dem Copernicus-Programm verbunden.

## Fehlerbehebung

- **„OAuth-Client abgelehnt“**: Prüfe Client-ID und Secret und ob der Client nicht abgelaufen ist (Sentinel-Hub-Dashboard, OAuth clients). Lege bei Bedarf einen neuen an.
- **„Monatskontingent verbraucht“**: Das Dashboard zeigt deinen Verbrauch. Die Integration versucht es 6 Stunden später erneut. Weniger oder kleinere Zonen verbrauchen weniger.
- **Seit Tagen kein Bild**: Wolken. Die Funktion „Wolken beim letzten Überflug“ zeigt es; erhöhe die Wolkengrenze, wenn deine Region oft bedeckt ist.
- **Die Indizes wirken falsch**: Eine Zone aus überwiegend Dächern, Straßen oder Wasser hat einen niedrigen NDVI. Wähle eine kleinere Zone, zentriert auf Garten oder Feld.
- **Zonen auflisten** zeigt jede Zone, ihr letztes klares Bild und die Anfragen des Monats. Gib für eine Fehlermeldung diese Liste, die Versionen von Gladys und der Integration sowie die Protokolle an (`DEBUG=gladys-integration-sdk` im Entwicklermodus).
