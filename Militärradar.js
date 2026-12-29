// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: plane;

// MILITÄRRADAR: das nächste Militärflugzeug, das seine Position sendet, auf einem gemalten Radar.
// Für die App Scriptable (iPhone, ab Version 1.8). Wichtig beim Widget: "When Interacting" auf "Run Script".
// Einmal in Scriptable öffnen und Standort und Mitteilungen erlauben.
//
// Daten: adsb.fi und adsb.lol (ODbL), freie Netze von Freiwilligen. Geladen wird immer die weltweite Liste,
// die Entfernung rechnet das iPhone selbst aus. Der Standort wird nirgendwohin geschickt.

/* ---------- EINSTELLUNGEN ---------- */

// Mitteilung, wenn ein Flugzeug voraussichtlich so nah vorbeikommt (km)
const UMKREIS = 25;
// false = keine Mitteilungen
const MITTEILUNGEN = true;

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-30 00:23";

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

/* ---------- TYPEN UND LÄNDER ---------- */

// ICAO-Kürzel: Name, Umriss
const ARTEN = { transporter: "Transporter", tanker: "Tankflugzeug", jet: "Kampfjet", trainer: "Schulflugzeug", heli: "Hubschrauber", kipp: "Kipprotor", drohne: "Drohne", awacs: "Radarflugzeug", patrouille: "Seeaufklärer", spion: "Aufklärer", passagier: "Regierungs- oder Truppenflug", reise: "Geschäftsflugzeug", prop: "Propellerflugzeug" };
const TYPEN = {
  A400: ["Airbus A400M", "transporter"], C17: ["C-17 Globemaster", "transporter"], C130: ["C-130 Hercules", "transporter"], C30J: ["C-130J Hercules", "transporter"], C5M: ["C-5 Galaxy", "transporter"], C160: ["Transall C-160", "transporter"], C27J: ["C-27J Spartan", "transporter"], C295: ["C-295", "transporter"], CN35: ["CN-235", "transporter"], A124: ["Antonow An-124", "transporter"], AN12: ["Antonow An-12", "transporter"], AN26: ["Antonow An-26", "transporter"], IL76: ["Iljuschin Il-76", "transporter"], K390: ["KC-390", "transporter"], E390: ["KC-390", "transporter"],
  K35R: ["KC-135 Stratotanker", "tanker"], K35E: ["KC-135 Stratotanker", "tanker"], A332: ["Airbus A330 MRTT", "tanker"], B762: ["KC-46 oder Boeing 767", "tanker"], DC10: ["KC-10 Extender", "tanker"],
  E3TF: ["E-3 AWACS", "awacs"], E3CF: ["E-3 AWACS", "awacs"], E3: ["E-3 AWACS", "awacs"], E737: ["E-7 Wedgetail", "awacs"], E2: ["E-2 Hawkeye", "awacs"], SB20: ["Saab 2000", "awacs"],
  P8: ["P-8 Poseidon", "patrouille"], P3: ["P-3 Orion", "patrouille"], E6: ["E-6 Mercury", "spion"], R135: ["RC-135 Aufklärer", "spion"], U2: ["U-2", "spion"], B52: ["B-52 Bomber", "tanker"], B1: ["B-1 Bomber", "jet"],
  EUFI: ["Eurofighter", "jet"], TOR: ["Tornado", "jet"], F16: ["F-16", "jet"], F15: ["F-15", "jet"], F18: ["F/A-18 Hornet", "jet"], F18H: ["F/A-18 Hornet", "jet"], F18S: ["F/A-18 Super Hornet", "jet"], F22: ["F-22 Raptor", "jet"], F35: ["F-35", "jet"], RFAL: ["Rafale", "jet"], MIR2: ["Mirage 2000", "jet"], GRIF: ["Gripen", "jet"], A10: ["A-10", "jet"], F5: ["F-5 Tiger", "jet"], A4: ["A-4 Skyhawk", "jet"],
  HAWK: ["Hawk", "trainer"], M346: ["M-346", "trainer"], T38: ["T-38 Talon", "trainer"], L39: ["L-39", "trainer"], TEX2: ["T-6 Texan II", "trainer"], PC21: ["Pilatus PC-21", "trainer"], PC7: ["Pilatus PC-7", "trainer"], PC9: ["Pilatus PC-9", "trainer"], G120: ["Grob G 120", "trainer"], G12T: ["Grob G 120TP", "trainer"], G115: ["Grob G 115", "trainer"],
  H60: ["Black Hawk", "heli"], H47: ["CH-47 Chinook", "heli"], H53: ["CH-53", "heli"], H53S: ["CH-53", "heli"], H64: ["AH-64 Apache", "heli"], NH90: ["NH90", "heli"], TIGR: ["Tiger", "heli"], EC45: ["H145", "heli"], EC35: ["H135", "heli"], AS32: ["Cougar", "heli"], AS3B: ["Super Puma", "heli"], EC25: ["H225", "heli"], AS65: ["Dauphin", "heli"], A139: ["AW139", "heli"], A109: ["AW109", "heli"], A119: ["AW119", "heli"], A169: ["AW169", "heli"], LYNX: ["Lynx", "heli"], EH10: ["AW101", "heli"], GAZL: ["Gazelle", "heli"], UH1: ["Huey", "heli"], B06: ["Bell 206", "heli"], V22: ["V-22 Osprey", "kipp"],
  Q9: ["MQ-9 Reaper", "drohne"], Q4: ["RQ-4 Global Hawk", "drohne"], Q1: ["MQ-1 Predator", "drohne"], HRON: ["Heron", "drohne"], BTB2: ["Bayraktar TB2", "drohne"],
  A310: ["Airbus A310", "passagier"], A319: ["Airbus A319", "passagier"], A320: ["Airbus A320", "passagier"], A321: ["Airbus A321", "passagier"], A21N: ["Airbus A321neo", "passagier"], A343: ["Airbus A340", "passagier"], A359: ["Airbus A350", "passagier"], B737: ["Boeing 737", "passagier"], B738: ["Boeing 737", "passagier"], B752: ["Boeing 757", "passagier"], B742: ["Boeing 747", "passagier"], E170: ["Embraer 170", "passagier"],
  GLEX: ["Global Express", "reise"], GL5T: ["Global 5000", "reise"], GLF4: ["Gulfstream IV", "reise"], GLF5: ["Gulfstream V", "reise"], GLF6: ["Gulfstream G650", "reise"], C560: ["Citation", "reise"], LJ35: ["Learjet 35", "reise"], FA7X: ["Falcon 7X", "reise"], F900: ["Falcon 900", "reise"], F2TH: ["Falcon 2000", "reise"], FA50: ["Falcon 50", "reise"],
  BE20: ["King Air 200", "prop"], B350: ["King Air 350", "prop"], D328: ["Dornier 328", "prop"], D228: ["Dornier 228", "prop"], PC12: ["Pilatus PC-12", "prop"], PC6T: ["Pilatus Porter", "prop"], DHC6: ["Twin Otter", "prop"], C172: ["Cessna 172", "prop"], C208: ["Cessna Caravan", "prop"], M28: ["PZL M28", "prop"],
};
// Bereiche der 24-Bit-Kennung nach ICAO: von, bis, Land. Der engere Bereich steht zuerst.
const LAENDER = [["4d03c0", "4d03ff", "NATO"], ["a00000", "afffff", "USA"], ["3c0000", "3fffff", "Deutschland"], ["380000", "3bffff", "Frankreich"], ["400000", "43ffff", "Großbritannien"], ["300000", "33ffff", "Italien"], ["340000", "37ffff", "Spanien"], ["440000", "447fff", "Österreich"], ["448000", "44ffff", "Belgien"], ["450000", "457fff", "Bulgarien"], ["458000", "45ffff", "Dänemark"], ["460000", "467fff", "Finnland"], ["468000", "46ffff", "Griechenland"], ["470000", "477fff", "Ungarn"], ["478000", "47ffff", "Norwegen"], ["480000", "487fff", "Niederlande"], ["488000", "48ffff", "Polen"], ["490000", "497fff", "Portugal"], ["498000", "49ffff", "Tschechien"], ["4a0000", "4a7fff", "Rumänien"], ["4a8000", "4affff", "Schweden"], ["4b0000", "4b7fff", "Schweiz"], ["4b8000", "4bffff", "Türkei"], ["4c0000", "4c7fff", "Serbien"], ["4ca000", "4cafff", "Irland"], ["4d0000", "4d03ff", "Luxemburg"], ["501c00", "501fff", "Kroatien"], ["502c00", "502fff", "Lettland"], ["503c00", "503fff", "Litauen"], ["505c00", "505fff", "Slowakei"], ["506c00", "506fff", "Slowenien"], ["508000", "50ffff", "Ukraine"], ["511000", "5113ff", "Estland"], ["100000", "1fffff", "Russland"], ["738000", "73ffff", "Israel"], ["710000", "717fff", "Saudi-Arabien"], ["800000", "83ffff", "Indien"], ["840000", "87ffff", "Japan"], ["7c0000", "7fffff", "Australien"], ["c00000", "c3ffff", "Kanada"], ["e40000", "e7ffff", "Brasilien"]].map(([a, b, l]) => [parseInt(a, 16), parseInt(b, 16), l]);
function landVon(hex) { const n = parseInt(hex, 16), l = LAENDER.find(x => n >= x[0] && n <= x[1]); return l ? l[2] : ""; }

