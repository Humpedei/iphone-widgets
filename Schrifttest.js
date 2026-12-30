// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: magic;
// SCHRIFTTEST: Kann sich im Widget etwas von selbst bewegen?
// Ein Timer zählt im Widget jede Sekunde weiter. Mit einer eigenen Schrift zeigt er statt Ziffern Bilder.
// Einmal in Scriptable öffnen und den Schritten folgen. Danach als großes Widget auf den Home-Bildschirm legen.

const VERSION = "2026-12-30 20:13";

/* ---------- GEMEINSAMER KERN: Größe, Tippen, Speicher, Protokoll ---------- */

const MIN = 60000, STD = 60 * MIN, TAG = 24 * STD, jetzt = Date.now();
const lager = FileManager.local(), ORDNER = lager.joinPath(lager.documentsDirectory(), "widget-daten");
const schritte = [];   // was in diesem Lauf geklappt hat und was nicht

// iOS 27 nennt das neue hohe Format "extraLargePortrait". "extraLarge" ist das Querformat vom iPad.
function format() {
  const roh = config.widgetFamily, wunsch = String(args.widgetParameter || "").toLowerCase();
  if (roh && roh.startsWith("accessory")) return roh;
  if (/ganz/.test(wunsch)) return "hoch";   // Notausgang: beim Widget unter Parameter "ganz groß" eintragen
  if (roh === "small" || roh === "medium" || roh === "large") return roh;
  if (roh === "extraLarge" && Device.isPad()) return "large";
  return roh ? "hoch" : "large";
}
// Größe in Punkten je iPhone. Quelle: Apple-Richtlinien (Oktober 2026), hoch = 2 x groß - klein.
function masse(f) {
  const b = Device.screenSize(), w0 = Math.min(b.width, b.height), h0 = Math.max(b.width, b.height);
  const T = { 932: [170, 364, 382], 926: [170, 364, 382], 896: [169, 360, 379], 852: [158, 338, 354], 844: [158, 338, 354], 812: [155, 329, 345], 780: [155, 329, 345], 736: [157, 348, 357], 678: [158, 334, 354], 667: [148, 321, 324], 568: [141, 292, 311] };
  const w = Math.round(w0 * 0.84), [k, m, g] = T[h0] || [Math.round(w * 0.47), w, Math.round(w * 1.045)];
  return f === "small" ? [k, k] : f === "medium" ? [m, k] : f === "hoch" ? [m, 2 * g - k] : [m, g];
}

// Tippen im Widget (ab Scriptable 1.8): wirkt nur mit fester Größe und einem Hintergrund, 1 % Weiß reicht.
// Nie eine Tippfläche in eine andere legen. Die id nennt das Ziel ("zeit-17"), nicht den Schritt ("weiter").
function tippbar(stapel, name, id, farbe) {
  stapel.backgroundColor = farbe || new Color("#FFFFFF", 0.01);
  if (typeof stapel.setAction === "function") stapel.setAction(name, { id });
}
function aktion() { const a = args.widgetAction; return a && a.id ? String(a.id) : null; }
function knopf(ziel, symbol, name, id, groesse, aus, farbe) {
  const s = ziel.addStack(); s.size = new Size(groesse, groesse); s.cornerRadius = groesse / 2; s.centerAlignContent();
  const b = s.addImage(SFSymbol.named(symbol).image); b.imageSize = new Size(groesse * 0.46, groesse * 0.46); b.tintColor = new Color("#FFFFFF", aus ? 0.3 : 0.9);
  if (aus) s.backgroundColor = new Color("#FFFFFF", 0.05); else tippbar(s, name, id, farbe || new Color("#FFFFFF", 0.15));
}

function schreib(ziel, inhalt, schrift, farbe, schrumpf, zeilen) {
  const t = ziel.addText(String(inhalt)); t.font = schrift; t.textColor = farbe; t.lineLimit = zeilen || 1; t.minimumScaleFactor = schrumpf || 0.8; return t;
}

function pfadZu(name) { if (!lager.fileExists(ORDNER)) lager.createDirectory(ORDNER, true); return lager.joinPath(ORDNER, name); }
function lies(name) { try { const p = pfadZu(name + ".json"); return lager.fileExists(p) ? JSON.parse(lager.readString(p)) : null; } catch (e) { return null; } }
function merke(name, wert) { try { lager.writeString(pfadZu(name + ".json"), JSON.stringify(wert)); } catch (e) { schritte.push("Speichern: " + e); } }

// Was angetippt wurde, gilt für dieses Widget und verfällt nach einer Weile
function zustand(leer, minuten) {
  const name = "zustand-" + Script.name().replace(/[^\wäöüÄÖÜß ]/g, "") + "-" + format() + "-" + String(args.widgetParameter || "").replace(/\W/g, ""), z = lies(name);
  const alt = z && (aktion() || jetzt - z.zeit < minuten * MIN) ? z : Object.assign({ zeit: 0 }, leer);
  return { wert: alt, sichern() { alt.zeit = jetzt; merke(name, alt); } };
}

async function hole(url, art) {
  const r = new Request(url); r.timeoutInterval = 8;
  const antwort = art === "daten" ? await r.load() : await r.loadString();
  const code = r.response && r.response.statusCode;
  if (code && code !== 200) { const f = new Error("Fehler " + code); f.code = code; throw f; }
  return art === "daten" ? antwort : JSON.parse(antwort);
}

// Jeder Lauf im Widget wird notiert. In der App steht das unter "Technik", dann sieht man, woran es liegt.
function protokoll(fehler) {
  const p = lies("protokoll-" + Script.name()) || [];
  p.unshift({ zeit: jetzt, version: VERSION, format: String(config.widgetFamily), aktion: aktion(), schritte, fehler: fehler ? String(fehler) : null });
  merke("protokoll-" + Script.name(), p.slice(0, 6));
}
function technik() {
  const b = Device.screenSize(), uhr = ms => new Date(ms).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  const knoepfe = typeof new ListWidget().addButton === "function";
  return ["Version " + VERSION + ", iOS " + Device.systemVersion() + ", Bildschirm " + b.width + " x " + b.height, "Knöpfe im Widget: " + (knoepfe ? "ja" : "nein, Scriptable ab 1.8 nötig")]
    .concat((lies("protokoll-" + Script.name()) || []).map(p => uhr(p.zeit) + " | " + p.format + " | Version " + p.version + (p.aktion ? " | getippt: " + p.aktion : "") + (p.schritte.length ? " | " + p.schritte.join("; ") : "") + (p.fehler ? " | FEHLER " + p.fehler : "")));
}

async function starte(baue, zeigeApp) {
  if (!config.runsInWidget) { await zeigeApp(); Script.complete(); return; }
  let w;
  try { w = await baue(format()); protokoll(); } catch (e) {
    protokoll(e);
    w = new ListWidget(); w.backgroundColor = new Color("#22262B"); w.setPadding(16, 16, 16, 16);
    schreib(w, Script.name() + " " + VERSION, Font.boldSystemFont(13), new Color("#FFFFFF")); w.addSpacer(4);
    schreib(w, String(e), Font.systemFont(11), new Color("#FFFFFF", 0.8), 0.8, 6);
    w.refreshAfterDate = new Date(jetzt + 10 * MIN);
  }
  Script.setWidget(w); Script.complete();
}

/* ---------- SCHRIFTTEST ---------- */

const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.72), GRUEN = new Color("#7DF5D6"), STRAHL = new Color("#7DF5D6", 0.42), GOLD = new Color("#FFD479");

// Eigene Schrift. Findet iOS sie nicht, nimmt es vermutlich eine andere, dann stehen dort Ziffern.
function eigene(name, groesse) { try { return new Font(name, groesse); } catch (e) { schritte.push(name + ": " + e); return Font.systemFont(12); } }

// Zählt ab der letzten vollen Minute, dann stimmen die Sekunden mit der Uhr überein
function uhrwerk(ziel, schrift, farbe) {
  const t = ziel.addDate(new Date(Math.floor(jetzt / MIN) * MIN)); t.applyTimerStyle(); t.leftAlignText(); t.font = schrift; t.textColor = farbe; t.lineLimit = 1; return t;
}
function bild(b, h, male) {
  const c = new DrawContext(); c.size = new Size(b, h); c.opaque = false; c.respectScreenScale = true;
  const kreis = (x, y, r, farbe, fuell) => { const e = new Rect(x - r, y - r, 2 * r, 2 * r); if (fuell) { c.setFillColor(farbe); c.fillEllipse(e); } else { const p = new Path(); for (let i = 0; i <= 72; i++) { const a = i * Math.PI / 36, q = new Point(x + Math.sin(a) * r, y + Math.cos(a) * r); if (i) p.addLine(q); else p.move(q); } c.setStrokeColor(farbe); c.setLineWidth(1); c.addPath(p); c.strokePath(); } };
  const strich = (x1, y1, x2, y2, farbe, dick) => { const p = new Path(); p.move(new Point(x1, y1)); p.addLine(new Point(x2, y2)); c.setStrokeColor(farbe); c.setLineWidth(dick); c.addPath(p); c.strokePath(); };
  male(kreis, strich); return c.getImage();
}
const radarBild = g => bild(g, g, (kreis, strich) => {
  const m = g / 2, linie = a => new Color("#7DF5D6", a);
  kreis(m, m, m - 1, new Color("#0B3B38"), true);
  strich(m, 2, m, g - 2, linie(0.18), 1); strich(2, m, g - 2, m, linie(0.18), 1);
  for (const k of [1, 0.66, 0.33]) kreis(m, m, (m - 1) * k, linie(k === 1 ? 0.7 : 0.3));
  for (const [x, y] of [[0.3, 0.28], [0.72, 0.4], [0.58, 0.78]]) kreis(x * g, y * g, 3, GOLD, true);
  kreis(m, m, 3, WEISS, true);
});
const mastBild = (b, h) => bild(b, h, (kreis, strich) => strich(b / 2, b / 2, b / 2, h, new Color("#DCE9EA", 0.85), 4));

// Ein Bild mit einem Timer darüber. Die Schrift ist etwas kleiner als das Feld, sonst könnte iOS sie abschneiden.
function bewegt(ziel, hintergrund, b, h, name, farbe) {
  const s = ziel.addStack(); s.size = new Size(b, h); s.backgroundImage = hintergrund; s.layoutVertically(); const g = Math.floor(b * 0.96), rand = (b - g) / 2, links = (b - 0.98 * g) / 2; s.setPadding(rand, links, h > b ? 0 : rand, b - g - links);   // oben, links, unten, rechts: Die Bilder sind 0,98 Schriftgrößen breit
  uhrwerk(s, eigene(name, g), farbe); if (h > b) s.addSpacer(); return s;
}
function zeile(ziel, titel, male) {
  const s = ziel.addStack(); s.size = new Size(92, 62); s.layoutVertically(); schreib(s, titel, Font.systemFont(11), GRAU, 0.7); s.addSpacer(3); male(s); s.addSpacer();
}

async function baueWidget(f) {
  const w = new ListWidget(), [B, H] = masse(f); w.backgroundColor = new Color("#071F20"); w.refreshAfterDate = new Date(jetzt + 30 * MIN);
  if (f.startsWith("accessory")) { schreib(w, "Bitte groß", Font.systemFont(12), WEISS); return w; }
  if (f === "small" || f === "medium") { w.setPadding(0, 0, 0, 0); const g = H - 24, s = w.addStack(); s.size = new Size(B, g); s.addSpacer(); bewegt(s, radarBild(g), g, g, "WidgetStrahl", STRAHL); s.addSpacer(); return w; }
  w.setPadding(14, 14, 14, 14);
  schreib(w, "Schrifttest, gebaut " + new Date(jetzt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), Font.semiboldSystemFont(13), WEISS); w.addSpacer(8);
  const g = Math.min(B - 28 - 100, 230), oben = w.addStack(); oben.size = new Size(B - 28, g);
  bewegt(oben, radarBild(g), g, g, "WidgetStrahl", STRAHL); oben.addSpacer(); bewegt(oben, mastBild(90, g), 90, g, "WidgetWindrad", WEISS);
  w.addSpacer();
  const unten = w.addStack(); unten.size = new Size(B - 28, 62);
  zeile(unten, "1 Uhr läuft?", s => uhrwerk(s, Font.boldSystemFont(22), WEISS)); unten.addSpacer();
  zeile(unten, "2 Strahl steht?", s => { const t = s.addText("0:08"); t.font = eigene("WidgetStrahl", 44); t.textColor = GRUEN; t.lineLimit = 1; }); unten.addSpacer();
  zeile(unten, "3 Schreibschrift?", s => { const t = s.addText("Hallo"); t.font = eigene("SnellRoundhand", 24); t.textColor = GOLD; t.lineLimit = 1; });
  return w;
}

