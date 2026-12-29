// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: download;

// UPDATER: holt neue Fassungen der Widgets von GitHub.
// In Scriptable antippen. Er zeigt, was neu ist, und fragt, bevor er etwas ändert.
// Deine Einstellungen oben in den Skripten bleiben. Die alte Fassung wird aufgehoben und lässt sich zurückholen.

const VERSION = "2026-12-29 21:11";
const QUELLE = "https://raw.githubusercontent.com/Humpedei/iphone-widgets/main/";

const inCloud = /Mobile Documents|iCloud/i.test(module.filename), fm = inCloud ? FileManager.iCloud() : FileManager.local();
const ORDNER = module.filename.slice(0, module.filename.lastIndexOf("/")), ALT = fm.joinPath(ORDNER, "alte-fassungen");

async function text(url) {
  const r = new Request(url + "?t=" + Date.now()); r.timeoutInterval = 15;
  const t = await r.loadString(); if (r.response.statusCode !== 200) throw new Error("GitHub antwortet mit Fehler " + r.response.statusCode); return t;
}
async function datei(name) { const p = fm.joinPath(ORDNER, name); if (!fm.fileExists(p)) return null; if (inCloud) await fm.downloadFileFromiCloud(p); return fm.readString(p); }
function version(code) { const m = /^const VERSION = "([^"]+)";/m.exec(code || ""); return m ? m[1] : ""; }
// Nimmt die Werte der Einstellungen aus der alten Fassung mit, sonst nichts
function mitEinstellungen(neu, alt, namen) {
  for (const n of namen || []) { const muster = new RegExp("^const " + n + " = (.*);", "m"), a = muster.exec(alt || ""); if (a && /^(true|false|-?[\d.]+|"[^"\n]*")$/.test(a[1])) neu = neu.replace(muster, () => "const " + n + " = " + a[1] + ";"); }
  return neu;
}
async function frage(titel, inhalt, knoepfe) { const a = new Alert(); a.title = titel; a.message = inhalt; knoepfe.forEach(k => a.addAction(k)); a.addCancelAction(knoepfe.length ? "Abbrechen" : "OK"); return a.presentAlert(); }

async function los() {
  const liste = JSON.parse(await text(QUELLE + "liste.json")).widgets, neu = [], stand = [];
  for (const w of liste) {
    const alt = await datei(w.datei), v = version(alt);
    if (alt == null) stand.push(w.name + ": nicht installiert"); else if (!/^\d{4}-/.test(v) || v < w.version) { neu.push(Object.assign({ alt }, w)); stand.push(w.name + ": neu" + (w.neu ? ". " + w.neu : "")); } else stand.push(w.name + ": aktuell");
  }
  const fehlen = []; for (const w of liste) if ((await datei(w.datei)) == null) fehlen.push(w);
  const wahl = [];
  if (neu.length) wahl.push([neu.length === 1 ? neu[0].name + " aktualisieren" : "Alle " + neu.length + " aktualisieren", () => hole(neu)]);
  if (fehlen.length) wahl.push(["Fehlende installieren", () => hole(fehlen)]);
  if (fm.fileExists(ALT)) wahl.push(["Alte Fassungen zurückholen", zurueck]);
  const i = await frage(neu.length ? "Es gibt Neues" : "Alles aktuell", stand.join("\n"), wahl.map(x => x[0]));
  if (i >= 0 && wahl[i]) await wahl[i][1]();
}
async function hole(liste) {
  // Erst alles laden und prüfen, dann schreiben. So bleibt nie ein halbes Skript zurück.
  const fertig = [];
  for (const w of liste) {
    const code = await text(QUELLE + encodeURIComponent(w.datei));
    if (!code.startsWith("// Variables used by Scriptable.") || version(code) !== w.version) throw new Error(w.name + " kam nicht vollständig an. Es wurde nichts geändert.");
    fertig.push([w, mitEinstellungen(code, w.alt, w.einstellungen)]);
  }
  if (!fm.fileExists(ALT)) fm.createDirectory(ALT, true);
  for (const [w, code] of fertig) { if (w.alt) fm.writeString(fm.joinPath(ALT, w.datei + ".txt"), w.alt); fm.writeString(fm.joinPath(ORDNER, w.datei), code); }
  await frage("Fertig", fertig.map(([w]) => w.name + ": " + w.version).join("\n") + "\n\nDie Widgets auf dem Home-Bildschirm ziehen beim nächsten Neuladen nach.", []);
}
async function zurueck() {
  const namen = fm.listContents(ALT).filter(n => /\.js\.txt$/.test(n)), i = await frage("Alte Fassung zurückholen", "Die jetzige wird dabei ersetzt.", namen.map(n => n.replace(".js.txt", "")));
  if (i < 0 || !namen[i]) return;
  fm.writeString(fm.joinPath(ORDNER, namen[i].replace(".txt", "")), fm.readString(fm.joinPath(ALT, namen[i])));
  await frage("Fertig", namen[i].replace(".js.txt", "") + " ist wieder auf dem alten Stand.", []);
}

try { await los(); } catch (e) { await frage("Das hat nicht geklappt", String(e.message || e), []); }
Script.complete();