/* ---------- RECHNEN UND MALEN ---------- */

const RICHTUNG = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"], RICHTWORT = ["nördlich", "nordöstlich", "östlich", "südöstlich", "südlich", "südwestlich", "westlich", "nordwestlich"], HIMMEL = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"];
function achtel(grad) { return Math.round((grad % 360 + 360) % 360 / 45) % 8; }
// Entfernung in km und Richtung in Grad von a nach b, auf der Kugel
function strecke(a, b) {
  const r = Math.PI / 180, f = a.lat * r, g = b.lat * r, d = (b.lon - a.lon) * r, h = Math.sin((g - f) / 2) ** 2 + Math.cos(f) * Math.cos(g) * Math.sin(d / 2) ** 2;
  return { km: 12742 * Math.asin(Math.min(1, Math.sqrt(h))), grad: (Math.atan2(Math.sin(d) * Math.cos(g), Math.cos(f) * Math.sin(g) - Math.sin(f) * Math.cos(g) * Math.cos(d)) / r + 360) % 360 };
}
// Wo ist es nach km Kilometern geradeaus?
function weiter(a, grad, km) {
  const r = Math.PI / 180, d = km / 6371, f = a.lat * r, g = Math.asin(Math.sin(f) * Math.cos(d) + Math.cos(f) * Math.sin(d) * Math.cos(grad * r));
  return { lat: g / r, lon: ((a.lon * r + Math.atan2(Math.sin(grad * r) * Math.sin(d) * Math.cos(f), Math.cos(d) - Math.sin(f) * Math.sin(g))) / r + 540) % 360 - 180 };
}
// Vorausrechnung: Wann und wie nah kommt es vorbei, wenn es so weiterfliegt? null = es entfernt sich oder steht fast
function vorbei(ich, x) {
  if (!(x.kmh > 90) || x.kurs == null) return null;
  const s = strecke(x, ich), r = Math.PI / 180, d = s.km / 6371, w = (s.grad - x.kurs) * r; if (Math.cos(w) <= 0) return null;
  const quer = Math.asin(Math.sin(d) * Math.sin(w)), laengs = Math.acos(Math.min(1, Math.cos(d) / Math.cos(quer))) * 6371;
  return { km: Math.abs(quer) * 6371, minuten: laengs / x.kmh * 60, grad: strecke(ich, weiter(x, x.kurs, laengs)).grad };
}
function stufe(km) { return [10, 25, 50, 100, 200, 400, 800, 1500, 3000, 6000, 12000, 21000].find(s => s >= km * 1.08) || 21000; }
// Reichweite: das gewählte Flugzeug und, wenn sie nicht viel weiter weg sind, die nächsten Nachbarn
function reichweite(alle, x) { const grenze = Math.max(60, 3 * alle[0].km); return stufe(Math.max(x.km, ...alle.slice(0, 5).map(y => y.km).filter(k => k <= grenze))); }

