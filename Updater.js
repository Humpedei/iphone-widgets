// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: download;

// UPDATER: holt neue Fassungen der Widgets von GitHub.
// In Scriptable antippen. Er zeigt, was neu ist, und fragt, bevor er etwas ändert.
// Die Skripte erkennt er am Inhalt, sie dürfen heißen, wie du willst.
// Deine Einstellungen oben in den Skripten bleiben. Die alte Fassung wird aufgehoben und lässt sich zurückholen.

const VERSION = "2026-12-29 21:57";
const QUELLE = "https://raw.githubusercontent.com/Humpedei/iphone-widgets/main/", FRISCH = "https://api.github.com/repos/Humpedei/iphone-widgets/contents/";

/* ---------- WO LIEGEN DIE SKRIPTE? ---------- */

const pfad = String((typeof module !== "undefined" && module.filename) || "").replace(/^file:\/\//, ""), vonHier = pfad.slice(0, pfad.lastIndexOf("/"));
// Scriptable legt Skripte in iCloud ab, wenn das eingeschaltet ist, sonst auf dem iPhone. Seit 1.8 gibt es auch Ordner. Darum überall nachsehen.
const orte = [];
function ort(fm, dir, art) { if (fm && dir && !orte.some(o => gleich(o.dir, dir))) orte.push({ fm, dir, art, skripte: 0 }); }
function gleich(a, b) { const k = p => p.replace(/^\/private/, "").replace(/\/+$/, ""); return k(a) === k(b); }
let wolke = null; try { wolke = FileManager.iCloud(); wolke.documentsDirectory(); } catch (e) { wolke = null; }
const lokal = FileManager.local(), inWolke = /Mobile Documents|iCloud/i.test(pfad);
if (wolke) ort(wolke, wolke.documentsDirectory(), "iCloud");
ort(lokal, lokal.documentsDirectory(), "auf dem iPhone");
ort(inWolke && wolke ? wolke : lokal, vonHier, "neben dem Updater");

async function lies(fm, p) { if (fm !== lokal) await fm.downloadFileFromiCloud(p); return fm.readString(p); }
async function sammle(o, dir, tiefe, alle) {
  let namen = []; try { namen = o.fm.listContents(dir); } catch (e) { return; }
  for (let n of namen) {
    if (/^(alte-fassungen|widget-daten)$/.test(n)) continue;
    n = n.replace(/^\.(.+)\.icloud$/, "$1");   // liegt noch in der Wolke und wird gleich geladen
    const p = o.fm.joinPath(dir, n);
    if (/\.js$/i.test(n)) {
      if (alle.some(x => gleich(x.pfad, p))) continue;
      o.skripte++;
      try { alle.push({ fm: o.fm, dir, pfad: p, name: n.replace(/\.js$/i, ""), code: await lies(o.fm, p) }); } catch (e) {}
    } else if (tiefe > 0 && !/\./.test(n)) { let ordner = false; try { ordner = o.fm.isDirectory(p); } catch (e) {} if (ordner) await sammle(o, p, tiefe - 1, alle); }
  }
}
async function finde(liste) {
  const alle = []; for (const o of orte) await sammle(o, o.dir, 2, alle);
  return liste.map(w => {
    const amInhalt = alle.filter(x => x.code && x.code.slice(0, 3000).includes("\n// " + w.kennung)), amNamen = alle.filter(x => x.name.replace(/ \d+$/, "").toLowerCase() === w.name.toLowerCase());
    return Object.assign({ da: amInhalt.length ? amInhalt : amNamen }, w);
  });
}

/* ---------- LADEN UND SCHREIBEN ---------- */

async function text(url) {
  const r = new Request(url); r.timeoutInterval = 15; if (url.startsWith(FRISCH)) r.headers = { Accept: "application/vnd.github.raw" };
  const t = await r.loadString(); if (r.response.statusCode !== 200) throw new Error("GitHub antwortet mit Fehler " + r.response.statusCode + "."); return t;
}
// GitHub gibt neue Dateien bis zu 5 Minuten lang noch in der alten Fassung heraus. Dann hilft der zweite Weg, der immer den neuesten Stand hat.
async function skript(w) {
  for (const weg of [QUELLE + encodeURIComponent(w.datei), FRISCH + encodeURIComponent(w.datei) + "?ref=main"]) {
    try { const c = await text(weg); if (c.startsWith("// Variables used by Scriptable.") && c.trimEnd().endsWith(";") && version(c) >= w.version) return c; } catch (e) {}
  }
  throw new Error("GitHub gibt " + w.name + " gerade noch nicht in der neuen Fassung heraus. Es wurde nichts geändert. Versuch es in 5 Minuten noch mal.");
}
function version(code) { const m = /^const VERSION = "([^"]+)";/m.exec(code || ""); return m ? m[1] : ""; }
function veraltet(x, w) { const v = version(x.code); return !/^\d{4}-/.test(v) || v < w.version; }
// Nimmt die Werte der Einstellungen aus der alten Fassung mit, sonst nichts
function mitEinstellungen(neu, alt, namen) {
  for (const n of namen || []) { const muster = new RegExp("^const " + n + " = (.*);", "m"), a = muster.exec(alt || ""); if (a && /^(true|false|-?[\d.]+|"[^"\n]*")$/.test(a[1])) neu = neu.replace(muster, () => "const " + n + " = " + a[1] + ";"); }
  return neu;
}
async function frage(titel, inhalt, knoepfe) { const a = new Alert(); a.title = titel; a.message = inhalt; knoepfe.forEach(k => a.addAction(k)); a.addCancelAction(knoepfe.length ? "Abbrechen" : "OK"); return a.presentAlert(); }

async function los() {
  const alle = await finde(JSON.parse(await text(QUELLE + "liste.json")).widgets), da = alle.filter(w => w.da.length), fehlen = alle.filter(w => !w.da.length), neu = da.filter(w => w.da.some(x => veraltet(x, w)));
  const erster = da.length ? da[0].da[0] : null, ziel = erster || (vonHier && orte.some(o => gleich(o.dir, vonHier) && o.skripte) ? { fm: inWolke && wolke ? wolke : lokal, dir: vonHier } : { fm: orte[0].fm, dir: orte[0].dir });
  const alt = { fm: ziel.fm, dir: ziel.fm.joinPath(ziel.dir, "alte-fassungen") };
  const stand = alle.map(w => w.name + (w.da.length && w.da[0].name !== w.name ? " (bei dir „" + w.da.map(x => x.name).join("“, „") + "“)" : "") + ": " + (!w.da.length ? "nicht gefunden" : neu.includes(w) ? "neu" + (w.neu ? ". " + w.neu : "") : "aktuell"));
  if (!da.length) stand.push("", "Gesucht in:", ...orte.map(o => o.art + ": " + o.skripte + " Skripte"), "Updater liegt in: " + (pfad || "unbekannt"));
  const wahl = [];
  if (neu.length) wahl.push([neu.length === 1 ? neu[0].name + " aktualisieren" : "Alle " + neu.length + " aktualisieren", () => hole(neu, ziel, alt)]);
  if (fehlen.length) wahl.push([fehlen.length === 1 ? fehlen[0].name + " installieren" : "Fehlende installieren", () => hole(fehlen, ziel, alt)]);
  // Nur anbieten, wenn es zu einem Skript wirklich eine ältere, andere Fassung gibt
  const alte = []; for (const w of da) { const p = alt.fm.joinPath(alt.dir, w.datei + ".txt"); if (alt.fm.fileExists(p)) { const code = await lies(alt.fm, p); if (code !== w.da[0].code) alte.push([w, code]); } }
  if (alte.length) wahl.push(["Notfall: alte Fassung zurückholen", () => zurueck(alte)]);
  const i = await frage(neu.length ? "Es gibt Neues" : da.length ? "Alles aktuell" : "Keine Widgets gefunden", stand.join("\n"), wahl.map(x => x[0]));
  if (i >= 0 && wahl[i]) await wahl[i][1]();
}
async function hole(liste, ziel, alt) {
  // Erst alles laden und prüfen, dann schreiben. So bleibt nie ein halbes Skript zurück.
  const fertig = [];
  for (const w of liste) fertig.push([w, await skript(w)]);
  if (!alt.fm.fileExists(alt.dir)) alt.fm.createDirectory(alt.dir, true);
  for (const [w, code] of fertig) {
    if (w.da.length) alt.fm.writeString(alt.fm.joinPath(alt.dir, w.datei + ".txt"), w.da[0].code);
    for (const x of w.da.length ? w.da : [{ fm: ziel.fm, pfad: ziel.fm.joinPath(ziel.dir, w.datei), code: "" }]) {
      const inhalt = mitEinstellungen(code, x.code, w.einstellungen); x.fm.writeString(x.pfad, inhalt);
      if (x.fm.readString(x.pfad) !== inhalt) throw new Error(w.name + " ließ sich nicht speichern.");
    }
  }
  await frage("Fertig", fertig.map(([w]) => w.name + " ist jetzt aktuell").join("\n") + "\n\nDie Widgets auf dem Home-Bildschirm ziehen beim nächsten Neuladen nach.", []);
}
async function zurueck(alte) {
  const i = await frage("Alte Fassung zurückholen", "Nur nötig, wenn nach einem Update etwas nicht mehr geht. Welches Skript soll wieder so sein wie vorher?", alte.map(([w]) => w.name));
  if (i < 0 || !alte[i]) return;
  const [w, code] = alte[i]; w.da.forEach(x => x.fm.writeString(x.pfad, code));
  await frage("Fertig", w.name + " ist wieder auf dem alten Stand. Der Updater bietet die neue Fassung beim nächsten Start wieder an.", []);
}

try { await los(); } catch (e) { await frage("Das hat nicht geklappt", String(e.message || e) + "\n\nUpdater " + VERSION + "\n" + (pfad || "Speicherort unbekannt"), []); }
Script.complete();
