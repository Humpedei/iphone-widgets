# iPhone-Widgets für Scriptable

Deutsche Widgets für die App [Scriptable](https://scriptable.app) (ab Version 1.8, iPhone).

![Strommix, Erdgeschichte und Raketenstarts nebeneinander](vorschau.jpg)

*Vorschau mit Beispielwerten.*

| Widget | Was es zeigt |
|---|---|
| [**Strommix**](Strommix.js) | Woraus der Strom in Deutschland gerade kommt, Import und Export nach Land, Börsenpreis, CO₂ je kWh |
| [**Erdgeschichte**](Erdgeschichte.js) | 4,6 Milliarden Jahre als Kalenderjahr, mit 33 Bildern zum Umdrehen. [Mehr dazu, Quellen und Fassung für die Claude-App](erdgeschichte/) |
| [**Raketenstarts**](Raketenstarts.js) | Die nächsten Starts mit gemalter Startrampe und Countdown |

## Einrichten

1. Die `.js`-Datei in Scriptable öffnen und einmal antippen.
2. Scriptable-Widget auf den Home-Bildschirm legen, gedrückt halten, „Widget bearbeiten“, das Skript wählen.
3. „When Interacting“ auf „Run Script“ stellen, sonst öffnen die Knöpfe nur die App.

Mit `Updater.js` kommen neue Fassungen ohne Kopieren.

**Eigene Region in der Erdgeschichte:** In der Liste `S` ist der letzte Text jeder Zeit leer. Trägst du dort etwas ein, erscheint auf der Rückseite „Bei uns“. Der Updater behält diese Texte.

## Daten und Lizenzen

- Strom: Energy-Charts (Fraunhofer ISE) und Bundesnetzagentur | SMARD.de, beide CC BY 4.0, Preise auch von aWATTar
- Raketen: Launch Library 2, thespacedevs.com
- `Raketenstarts.js`: Mozilla Public License 2.0, hervorgegangen aus [launch-schedule](https://github.com/rik-rosseel/launch-schedule) von Rik Rosseel
- Alles andere: MIT. Bilder der Erdgeschichte: [CC0](erdgeschichte/LICENSE-BILDER)