// Umrisse von oben, Nase nach oben, nur die rechte Hälfte. Einheit: halbe Länge
const UMRISS = {
  gross: [[0, -1], [0.1, -0.85], [0.11, -0.3], [0.95, 0.3], [0.95, 0.42], [0.11, 0.14], [0.09, 0.65], [0.38, 0.88], [0.38, 0.98], [0, 0.88]],
  hochdecker: [[0, -0.95], [0.14, -0.8], [0.15, -0.24], [1, -0.1], [1, 0.08], [0.15, 0.14], [0.1, 0.62], [0.42, 0.76], [0.42, 0.92], [0, 0.9]],
  jet: [[0, -1], [0.08, -0.7], [0.15, -0.3], [0.72, 0.35], [0.72, 0.5], [0.2, 0.42], [0.2, 0.6], [0.44, 0.82], [0.44, 0.93], [0, 0.8]],
  klein: [[0, -0.75], [0.1, -0.58], [0.11, -0.22], [0.92, -0.15], [0.92, 0.04], [0.11, 0.1], [0.07, 0.6], [0.36, 0.68], [0.36, 0.82], [0, 0.8]],
  drohne: [[0, -0.65], [0.08, -0.52], [0.08, -0.07], [1, -0.02], [1, 0.08], [0.08, 0.13], [0.05, 0.5], [0.32, 0.74], [0.27, 0.82], [0, 0.6]],
  heli: [[0, -0.62], [0.18, -0.45], [0.18, 0.05], [0.06, 0.25], [0.04, 0.84], [0.18, 0.87], [0.18, 0.97], [0, 0.97]],
};
const FORM = { transporter: "hochdecker", tanker: "gross", awacs: "gross", patrouille: "gross", spion: "gross", passagier: "gross", reise: "gross", jet: "jet", trainer: "jet", prop: "klein", kipp: "klein", drohne: "drohne", heli: "heli" };
function flieger(p, x, y, g, kurs, art, farbe, a, z) {
  const w = (kurs || 0) * Math.PI / 180, um = (u, v) => [x + (u * Math.cos(w) - v * Math.sin(w)) * g, y + (u * Math.sin(w) + v * Math.cos(w)) * g], q = UMRISS[FORM[art] || "gross"];
  p.eck(q.map(([u, v]) => um(u, v)).concat(q.slice().reverse().map(([u, v]) => um(-u, v))), farbe, a);
  if (art === "transporter") for (const u of [-0.7, -0.4, 0.4, 0.7]) { const [ex, ey] = um(u, -0.18); p.kreis(ex, ey, g * 0.08, g * 0.08, farbe, a); }
  if (art === "awacs") { const [ex, ey] = um(0, 0.3); p.kreis(ex, ey, g * 0.3, g * 0.3, "#0A2024", 0.9); p.kreis(ex, ey, g * 0.23, g * 0.23, farbe, a); }
  if (art === "kipp") for (const u of [-0.92, 0.92]) { const [ex, ey] = um(u, -0.1); p.kreis(ex, ey, g * 0.42, g * 0.42, farbe, a * 0.35); }
  if (art === "heli") { const [ex, ey] = um(0, -0.2); p.kreis(ex, ey, g * 0.95, g * 0.95, farbe, a * 0.16); for (let i = 0; i < 4; i++) { const b = (z || 0) * 9 + 0.5 + i * Math.PI / 2; p.strich([[ex, ey], [ex + Math.cos(b) * g * 0.95, ey + Math.sin(b) * g * 0.95]], farbe, a, g * 0.09); } }
}

// Malt das Radar mit wenigen Befehlen, darum läuft es im Widget (DrawContext) und bewegt in der App (Canvas).
// o: x, y, r (Kreis in Punkten), km (Reichweite), liste [{ km, grad, kurs, art, hex }], wahl (hex), weg [{ km, grad }], strahl (Grad), umkreis (km), z (Sekunden), dunkelAb (ab hier wird es unten dunkler)
function radar(p, W, H, o) {
  const T = "#5FE3C4", G = "#FFD27A", bei = (km, grad) => { const a = grad * Math.PI / 180, d = km / o.km * o.r; return [o.x + Math.sin(a) * d, o.y - Math.cos(a) * d]; };
  p.kasten(0, 0, W, H, "#061418", 1);
  const weit = Math.max(W, H) * 0.95; for (let i = 14; i > 0; i--) p.kreis(o.x, o.y, weit * i / 14, weit * i / 14, "#1C6A66", 0.045);
  // Nachleuchten hinter dem Strahl
  for (let i = 0; i < 26; i++) { const a = (o.strahl - i * 2.6) * Math.PI / 180, b = (o.strahl - (i + 1) * 2.6 - 0.3) * Math.PI / 180; p.eck([[o.x, o.y], [o.x + Math.sin(a) * o.r, o.y - Math.cos(a) * o.r], [o.x + Math.sin(b) * o.r, o.y - Math.cos(b) * o.r]], T, 0.2 * (1 - i / 26) ** 1.6); }
  const ring = (r, a, d) => { const q = []; for (let i = 0; i <= 72; i++) q.push([o.x + Math.sin(i * Math.PI / 36) * r, o.y - Math.cos(i * Math.PI / 36) * r]); p.strich(q, T, a, d); };
  ring(o.r, 0.5, 1); ring(o.r / 2, 0.28, 0.8); ring(o.r * 1.5, 0.08, 0.8);
  for (const g of [0, 45, 90, 135]) { const a = g * Math.PI / 180, r = o.r, i = g % 90 ? 0.08 : 0.2; p.strich([[o.x - Math.sin(a) * r, o.y + Math.cos(a) * r], [o.x + Math.sin(a) * r, o.y - Math.cos(a) * r]], T, i, 0.7); }
  for (let g = 0; g < 360; g += 10) { const a = g * Math.PI / 180, l = g % 30 ? 3 : 6; p.strich([[o.x + Math.sin(a) * (o.r - l), o.y - Math.cos(a) * (o.r - l)], [o.x + Math.sin(a) * o.r, o.y - Math.cos(a) * o.r]], T, 0.45, 0.8); }
  if (o.umkreis && o.umkreis / o.km * o.r > 4 && o.umkreis < o.km) { const r = o.umkreis / o.km * o.r; p.kreis(o.x, o.y, r, r, G, 0.1); }
  const s = o.r > 80 ? 11 : 9; [["N", 0], ["O", 90], ["S", 180], ["W", 270]].forEach(([t, g]) => { const a = g * Math.PI / 180, r = o.r - s * 1.25; p.schrift(t, o.x + Math.sin(a) * r, o.y - Math.cos(a) * r, s, "#CFF7EC", 0.85); });
  if (o.r > 60) { p.schrift(o.km + " km", o.x + o.r * 0.60, o.y + o.r * 0.60, 9, "#CFF7EC", 0.7); }
  p.kreis(o.x, o.y, 6, 6, "#FFFFFF", 0.2); p.kreis(o.x, o.y, 2.6, 2.6, "#FFFFFF", 1);
  const g0 = o.r > 80 ? 11 : 9, drin = o.liste.filter(f => f.km <= o.km * 1.02);
  if (o.weg && o.weg.length > 1) for (let i = 0; i + 1 < o.weg.length; i += 2) p.strich([bei(o.weg[i].km, o.weg[i].grad), bei(o.weg[i + 1].km, o.weg[i + 1].grad)], G, 0.75, 1.4);
  drin.filter(f => f.hex !== o.wahl).reverse().forEach(f => { const [x, y] = bei(f.km, f.grad); flieger(p, x, y, g0 * 0.8, f.kurs, f.art, "#A9F0DE", 0.9, o.z); });
  const f = drin.find(q => q.hex === o.wahl); if (f) { const [x, y] = bei(f.km, f.grad); for (let i = 4; i > 0; i--) p.kreis(x, y, g0 * (0.9 + i * 0.35), g0 * (0.9 + i * 0.35), G, 0.07); flieger(p, x, y, g0 * 1.35, f.kurs, f.art, G, 1, o.z); }
  if (o.dunkelAb) for (let i = 0; i < 30; i++) p.kasten(0, o.dunkelAb + i * 1.5, W, i === 29 ? H : 1.5, "#04090B", 0.82 * (i + 1) / 30);
}

