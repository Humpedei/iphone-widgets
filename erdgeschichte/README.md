# Erdgeschichte als Jahr: ein iPhone-Widget

Was wäre, wenn die ganze Erdgeschichte in ein Kalenderjahr passen würde? Dieses Widget rechnet 4,6 Milliarden Jahre auf ein Jahr um und zeigt jeden Tag, wo wir gerade wären. Am 1. Januar ist die Erde ein Magmaozean, am 26. Dezember schlägt der Asteroid ein, und der Mensch taucht erst an Silvester um 23:25 Uhr auf.

*English: An iPhone Home Screen widget that maps 4.6 billion years of Earth's history onto one calendar year, with 33 paintings, daily values and background info. The texts are in German. See below.*

![Vorschau](vorschau.jpg)

## Was es kann

- **33 Zeiten** vom Magmaozean bis heute, jede mit eigenem Bild
- **Werte zum Tag:** Temperatur, Sauerstoff, Tageslänge und Stärke der Sonne
- **Umdrehen:** Ein Tipp aufs Bild zeigt, was damals passiert ist, dazu Leben, Erde und ein Link zu Wikipedia
- **Blättern** mit Pfeilen durch alle Zeiten
- **Größen:** klein (nur Vorderseite), mittel, groß und extra groß, dazu der Sperrbildschirm

Ein Tag entspricht rund 12,5 Millionen Jahren. An Silvester geht es im Stunden- und zum Schluss im Zehn-Minuten-Takt weiter.

## So bekommst du es aufs iPhone

Es gibt zwei Fassungen. Beide nehmen die Bilder aus diesem Ordner.

### Mit Scriptable (kostenlos, ohne Claude)

1. Lade [Scriptable](https://scriptable.app) aus dem App Store, Version 1.8 oder neuer.
2. Öffne [`Erdgeschichte.js`](../Erdgeschichte.js) in Scriptable und tippe das Skript einmal an.
3. Füge ein Scriptable-Widget hinzu, halte es gedrückt, tippe auf „Widget bearbeiten“, wähle das Skript und stelle „When Interacting“ auf „Run Script“.

### Mit der Claude-App

Du brauchst iOS 26.4 oder neuer und eine aktuelle Claude-App.

1. Schick Claude den Link zu diesem Ordner.
2. Schreib dazu: „Mach mir daraus das iPhone-Widget. Nimm `claude-app/widget.js` und `claude-app/widget.json`, die Bilder können hier liegen bleiben.“
3. Füge auf dem Home-Bildschirm ein Widget von Claude hinzu und wähle „Erdgeschichte“ aus.

## Anpassen

- **Eigene Region:** Auf der Rückseite kann ein Abschnitt „Bei uns“ stehen. In der Scriptable-Fassung trägst du den Satz als letzten Text der jeweiligen Zeit in die Liste `S` ein, in der Claude-Fassung in die Liste `HOME`.
- **Eigene Bilder:** Lade sie in dein eigenes Repository hoch, mit denselben Dateinamen, und ändere die Adresse bei `PICTURES`. Format: 1024 × 1536 Pixel, Motiv in der Bildmitte.
- **Texte und Zeiten** stehen in der Liste `S`.

## Dateien

| Datei | Inhalt |
|---|---|
| [`../Erdgeschichte.js`](../Erdgeschichte.js) | die Fassung für Scriptable, eine Datei |
| `claude-app/` | die Fassung für die Claude-App: Code, Name und erlaubte Adressen |
| `01-…jpg` bis `32-…jpg` | Bilder in zeitlicher Reihenfolge |
| `00-eozaen.jpg` | das Eozän, gehört zeitlich zwischen 27 und 28 |

## Quellen

- Zeitgrenzen: [Internationale Chronostratigraphische Tabelle der ICS, 2024/12](https://stratigraphy.org/ICSchart/ChronostratChart2024-12.pdf)
- Temperatur und CO₂ ab 485 Mio. Jahren: [PhanDA](https://github.com/EJJudd/PhanDA), Judd u. a. 2024, *Science* 385, eadk3705
- Temperatur im Präkambrium: Krissansen-Totton u. a. 2018, *PNAS* 115
- Sauerstoff: Mills u. a. 2023, *Annual Review of Earth and Planetary Sciences* 51
- Tageslänge: unter anderem Mitchell und Kirscher 2023, *Nature Geoscience* 16

Vieles davon sind Schätzungen, vor allem für die ersten vier Milliarden Jahre. Zwischen den Messpunkten rechnet das Widget Mittelwerte aus.

## Hinweis zu den Bildern

Die Bilder sind mit KI erzeugt (OpenAI) und keine wissenschaftlichen Rekonstruktionen. Code und Texte sind mit Claude entstanden.

## Lizenz

- **Code und Texte:** [MIT-Lizenz](../LICENSE). Du darfst alles nutzen, ändern und weitergeben, solange der Lizenztext dabeibleibt.
- **Bilder** (alle `.jpg`): [CC0 1.0](LICENSE-BILDER). Du darfst sie ohne Bedingungen verwenden, auch ohne Namensnennung.

*English: Code and texts are MIT licensed, all images are CC0.*