async function zeigeApp() {
  for (;;) {
    const a = new Alert(); a.title = "Schrifttest";
    a.message = "Version " + VERSION + "\n\n1. „Schriften sichern“ antippen und in „Dateien“ ablegen.\n2. Die Datei „Bewegung.mobileconfig“ in der App Dateien antippen.\n3. iPhone-Einstellungen öffnen, oben auf „Profil geladen“ und installieren. Es heißt „Bewegung für Widgets (Test)“, ist nicht signiert und enthält nur zwei Schriften.\n4. Hierher zurück: „Vorschau zeigen“.";
    for (const x of ["Schriften sichern", "Vorschau zeigen", "Technik"]) a.addAction(x);
    a.addCancelAction("Schließen");
    const wahl = await a.presentAlert();
    if (wahl === 0) await DocumentPicker.exportString(PROFIL(), "Bewegung.mobileconfig");
    else if (wahl === 1) { const w = await baueWidget("large"); await w.presentLarge(); }
    else if (wahl === 2) { const t = new Alert(); t.title = "Technik"; t.message = technik().join("\n"); t.addAction("OK"); await t.presentAlert(); }
    else return;
  }
}

// Das Profil mit den zwei Schriften
function PROFIL() { return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>PayloadContent</key>
	<array>
		<dict>
			<key>Font</key>
			<data>
			AAEAAAALAIAAAwAwR1NVQpyBkw4AAFrQAAAC+k9TLzJFPueGAAAB
			OAAAAGBjbWFwhCtAkgAAAkgAAACAZ2x5ZlECsvcAAANcAABUimhl
			YWQxkfu4AAAAvAAAADZoaGVhBvcA9QAAAPQAAAAkaG10eCY1JA0A
			AAGYAAAArmxvY2F5x474AAACyAAAAJRtYXhwAGEAWQAAARgAAAAg
			bmFtZRKtLJoAAFfoAAABO3Bvc3Tot4uuAABZJAAAAakAAQAAAAEA
			AEfPNBVfDzz1AAMD6AAAAADnU1xAAAAAAOdTXEAACv9MA8oDDAAA
			AAMAAgAAAAAAAAABAAADIP84AAAD1AAK/doDygABAAAAAAAAAAAA
			AAAAAAAADgABAAAASQBXABcAAAAAAAIAAAAAAAAAAAAAAAAAAAAA
			AAMD1AGQAAUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
			AAAAgAAAAwAAAEAAAAAAAAAAAD8/Pz8AAAAgIhIDIP84AAADIADI
			AAAAAAAAAAAAAAAAAAAAIAAEAAAAAAAAAAAAAAGuAAAAAAAAAAAA
			AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPUAPoBJgFV
			AYYBtwHhAeEB4QHhAeEB4QHhAeEB4QHhAeEB4QHhAeEB4QHhAeEB
			4QHhAeEB4QHhAeEB4QHhAeEBuAGGAVYBJwD6ANAAqQCFAGYASgAz
			ACEAFAANAAoACgAKAAoACgAKAA0AFAAhADMASgBlAIUAqADPAAAA
			AAACAAAAAwAAABQAAwABAAAAFAAEAGwAAAAWABAAAwAGACAALQA5
			ADoAoCAJIAsgDyAvIhL//wAAACAALQAwADoAoCAJIAsgDiAvIhL/
			///h/9T/0//I/2Hf+N/2AADf0t3vAAEAAAAAAAAAAAAAAAAAAAAI
			AAAAAAAAAAEAAQAAAAAAAAAhACEAIQAhACEAIQAhACEAIQAhACEA
			zQF4AiQCzwN7BCkE2QWPBkoHCQfJCIcJQQn4CqoLVgwBDK0NWA4E
			DrIPYhAYENMRkhJSExATyhSBFTMV3xaKFzYX4RiNGTsZ6xqhG1wc
			GxzbHZkeUx8KH7wgaCETIb8iaiMWI8QkdCUqJeUmpCdkKCIo3CmT
			KkUAAQGuAPACJgFoABMAAAEfBA8ELwQ/AwHqExAOCAMDCA4QExMQ
			DggDAwgOEAFoAwgOEBMTEA4IAwMIDhATExAOCAAAFwD6ASMB8wMM
			ABMAFwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoA
			TQBQAFMAVgAAATMfAhUVDwIjIy8CNTU/AhcjETMRAzMRAzcTAzMT
			AzcTAzcTAzcTAzcTAzcTAzcTAzcTAzcTAzcTAzcTAzcTAzcTAzMT
			AzcTAzMTAzcTAzcTAzUB6gMCAgICAgIDAwICAgICAgMJCQ0NGQwN
			JAsZMAomOwkyRwg/UwhLXgdXagZkdQVwgQV8jASImASUowOgrwOs
			ugK4xQLD0AHP2wHa5gHl8AE1AgICAwMCAgICAgIDAwICAgkB4P4g
			AeD+IAHfAf4gAd/+IQHeAf4hAdwB/iMB2wH+JAHZAf4mAdcB/igB
			1AL+KgHRAv4tAc4C/jABywH+NAHHAv43AcMB/jwBvwH+QAG7/kUB
			tgH+SQGx/k8BqwH+VAGlAf5aAZ8BAAAXASYBIwIcAwwAEwAXABoA
			HQAgACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBW
			AAABMx8CFRUPAiMjLwI1NT8CFycTFwMTFwMTMwMTFwMTMwMDMxED
			MxMDMxMDNxMDMxMDNxMDNxMDNxMDNxMDNxMDNxMDMxMDNxMDMxMD
			MxMDMRMDNwHqAwICAgICAgMDAgICAgICAwkyCTIlDTIaDCYOCxkC
			Cw0JCRUIDSEIGS0HJjgGMkQFP1AFS1wFV2cDZHMDcH8DfIoCiJYC
			lKICoK0BrLi4xAEBNQICAgMDAgICAgICAwMCAgIJAQHdAf4jAd8C
			/iMB3/4hAeAB/iEB4P4gAeD+IAHg/iAB3/4hAd4B/iEB3f4jAdsB
			/iQB2QH+JgHXAf4oAdUB/ioB0gH+LQHPAf4wAcz+NAHIAf43AcT+
			PAHA/kABu/5FAbYBAAAXAVUBIwJOAwwAEwAXABoAHQAgACMAJgAp
			ACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUP
			AiMjLwI1NT8CFycTFwMTFwMTFwMTFwMTFwMTFwMTMwMTFwMTMwMD
			MxEDMxMDMxMDNxMDMxMDNxMDMxMDMxMDNxMDNxMDNxMDMxMDNwHq
			AwICAgICAgMDAgICAgICAwlkCWRXDWRMC1dAC0s1Cj8pCTIdCSYR
			CBkGBw0GBhIFDR4FGSoEJjYEMkIDP04DS1oDV2YCZHEBcH0BfIkB
			iJUBATUCAgIDAwICAgICAgMDAgICCQIB1QH+KgHYAv4qAdoC/igB
			3AL+JgHdAf4kAd4B/iMB3/4hAeAB/iEB4P4gAeD+IAHg/iAB3/4h
			Ad4B/iEB3f4jAdsB/iQB2v4mAdj+KAHVAf4qAdIB/i0BzwH+MAHM
			/jQByAEAABcBhgEjAn4DDAATABcAGgAdACAAIwAmACkALAAvADIA
			NQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1
			PwIXJxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMzAxMX
			AxMzAwMzEQMzEwMzEwM3EwMzEwMzEwMzEwMzEwM1AeoDAgICAgIC
			AwMCAgICAgIDCZUIlIgMlH0LiHELfGYKcFsJZE8IV0MISzgHPywG
			MiAGJhQFGQgFDQQEEAMNHAMZKAImNAIyQAE/TAFLWAFXZAE1AgIC
			AwMCAgICAgIDAwICAgkDAcgC/jcBzAP+NwHQBP40AdIC/jAB1QL+
			LQHXAf4qAdkB/igB2wH+JgHdAf4kAd4B/iMB3/4hAeAB/iEB4P4g
			AeD+IAHg/iAB3/4hAd4B/iEB3f4jAdz+JAHa/iYB2P4oAdUBABcB
			twEjAq0DDAATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBB
			AEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXJxMXAxMX
			AxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMzAxMXAxMz
			AxMzAxMzAwMzEQMzEwMzEwM1EwMzAeoDAgICAgICAwMCAgICAgID
			CMMIw7cMw60LuKIKrJcJoIsJlIAIiHUHfGkHcF4GZFIFV0YFSzoF
			Py4EMiIEJhYDGQoDDQICDgENGgEZJiYzAQE1AgICAwMCAgICAgID
			AwICAgkEAbYD/kkBvAX+SQHABf5FAcQE/kAByAT+PAHLAv43Ac8D
			/jQB0gL+MAHUAf4tAdcB/ioB2QH+KAHbAf4mAdz+JAHeAf4jAd/+
			IQHf/iEB4P4gAeD+IAHg/iAB3/4hAd4B/iEB3QAAFwHhASMC2gMM
			ABMAFwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoA
			TQBQAFMAVgAAATMfAhUVDwIjIy8CNTU/AhcnExcDExcDExcDExcD
			ExcDExcDExcDExcDExcDExcDExcDExcDExcDEzMDExcDExcDEzMD
			ExcDEzMDEzMDEzMDAzMB6gMCAgICAgIDAwICAgICAgMI8Ajw5Qvw
			2gvl0AraxQrPuwjDsAi4pQesmgagjgaUgwWIdwV8bARwYARkVANX
			SANLPAM/MAIyJAImGAEZDAENAQEBNQICAgMDAgICAgICAwMCAgIJ
			BAGgBP5gAaYG/mABqwX+WgGxBf5UAbYF/k8BugP+SQG/BP5FAcMD
			/kABxwP+PAHKAf43Ac4C/jQB0QH+MAHUAf4tAdb+KgHZAf4oAdsB
			/iYB3P4kAd4B/iMB3/4hAd/+IQHg/iAB4AAAFwHhASMDBAMJABMA
			FwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQ
			AFMAVgAAATMfAhUVDwIjIy8CNTU/AhcnARcBARcBARcBExcBExcD
			ExcDExcDExcDExcDExcDExcDExcDExcDExcDExcDEzMDEzMDEzMD
			EzMDEzMDEzMDEzEB6gMCAgICAgIDAwICAgICAgMHARoH/uYBEAr+
			5gEGCv7w/An++/IJ++gI8N4H5dMH2sgHz70Gw7MFuKcFrJwEoJED
			lIUDiHoCfG4CcGICZFYBV0oBSz4BPzIBNQICAgMDAgICAgICAwMC
			AgIJBQGFBv58AYwI/nwBkgb+dAGZBv5tAZ8G/mcBpAT+YAGqBP5a
			Aa8D/lQBtAP+TwG5Av5JAb4D/kUBwgL+QAHGAv48AcoB/jcBzQH+
			NAHQ/jAB0/4tAdb+KgHY/igB2v4mAdz+JAHdABcB4QEjAysDAgAT
			ABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0A
			UABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXJwEXAQEXAQEXAQEXAQEX
			AQEXAQEXARMXARMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMXAxMz
			AxMXAxMzAxMzAxMzAeoDAgICAgICAwMCAgICAgIDBwFBB/6/ATcK
			/r8BLgr+yAElCf7SARwI/twBEwf+5gEJB/7w/wb++/UG++sF8OAF
			5dYE2ssEz8ADw7UDuKoCrJ4CoJMBlIcBiHsBfG8BcGMBATUCAgID
			AwICAgICAgMDAgICCQYBZQb+mwFtCP6bAXUI/pMBfAf+iwGDBv6D
			AYoG/nwBkAT+dAGXBP5tAZ0E/mcBowP+YAGoAv5aAa4C/lQBswL+
			TwG4Af5JAb0C/kUBwQH+QAHFAf48Acn+NwHNAf40AdD+MAHT/i0B
			1gAXAeEBIwNPAvUAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7
			AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFycB
			FwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwETFwMT
			FwMTFwMTFwMTFwMTMwMTFwMTFwMTFQMTMQHqAwICAgICAgMDAgIC
			AgICAwYBZQb+mwFcCf6bAVQI/qQBSwj+rQFDB/62AToH/r8BMQf+
			yAEoBv7SAR8F/twBFQX+5gELBf7wAQEE/vv3BPvtA/DiA+XYAtrN
			As/CAcO2ArirAaygoJQBNQICAgMDAgICAgICAwMCAgIJBwFBB/6/
			AUsK/r8BUwn+tgFbCP6tAWMH/qQBawb+mwFyBf6TAXoF/osBgQT+
			gwGIBP58AY8D/nQBlQL+bQGcA/5nAaIC/mABpwH+WgGtAf5UAbIB
			/k8Bt/5JAbwB/kUBwQH+QAHFAf48AckAABcB4QEjA24C4wATABcA
			GgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABT
			AFYAAAEzHwIVFQ8CIyMvAjU1PwIXJwEXAQEXAQEXAQEXAQEXAQEX
			AQEXAQEXAQEXAQEXAQEXAQEXAQEXAQEXAQEXAQEXARMXAxMXAxMX
			AxMzAxMXAxMxAeoDAgICAgICAwMCAgICAgIDBQGEBf58AX0H/nwB
			dQj+gwFuB/6LAWYH/pMBXgf+mwFWBv6kAU4F/q0BRQX+tgE9BP6/
			ATMF/sgBKgT+0gEhA/7cARcD/uYBDQP+8AEDAv77+QL77gLw5AHl
			2QHazgHPwwE1AgICAwMCAgICAgIDAwICAgkHARoH/uYBJQv+5gEu
			Cv7cATcJ/tIBPwf+yAFIB/6/AVEH/rYBWQb+rQFhBf6kAWkE/psB
			cQT+kwF4A/6LAX8C/oMBhwP+fAGNAf50AZQB/m0BmgH+ZwGhAf5g
			AacB/loBrP5UAbIB/k8BtwAXAeEBIwOKAswAEwAXABoAHQAgACMA
			JgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8C
			FRUPAiMjLwI1NT8CFyclFwUlFwUBFwUBFwEBFwEBFwEBFwEBFwEB
			FwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBMwEBMQETFwMT
			MQHqAwICAgICAgMDAgICAgICAwQBnwX+YAGZB/5gAZMG/mcBjAf+
			bQGGBv50AX8F/nwBeAX+gwFwBf6LAWgF/pMBYAX+mwFYBP6kAVAD
			/q0BRwP+tgE+A/6/ATUD/sgBLAL+0gEiAv7cARkB/uYBDwH+8AEF
			/vv6AfvwATUCAgIDAwICAgICAgMDAgICCQjwCPD7C/ABBQr7AQ8K
			/vsBGAj+8AEiCP7mASsH/twBNAb+0gE9Bf7IAUYF/r8BTgT+tgFX
			BP6tAV8D/qQBZwL+mwFvAv6TAXcC/osBfgH+gwGFAf58AYz+dAGT
			/m0BmgH+ZwGgAAAXAeEBIwOhArEAEwAXABoAHQAgACMAJgApACwA
			LwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMj
			LwI1NT8CFyclFwUlFwUlFwUlFwUlFwUlFwUBFwUBFwEBFwEBFwEB
			FwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBFwEBMQEBFQHqAwIC
			AgICAgMDAgICAgICAwQBtwT+SQGxBv5JAawF/k8BpwX+VAGhBf5a
			AZsF/mABlQT+ZwGOBf5tAYgE/nQBgQP+fAF5BP6DAXID/osBagP+
			kwFiA/6bAVoC/qQBUgH+rQFJAf62AUAB/r8BNwH+yAEtAf7SAST+
			3AEaATUCAgIDAwICAgICAgMDAgICCQjDCMPPDMPZCs/kCtruCeX4
			CPABAgf7AQwH/vsBFgb+8AEfBf7mASkF/twBMgT+0gE7A/7IAUQD
			/r8BTQP+tgFVAv6tAV4C/qQBZgH+mwFuAf6TAXYB/osBff6DAYUB
			ABcB4QEjA7MCkQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsA
			PgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXJyUX
			BSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBQEXBQEXAQEXAQEX
			AQEXAQEXAQEXAQEXAQEXAQEVAQEVAQExAeoDAgICAgICAwMCAgIC
			AgIDAwHJA/43AcQF/jcBwAT+PAG8BP5AAbcE/kUBswT+SQGuA/5P
			AagE/lQBogT+WgGdA/5gAZYD/mcBkAP+bQGJA/50AYIC/nwBewL+
			gwFzAv6LAWwB/pMBZAH+mwFbAf6kAVP+rQFK/rYBQQE1AgICAwMC
			AgICAgIDAwICAgkJlAmUoQ2UrAygtgqswQm4zAnD1gfP4Qfa6wbl
			9QXwAQAF+wEKBf77ARMD/vABHQP+5gEnA/7cATAC/tIBOQH+yAFD
			Av6/AUsB/rYBVAH+rQFdAf6kAWUAABcB4QEjA8ACbgATABcAGgAd
			ACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYA
			AAEzHwIVFQ8CIyMvAjU1PwIXJyUXBSUXBSUXBSUXBSUXBSUXBSUX
			BSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBQEXAQEXAQEXAQEXAQEX
			AQEzAQEXAeoDAgICAgICAwMCAgICAgIDAgHWAv4qAdMD/ioB0AP+
			LQHNA/4wAckD/jQBxgP+NwHCAv48Ab0D/kABuQL+RQG0A/5JAa8C
			/k8BqQP+VAGkAv5aAZ4C/mABmAH+ZwGRAv5tAYoC/nQBgwH+fAF8
			Af6DAXQB/osBbAH+kwFkAQE1AgICAwMCAgICAgIDAwICAgkJZAlk
			cAxkfAxwhwt8kgqInQmUqAigswesvga4yQbD1AXP3gTa6QTl8wPw
			/gP7AQgD/vsBEgL+8AEcAv7mASUB/twBLwH+0gE4/sgBQgEAABcB
			4QEjA8cCRwATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBB
			AEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXJyUXBSUX
			BSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUXBSUX
			BSUXBSUXBSUXBSUVBQEXAQEXAQEVAeoDAgICAgICAwMCAgICAgID
			AQHdAf4jAdwB/iMB2gL+JAHYAv4mAdYC/igB0wP+KgHRAv4tAc4C
			/jABygL+NAHHAv43AcMB/jwBvgL+QAG6Af5FAbUC/kkBsAH+TwGq
			Av5UAaUB/loBnwH+YAGZ/mcBkgH+bQGLAf50AYQBNQICAgMDAgIC
			AgICAwMCAgIJCTIJMj8NMksMP1YLS2EKV20JZHgIcIQIfI8HiJoG
			lKUFoLEFrLwEuMcEw9IDz9wC2ucC5fIC8PwB+wEGAf77AREB/vAB
			GwEAFwHhASMDygIcABMAFwAaAB0AIAAjACYAKQAsAC8AMgA1ADgA
			OwA+AEEARABHAEoATQBQAFMAVgAAATMfAhUVDwIjIy8CNTU/Ahc1
			IRUhJRUhJRcFJRUFJRcFJRcFJRcFJRcFJRcFJRcFJRcFJRcFJRcF
			JRcFJRcFJRcFJRUFJRcFJRUFJRcFJRcFJTMB6gMCAgICAgIDAwIC
			AgICAgMB4P4gAeD+IAHfAf4gAd/+IQHeAf4hAdwB/iMB2wH+JAHZ
			Af4mAdcB/igB1AL+KgHRAv4tAc4C/jABywH+NAHHAv43AcMB/jwB
			vwH+QAG7/kUBtgH+SQGx/k8BqwH+VAGlAf5aAZ8BATUCAgIDAwIC
			AgICAgMDAgICCQkJDQ0ZDA0kCxkwCiY7CTJHCD9TCEteB1dqBmR1
			BXCBBXyMBIiYBJSjA6CvA6y6ArjFAsPQAc/bAdrmAeXwAAAXAeEA
			+gPKAfAAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7AD4AQQBE
			AEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFzcFByUFByUF
			FSUFByUFFSUlFSElFQUlFQUlFwUlFQUlFwUlFwUlFwUlFwUlFwUl
			FwUlFQUlFwUlFQUlFQUlMQUlFwHqAwICAgICAgMDAgICAgICAwEB
			3QH+IwHfAv4jAd/+IQHgAf4hAeD+IAHg/iAB4P4gAd/+IQHeAf4h
			Ad3+IwHbAf4kAdkB/iYB1wH+KAHVAf4qAdIB/i0BzwH+MAHM/jQB
			yAH+NwHE/jwBwP5AAbv+RQG2AQE1AgICAwMCAgICAgIDAwICAgkJ
			MgkyJQ0yGgwmDgsZAgsNCQkVCA0hCBktByY4BjJEBT9QBUtcBVdn
			A2RzA3B/A3yKAoiWApSiAqCtAay4uMQBAAAXAeEAyAPKAcEAEwAX
			ABoAHQAgACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAA
			UwBWAAABMx8CFRUPAiMjLwI1NT8CFzcFByUFByUFByUFByUFByUF
			ByUFFSUFByUFFSUlFSElFQUlFQUlFwUlFQUlFwUlFQUlFQUlFwUl
			FwUlFwUlFQUlFwHqAwICAgICAgMDAgICAgICAwIB1QH+KgHYAv4q
			AdoC/igB3AL+JgHdAf4kAd4B/iMB3/4hAeAB/iEB4P4gAeD+IAHg
			/iAB3/4hAd4B/iEB3f4jAdsB/iQB2v4mAdj+KAHVAf4qAdIB/i0B
			zwH+MAHM/jQByAEBNQICAgMDAgICAgICAwMCAgIJCWQJZFcNZEwL
			V0ALSzUKPykJMh0JJhEIGQYHDQYGEgUNHgUZKgQmNgQyQgM/TgNL
			WgNXZgJkcQFwfQF8iQGIlQEAABcB4QCYA8oBkAATABcAGgAdACAA
			IwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEz
			HwIVFQ8CIyMvAjU1PwIXNwUHJQUHJQUHJQUHJQUHJQUHJQUHJQUH
			JQUHJQUHJQUVJQUHJQUVJSUVISUVBSUVBSUXBSUVBSUVBSUVBSUV
			BSUzAeoDAgICAgICAwMCAgICAgIDAwHIAv43AcwD/jcB0AT+NAHS
			Av4wAdUC/i0B1wH+KgHZAf4oAdsB/iYB3QH+JAHeAf4jAd/+IQHg
			Af4hAeD+IAHg/iAB4P4gAd/+IQHeAf4hAd3+IwHc/iQB2v4mAdj+
			KAHVAQE1AgICAwMCAgICAgIDAwICAgkJlQiUiAyUfQuIcQt8Zgpw
			WwlkTwhXQwhLOAc/LAYyIAYmFAUZCAUNBAQQAw0cAxkoAiY0AjJA
			AT9MAUtYAVdkABcB4QBpA8oBXwATABcAGgAdACAAIwAmACkALAAv
			ADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMv
			AjU1PwIXNwUHJQUHJQUHJQUHJQUHJQUHJQUHJQUHJQUHJQUHJQUH
			JQUHJQUVJQUHJQUVJQUVJQUVJSUVISUVBSUVBSUzBSUVAeoDAgIC
			AgICAwMCAgICAgIDBAG2A/5JAbwF/kkBwAX+RQHEBP5AAcgE/jwB
			ywL+NwHPA/40AdIC/jAB1AH+LQHXAf4qAdkB/igB2wH+JgHc/iQB
			3gH+IwHf/iEB3/4hAeD+IAHg/iAB4P4gAd/+IQHeAf4hAd0BNQIC
			AgMDAgICAgICAwMCAgIJCMMIw7cMw60LuKIKrJcJoIsJlIAIiHUH
			fGkHcF4GZFIFV0YFSzoFPy4EMiIEJhYDGQoDDQICDgENGgEZJiYz
			AQAAFwHhADwDygE1ABMAFwAaAB0AIAAjACYAKQAsAC8AMgA1ADgA
			OwA+AEEARABHAEoATQBQAFMAVgAAATMfAhUVDwIjIy8CNTU/Ahc3
			BQclBQclBQclBQclBQclBQclBQclBQclBQclBQclBQclBQclBQcl
			BRUlBQclBQclBRUlBQclBRUlBRUlBRUlJRUB6gMCAgICAgIDAwIC
			AgICAgMEAaAE/mABpgb+YAGrBf5aAbEF/lQBtgX+TwG6A/5JAb8E
			/kUBwwP+QAHHA/48AcoB/jcBzgL+NAHRAf4wAdQB/i0B1v4qAdkB
			/igB2wH+JgHc/iQB3gH+IwHf/iEB3/4hAeD+IAHgATUCAgIDAwIC
			AgICAgMDAgICCQjwCPDlC/DaC+XQCtrFCs+7CMOwCLilB6yaBqCO
			BpSDBYh3BXxsBHBgBGRUA1dIA0s8Az8wAjIkAiYYARkMAQ0BAQAA
			FwHhABIDxwE1ABMAFwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+
			AEEARABHAEoATQBQAFMAVgAAATMfAhUVDwIjIy8CNTU/Ahc3AQcB
			AQcBAQcBBQcBBQclBQclBQclBQclBQclBQclBQclBQclBQclBQcl
			BQclBRUlBRUlBRUlBRUlBRUlBRUlBTEB6gMCAgICAgIDAwICAgIC
			AgMFAYUG/nwBjAj+fAGSBv50AZkG/m0Bnwb+ZwGkBP5gAaoE/loB
			rwP+VAG0A/5PAbkC/kkBvgP+RQHCAv5AAcYC/jwBygH+NwHNAf40
			AdD+MAHT/i0B1v4qAdj+KAHa/iYB3P4kAd0BNQICAgMDAgICAgIC
			AwMCAgIJB/7mBwEa/vAKARr++goBEPwJAQXyCfvoCPDeB+XTB9rI
			B8+9BsOzBbinBaycBKCRA5SFA4h6AnxuAnBiAmRWAVdKAUs+AT8y
			ABcB4f/rA8ABNQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsA
			PgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXNwEH
			AQEHAQEHAQEHAQEHAQEHAQEHAQUHAQUHJQUHJQUHJQUHJQUHJQUH
			JQUHJQUHJQUHJQUVJQUHJQUVJQUVJQUVAeoDAgICAgICAwMCAgIC
			AgIDBgFlBv6bAW0I/psBdQj+kwF8B/6LAYMG/oMBigb+fAGQBP50
			AZcE/m0BnQT+ZwGjA/5gAagC/loBrgL+VAGzAv5PAbgB/kkBvQL+
			RQHBAf5AAcUB/jwByf43Ac0B/jQB0P4wAdP+LQHWATUCAgIDAwIC
			AgICAgMDAgICCQf+vwcBQf7JCgFB/tIKATj+2wkBLv7kCAEk/u0H
			ARr+9wcBEP8GAQX1BvvrBfDgBeXWBNrLBM/AA8O1A7iqAqyeAqCT
			AZSHAYh7AXxvAXBjAQAXAeH/xwOzATUAEwAXABoAHQAgACMAJgAp
			ACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUP
			AiMjLwI1NT8CFzcBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEB
			BwEBBwEBBwEFByUFByUFByUFByUFByUFFSUFByUFByUFIyUFMQHq
			AwICAgICAgMDAgICAgICAwcBQQf+vwFLCv6/AVMJ/rYBWwj+rQFj
			B/6kAWsG/psBcgX+kwF6Bf6LAYEE/oMBiAT+fAGPA/50AZUC/m0B
			nAP+ZwGiAv5gAacB/loBrQH+VAGyAf5PAbf+SQG8Af5FAcEB/kAB
			xQH+PAHJATUCAgIDAwICAgICAgMDAgICCQb+mwYBZf6kCQFl/qwI
			AVz+tQgBU/69BwFK/sYHAUH+zwcBOP7YBgEu/uEFAST+6wUBGv71
			BQEQ/v8EAQX3BPvtA/DiA+XYAtrNAs/CAcO2ArirAaygoJQAABcB
			4f+oA6EBNQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBB
			AEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXNwEHAQEH
			AQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEH
			AQEHAQUHJQUHJQUHJQUVJQUHJQUxAeoDAgICAgICAwMCAgICAgID
			BwEaB/7mASUL/uYBLgr+3AE3Cf7SAT8H/sgBSAf+vwFRB/62AVkG
			/q0BYQX+pAFpBP6bAXEE/pMBeAP+iwF/Av6DAYcD/nwBjQH+dAGU
			Af5tAZoB/mcBoQH+YAGnAf5aAaz+VAGyAf5PAbcBNQICAgMDAgIC
			AgICAwMCAgIJBf58BQGE/oMHAYT+iwgBff6SBwF1/poHAW3+ogcB
			Zf6qBgFc/rIFAVP+uwUBSv7DBAFB/s0FATj+1gQBLv7fAwEk/ukD
			ARr+8wMBEP79AgEF+QL77gLw5AHl2QHazgHPwwAXAeH/jAOKATUA
			EwAXABoAHQAgACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBN
			AFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFzcTBwMTBwMBBwMBBwEB
			BwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEB
			BwEBFQEBMQEFByUFMQHqAwICAgICAgMDAgICAgICAwjwCPD7C/AB
			BQr7AQ8K/vsBGAj+8AEiCP7mASsH/twBNAb+0gE9Bf7IAUYF/r8B
			TgT+tgFXBP6tAV8D/qQBZwL+mwFvAv6TAXcC/osBfgH+gwGFAf58
			AYz+dAGT/m0BmgH+ZwGgATUCAgIDAwICAgICAgMDAgICCQT+YQUB
			oP5nBwGg/m0GAZn+dAcBk/56BgGM/oEFAYT+iAUBff6QBQF1/pgF
			AW3+oAUBZf6oBAFc/rADAVP+uQMBSv7CAwFB/ssDATj+1AIBLv7e
			AgEk/ucBARr+8QEBEP77AQX6AfvwAAAXAeH/dQNvATUAEwAXABoA
			HQAgACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBW
			AAABMx8CFRUPAiMjLwI1NT8CFzcTBwMTBwMTBwMTBwMTBwMTBwMB
			BwMBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEBBwEB
			BwEBMQEBIwHqAwICAgICAgMDAgICAgICAwjDCMPPDMPZCs/kCtru
			CeX4CPABAgf7AQwH/vsBFgb+8AEfBf7mASkF/twBMgT+0gE7A/7I
			AUQD/r8BTQP+tgFVAv6tAV4C/qQBZgH+mwFuAf6TAXYB/osBff6D
			AYUBATUCAgIDAwICAgICAgMDAgICCQT+SQQBt/5PBgG3/lQFAbH+
			WQUBrP5fBQGm/mUFAaD+awQBmf5yBQGT/ngEAYz+fwMBhP6HBAF9
			/o4DAXX+lgMBbf6eAwFl/qYCAVz+rgEBU/63AQFK/sABAUH+yQEB
			OP7TAQEu/twBJP7mABcB4f9jA08BNQATABcAGgAdACAAIwAmACkA
			LAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8C
			IyMvAjU1PwIXNxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMH
			AwEHAwEHAQEHAQEHAQEHAQEHAQEHAQEHAQEHAQEjAQEjAQExAeoD
			AgICAgICAwMCAgICAgIDCZQJlKENlKwMoLYKrMEJuMwJw9YHz+EH
			2usG5fUF8AEABfsBCgX++wETA/7wAR0D/uYBJwP+3AEwAv7SATkB
			/sgBQwL+vwFLAf62AVQB/q0BXQH+pAFlATUCAgIDAwICAgICAgMD
			AgICCQP+NwMByf48BQHJ/kAEAcT+RAQBwP5JBAG7/k0EAbf+UgMB
			sf5YBAGs/l4EAab+YwMBoP5qAwGZ/nADAZP+dwMBjP5+AgGE/oUC
			AX3+jQIBdf6UAQFt/pwBAWX+pQEBXP6tAVP+tgFK/r8AABcB4f9W
			AywBNQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQA
			RwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXNxMHAxMHAxMH
			AxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAwEH
			AQEHAQEHAQEHAQEHAQEVAQEHAeoDAgICAgICAwMCAgICAgIDCWQJ
			ZHAMZHwMcIcLfJIKiJ0JlKgIoLMHrL4GuMkGw9QFz94E2ukE5fMD
			8P4D+wEIA/77ARIC/vABHAL+5gElAf7cAS8B/tIBOP7IAUIBATUC
			AgIDAwICAgICAgMDAgICCQL+KgIB1v4tAwHW/jADAdP+MwMB0P43
			AwHM/joDAcn+PgIBxP5DAwHA/kcCAbv+TAMBt/5RAgGx/lcDAaz+
			XAIBpv5iAgGg/mgBAZn+bwIBk/52AgGM/n0BAYT+hAEBff6MAQF1
			/pQBAW3+nAEAABcB4f9PAwUBNQATABcAGgAdACAAIwAmACkALAAv
			ADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMv
			AjU1PwIXNxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMH
			AxMHAxMHAxMHAxMHAxMHAxMHAxMHAxMjAwEHAQEHAQEjAeoDAgIC
			AgICAwMCAgICAgIDCTIJMj8NMksMP1YLS2EKV20JZHgIcIQIfI8H
			iJoGlKUFoLEFrLwEuMcEw9IDz9wC2ucC5fIC8PwB+wEGAf77AREB
			/vABGwEBNQICAgMDAgICAgICAwMCAgIJAf4jAQHd/iQBAd3+JgIB
			3P4oAgHa/ioCAdj+LQMB1v4vAgHT/jICAdD+NgIBzP45AgHJ/j0B
			AcT+QgIBwP5GAQG7/ksCAbf+UAEBsf5WAgGs/lsBAab+YQEBoP5n
			AZn+bgEBk/51AQGM/nwAFwHh/0wC2gE1ABMAFwAaAB0AIAAjACYA
			KQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQAFMAVgAAATMfAhUV
			DwIjIy8CNTU/AhczESMREyMREwcDEyMDEwcDEwcDEwcDEwcDEwcD
			EwcDEwcDEwcDEwcDEwcDEwcDEwcDEyMDEwcDEyMDEwcDEwcDExUB
			6gMCAgICAgIDAwICAgICAgMJCQ0NGQwNJAsZMAomOwkyRwg/UwhL
			XgdXagZkdQVwgQV8jASImASUowOgrwOsugK4xQLD0AHP2wHa5gHl
			8AE1AgICAwMCAgICAgIDAwICAgn+IAHg/iAB4P4hAQHg/iEB3/4i
			AQHf/iQBAd3+JQEB3P4nAQHa/ikBAdj+LAIB1v4vAgHT/jICAdD+
			NQEBzP45AgHJ/j0BAcT+QQEBwP5FAbv+SgEBt/5PAbH+VQEBrP5b
			AQGm/mEBAAAXAbj/TAKuATUAEwAXABoAHQAgACMAJgApACwALwAy
			ADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1
			NT8CFxcDJxMDJxMDIxMDJxMDIxMTIxETIwMTIwMTBwMTIwMTBwMT
			BwMTBwMTBwMTBwMTBwMTIwMTBwMTIwMTIwMTMQMTBwHqAwICAgIC
			AgMDAgICAgICAwkyCTIlDTIaDCYOCxkCCw0JCRUIDSEIGS0HJjgG
			MkQFP1AFS1wFV2cDZHMDcH8DfIoCiJYClKICoK0BrLi4xAEBNQIC
			AgMDAgICAgICAwMCAgIJAf4jAQHd/iECAd3+IQHf/iABAd/+IAHg
			/iAB4P4gAeD+IQHf/iIBAd/+IwHd/iUBAdz+JwEB2v4pAQHY/isB
			Adb+LgEB0/4xAQHQ/jQBzP44AQHJ/jwBxP5AAcD+RQG7/koBAAAX
			AYb/TAJ/ATUAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7AD4A
			QQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFxcDJxMD
			JxMDJxMDJxMDJxMDJxMDIxMDJxMDIxMTIxETIwMTIwMTBwMTIwMT
			BwMTIwMTIwMTBwMTBwMTBwMTIwMTBwHqAwICAgICAgMDAgICAgIC
			AwlkCWRXDWRMC1dAC0s1Cj8pCTIdCSYRCBkGBw0GBhIFDR4FGSoE
			JjYEMkIDP04DS1oDV2YCZHEBcH0BfIkBiJUBATUCAgIDAwICAgIC
			AgMDAgICCQL+KwEB1v4oAgHW/iYCAdj+JAIB2v4jAQHc/iIBAd3+
			IQHf/iABAd/+IAHg/iAB4P4gAeD+IQHf/iIBAd/+IwHd/iUBAdz+
			JgHa/igB2P4rAQHW/i4BAdP+MQEB0P40Acz+OAEAABcBVv9MAk4B
			NQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBK
			AE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXFwMnEwMnEwMnEwMn
			EwMnEwMnEwMnEwMnEwMnEwMnEwMjEwMnEwMjExMjERMjAxMjAxMH
			AxMjAxMjAxMjAxMjAxMVAeoDAgICAgICAwMCAgICAgIDCZUIlIgM
			lH0LiHELfGYKcFsJZE8IV0MISzgHPywGMiAGJhQFGQgFDQQEEAMN
			HAMZKAImNAIyQAE/TAFLWAFXZAE1AgICAwMCAgICAgIDAwICAgkD
			/jgCAcn+NAMByf4wBAHM/i4CAdD+KwIB0/4pAQHW/icBAdj+JQEB
			2v4jAQHc/iIBAd3+IQHf/iABAd/+IAHg/iAB4P4gAeD+IQHf/iIB
			Ad/+IwHd/iQB3P4mAdr+KAHY/isBABcBJ/9MAh0BNQATABcAGgAd
			ACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYA
			AAEzHwIVFQ8CIyMvAjU1PwIXFwMnEwMnEwMnEwMnEwMnEwMnEwMn
			EwMnEwMnEwMnEwMnEwMnEwMjEwMnEwMjEwMjEwMjExMjERMjAxMj
			AxMVAxMjAeoDAgICAgICAwMCAgICAgIDCMMIw7cMw60LuKIKrJcJ
			oIsJlIAIiHUHfGkHcF4GZFIFV0YFSzoFPy4EMiIEJhYDGQoDDQIC
			DgENGgEZJiYzAQE1AgICAwMCAgICAgIDAwICAgkE/koDAbf+RAUB
			t/5ABQG7/jwEAcD+OAQBxP41AgHJ/jEDAcz+LgIB0P4sAQHT/ikB
			Adb+JwEB2P4lAQHa/iQB3P4iAQHd/iEB3/4hAd/+IAHg/iAB4P4g
			AeD+IQHf/iIBAd/+IwAAFwD6/0wB8wE1ABMAFwAaAB0AIAAjACYA
			KQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQAFMAVgAAATMfAhUV
			DwIjIy8CNTU/AhcXAycTAycTAycTAycTAycTAycTAycTAycTAycT
			AycTAycTAycTAycTAyMTAycTAycTAyMTAycTAyMTAyMTAyMTEyMB
			6gMCAgICAgIDAwICAgICAgMI8Ajw5Qvw2gvl0AraxQrPuwjDsAi4
			pQesmgagjgaUgwWIdwV8bARwYARkVANXSANLPAM/MAIyJAImGAEZ
			DAENAQEBNQICAgMDAgICAgICAwMCAgIJBP5gBAGg/loGAaD+VQUB
			pv5PBQGs/koFAbH+RgMBt/5BBAG7/j0DAcD+OQMBxP42AQHJ/jIC
			Acz+LwEB0P4sAQHT/ioB1v4nAQHY/iUBAdr+JAHc/iIBAd3+IQHf
			/iEB3/4gAeD+IAAAFwDQ/08B8wE1ABMAFwAaAB0AIAAjACYAKQAs
			AC8AMgA1ADgAOwA+AEEARABHAEoATQBQAFMAVgAAATMfAhUVDwIj
			Iy8CNTU/AhcXAScBAScBAScBAycBAycTAycTAycTAycTAycTAycT
			AycTAycTAycTAycTAycTAyMTAyMTAyMTAyMTAyMTAyMTAzEB6gMC
			AgICAgIDAwICAgICAgMH/uYHARr+8AoBGv76CgEQ/AkBBfIJ++gI
			8N4H5dMH2sgHz70Gw7MFuKcFrJwEoJEDlIUDiHoCfG4CcGICZFYB
			V0oBSz4BPzIBNQICAgMDAgICAgICAwMCAgIJBf57BgGE/nQIAYT+
			bgYBjP5nBgGT/mEGAZn+XAQBoP5WBAGm/lEDAaz+TAMBsf5HAgG3
			/kIDAbv+PgIBwP46AgHE/jYBAcn+MwEBzP4wAdD+LQHT/ioB1v4o
			Adj+JgHa/iQB3P4jABcAqf9WAfMBNQATABcAGgAdACAAIwAmACkA
			LAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8C
			IyMvAjU1PwIXFwEnAQEnAQEnAQEnAQEnAQEnAQEnAQMnAQMnEwMn
			EwMnEwMnEwMnEwMnEwMnEwMnEwMnEwMjEwMnEwMjEwMjEwMjAeoD
			AgICAgICAwMCAgICAgIDB/6/BwFB/skKAUH+0goBOP7bCQEu/uQI
			AST+7QcBGv73BwEQ/wYBBfUG++sF8OAF5dYE2ssEz8ADw7UDuKoC
			rJ4CoJMBlIcBiHsBfG8BcGMBATUCAgIDAwICAgICAgMDAgICCQb+
			mwYBZf6TCAFl/osIAW3+hAcBdf59BgF9/nYGAYT+cAQBjP5pBAGT
			/mMEAZn+XQMBoP5YAgGm/lICAaz+TQIBsf5IAQG3/kMCAbv+PwEB
			wP47AQHE/jcByf4zAQHM/jAB0P4tAdP+KgAXAIX/YwHzATUAEwAX
			ABoAHQAgACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAA
			UwBWAAABMx8CFRUPAiMjLwI1NT8CFxcBJwEBJwEBJwEBJwEBJwEB
			JwEBJwEBJwEBJwEBJwEBJwEBJwEDJxMDJxMDJxMDJxMDJxMDIxMD
			JxMDJxMDNRMDMQHqAwICAgICAgMDAgICAgICAwb+mwYBZf6kCQFl
			/qwIAVz+tQgBU/69BwFK/sYHAUH+zwcBOP7YBgEu/uEFAST+6wUB
			Gv71BQEQ/v8EAQX3BPvtA/DiA+XYAtrNAs/CAcO2ArirAaygoJQB
			NQICAgMDAgICAgICAwMCAgIJB/6/BwFB/rUKAUH+rQkBSv6lCAFT
			/p0HAVz+lQYBZf6OBQFt/oYFAXX+fwQBff54BAGE/nEDAYz+awIB
			k/5kAwGZ/l4CAaD+WQEBpv5TAQGs/k4BAbH+SQG3/kQBAbv+PwEB
			wP47AQHE/jcAABcAZv91AfMBNQATABcAGgAdACAAIwAmACkALAAv
			ADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMv
			AjU1PwIXFwEnAQEnAQEnAQEnAQEnAQEnAQEnAQEnAQEnAQEnAQEn
			AQEnAQEnAQEnAQEnAQEnAQMnEwMnEwMnEwMjEwMnEwMxAeoDAgIC
			AgICAwMCAgICAgIDBf58BQGE/oMHAYT+iwgBff6SBwF1/poHAW3+
			ogcBZf6qBgFc/rIFAVP+uwUBSv7DBAFB/s0FATj+1gQBLv7fAwEk
			/ukDARr+8wMBEP79AgEF+QL77gLw5AHl2QHazgHPwwE1AgICAwMC
			AgICAgIDAwICAgkH/uYHARr+2wsBGv7SCgEk/skJAS7+wQcBOP64
			BwFB/q8HAUr+pwYBU/6fBQFc/pcEAWX+jwQBbf6IAwF1/oECAX3+
			eQMBhP5zAQGM/mwBAZP+ZgEBmf5fAQGg/lkBAab+VAGs/k4BAbH+
			SQAXAEr/jAHzATUAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7
			AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFxcF
			JyUFJyUBJyUBJwEBJwEBJwEBJwEBJwEBJwEBJwEBJwEBJwEBJwEB
			JwEBJwEBJwEBJwEBJwEBIwEBMQEDJxMDMQHqAwICAgICAgMDAgIC
			AgICAwT+YQUBoP5nBwGg/m0GAZn+dAcBk/56BgGM/oEFAYT+iAUB
			ff6QBQF1/pgFAW3+oAUBZf6oBAFc/rADAVP+uQMBSv7CAwFB/ssD
			ATj+1AIBLv7eAgEk/ucBARr+8QEBEP77AQX6AfvwATUCAgIDAwIC
			AgICAgMDAgICCQjwCPD7C/D++wr7/vEKAQX+6AgBEP7eCAEa/tUH
			AST+zAYBLv7DBQE4/roFAUH+sgQBSv6pBAFT/qEDAVz+mQIBZf6R
			AgFt/okCAXX+ggEBff57AQGE/nQBjP5tAZP+ZgEBmf5gAAAXADP/
			pwHzATUAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7AD4AQQBE
			AEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFxcFJyUFJyUF
			JyUFJyUFJyUFJyUBJyUBJwEBJwEBJwEBJwEBJwEBJwEBJwEBJwEB
			JwEBJwEBJwEBJwEBJwEBMQEBNQHqAwICAgICAgMDAgICAgICAwT+
			SQQBt/5PBgG3/lQFAbH+WQUBrP5fBQGm/mUFAaD+awQBmf5yBQGT
			/ngEAYz+fwMBhP6HBAF9/o4DAXX+lgMBbf6eAwFl/qYCAVz+rgEB
			U/63AQFK/sABAUH+yQEBOP7TAQEu/twBJP7mATUCAgIDAwICAgIC
			AgMDAgICCQjDCMPPDMPZCs/kCtruCeX4CPD+/gf7/vQHAQX+6gYB
			EP7hBQEa/tcFAST+zgQBLv7FAwE4/rwDAUH+swMBSv6rAgFT/qIC
			AVz+mgEBZf6SAQFt/ooBAXX+gwF9/nsBABcAIf/HAfMBNQATABcA
			GgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABT
			AFYAAAEzHwIVFQ8CIyMvAjU1PwIXFwUnJQUnJQUnJQUnJQUnJQUn
			JQUnJQUnJQUnJQUnJQEnJQEnAQEnAQEnAQEnAQEnAQEnAQEnAQEn
			AQE1AQE1AQExAeoDAgICAgICAwMCAgICAgIDA/43AwHJ/jwFAcn+
			QAQBxP5EBAHA/kkEAbv+TQQBt/5SAwGx/lgEAaz+XgQBpv5jAwGg
			/moDAZn+cAMBk/53AwGM/n4CAYT+hQIBff6NAgF1/pQBAW3+nAEB
			Zf6lAQFc/q0BU/62AUr+vwE1AgICAwMCAgICAgIDAwICAgkJlAmU
			oQ2UrAygtgqswQm4zAnD1gfP4Qfa6wbl9QXw/wAF+/72BQEF/u0D
			ARD+4wMBGv7ZAwEk/tACAS7+xwEBOP69AgFB/rUBAUr+rAEBU/6j
			AQFc/psAABcAFP/qAfMBNQATABcAGgAdACAAIwAmACkALAAvADIA
			NQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1
			PwIXFwUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUn
			JQUnJQUnJQUnJQEnAQEnAQEnAQEnAQEnAQEjAQEnAeoDAgICAgIC
			AwMCAgICAgIDAv4qAgHW/i0DAdb+MAMB0/4zAwHQ/jcDAcz+OgMB
			yf4+AgHE/kMDAcD+RwIBu/5MAwG3/lECAbH+VwMBrP5cAgGm/mIC
			AaD+aAEBmf5vAgGT/nYCAYz+fQEBhP6EAQF9/owBAXX+lAEBbf6c
			AQE1AgICAwMCAgICAgIDAwICAgkJZAlkcAxkfAxwhwt8kgqInQmU
			qAigswesvga4yQbD1AXP3gTa6QTl8wPw/gP7/vgDAQX+7gIBEP7k
			AgEa/tsBAST+0QEBLv7IATj+vgEAABcADQARAfMBNQATABcAGgAd
			ACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYA
			AAEzHwIVFQ8CIyMvAjU1PwIXFwUnJQUnJQUnJQUnJQUnJQUnJQUn
			JQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQUnJQU1JQEn
			AQEnAQE1AeoDAgICAgICAwMCAgICAgIDAf4jAQHd/iQBAd3+JgIB
			3P4oAgHa/ioCAdj+LQMB1v4vAgHT/jICAdD+NgIBzP45AgHJ/j0B
			AcT+QgIBwP5GAQG7/ksCAbf+UAEBsf5WAgGs/lsBAab+YQEBoP5n
			AZn+bgEBk/51AQGM/nwBNQICAgMDAgICAgICAwMCAgIJCTIJMj8N
			MksMP1YLS2EKV20JZHgIcIQIfI8HiJoGlKUFoLEFrLwEuMcEw9ID
			z9wC2ucC5fIC8PwB+/76AQEF/u8BARD+5QEAFwAKADwB8wE1ABMA
			FwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQ
			AFMAVgAAATMfAhUVDwIjIy8CNTU/AhcVITUhBTUhBSclBTUlBScl
			BSclBSclBSclBSclBSclBSclBSclBSclBSclBSclBSclBTUlBScl
			BTUlBSclBSclBSMB6gMCAgICAgIDAwICAgICAgP+IAHg/iAB4P4h
			AQHg/iEB3/4iAQHf/iQBAd3+JQEB3P4nAQHa/ikBAdj+LAIB1v4v
			AgHT/jICAdD+NQEBzP45AgHJ/j0BAcT+QQEBwP5FAbv+SgEBt/5P
			AbH+VQEBrP5bAQGm/mEBATUCAgIDAwICAgICAgMDAgICCQkJDQ0Z
			DA0kCxkwCiY7CTJHCD9TCEteB1dqBmR1BXCBBXyMBIiYBJSjA6Cv
			A6y6ArjFAsPQAc/bAdrmAeXwAAAXAAoAaAHzAV4AEwAXABoAHQAg
			ACMAJgApACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAAB
			Mx8CFRUPAiMjLwI1NT8CFwclNwUlNwUlNQUlNwUlNQUFNSEFNSUF
			NSUFJyUFNSUFJyUFJyUFJyUFJyUFJyUFJyUFNSUFJyUFNSUFNSUF
			MSUFJwHqAwICAgICAgMDAgICAgICAwH+IwEB3f4hAgHd/iEB3/4g
			AQHf/iAB4P4gAeD+IAHg/iEB3/4iAQHf/iMB3f4lAQHc/icBAdr+
			KQEB2P4rAQHW/i4BAdP+MQEB0P40Acz+OAEByf48AcT+QAHA/kUB
			u/5KAQE1AgICAwMCAgICAgIDAwICAgkJMgkyJQ0yGgwmDgsZAgsN
			CQkVCA0hCBktByY4BjJEBT9QBUtcBVdnA2RzA3B/A3yKAoiWApSi
			AqCtAay4uMQBAAAXAAoAlwHzAZAAEwAXABoAHQAgACMAJgApACwA
			LwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMj
			LwI1NT8CFwclNwUlNwUlNwUlNwUlNwUlNwUlNQUlNwUlNQUFNSEF
			NSUFNSUFJyUFNSUFJyUFNSUFNSUFJyUFJyUFJyUFNSUFJwHqAwIC
			AgICAgMDAgICAgICAwL+KwEB1v4oAgHW/iYCAdj+JAIB2v4jAQHc
			/iIBAd3+IQHf/iABAd/+IAHg/iAB4P4gAeD+IQHf/iIBAd/+IwHd
			/iUBAdz+JgHa/igB2P4rAQHW/i4BAdP+MQEB0P40Acz+OAEBNQIC
			AgMDAgICAgICAwMCAgIJCWQJZFcNZEwLV0ALSzUKPykJMh0JJhEI
			GQYHDQYGEgUNHgUZKgQmNgQyQgM/TgNLWgNXZgJkcQFwfQF8iQGI
			lQEAABcACgDIAfMBwAATABcAGgAdACAAIwAmACkALAAvADIANQA4
			ADsAPgBBAEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIX
			ByU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU1BSU3BSU1
			BQU1IQU1JQU1JQUnJQU1JQU1JQU1JQU1JQUjAeoDAgICAgICAwMC
			AgICAgIDA/44AgHJ/jQDAcn+MAQBzP4uAgHQ/isCAdP+KQEB1v4n
			AQHY/iUBAdr+IwEB3P4iAQHd/iEB3/4gAQHf/iAB4P4gAeD+IAHg
			/iEB3/4iAQHf/iMB3f4kAdz+JgHa/igB2P4rAQE1AgICAwMCAgIC
			AgIDAwICAgkJlQiUiAyUfQuIcQt8ZgpwWwlkTwhXQwhLOAc/LAYy
			IAYmFAUZCAUNBAQQAw0cAxkoAiY0AjJAAT9MAUtYAVdkABcACgD5
			AfMB7wATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQA
			RwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXByU3BSU3BSU3
			BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU1BSU3BSU1BSU1
			BSU1BQU1IQU1JQU1JQUjJQU1AeoDAgICAgICAwMCAgICAgIDBP5K
			AwG3/kQFAbf+QAUBu/48BAHA/jgEAcT+NQIByf4xAwHM/i4CAdD+
			LAEB0/4pAQHW/icBAdj+JQEB2v4kAdz+IgEB3f4hAd/+IQHf/iAB
			4P4gAeD+IAHg/iEB3/4iAQHf/iMBNQICAgMDAgICAgICAwMCAgIJ
			CMMIw7cMw60LuKIKrJcJoIsJlIAIiHUHfGkHcF4GZFIFV0YFSzoF
			Py4EMiIEJhYDGQoDDQICDgENGgEZJiYzAQAAFwAKASMB8wIcABMA
			FwAaAB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQ
			AFMAVgAAATMfAhUVDwIjIy8CNTU/AhcHJTcFJTcFJTcFJTcFJTcF
			JTcFJTcFJTcFJTcFJTcFJTcFJTcFJTcFJTUFJTcFJTcFJTUFJTcF
			JTUFJTUFJTUFBTUB6gMCAgICAgIDAwICAgICAgME/mAEAaD+WgYB
			oP5VBQGm/k8FAaz+SgUBsf5GAwG3/kEEAbv+PQMBwP45AwHE/jYB
			Acn+MgIBzP4vAQHQ/iwBAdP+KgHW/icBAdj+JQEB2v4kAdz+IgEB
			3f4hAd/+IQHf/iAB4P4gATUCAgIDAwICAgICAgMDAgICCQjwCPDl
			C/DaC+XQCtrFCs+7CMOwCLilB6yaBqCOBpSDBYh3BXxsBHBgBGRU
			A1dIA0s8Az8wAjIkAiYYARkMAQ0BAQAAFwANASMB8wJGABMAFwAa
			AB0AIAAjACYAKQAsAC8AMgA1ADgAOwA+AEEARABHAEoATQBQAFMA
			VgAAATMfAhUVDwIjIy8CNTU/AhcHATcBATcBATcBJTcBJTcFJTcF
			JTcFJTcFJTcFJTcFJTcFJTcFJTcFJTcFJTcFJTUFJTUFJTUFJTUF
			JTUFJTUFJTEB6gMCAgICAgIDAwICAgICAgMF/nsGAYT+dAgBhP5u
			BgGM/mcGAZP+YQYBmf5cBAGg/lYEAab+UQMBrP5MAwGx/kcCAbf+
			QgMBu/4+AgHA/joCAcT+NgEByf4zAQHM/jAB0P4tAdP+KgHW/igB
			2P4mAdr+JAHc/iMBNQICAgMDAgICAgICAwMCAgIJBwEaB/7mARAK
			/uYBBgr+8PwJ/vvyCfvoCPDeB+XTB9rIB8+9BsOzBbinBaycBKCR
			A5SFA4h6AnxuAnBiAmRWAVdKAUs+AT8yABcAFAEjAfMCbQATABcA
			GgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABT
			AFYAAAEzHwIVFQ8CIyMvAjU1PwIXBwE3AQE3AQE3AQE3AQE3AQE3
			AQE3ASU3ASU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU3BSU1BSU3
			BSU1BSU1BSU1AeoDAgICAgICAwMCAgICAgIDBv6bBgFl/pMIAWX+
			iwgBbf6EBwF1/n0GAX3+dgYBhP5wBAGM/mkEAZP+YwQBmf5dAwGg
			/lgCAab+UgIBrP5NAgGx/kgBAbf+QwIBu/4/AQHA/jsBAcT+NwHJ
			/jMBAcz+MAHQ/i0B0/4qATUCAgIDAwICAgICAgMDAgICCQcBQQf+
			vwE3Cv6/AS4K/sgBJQn+0gEcCP7cARMH/uYBCQf+8P8G/vv1Bvvr
			BfDgBeXWBNrLBM/AA8O1A7iqAqyeAqCTAZSHAYh7AXxvAXBjAQAX
			ACEBIwHzApEAEwAXABoAHQAgACMAJgApACwALwAyADUAOAA7AD4A
			QQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1NT8CFwcBNwEB
			NwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNwElNwUlNwUl
			NwUlNwUlNwUlNQUlNwUlNwUlMwUlMQHqAwICAgICAgMDAgICAgIC
			Awf+vwcBQf61CgFB/q0JAUr+pQgBU/6dBwFc/pUGAWX+jgUBbf6G
			BQF1/n8EAX3+eAQBhP5xAwGM/msCAZP+ZAMBmf5eAgGg/lkBAab+
			UwEBrP5OAQGx/kkBt/5EAQG7/j8BAcD+OwEBxP43ATUCAgIDAwIC
			AgICAgMDAgICCQYBZQb+mwFcCf6bAVQI/qQBSwj+rQFDB/62AToH
			/r8BMQf+yAEoBv7SAR8F/twBFQX+5gELBf7wAQEE/vv3BPvtA/Di
			A+XYAtrNAs/CAcO2ArirAaygoJQAABcAMwEjAfMCsAATABcAGgAd
			ACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYA
			AAEzHwIVFQ8CIyMvAjU1PwIXBwE3AQE3AQE3AQE3AQE3AQE3AQE3
			AQE3AQE3AQE3AQE3AQE3AQE3AQE3AQE3AQE3ASU3BSU3BSU3BSU1
			BSU3BSUxAeoDAgICAgICAwMCAgICAgIDB/7mBwEa/tsLARr+0goB
			JP7JCQEu/sEHATj+uAcBQf6vBwFK/qcGAVP+nwUBXP6XBAFl/o8E
			AW3+iAMBdf6BAgF9/nkDAYT+cwEBjP5sAQGT/mYBAZn+XwEBoP5Z
			AQGm/lQBrP5OAQGx/kkBNQICAgMDAgICAgICAwMCAgIJBQGEBf58
			AX0H/nwBdQj+gwFuB/6LAWYH/pMBXgf+mwFWBv6kAU4F/q0BRQX+
			tgE9BP6/ATMF/sgBKgT+0gEhA/7cARcD/uYBDQP+8AEDAv77+QL7
			7gLw5AHl2QHazgHPwwAXAEoBIwHzAswAEwAXABoAHQAgACMAJgAp
			ACwALwAyADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUP
			AiMjLwI1NT8CFwcDNxMDNxMBNxMBNwEBNwEBNwEBNwEBNwEBNwEB
			NwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNQEBMQElNwUlMQHq
			AwICAgICAgMDAgICAgICAwjwCPD7C/D++wr7/vEKAQX+6AgBEP7e
			CAEa/tUHAST+zAYBLv7DBQE4/roFAUH+sgQBSv6pBAFT/qEDAVz+
			mQIBZf6RAgFt/okCAXX+ggEBff57AQGE/nQBjP5tAZP+ZgEBmf5g
			ATUCAgIDAwICAgICAgMDAgICCQQBnwX+YAGZB/5gAZMG/mcBjAf+
			bQGGBv50AX8F/nwBeAX+gwFwBf6LAWgF/pMBYAX+mwFYBP6kAVAD
			/q0BRwP+tgE+A/6/ATUD/sgBLAL+0gEiAv7cARkB/uYBDwH+8AEF
			/vv6AfvwAAAXAGUBIwHzAuMAEwAXABoAHQAgACMAJgApACwALwAy
			ADUAOAA7AD4AQQBEAEcASgBNAFAAUwBWAAABMx8CFRUPAiMjLwI1
			NT8CFwcDNxMDNxMDNxMDNxMDNxMDNxMBNxMBNwEBNwEBNwEBNwEB
			NwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBNwEBMQEBMwHqAwICAgIC
			AgMDAgICAgICAwjDCMPPDMPZCs/kCtruCeX4CPD+/gf7/vQHAQX+
			6gYBEP7hBQEa/tcFAST+zgQBLv7FAwE4/rwDAUH+swMBSv6rAgFT
			/qICAVz+mgEBZf6SAQFt/ooBAXX+gwF9/nsBATUCAgIDAwICAgIC
			AgMDAgICCQQBtwT+SQGxBv5JAawF/k8BpwX+VAGhBf5aAZsF/mAB
			lQT+ZwGOBf5tAYgE/nQBgQP+fAF5BP6DAXID/osBagP+kwFiA/6b
			AVoC/qQBUgH+rQFJAf62AUAB/r8BNwH+yAEtAf7SAST+3AEaABcA
			hQEjAfMC9QATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBB
			AEQARwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXBwM3EwM3
			EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwE3EwE3AQE3AQE3AQE3
			AQE3AQE3AQE3AQE3AQEzAQEzAQExAeoDAgICAgICAwMCAgICAgID
			CZQJlKENlKwMoLYKrMEJuMwJw9YHz+EH2usG5fUF8P8ABfv+9gUB
			Bf7tAwEQ/uMDARr+2QMBJP7QAgEu/scBATj+vQIBQf61AQFK/qwB
			AVP+owEBXP6bATUCAgIDAwICAgICAgMDAgICCQMByQP+NwHEBf43
			AcAE/jwBvAT+QAG3BP5FAbME/kkBrgP+TwGoBP5UAaIE/loBnQP+
			YAGWA/5nAZAD/m0BiQP+dAGCAv58AXsC/oMBcwL+iwFsAf6TAWQB
			/psBWwH+pAFT/q0BSv62AUEAABcAqAEjAfMDAgATABcAGgAdACAA
			IwAmACkALAAvADIANQA4ADsAPgBBAEQARwBKAE0AUABTAFYAAAEz
			HwIVFQ8CIyMvAjU1PwIXBwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3
			EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwE3AQE3AQE3AQE3AQE3AQE1
			AQE3AeoDAgICAgICAwMCAgICAgIDCWQJZHAMZHwMcIcLfJIKiJ0J
			lKgIoLMHrL4GuMkGw9QFz94E2ukE5fMD8P4D+/74AwEF/u4CARD+
			5AIBGv7bAQEk/tEBAS7+yAE4/r4BATUCAgIDAwICAgICAgMDAgIC
			CQIB1gL+KgHTA/4qAdAD/i0BzQP+MAHJA/40AcYD/jcBwgL+PAG9
			A/5AAbkC/kUBtAP+SQGvAv5PAakD/lQBpAL+WgGeAv5gAZgB/mcB
			kQL+bQGKAv50AYMB/nwBfAH+gwF0Af6LAWwB/pMBZAEAABcAzwEj
			AfMDCQATABcAGgAdACAAIwAmACkALAAvADIANQA4ADsAPgBBAEQA
			RwBKAE0AUABTAFYAAAEzHwIVFQ8CIyMvAjU1PwIXBwM3EwM3EwM3
			EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3EwM3
			EwM3EwM3EwMzEwE3AQE3AQEzAeoDAgICAgICAwMCAgICAgIDCTIJ
			Mj8NMksMP1YLS2EKV20JZHgIcIQIfI8HiJoGlKUFoLEFrLwEuMcE
			w9IDz9wC2ucC5fIC8PwB+/76AQEF/u8BARD+5QEBNQICAgMDAgIC
			AgICAwMCAgIJAQHdAf4jAdwB/iMB2gL+JAHYAv4mAdYC/igB0wP+
			KgHRAv4tAc4C/jABygL+NAHHAv43AcMB/jwBvgL+QAG6Af5FAbUC
			/kkBsAH+TwGqAv5UAaUB/loBnwH+YAGZ/mcBkgH+bQGLAf50AYQA
			AAAAAA4ArgABAAAAAAABAAwAAAABAAAAAAACAAcADAABAAAAAAAD
			AA4AEwABAAAAAAAEAAwAAAABAAAAAAAFAAsAIQABAAAAAAAGAAwA
			AAABAAAAAAANAAMALAADAAEECQABABgALwADAAEECQACAA4ARwAD
			AAEECQADABwAVQADAAEECQAEABgALwADAAEECQAFABYAcQADAAEE
			CQAGABgALwADAAEECQANAAYAh1dpZGdldFN0cmFobFJlZ3VsYXJX
			aWRnZXRTdHJhaGwgMVZlcnNpb24gMS4wTUlUAFcAaQBkAGcAZQB0
			AFMAdAByAGEAaABsAFIAZQBnAHUAbABhAHIAVwBpAGQAZwBlAHQA
			UwB0AHIAYQBoAGwAIAAxAFYAZQByAHMAaQBvAG4AIAAxAC4AMABN
			AEkAVAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABJ
			AAABAgAdABMAFAAVABYAFwAYABkAGgAbABwBAwEEAQUBBgEHAQgB
			CQEKAQsBDAENAQ4BDwEQAREBEgETARQBFQEWARcBGAEZARoBGwEc
			AR0BHgEfASABIQEiASMBJAElASYBJwEoASkBKgErASwBLQEuAS8B
			MAExATIBMwE0ATUBNgE3ATgBOQE6ATsBPAE9AT4EbGVlcgNiMDAD
			YjAxA2IwMgNiMDMDYjA0A2IwNQNiMDYDYjA3A2IwOANiMDkDYjEw
			A2IxMQNiMTIDYjEzA2IxNANiMTUDYjE2A2IxNwNiMTgDYjE5A2Iy
			MANiMjEDYjIyA2IyMwNiMjQDYjI1A2IyNgNiMjcDYjI4A2IyOQNi
			MzADYjMxA2IzMgNiMzMDYjM0A2IzNQNiMzYDYjM3A2IzOANiMzkD
			YjQwA2I0MQNiNDIDYjQzA2I0NANiNDUDYjQ2A2I0NwNiNDgDYjQ5
			A2I1MANiNTEDYjUyA2I1MwNiNTQDYjU1A2I1NgNiNTcDYjU4A2I1
			OQAAAAABAAAACgAqAEwAAkRGTFQADmxhdG4ADgAEAAAAAP//AAQA
			AAABAAIAAwAEY2FsdAAaY2NtcAAabGlnYQAacmxpZwAaAAAAAgAB
			AAIAAwAIABYAPgABAAAAAQAIAAECmP//AAYAAAABAAgAAwAAAAEC
			igADABYAFgKKAAEAAAAAAAIAAQADAAwAAAAEAAAAAQAIAAECYgAB
			AAgAPAB6AIIAigCSAJoAogCqALIAugDCAMoA0gDaAOIA6gDyAPoB
			AgEKARIBGgEiASoBMgE6AUIBSgFSAVoBYgFqAXIBegGCAYoBkgGa
			AaIBqgGyAboBwgHKAdIB2gHiAeoB8gH6AgICCgISAhoCIgIqAjIC
			OgJCAkoCUgANAAMAAwADAA4AAwADAAQADwADAAMABQAQAAMAAwAG
			ABEAAwADAAcAEgADAAMACAATAAMAAwAJABQAAwADAAoAFQADAAMA
			CwAWAAMAAwAMABcAAwAEAAMAGAADAAQABAAZAAMABAAFABoAAwAE
			AAYAGwADAAQABwAcAAMABAAIAB0AAwAEAAkAHgADAAQACgAfAAMA
			BAALACAAAwAEAAwAIQADAAUAAwAiAAMABQAEACMAAwAFAAUAJAAD
			AAUABgAlAAMABQAHACYAAwAFAAgAJwADAAUACQAoAAMABQAKACkA
			AwAFAAsAKgADAAUADAArAAMABgADACwAAwAGAAQALQADAAYABQAu
			AAMABgAGAC8AAwAGAAcAMAADAAYACAAxAAMABgAJADIAAwAGAAoA
			MwADAAYACwA0AAMABgAMADUAAwAHAAMANgADAAcABAA3AAMABwAF
			ADgAAwAHAAYAOQADAAcABwA6AAMABwAIADsAAwAHAAkAPAADAAcA
			CgA9AAMABwALAD4AAwAHAAwAPwADAAgAAwBAAAMACAAEAEEAAwAI
			AAUAQgADAAgABgBDAAMACAAHAEQAAwAIAAgARQADAAgACQBGAAMA
			CAAKAEcAAwAIAAsASAADAAgADAABAAEAAgAA
			</data>
			<key>Name</key>
			<string>WidgetStrahl.ttf</string>
			<key>PayloadDisplayName</key>
			<string>Schrift WidgetStrahl</string>
			<key>PayloadIdentifier</key>
			<string>iphone-widgets.bewegung.widgetstrahl</string>
			<key>PayloadType</key>
			<string>com.apple.font</string>
			<key>PayloadUUID</key>
			<string>1F4F099E-CCFA-561F-8E73-9CD5E4D07269</string>
			<key>PayloadVersion</key>
			<integer>1</integer>
		</dict>
		<dict>
			<key>Font</key>
			<data>
			AAEAAAALAIAAAwAwR1NVQpyBkw4AACJ4AAAC+k9TLzJFPueGAAAB
			OAAAAGBjbWFwhCtAkgAAAkgAAACAZ2x5ZtnZfIMAAANcAAAcLGhl
			YWQxkfu4AAAAvAAAADZoaGVhBvcA9QAAAPQAAAAkaG10eA50DE4A
			AAGYAAAArmxvY2HV6d0FAAACyAAAAJRtYXhwAE4AJQAAARgAAAAg
			bmFtZVEn7LoAAB+IAAABQXBvc3Tot4uuAAAgzAAAAakAAQAAAAEA
			ADCQlfFfDzz1AAMD6AAAAADnU1xAAAAAAOdTXEAAEf9MA8MDDAAA
			AAMAAgAAAAAAAAABAAADIP84AAAD1AAR/doDwwABAAAAAAAAAAAA
			AAAAAAAADgABAAAASQAjAAQAAAAAAAIAAAAAAAAAAAAAAAAAAAAA
			AAMD1AGQAAUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
			AAAAgAAAAwAAAEAAAAAAAAAAAD8/Pz8AAAAgIhIDIP84AAADIADI
			AAAAAAAAAAAAAAAAAAAAIAAEAAAAAAAAAAAAAAGuAAAAAAAAAAAA
			AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPUAEoAEQAR
			AEoAtQC1AEoAEQARAEoAtQC1AEoAEQARAEoAtQC1AEoAEQARAEoA
			tQC1AEoAEQARAEoAtQC1AEoAEQARAEoAtQC1AEoAEQARAEoAtQC1
			AEoAEQARAEoAtQC1AEoAEQARAEoAtQC1AEoAEQARAEoAtQC1AAAA
			AAACAAAAAwAAABQAAwABAAAAFAAEAGwAAAAWABAAAwAGACAALQA5
			ADoAoCAJIAsgDyAvIhL//wAAACAALQAwADoAoCAJIAsgDiAvIhL/
			///h/9T/0//I/2Hf+N/2AADf0t3vAAEAAAAAAAAAAAAAAAAAAAAI
			AAAAAAAAAAEAAQAAAAAAAAAhACEAIQAhACEAIQAhACEAIQAhACEA
			XQCYANMBEAFLAYYBwwH+AjkCdQKwAusDKANjA54D2wQWBFEEjQTI
			BQMFQAV7BbYF8wYuBmkGpQbgBxsHWAeTB84ICwhGCIEIvQj4CTMJ
			cAmrCeYKIwpeCpkK1QsQC0sLiAvDC/4MOwx2DLEM7Q0oDWMNoA3b
			DhYAAQGuAPACJgFoABMAAAEfBA8ELwQ/AwHqExAOCAMDCA4QExMQ
			DggDAwgOEAFoAwgOEBMTEA4IAwMIDhATExAOCAAABABKADwDigMM
			AAQACQAOACIAAAEnExMfAgUlJyMHBSU3Nx8EDwQvBD8DAeALFQcD
			HHYBBP7vcjpr/ugBCXEmDg0KBwICBwoNDg4NCgcCAgcKDQFTggE3
			/sqDMjeulT9KiqJDOQIHCg0ODg0KBwICBwoNDg4NCgcABAAR/7wD
			HwLvAAQACQAOACIAAAE3EwMHHwIvAgcFJTc3HwQPBC8EPwMB7iJ+
			YysKXLnOVTd+/soBMIEoDg0KBwICBwoNDg4NCgcCAgcKDQFUfgEd
			/tp8OVz86WMUIiE9GSsCBwoNDg4NCgcCAgcKDQ4ODQoHAAQAEf9p
			Ax8CnAAEAAkADgAiAAABNzcPAhcTAy8CJQUXNx8EDwQvBD8DAfxL
			2MJTCjdXcS8sgv7RATOBJQ4NCgcCAgcKDQ4ODQoHAgIHCg0BUGvh
			82U5dv7UASF6JQxKLhUeAgcKDQ4ODQoHAgIHCg0ODg0KBwAEAEr/
			TAOKAhwABAAJAA4AIgAAATclBQcHFwMDLwIlBRc3HwQPBC8EPwMC
			B2sBGP73cRwLFQcDHHb+/AERch0ODQoHAgIHCg0ODg0KBwICBwoN
			AUhKiqJDMoL+yQE2gzI3rpU/EgIHCg0ODg0KBwICBwoNDg4NCgcA
			AAQAtf9pA8MCnAAEAAkADgAiAAABNyUFDwIDEzcvAhcXNx8EDwQv
			BD8DAg9+ATb+0IEsIn5jKwpcuc5VEg4NCgcCAgcKDQ4ODQoHAgIH
			Cg0BPCIhPRklfv7jASZ8OVz86WMKAgcKDQ4ODQoHAgIHCg0ODg0K
			BwAEALX/vAPDAu8ABAAJAA4AIgAAARcFJScPAj8CJwMTFzcfBA8E
			LwQ/AwISggEv/s2BN0vYwlMKN1dxLwQODQoHAgIHCg0ODg0KBwIC
			BwoNAS8MSi4VFGvh82U5dgEs/t96BgIHCg0ODg0KBwICBwoNDg4N
			CgcABABKADwDigMMAAQACQAOACIAAAEXBSUnIwcFJTc3JxMTFycf
			BA8ELwQ/AwIQdgEE/u9yOmv+6AEJcRwLFQcDCg4NCgcCAgcKDQ4O
			DQoHAgIHCg0BITeulT9KiqJDMoIBN/7KgwcCBwoNDg4NCgcCAgcK
			DQ4ODQoHAAAEABH/vAMfAu8ABAAJAA4AIgAAARcXLwIHBSU/AhMD
			BycfBA8ELwQ/AwIKXLnOVTd+/soBMIEsIn5jKxYODQoHAgIHCg0O
			Dg0KBwICBwoNARRc/OljFCIhPRklfgEd/tp8DQIHCg0ODg0KBwIC
			BwoNDg4NCgcABAAR/2kDHwKcAAQACQAOACIAAAEXEwMvAiUFFz8C
			BwcnHwQPBC8EPwMCADdXcS8sgv7RATOBN0vYwlMgDg0KBwICBwoN
			Dg4NCgcCAgcKDQELdv7UASF6JQxKLhUUa+HzZRYCBwoNDg4NCgcC
			AgcKDQ4ODQoHAAQASv9MA4oCHAAEAAkADgAiAAABFwMDLwIlBRcz
			NyUFBycfBA8ELwQ/AwH0CxUHAxx2/vwBEXI6awEY/vdxJg4NCgcC
			AgcKDQ4ODQoHAgIHCg0BBYL+yQE2gzI3rpU/SoqiQyMCBwoNDg4N
			CgcCAgcKDQ4ODQoHAAQAtf9pA8MCnAAEAAkADgAiAAABBwMTNy8C
			HwI3JQUHJx8EDwQvBD8DAeYifmMrCly5zlU3fgE2/tCBKA4NCgcC
			AgcKDQ4ODQoHAgIHCg0BBH7+4wEmfDlc/OljFCIhPRkxAgcKDQ4O
			DQoHAgIHCg0ODg0KBwAEALX/vAPDAu8ABAAJAA4AIgAAAQcHPwIn
			AxMfAgUlJycfBA8ELwQ/AwHYS9jCUwo3V3EvLIIBL/7NgSUODQoH
			AgIHCg0ODg0KBwICBwoNAQhr4fNlOXYBLP7feiUMSi4VPgIHCg0O
			Dg0KBwICBwoNDg4NCgcABABKADwDigMMAAQACQAOACIAAAEHBSU3
			NycTEx8CBSUnJx8EDwQvBD8DAc1r/ugBCXEcCxUHAxx2AQT+73Id
			Dg0KBwICBwoNDg4NCgcCAgcKDQEQSoqiQzKCATf+yoMyN66VP0oC
			BwoNDg4NCgcCAgcKDQ4ODQoHAAAEABH/vAMfAu8ABAAJAA4AIgAA
			AQcFJT8CEwMHHwIvAh8EDwQvBD8DAcV+/soBMIEsIn5jKwpcuc5V
			Eg4NCgcCAgcKDQ4ODQoHAgIHCg0BHCIhPRklfgEd/tp8OVz86WNS
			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
			AhwABAAJAA4AIgAAATclBQcHFwMDLwIlBRc3HwQPBC8EPwMCB2sB
			GP73cRwLFQcDHHb+/AERch0ODQoHAgIHCg0ODg0KBwICBwoNAUhK
			iqJDMoL+yQE2gzI3rpU/EgIHCg0ODg0KBwICBwoNDg4NCgcAAAQA
			tf9pA8MCnAAEAAkADgAiAAABNyUFDwIDEzcvAhcXNx8EDwQvBD8D
			Ag9+ATb+0IEsIn5jKwpcuc5VEg4NCgcCAgcKDQ4ODQoHAgIHCg0B
			PCIhPRklfv7jASZ8OVz86WMKAgcKDQ4ODQoHAgIHCg0ODg0KBwAE
			ALX/vAPDAu8ABAAJAA4AIgAAARcFJScPAj8CJwMTFzcfBA8ELwQ/
			AwISggEv/s2BN0vYwlMKN1dxLwQODQoHAgIHCg0ODg0KBwICBwoN
			AS8MSi4VFGvh82U5dgEs/t96BgIHCg0ODg0KBwICBwoNDg4NCgcA
			AAAOAK4AAQAAAAAAAQANAAAAAQAAAAAAAgAHAA0AAQAAAAAAAwAP
			ABQAAQAAAAAABAANAAAAAQAAAAAABQALACMAAQAAAAAABgANAAAA
			AQAAAAAADQADAC4AAwABBAkAAQAaADEAAwABBAkAAgAOAEsAAwAB
			BAkAAwAeAFkAAwABBAkABAAaADEAAwABBAkABQAWAHcAAwABBAkA
			BgAaADEAAwABBAkADQAGAI1XaWRnZXRXaW5kcmFkUmVndWxhcldp
			ZGdldFdpbmRyYWQgMVZlcnNpb24gMS4wTUlUAFcAaQBkAGcAZQB0
			AFcAaQBuAGQAcgBhAGQAUgBlAGcAdQBsAGEAcgBXAGkAZABnAGUA
			dABXAGkAbgBkAHIAYQBkACAAMQBWAGUAcgBzAGkAbwBuACAAMQAu
			ADAATQBJAFQAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
			AAAAAABJAAABAgAdABMAFAAVABYAFwAYABkAGgAbABwBAwEEAQUB
			BgEHAQgBCQEKAQsBDAENAQ4BDwEQAREBEgETARQBFQEWARcBGAEZ
			ARoBGwEcAR0BHgEfASABIQEiASMBJAElASYBJwEoASkBKgErASwB
			LQEuAS8BMAExATIBMwE0ATUBNgE3ATgBOQE6ATsBPAE9AT4EbGVl
			cgNiMDADYjAxA2IwMgNiMDMDYjA0A2IwNQNiMDYDYjA3A2IwOANi
			MDkDYjEwA2IxMQNiMTIDYjEzA2IxNANiMTUDYjE2A2IxNwNiMTgD
			YjE5A2IyMANiMjEDYjIyA2IyMwNiMjQDYjI1A2IyNgNiMjcDYjI4
			A2IyOQNiMzADYjMxA2IzMgNiMzMDYjM0A2IzNQNiMzYDYjM3A2Iz
			OANiMzkDYjQwA2I0MQNiNDIDYjQzA2I0NANiNDUDYjQ2A2I0NwNi
			NDgDYjQ5A2I1MANiNTEDYjUyA2I1MwNiNTQDYjU1A2I1NgNiNTcD
			YjU4A2I1OQAAAAABAAAACgAqAEwAAkRGTFQADmxhdG4ADgAEAAAA
			AP//AAQAAAABAAIAAwAEY2FsdAAaY2NtcAAabGlnYQAacmxpZwAa
			AAAAAgABAAIAAwAIABYAPgABAAAAAQAIAAECmP//AAYAAAABAAgA
			AwAAAAECigADABYAFgKKAAEAAAAAAAIAAQADAAwAAAAEAAAAAQAI
			AAECYgABAAgAPAB6AIIAigCSAJoAogCqALIAugDCAMoA0gDaAOIA
			6gDyAPoBAgEKARIBGgEiASoBMgE6AUIBSgFSAVoBYgFqAXIBegGC
			AYoBkgGaAaIBqgGyAboBwgHKAdIB2gHiAeoB8gH6AgICCgISAhoC
			IgIqAjICOgJCAkoCUgANAAMAAwADAA4AAwADAAQADwADAAMABQAQ
			AAMAAwAGABEAAwADAAcAEgADAAMACAATAAMAAwAJABQAAwADAAoA
			FQADAAMACwAWAAMAAwAMABcAAwAEAAMAGAADAAQABAAZAAMABAAF
			ABoAAwAEAAYAGwADAAQABwAcAAMABAAIAB0AAwAEAAkAHgADAAQA
			CgAfAAMABAALACAAAwAEAAwAIQADAAUAAwAiAAMABQAEACMAAwAF
			AAUAJAADAAUABgAlAAMABQAHACYAAwAFAAgAJwADAAUACQAoAAMA
			BQAKACkAAwAFAAsAKgADAAUADAArAAMABgADACwAAwAGAAQALQAD
			AAYABQAuAAMABgAGAC8AAwAGAAcAMAADAAYACAAxAAMABgAJADIA
			AwAGAAoAMwADAAYACwA0AAMABgAMADUAAwAHAAMANgADAAcABAA3
			AAMABwAFADgAAwAHAAYAOQADAAcABwA6AAMABwAIADsAAwAHAAkA
			PAADAAcACgA9AAMABwALAD4AAwAHAAwAPwADAAgAAwBAAAMACAAE
			AEEAAwAIAAUAQgADAAgABgBDAAMACAAHAEQAAwAIAAgARQADAAgA
			CQBGAAMACAAKAEcAAwAIAAsASAADAAgADAABAAEAAgAA
			</data>
			<key>Name</key>
			<string>WidgetWindrad.ttf</string>
			<key>PayloadDisplayName</key>
			<string>Schrift WidgetWindrad</string>
			<key>PayloadIdentifier</key>
			<string>iphone-widgets.bewegung.widgetwindrad</string>
			<key>PayloadType</key>
			<string>com.apple.font</string>
			<key>PayloadUUID</key>
			<string>17F1E722-5C4C-5EBD-A663-AA45F6135FFE</string>
			<key>PayloadVersion</key>
			<integer>1</integer>
		</dict>
	</array>
	<key>PayloadDescription</key>
	<string>Zwei kleine Schriften, sonst nichts. Kann jederzeit wieder gelöscht werden.</string>
	<key>PayloadDisplayName</key>
	<string>Bewegung für Widgets (Test)</string>
	<key>PayloadIdentifier</key>
	<string>iphone-widgets.bewegung</string>
	<key>PayloadRemovalDisallowed</key>
	<false/>
	<key>PayloadType</key>
	<string>Configuration</string>
	<key>PayloadUUID</key>
	<string>D1F87477-B63F-530B-AA78-0A495A87214E</string>
	<key>PayloadVersion</key>
	<integer>1</integer>
</dict>
</plist>
`; }

await starte(baueWidget, zeigeApp);