const WEGE = [["adsb.fi", "https://opendata.adsb.fi/api/v2/mil"], ["adsb.lol", "https://api.adsb.lol/v2/mil"]];   // immer weltweit, damit niemand den Standort erfährt
const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.78), GOLD = new Color("#FFD27A"), GRUEN = new Color("#5FE3C4");

/* ---------- DATEN ---------- */

async function ladeListe(sofort) {
  const alt = lies("militaerradar"), alter = alt ? jetzt - alt.zeit : Infinity;
  // Mehrere Widgets teilen sich eine Abfrage. Blättern nimmt den Speicher, nur der Pfeil im Kreis lädt neu.
  if (alt && alter >= 0 && (alter < (sofort ? 10000 : 90000) || (aktion() && !sofort && alter < 30 * MIN))) return alt;
  for (const [name, adresse] of WEGE) {
    try {
      const a = await hole(adresse), roh = a.ac || a.aircraft;
      if (!Array.isArray(roh) || !roh.length) throw new Error("keine Liste");
      const neu = { zeit: Date.now(), quelle: name, liste: roh.map(kurz).filter(Boolean) };
      schritte.push(name + ": " + neu.liste.length + " in der Luft"); merke("militaerradar", neu); return neu;
    } catch (e) { schritte.push(name + ": " + e.message); }
  }
  return alt;
}
// Nur, was fliegt und eine frische Position hat. Bodenstationen, Fahrzeuge und Geparktes fallen weg.
function kurz(x) {
  if (typeof x.lat !== "number" || typeof x.lon !== "number" || x.alt_baro === "ground" || x.seen_pos > 120 || /^C/.test(x.category || "") || /^(TWR|GND|SERV)/.test(x.t || "")) return null;
  const t = TYPEN[x.t], ft = typeof x.alt_baro === "number" ? x.alt_baro : typeof x.alt_geom === "number" ? x.alt_geom : null;
  const beschr = String(x.desc || "").replace(/^(LOCKHEED MARTIN|LOCKHEED|BOEING-VERTOL|BELL-BOEING|BOEING|SIKORSKY|NORTHROP GRUMMAN|RAYTHEON|BOMBARDIER|DORNIER)\s+/i, "").slice(0, 30).trim();
  return { hex: String(x.hex).replace("~", ""), name: t ? t[0] : beschr || (x.t ? "Typ " + x.t : "Unbekannter Typ"), art: t ? t[1] : x.category === "A7" ? "heli" : x.category === "B6" ? "drohne" : "", ruf: String(x.flight || x.r || "").trim(), land: landVon(String(x.hex).replace("~", "")),
    lat: x.lat, lon: x.lon, m: ft == null ? null : Math.max(0, Math.round(ft * 0.3048)), kmh: typeof x.gs === "number" ? Math.round(x.gs * 1.852) : null, kurs: typeof x.track === "number" ? x.track : null, alt: Math.round(x.seen_pos || 0) };
}

// Der Standort bleibt auf dem iPhone, auf rund 1 km gerundet
async function meinOrt() {
  const alt = lies("militaerradar-ort"); if (alt && config.runsInWidget && jetzt - alt.zeit < 15 * MIN) return alt;
  let uhr;
  try {
    Location.setAccuracyToKilometer();
    const o = await Promise.race([Location.current(), new Promise((_, nein) => { uhr = new Timer(); uhr.timeInterval = config.runsInWidget ? 5000 : 15000; uhr.schedule(() => nein(new Error("dauert zu lange"))); })]);
    const neu = { lat: Math.round(o.latitude * 100) / 100, lon: Math.round(o.longitude * 100) / 100, zeit: jetzt }; merke("militaerradar-ort", neu); return neu;
  } catch (e) { schritte.push("Standort: " + (e.message || e)); return alt; } finally { if (uhr) uhr.invalidate(); }
}
function sortiert(d, ich) { return d.liste.map(x => Object.assign({}, x, strecke(ich, x))).sort((a, b) => a.km - b.km); }

/* ---------- TEXTE ---------- */

function komma(v, n) { return v.toFixed(n).replace(".", ","); }
function kmText(km) { return (km < 10 ? komma(km, 1) : String(Math.round(km)).replace(/\B(?=(\d{3})+$)/g, ".")) + " km"; }
function hoeheText(m) { return m == null ? "unbekannt" : m >= 1000 ? komma(m / 1000, 1) + " km" : Math.round(m / 10) * 10 + " m"; }
function uhrText(ms) { const d = new Date(ms); return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); }
function zeileUnter(x) { return [x.land, ARTEN[x.art], x.ruf].filter(Boolean).join(" · "); }
function aussicht(x, ich, zeit) {
  const v = vorbei(ich, x); if (x.kurs == null || x.kmh == null) return ["Kurs unbekannt", false];
  if (!v) return [x.kmh > 90 ? "Entfernt sich nach " + HIMMEL[achtel(x.kurs)] : "Fliegt langsam oder steht in der Luft", false];
  if (v.minuten > 90) return ["Fliegt nach " + HIMMEL[achtel(x.kurs)] + ", noch weit weg", false];
  if (v.km < 1.5) return [v.minuten < 1 ? "Jetzt fast genau über dir" : "Gegen " + uhrText(zeit + v.minuten * MIN) + " fast genau über dir", true];
  return [(v.minuten < 1 ? "Jetzt am nächsten: ca. " : "Gegen " + uhrText(zeit + v.minuten * MIN) + " am nächsten: ca. ") + kmText(v.km), v.km <= UMKREIS];
}

/* ---------- MITTEILUNGEN ---------- */

// Rechnet für alle Flugzeuge voraus und plant die Mitteilung 5 Minuten vor dem Vorbeiflug. Weiter als 30 Minuten voraus ist es geraten.
async function planeAlarme(d, ich) {
  try {
    const da = (await Notification.allPending()).map(n => n.identifier).filter(i => /^radar-/.test(i));
    if (!MITTEILUNGEN) { if (da.length) await Notification.removePending(da); return "Mitteilungen sind im Skript ausgeschaltet."; }
    if (Date.now() - d.zeit > 5 * MIN) return "Die Daten sind zu alt zum Vorausrechnen.";
    const jetzt2 = Date.now(), gemeldet = Object.fromEntries(Object.entries(lies("militaerradar-gemeldet") || {}).filter(([, t]) => jetzt2 - t < STD)), bald = [];
    for (const x of sortiert(d, ich)) {
      if (x.km > 700) break;
      const v = vorbei(ich, x), nah = x.km <= UMKREIS; if (!nah && (!v || v.km > UMKREIS || v.minuten > 30)) continue;
      const wann = v ? d.zeit - x.alt * 1000 + v.minuten * MIN : jetzt2; if (!nah && wann < jetzt2) continue;
      bald.push({ x, v, nah, wann });
    }
    bald.sort((a, b) => a.wann - b.wann); const plan = [];
    for (const { x, v, nah, wann } of bald.slice(0, 5)) {
      if (gemeldet[x.hex] && gemeldet[x.hex] <= jetzt2) continue;   // dieses kam schon
      const n = new Notification(), km = v ? v.km : x.km, grad = v ? v.grad : x.grad, los = Math.max(jetzt2 + 2000, wann - 5 * MIN), h = new Date(los).getHours();
      n.identifier = "radar-" + x.hex; n.threadIdentifier = "militaerradar"; n.title = x.name + (nah ? " ist in deiner Nähe" : " kommt gleich vorbei");
      n.body = (nah && !v ? "Gerade " + kmText(x.km) + " " + RICHTWORT[achtel(x.grad)] + " von dir" : "Gegen " + uhrText(wann) + " Uhr" + (km < 1.5 ? " fast genau über dir" : ", etwa " + kmText(km) + " " + RICHTWORT[achtel(grad)] + " von dir")) + (x.m == null ? "" : ", " + hoeheText(x.m) + " hoch") + ". " + [x.land, x.ruf].filter(Boolean).join(", ") + (nah ? "" : ". Wenn es so weiterfliegt.");
      if (h >= 8 && h < 22) n.sound = "default";
      n.openURL = URLScheme.forRunningScript(); n.setTriggerDate(new Date(los)); await n.schedule(); gemeldet[x.hex] = los; plan.push(n.identifier);
    }
    const weg = da.filter(i => !plan.includes(i)); if (weg.length) { await Notification.removePending(weg); weg.forEach(i => { if (gemeldet[i.slice(6)] > jetzt2) delete gemeldet[i.slice(6)]; }); }   // hat den Kurs geändert
    merke("militaerradar-gemeldet", gemeldet); if (plan.length) schritte.push(plan.length + " Mitteilung geplant");
    return "Mitteilungen sind an: wenn eins voraussichtlich auf " + UMKREIS + " km herankommt.";
  } catch (e) { schritte.push("Mitteilung: " + (e.message || e)); return "Mitteilungen gehen gerade nicht. Erlaubt? iPhone-Einstellungen, Mitteilungen, Scriptable."; }
}

/* ---------- WIDGET ---------- */

function stift(c, m) {
  const f = (h, a) => new Color(h, Math.max(0, Math.min(1, a))), P = ([x, y]) => new Point(x * m, y * m);
  const weg = (q, zu) => { const w = new Path(); q.forEach((a, i) => (i ? w.addLine(P(a)) : w.move(P(a)))); if (zu) w.closeSubpath(); c.addPath(w); };
  return {
    eck(q, h, a) { c.setFillColor(f(h, a)); weg(q, true); c.fillPath(); },
    kreis(x, y, rx, ry, h, a) { c.setFillColor(f(h, a)); c.fillEllipse(new Rect((x - rx) * m, (y - ry) * m, 2 * rx * m, 2 * ry * m)); },
    kasten(x, y, b, h0, h, a) { c.setFillColor(f(h, a)); c.fillRect(new Rect(x * m, y * m, b * m, h0 * m)); },
    strich(q, h, a, d) { c.setStrokeColor(f(h, a)); c.setLineWidth(d * m); weg(q); c.strokePath(); },
    schrift(t, x, y, g, h, a) { c.setFont(Font.semiboldSystemFont(g * m)); c.setTextColor(f(h, a)); c.setTextAlignedCenter(); c.drawTextInRect(t, new Rect((x - 40) * m, (y - g * 0.62) * m, 80 * m, g * 1.4 * m)); },
  };
}
function maleRadar(B, H, o) {
  const m = Math.min(2, Math.sqrt(480000 / (B * H))), c = new DrawContext(); c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  radar(stift(c, m), B, H, o); return c.getImage();
}
function wegVon(x, ich) { if (x.kurs == null || !(x.kmh > 90)) return []; return Array.from({ length: 40 }, (_, i) => strecke(ich, weiter(x, x.kurs, x.kmh / 160 * i))); }   // die nächsten 15 Minuten

function hinweis(f, titel, text) {
  const w = new ListWidget(), [B, H] = f.startsWith("accessory") ? [0, 0] : masse(f); if (!B) { w.addText(titel); return w; }
  w.backgroundImage = maleRadar(B, H, { x: B / 2, y: H / 2, r: Math.min(B, H) * 0.42, km: 100, liste: [], strahl: 40, dunkelAb: H * 0.45 }); w.setPadding(14, 14, 14, 14); w.addSpacer();
  schreib(w, titel, Font.boldSystemFont(f === "small" ? 14 : 17), WEISS, 0.7); w.addSpacer(2); schreib(w, text, Font.systemFont(f === "small" ? 11 : 13), GRAU, 0.7, 4);
  w.refreshAfterDate = new Date(jetzt + 10 * MIN); return w;
}

async function baueWidget(f) {
  const a = aktion() || "", [d, ich] = await Promise.all([ladeListe(a === "neu"), meinOrt()]);
  if (!ich) return hinweis(f, "Standort fehlt", "Einmal in Scriptable öffnen und den Standort erlauben.");
  if (!d) return hinweis(f, "Keine Verbindung", "Beide Netze antworten nicht. Nächster Versuch in 10 Minuten.");
  const alle = sortiert(d, ich); if (!alle.length) return hinweis(f, "Nichts zu sehen", "Gerade sendet kein Militärflugzeug seine Position.");
  await planeAlarme(d, ich);
  const z = zustand({ wahl: "" }, 10), st = z.wert; if (a.startsWith("flug-")) st.wahl = a.slice(5); if (a === "neu") st.wahl = ""; z.sichern();
  const nr = Math.max(0, alle.findIndex(x => x.hex === st.wahl)), x = alle[nr], w = new ListWidget(), [satz, nah] = aussicht(x, ich, d.zeit - x.alt * 1000), wo = RICHTUNG[achtel(x.grad)];
  w.refreshAfterDate = new Date(jetzt + 10 * MIN);

  if (f === "accessoryInline") { w.addText(x.name + " " + kmText(x.km) + " " + wo); return w; }
  if (f === "accessoryCircular") { w.addAccessoryWidgetBackground = true; [[String(Math.round(x.km)), Font.boldSystemFont(17)], ["km " + wo, Font.systemFont(10)]].forEach(([t, s]) => { const q = w.addText(t); q.font = s; q.lineLimit = 1; q.minimumScaleFactor = 0.6; q.centerAlignText(); }); return w; }
  if (f === "accessoryRectangular") { [[x.name, Font.boldSystemFont(15)], [kmText(x.km) + " " + wo + ", " + hoeheText(x.m) + " hoch", Font.systemFont(13)], ["Stand " + uhrText(d.zeit), Font.systemFont(12)]].forEach(([t, s]) => { const q = w.addText(t); q.font = s; q.lineLimit = 1; q.minimumScaleFactor = 0.7; }); return w; }

  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand, klein = f === "small", mittel = f === "medium", hoch = f === "hoch", unten = klein ? 50 : mittel ? 0 : hoch ? 256 : 122;
  const r = mittel ? H / 2 - 10 : Math.min(B / 2 - 12, (H - unten) / 2 - 9), mitte = { x: mittel ? H / 2 + 2 : B / 2, y: mittel ? H / 2 : (H - unten) / 2 + 1 };
  w.backgroundImage = maleRadar(B, H, { x: mitte.x, y: mitte.y, r, km: reichweite(alle, x), liste: alle, wahl: x.hex, weg: klein ? [] : wegVon(x, ich), strahl: (x.grad + 24) % 360, umkreis: UMKREIS, dunkelAb: mittel ? 0 : H - unten - 24 });
  w.setPadding(klein ? 10 : rand, rand, klein ? 10 : rand, rand);
  const zeile = (ziel, was) => { const q = ziel.addStack(); q.centerAlignContent(); was(q); q.addSpacer(); return q; };
  const tasten = (ziel, K) => { const dunkel = new Color("#000000", 0.4), id = i => "flug-" + alle[i].hex; knopf(ziel, "chevron.left", "Näheres Flugzeug", id(Math.max(0, nr - 1)), K, nr === 0, dunkel); ziel.addSpacer(6); knopf(ziel, "chevron.right", "Nächstes Flugzeug", id(Math.min(alle.length - 1, nr + 1)), K, nr === alle.length - 1, dunkel); ziel.addSpacer(6); knopf(ziel, "arrow.clockwise", "Neu laden", "neu", K, false, dunkel); };
  const stand = "Stand " + uhrText(d.zeit);

  if (klein) { // antippen lädt neu
    const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, H - 20); tippbar(o, "Neu laden", "neu"); o.addSpacer();
    zeile(o, q => { schreib(q, kmText(x.km), Font.boldSystemFont(18), GOLD); q.addSpacer(5); schreib(q, wo, Font.semiboldSystemFont(13), GOLD); });
    zeile(o, q => schreib(q, x.name, Font.semiboldSystemFont(13), WEISS, 0.7)); zeile(o, q => schreib(q, stand, Font.systemFont(9), GRAU)); return w;
  }
  if (mittel) {
    const q0 = w.addStack(); q0.addSpacer(H - rand + 4); const o = q0.addStack(), b = B - H - 4 - rand, K = 28; o.layoutVertically(); o.size = new Size(b, H - 2 * rand);
    zeile(o, q => { schreib(q, kmText(x.km), Font.boldSystemFont(H < 160 ? 21 : 25), GOLD); q.addSpacer(5); schreib(q, wo, Font.semiboldSystemFont(15), GOLD); });
    zeile(o, q => schreib(q, x.name, Font.semiboldSystemFont(15), WEISS, 0.7)); zeile(o, q => schreib(q, [x.land, x.ruf].filter(Boolean).join(" · ") || " ", Font.systemFont(12), GRAU, 0.7));
    zeile(o, q => schreib(q, hoeheText(x.m) + " hoch" + (x.kmh == null ? "" : ", " + x.kmh + " km/h"), Font.systemFont(12), GRAU, 0.7));
    zeile(o, q => schreib(q, satz.replace(" am nächsten: ca. ", ": "), Font.mediumSystemFont(11), nah ? GOLD : GRUEN, 0.7)); o.addSpacer();
    const t = o.addStack(); t.size = new Size(b, K); t.centerAlignContent(); schreib(t, stand.slice(6), Font.systemFont(10), GRAU, 0.7); t.addSpacer(); tasten(t, K); return w;
  }
  const k = w.addStack(); k.size = new Size(innen, 34); k.topAlignContent && k.topAlignContent();
  schreib(k, kmText(x.km), Font.boldSystemFont(hoch ? 28 : 25), GOLD, 0.6); k.addSpacer(); tasten(k, 34);
  zeile(w, q => schreib(q, HIMMEL[achtel(x.grad)], Font.semiboldSystemFont(13), GOLD));
  w.addSpacer();
  const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, unten - rand);
  zeile(o, q => schreib(q, x.name, Font.boldSystemFont(hoch ? 22 : 19), WEISS, 0.7)); zeile(o, q => schreib(q, zeileUnter(x) || " ", Font.systemFont(13), GRAU, 0.7)); o.addSpacer(8);
  const g = o.addStack(); [["Höhe", hoeheText(x.m)], ["Tempo", x.kmh == null ? "unbekannt" : x.kmh + " km/h"], ["Fliegt nach", x.kurs == null ? "unbekannt" : HIMMEL[achtel(x.kurs)]], ["Stand", uhrText(d.zeit)]].forEach(([n, v], i) => { if (i) g.addSpacer(); const s = g.addStack(); s.layoutVertically(); schreib(s, n, Font.mediumSystemFont(11), GRAU); schreib(s, v, Font.semiboldSystemFont(13), WEISS, 0.7); });
  o.addSpacer(8); zeile(o, q => schreib(q, satz, Font.semiboldSystemFont(13), nah ? GOLD : GRUEN, 0.7));
  if (hoch) {
    o.addSpacer(10);
    alle.filter((_, i) => i !== nr).slice(0, 4).forEach((y, i) => { if (i) o.addSpacer(2); const q = o.addStack(); q.size = new Size(innen, 28); q.cornerRadius = 8; q.setPadding(0, 10, 0, 10); q.centerAlignContent(); tippbar(q, y.name, "flug-" + y.hex, new Color("#FFFFFF", 0.08)); schreib(q, y.name, Font.mediumSystemFont(13), WEISS, 0.7); q.addSpacer(6); schreib(q, y.land, Font.systemFont(11), GRAU, 0.7); q.addSpacer(); schreib(q, kmText(y.km) + " " + RICHTUNG[achtel(y.grad)], Font.semiboldSystemFont(12), GRUEN, 0.7); });
  }
  o.addSpacer();
  return w;
}

/* ---------- ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  const [d, ich] = await Promise.all([ladeListe(true), meinOrt()]);
  if (!d || !ich) { const a = new Alert(); a.title = ich ? "Keine Verbindung" : "Standort fehlt"; a.message = (ich ? "Beide Netze antworten nicht." : "Bitte erlaube Scriptable den Standort: iPhone-Einstellungen, Apps, Scriptable, Standort.") + "\n\n" + technik().concat(schritte).join("\n"); a.addAction("OK"); await a.presentAlert(); return; }
  const alarm = await planeAlarme(d, ich), v = new WebView();
  const helfer = [achtel, strecke, weiter, vorbei, stufe, reichweite, flieger, radar, komma, kmText, hoeheText, uhrText, zeileUnter, aussicht].map(String).join("\n") + "\nconst " + Object.entries({ RICHTUNG, HIMMEL, UMRISS, FORM, ARTEN, UMKREIS, MIN }).map(([n, w]) => n + "=" + JSON.stringify(w)).join(",") + ";";
  let laedt = false;
  v.shouldAllowRequest = r => {
    if (!/^https:\/\/radar\.test/.test(r.url)) return true;
    if (/probe/.test(r.url)) { const n = new Notification(), x = sortiert(lies("militaerradar") || d, ich)[0]; n.identifier = "radarprobe"; n.title = "Probe: " + x.name; n.body = "Gerade " + kmText(x.km) + " " + RICHTWORT[achtel(x.grad)] + " von dir. So sieht eine Mitteilung aus."; n.sound = "default"; n.setTriggerDate(new Date(Date.now() + 10000)); n.schedule().catch(() => {}); }
    else if (!laedt) { laedt = true; frisch().then(async neu => { if (neu) { await v.evaluateJavaScript("neu(" + JSON.stringify(neu) + ");1"); await planeAlarme(neu, ich); } }).catch(() => {}).then(() => { laedt = false; }); }
    return false;
  };
  await v.loadHTML(SEITE().replace("__DATEN__", () => JSON.stringify(d)).replace("__ICH__", () => JSON.stringify(ich)).replace("__ALARM__", () => JSON.stringify(alarm)).replace("__TECHNIK__", () => JSON.stringify(technik().concat(schritte))).replace("__HELFER__", () => helfer));
  await v.present(true);
}
// Solange die App-Ansicht offen ist, kommt alle 20 Sekunden eine neue Liste
async function frisch() { for (const [name, adresse] of WEGE) { try { const a = await hole(adresse), roh = a.ac || a.aircraft; if (!Array.isArray(roh) || !roh.length) continue; const neu = { zeit: Date.now(), quelle: name, liste: roh.map(kurz).filter(Boolean) }; merke("militaerradar", neu); return neu; } catch (e) { continue; } } return null; }

function SEITE() { return String.raw`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}body{background:#061418;color:#fff;font:15px/1.4 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none}
#b{position:relative;height:60vh;min-height:400px;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y}
#t{position:absolute;left:20px;top:calc(16px + env(safe-area-inset-top));pointer-events:none;color:#ffd27a}#e{font-size:32px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}#w{font-weight:600}
#z{position:absolute;right:16px;bottom:12px;display:flex;gap:8px}button,a.p{font:600 16px/1 -apple-system,Inter,sans-serif;color:#fff;background:#fff2;border:0;border-radius:22px;height:44px;min-width:44px;padding:0 16px;text-decoration:none;display:inline-grid;place-items:center}
main{padding:16px 20px calc(30px + env(safe-area-inset-bottom));max-width:640px;margin:auto}h1{font-size:26px;line-height:1.2}#u{color:#ffffffb8}#k{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}#k span{display:block;font-size:12px;color:#ffffffb8}#k b{font-weight:600}#a{color:#5fe3c4;font-weight:600}#a.nah{color:#ffd27a}
h2{font-size:14px;color:#ffffffb8;margin:22px 0 6px;font-weight:600}.r{display:grid;justify-items:stretch;grid-template-columns:1fr auto;gap:10px;align-items:center;width:100%;height:auto;min-height:48px;padding:8px 12px;border-radius:12px;background:none;text-align:left;font-weight:500;font-size:15px;line-height:1.3}.r.an{background:#fff2}.r small{display:block;color:#ffffffa8;font-weight:400;font-size:12px}.r i{font-style:normal;color:#5fe3c4;white-space:nowrap;font-variant-numeric:tabular-nums}
footer{font-size:12px;color:#ffffffa0;margin-top:20px}footer p{margin:10px 0}summary{padding:8px 0;min-height:36px}#te p{margin:4px 0}
</style></head><body><div id="b"><canvas id="c"></canvas><div id="t"><div id="e"></div><div id="w"></div></div><div id="z"><button id="mi" aria-label="Weiter weg zeigen">−</button><button id="pl" aria-label="Näher zeigen">+</button></div></div>
<main><h1 id="n"></h1><div id="u"></div><div id="k"></div><div id="a"></div><h2 id="s"></h2><div id="l"></div>
<footer><p id="al"></p><a class="p" href="https://radar.test/probe">Mitteilung ausprobieren</a><p>Antippen und das iPhone gleich sperren, nach 10 Sekunden kommt sie.</p><p>Zu sehen ist nur, was seine Position sendet. Manche Militärflugzeuge tun das nicht. Zwischen zwei Meldungen rechnet das Radar die Bewegung weiter. Dein Standort bleibt auf dem iPhone. Daten: adsb.fi und adsb.lol (ODbL).</p><details><summary>Technik</summary><div id="te"></div></details></footer></main><script>
const TECHNIK=__TECHNIK__,ICH=__ICH__,$=i=>document.getElementById(i);let D=__DATEN__;
__HELFER__
let wahl='',fest=0,W=0,H=0,sicht=100,alle=[],ziele=[],gebaut='';const c=$('c').getContext('2d',{alpha:false}),dpr=Math.min(2,devicePixelRatio||1);
const linie=q=>{c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))},al=a=>c.globalAlpha=Math.max(0,Math.min(1,a));
const p={eck(q,f,a){al(a);c.fillStyle=f;linie(q);c.fill()},kreis(x,y,rx,ry,f,a){al(a);c.fillStyle=f;c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill()},kasten(x,y,b,h,f,a){al(a);c.fillStyle=f;c.fillRect(x,y,b,h)},strich(q,f,a,d){al(a);c.strokeStyle=f;c.lineWidth=d;linie(q);c.stroke()},schrift(t,x,y,g,f,a){al(a);c.fillStyle=f;c.font='600 '+(g+2)+'px -apple-system,Inter,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y)}};
function mass(){W=$('b').clientWidth;H=$('b').clientHeight;$('c').width=W*dpr;$('c').height=H*dpr;c.setTransform(dpr,0,0,dpr,0,0)}
// Position jetzt: letzte Meldung, dann geradeaus weiter, höchstens 3 Minuten
function stand(){const n=Date.now();alle=D.liste.map(x=>{const s=Math.min(180,(n-D.zeit)/1000+x.alt),o=x.kurs!=null&&x.kmh>0?{...x,...weiter(x,x.kurs,x.kmh/3600*s)}:{...x};return Object.assign(o,strecke(ICH,o))}).sort((a,b)=>a.km-b.km)}
const setz=(i,t)=>{if($(i).textContent!==t)$(i).textContent=t};
function zeig(){stand();const x=alle.find(y=>y.hex===wahl)||alle[0];if(!x){setz('n','Gerade sendet keins seine Position');return}
 const [t,nah]=aussicht(x,ICH,Date.now());setz('e',kmText(x.km));setz('w',HIMMEL[achtel(x.grad)]);setz('n',x.name);setz('u',zeileUnter(x));setz('a',t);$('a').className=nah?'nah':'';
 $('k').innerHTML='<div><span>Höhe</span><b></b></div><div><span>Tempo</span><b></b></div><div><span>Fliegt nach</span><b></b></div>';const k=$('k').querySelectorAll('b');k[0].textContent=hoeheText(x.m);k[1].textContent=x.kmh==null?'unbekannt':x.kmh+' km/h';k[2].textContent=x.kurs==null?'unbekannt':HIMMEL[achtel(x.kurs)];
 setz('s','Die nächsten 12 von '+alle.length+' weltweit, Stand '+uhrText(D.zeit)+' Uhr');const l=alle.slice(0,12),b=l.map(y=>y.hex).join();if(b!==gebaut){gebaut=b;$('l').replaceChildren(...l.map(y=>{const e=document.createElement('button');e.className='r';e.innerHTML='<span><b></b><small></small></span><i></i>';e.querySelector('b').textContent=y.name;e.querySelector('small').textContent=zeileUnter(y);e.onclick=()=>{wahl=y.hex;fest=0;zeig();scrollTo({top:0,behavior:'smooth'})};return e}))}
 [...$('l').children].forEach((e,i)=>{e.querySelector('i').textContent=kmText(l[i].km)+' '+RICHTUNG[achtel(l[i].grad)];e.classList.toggle('an',l[i].hex===x.hex)})}
function neu(d){D=d;zeig()}
const STUFEN=[10,25,50,100,200,400,800,1500,3000,6000,12000,21000];function zoom(k){const i=STUFEN.indexOf(fest||zielKm);fest=STUFEN[Math.max(0,Math.min(STUFEN.length-1,i+k))]}
$('mi').onclick=()=>zoom(1);$('pl').onclick=()=>zoom(-1);
$('c').onclick=e=>{const r=$('c').getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,n=ziele.map(z=>[Math.hypot(z[0]-x,z[1]-y),z[2]]).sort((a,b)=>a[0]-b[0])[0];if(n&&n[0]<34){fest=fest||zielKm;wahl=n[1];zeig()}};
let zielKm=100,vor=0;function bild(t){const x=alle.find(y=>y.hex===wahl)||alle[0];zielKm=fest||(x?reichweite(alle,x):100);const dt=Math.min(.1,(t-vor)/1000);vor=t;sicht=Math.exp(Math.log(sicht)+(Math.log(zielKm)-Math.log(sicht))*Math.min(1,dt*5));if(Math.abs(sicht/zielKm-1)<.004)sicht=zielKm;
 const r=Math.min(W/2-14,H/2-30),mx=W/2,my=H/2+14,km=sicht===zielKm?sicht:Math.round(sicht),weg=x&&x.kurs!=null&&x.kmh>90?Array.from({length:40},(_,i)=>strecke(ICH,weiter(x,x.kurs,x.kmh/160*i))):[];
 radar(p,W,H,{x:mx,y:my,r,km,liste:alle.slice(0,150),wahl:x&&x.hex,weg,strahl:t/1000*50%360,umkreis:UMKREIS,z:t/1000,dunkelAb:H-46});al(1);
 ziele=alle.filter(y=>y.km<=km).map(y=>{const a=y.grad*Math.PI/180,d=y.km/km*r;return[mx+Math.sin(a)*d,my-Math.cos(a)*d,y.hex]});requestAnimationFrame(bild)}
$('al').textContent=__ALARM__;TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',mass);mass();zeig();sicht=alle.length?reichweite(alle,alle[0]):100;setInterval(zeig,1000);setInterval(()=>{if(!document.hidden)location.href='https://radar.test/neu'},20000);requestAnimationFrame(bild);
</script></body></html>`; }

await starte(baueWidget, zeigeApp);
