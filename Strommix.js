// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: bolt;

// STROMMIX: woraus der Strom in Deutschland gerade kommt.
// Für die App Scriptable (iPhone, ab Version 1.8). Klein, mittel, groß, ganz groß und Sperrbildschirm.
// Im Widget: Pfeile blättern in der Zeit, Tipp auf eine Quelle zeigt nur sie. In der App: Graph mit dem Finger ziehen.
// Einstellen muss man nichts. Wichtig beim Widget: "When Interacting" auf "Run Script".
//
// Daten: Energy-Charts (Fraunhofer ISE), Bundesnetzagentur | SMARD.de (beide CC BY 4.0), aWATTar.
// CO2 je kWh: Braunkohle 1119, Steinkohle 860, Erdgas 394 g (Umweltbundesamt, Climate Change 16/2026), alles andere 0.

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-29 21:11";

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

const API = "https://api.energy-charts.info/", SMARD = "https://www.smard.de/app/chart_data/", AWATTAR = "https://api.awattar.de/v1/marketdata";
const SPEICHER = 120, STAND = 3;   // 5 Tage im Speicher. STAND erhöhen, wenn sich der Aufbau der gespeicherten Daten ändert.
const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.75), LEER = new Color("#FFFFFF", 0.18), GRUND = new Color("#12344A"), REIN = "#C9B3FF", RAUS = "#FFB38A";
// Name, Reihen der Quelle, Farbe
const G = [
  ["Wind", ["Wind onshore", "Wind offshore"], "#7CC4FF"],
  ["Solar", ["Solar"], "#FFD445"],
  ["Bio", ["Biomass", "Geothermal"], "#8ED973"],
  ["Wasser", ["Hydro Run-of-River", "Hydro water reservoir"], "#4FD1C5"],
  ["Kohle", ["Fossil brown coal / lignite", "Fossil hard coal"], "#C2A893"],
  ["Gas", ["Fossil gas", "Fossil coal-derived gas"], "#FF9F66"],
  ["Öl", ["Fossil oil"], "#F2758A"],
  ["Rest", ["Waste", "Others", "Hydro pumped storage"], "#A9B8C2"],
];
const STAPEL = [2, 3, 0, 1, 4, 5, 6, 7];   // von unten nach oben
const MUSS = ["Wind onshore", "Fossil brown coal / lignite", "Fossil gas"];
const CO2 = { "Fossil brown coal / lignite": 1119, "Fossil hard coal": 860, "Fossil gas": 394, "Fossil coal-derived gas": 394 };
const LAENDER = { Austria: "Österreich", Belgium: "Belgien", "Czech Republic": "Tschechien", Czechia: "Tschechien", Denmark: "Dänemark", France: "Frankreich", Luxembourg: "Luxemburg", Netherlands: "Niederlande", Norway: "Norwegen", Poland: "Polen", Sweden: "Schweden", Switzerland: "Schweiz" };

/* ---------- DATEN: jede Zahl hat mehrere Quellen ---------- */

// Energy-Charts erlaubt nur 2 Abfragen je Minute und Anschluss. Darum teilen sich alle Widgets einen Speicher,
// nie fragen zwei gleichzeitig, und nach "zu viele Abfragen" ist Pause.
async function ladeDaten() {
  let alt = lies("strommix");
  if (alt && alt.stand !== STAND) alt = null;
  const alter = alt ? jetzt - alt.geholt : Infinity;
  if (alter < 12 * MIN || (aktion() && aktion() !== "neu" && alter < 6 * STD)) return alt;
  const sperre = lies("strommix-sperre");
  if (alt && sperre && jetzt - sperre.zeit < 25000) { schritte.push("anderes Widget lädt gerade"); return alt; }
  merke("strommix-sperre", { zeit: jetzt });
  const pause = lies("strommix-pause"), neu = { stand: STAND, geholt: jetzt, quellen: {} };
  const ec = pause && pause.bis > jetzt ? async () => { throw new Error("Pause bis " + uhr(pause.bis)); } : async pfad => {
    try { return await hole(API + pfad); } catch (e) { if (e.code === 429 || e.code >= 500) merke("strommix-pause", { bis: jetzt + 10 * MIN }); throw e; }
  };
  const still = (name, p) => p.catch(e => { schritte.push(name + ": " + e.message); return null; });
  const tag = n => berlin(jetzt + n * TAG).toISOString().slice(0, 10), spanne = "country=de&start=" + tag(-5) + "&end=" + tag(0);
  const [strom, handel, preis] = await Promise.all([
    holeStrom(ec, spanne, still),
    still("Handel", ec("cbet?" + spanne)),
    alt && preisReicht(alt.preis) ? { preis: alt.preis, quelle: alt.quellen.preis } : holePreis(ec, tag, still),
  ]);
  if (!strom && !alt) throw new Error("Keine Quelle antwortet. Nächster Versuch in 10 Minuten.");
  Object.assign(neu, strom || alt, { geholt: strom ? jetzt : alt.geholt + 5 * MIN });
  neu.quellen = { strom: strom ? strom.quelle : alt.quellen.strom, preis: preis ? preis.quelle : "keine", handel: alt ? alt.quellen.handel : "keine" };
  neu.preis = preis ? preis.preis : alt ? alt.preis : [];
  if (strom) handelDazu(neu, handel, alt);
  schritte.push("Strom: " + neu.quellen.strom, "Preis: " + neu.quellen.preis, "Handel: " + neu.quellen.handel);
  merke("strommix", neu);
  return neu;
}

// Strom: Energy-Charts, sonst SMARD. Hängt Energy-Charts mehr als 3 Stunden, gewinnt die frischere Quelle.
async function holeStrom(ec, spanne, still) {
  const baue = async (d, quelle) => { await fuelleLuecken(d, quelle === "SMARD"); return Object.assign(raster(d), { quelle }); };
  const a = await still("Energy-Charts", ec("public_power?" + spanne).then(d => baue(d, "Energy-Charts")));
  if (a && jetzt - a.zeit[0] < 3 * STD) return a;
  const b = await still("SMARD", allesVonSmard().then(d => baue(d, "SMARD")));
  return a && b ? (b.zeit[0] > a.zeit[0] ? b : a) : a || b;
}

// Deutsche Zeit: Sommerzeit vom letzten Sonntag im März bis zum letzten Sonntag im Oktober, jeweils 1 Uhr Weltzeit
function sommer(ms) {
  const j = new Date(ms).getUTCFullYear(), so = m => { const d = new Date(Date.UTC(j, m + 1, 0, 1)); return d.getTime() - d.getUTCDay() * TAG; };
  return ms >= so(2) && ms < so(9);
}
function berlin(ms) { return new Date(ms + (sommer(ms) ? 2 : 1) * STD); }   // davon nur die UTC-Felder lesen
function hell(ms) { const d = berlin(ms), h = d.getUTCHours(), m = d.getUTCMonth(), winter = m < 2 || m > 8; return h >= (winter ? 8 : 5) && h < (winter ? 18 : 22); }

// SMARD: je Reihe und Woche eine Datei ab Montag 0 Uhr, in MWh je Viertelstunde. Fehlt eine Woche, bleibt sie leer.
function montag(ms) {
  const b = berlin(ms), m = ms - ((((b.getUTCDay() + 6) % 7) * 24 + b.getUTCHours()) * 60 + b.getUTCMinutes()) * MIN - ms % MIN, h = berlin(m).getUTCHours();
  return m + (h === 23 ? STD : h === 1 ? -STD : 0);
}
async function smard(id, zeiten, faktor = 4) {
  const wochen = [...new Set(zeiten.map(montag))].slice(-2);
  const dateien = await Promise.all(wochen.map(m => hole(SMARD + id + "/DE/" + id + "_DE_quarterhour_" + m + ".json").catch(() => null)));
  return new Map([].concat(...dateien.map(x => (x && x.series) || [])).filter(p => p[1] != null).map(p => [p[0] / 1000, p[1] * faktor]));
}
// Wind und Solar fehlen manchmal tagelang. Dann erst die Messwerte von SMARD, und wo es auch dort keine gibt, die Prognose der Netzbetreiber.
async function fuelleLuecken(d, nurPrognose) {
  const T = d.unix_seconds || [], reihe = n => { const p = (d.production_types || []).find(p => p.name === n); return p && p.data; };
  const gas = reihe("Fossil gas") || [], zuletzt = a => { let i = a.length - 1; while (i >= 0 && a[i] == null) i--; return i < 0 ? 0 : T[i]; }, ende = zuletzt(gas);
  d.geschaetzt = new Set();
  await Promise.all([["Wind onshore", 4067, 123], ["Wind offshore", 1225, 3791], ["Solar", 4068, 125]].map(async ([name, echt, prognose]) => {
    let werte = reihe(name);
    if (!werte) { werte = T.map(() => null); d.production_types.push({ name, data: werte }); }
    const spaet = ende - zuletzt(werte) > 3 * 3600;   // bis 3 Stunden Verspätung sind normal
    for (const id of nurPrognose ? [prognose] : [echt, prognose]) {
      const offen = T.map((_, i) => i).filter(i => werte[i] == null && gas[i] != null && (spaet || T[i] < ende - 3 * 3600));
      if (!offen.length) return;
      const bekannt = await smard(id, offen.map(i => T[i] * 1000));
      offen.forEach(i => { if (bekannt.has(T[i])) { werte[i] = bekannt.get(T[i]); if (id === prognose && werte[i] > 0) d.geschaetzt.add(i); } });
    }
  }));
}
async function allesVonSmard() {
  const n = SPEICHER * 4, zeiten = Array.from({ length: n }, (_, i) => (Math.floor(jetzt / (15 * MIN)) - (n - 1 - i)) * 15 * MIN);
  const namen = [["Wind onshore", 4067], ["Wind offshore", 1225], ["Solar", 4068], ["Biomass", 4066], ["Hydro Run-of-River", 1226], ["Fossil brown coal / lignite", 1223], ["Fossil hard coal", 4069], ["Fossil gas", 4071], ["Others", 1227], ["Waste", 1228], ["Hydro pumped storage", 4070], ["Load", 410], ["Pumpen", 4387]];
  const reihen = await Promise.all(namen.map(async ([name, id]) => { const b = await smard(id, zeiten); return { name, data: zeiten.map(m => (b.has(m / 1000) ? b.get(m / 1000) : null)) }; }));
  return { unix_seconds: zeiten.map(m => m / 1000), production_types: reihen };
}

// Platz 0 ist die letzte vollständige Viertelstunde, dann geht es zurück. Werte in GW, CO2 in g je kWh.
function raster(d) {
  const nach = {}, T = d.unix_seconds || [];
  (d.production_types || []).forEach(p => { nach[p.name] = p.data || []; });
  const ganz = i => MUSS.every(n => nach[n] && nach[n][i] != null), rund = v => (v == null ? null : Math.round(v / 10) / 100), wert = (n, i) => (nach[n] || [])[i];
  let letzte = T.length - 1;
  while (letzte >= 0 && !ganz(letzte)) letzte--;
  if (letzte < 0) throw new Error("keine vollständigen Daten");
  const o = { zeit: [], reihen: [], last: [], netto: [], co2: [], ca: [] };
  for (let i = letzte; i >= 0 && T[i] >= T[letzte] - SPEICHER * 3600; i--) {
    if (!ganz(i)) continue;
    const reihe = G.map(g => { const v = g[1].map(n => wert(n, i)).filter(x => x != null); return v.length ? rund(Math.max(0, summe(v))) : null; }), alles = summe(reihe) * 1000;
    o.zeit.push(T[i] * 1000); o.reihen.push(reihe); o.last.push(rund(wert("Load", i)));
    o.netto.push(rund(wert("Cross border electricity trading", i)));   // über 0: Import
    o.co2.push(alles ? Math.round(Object.keys(CO2).reduce((s, n) => s + Math.max(0, wert(n, i) || 0) * CO2[n], 0) / alles) : null);
    o.ca.push(d.geschaetzt && d.geschaetzt.has(i) ? 1 : 0);   // 1: Wind oder Solar ist hier die Prognose
    // Reserve für den Handel: was dem Verbrauch zur Erzeugung fehlt, muss von draußen kommen
    if (o.netto[o.netto.length - 1] == null && wert("Load", i) != null) { (o.bilanz = o.bilanz || {})[o.zeit.length - 1] = rund(wert("Load", i) + (wert("Pumpen", i) || 0) - alles); }
  }
  return o;
}

// Import und Export: je Land von Energy-Charts. Fehlt das, der Saldo. Fehlt auch der, Verbrauch minus Erzeugung.
function handelDazu(d, cbet, alt) {
  d.rein = d.zeit.map(() => null); d.raus = d.zeit.map(() => null); d.laender = [];
  const T = (cbet && cbet.unix_seconds) || [], liste = ((cbet && cbet.countries) || []).filter(l => l && l.data && !/^sum/i.test(l.name));
  if (T.length && liste.length) {
    const platz = new Map(T.map((s, i) => [s, i])), finde = ms => { for (let s = ms / 1000, k = 0; k < 4; k++, s -= 900) if (platz.has(s)) return platz.get(s); return -1; };
    const orte = d.zeit.map(finde);
    d.laender = liste.map(l => ({ name: LAENDER[l.name] || l.name, werte: orte.map(i => (i < 0 || l.data[i] == null ? null : Math.round(l.data[i] * 100) / 100)) }));
    d.zeit.forEach((_, i) => {
      const w = d.laender.map(l => l.werte[i]).filter(v => v != null);
      if (w.length) { d.rein[i] = summe(w.filter(v => v > 0)); d.raus[i] = -summe(w.filter(v => v < 0)); }
    });
  }
  let direkt = d.rein.some(v => v != null);
  // Antwortet nur der Handel gerade nicht, gelten die Zahlen vom letzten Mal, solange sie jünger als 3 Stunden sind
  if (!direkt && alt && alt.laender && alt.laender.length) {
    const platz = new Map(alt.zeit.map((t, i) => [t, i])), orte = d.zeit.map(t => (platz.has(t) ? platz.get(t) : -1)), aus = (liste, i) => (i < 0 || alt.saldo[i] || liste[i] == null ? null : liste[i]);
    const erster = orte.findIndex(i => aus(alt.rein, i) != null);
    if (erster >= 0 && erster <= 12) { d.rein = orte.map(i => aus(alt.rein, i)); d.raus = orte.map(i => aus(alt.raus, i)); d.laender = alt.laender.map(l => ({ name: l.name, werte: orte.map(i => aus(l.werte, i)) })); direkt = true; }
  }
  d.saldo = {};
  d.zeit.forEach((_, i) => {
    if (d.rein[i] != null || (direkt && i < 12)) return;   // die neuesten Viertelstunden kommen noch, bis dahin gilt der letzte echte Wert
    const s = d.netto[i] != null ? d.netto[i] : d.bilanz ? d.bilanz[i] : null;
    if (s != null) { d.rein[i] = Math.max(0, s); d.raus[i] = Math.max(0, -s); d.saldo[i] = 1; }   // hier ist nur der Saldo bekannt
  });
  delete d.bilanz;
  d.quellen.handel = direkt ? "Energy-Charts" : d.netto.some(v => v != null) ? "nur Saldo" : "berechnet";
}

// Preis: SMARD, sonst aWATTar, sonst Energy-Charts. In ct je kWh, Stunde für Stunde.
function heuteMorgen() {
  const t = ms => berlin(ms).toISOString().slice(0, 10), los = Math.floor(jetzt / (15 * MIN)) * 15 * MIN - TAG;
  return Array.from({ length: 3 * 96 }, (_, i) => los + i * 15 * MIN).filter(ms => t(ms) === t(jetzt) || t(ms) === t(jetzt + TAG));
}
function stelle(preis) { return preis.findIndex(x => jetzt >= x.zeit && jetzt < x.zeit + STD); }
function preisReicht(preis) { return !!preis && stelle(preis) >= 0 && (berlin(jetzt).getUTCHours() < 13 || preis[preis.length - 1].zeit - jetzt > 12 * STD); }
async function holePreis(ec, tag, still) {
  const wege = [
    ["SMARD", async () => { const b = await smard(4169, heuteMorgen(), 0.1), T = heuteMorgen().map(ms => ms / 1000).filter(s => b.has(s)); return stuendlich(T, T.map(s => b.get(s))); }],
    ["aWATTar", async () => { const d = (await hole(AWATTAR)).data || []; return stuendlich(d.map(x => x.start_timestamp / 1000), d.map(x => x.marketprice / 10)); }],
    ["Energy-Charts", async () => { const d = await ec("price?bzn=DE-LU&start=" + tag(0) + "&end=" + tag(1)); return stuendlich(d.unix_seconds, d.price.map(v => (v == null ? null : v / 10))); }],
  ];
  let not = null;
  for (const [quelle, weg] of wege) {
    const preis = await still("Preis von " + quelle, weg());
    if (preis && stelle(preis) >= 0) { if (preisReicht(preis)) return { preis, quelle }; not = not || { preis, quelle }; if (quelle === "aWATTar") return not; }
  }
  return not;
}
function stuendlich(sek, werte) {
  const h = {};
  (sek || []).forEach((s, i) => { if (werte[i] != null) { const k = Math.floor(s / 3600); (h[k] = h[k] || []).push(werte[i]); } });
  return Object.keys(h).map(Number).sort((a, b) => a - b).slice(0, 49).map(k => ({ zeit: k * STD, v: Math.round(summe(h[k]) / h[k].length * 100) / 100 }));
}

/* ---------- RECHNEN UND SCHREIBEN ---------- */

function summe(a) { return a.reduce((s, v) => s + (v || 0), 0); }
function gruen(r) { const a = summe(r); return a > 0 ? Math.round(summe(r.slice(0, 4)) / a * 100) : null; }
// Prozente, gerundet und doch zusammen genau 100
function prozente(r) {
  const alle = summe(r), g = gruen(r);
  if (g == null) return r.map(() => null);
  const teil = (von, bis, ziel) => {
    const v = r.slice(von, bis).map(x => (x || 0) / alle * 100), o = v.map(Math.floor), folge = v.map((x, i) => [x - o[i], i]).sort((a, b) => b[0] - a[0]);
    for (let n = 0; summe(o) < ziel && n < folge.length; n++) o[folge[n][1]]++;
    return o;
  };
  return teil(0, 4, g).concat(teil(4, 8, 100 - g)).map((p, i) => (r[i] == null ? null : p));
}
// Verbrauch und Handel kommen oft etwas später als die Erzeugung: dann gilt der letzte Wert, höchstens 3 Stunden alt
function neuest(liste, k) { for (let i = k; i < liste.length && i <= k + 12; i++) if (liste[i] != null) return i; return -1; }
function wertBei(liste, k) { const i = neuest(liste, k); return i < 0 ? null : liste[i]; }
function de(v, n) { return v.toFixed(n).replace(".", ",").replace(/^-(0,?0*)$/, "$1").replace("-", "−"); }
function gw(v) { return v == null ? "–" : de(v, 1); }
function tagName(ms) { return ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(ms).getDay()]; }
function uhr(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
function gleicherTag(a, b) { return new Date(a).toDateString() === new Date(b).toDateString(); }
function stand(ms) { return (gleicherTag(ms, jetzt) ? "" : tagName(ms) + " ") + uhr(ms); }
function wann(ms) { return (gleicherTag(ms, jetzt) ? "" : tagName(ms) + " ") + new Date(ms).getHours() + " Uhr"; }
function ohneSolar(r, ms) { return r[1] == null && hell(ms); }
function handelNach(d, k) { const i = neuest(d.rein, k); return i < 0 ? [] : d.laender.map(l => [l.name, l.werte[i]]).filter(x => x[1] != null && Math.abs(x[1]) >= 0.05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); }

/* ---------- WIDGET ---------- */

async function baueWidget(f) {
  const d = await ladeDaten(), w = new ListWidget(), z = zustand({ zurueck: 0, wahl: -1 }, 5), a = aktion() || "", s = z.wert;
  w.backgroundColor = GRUND;
  const weit = Math.max(0, Math.floor((d.zeit[0] - d.zeit[d.zeit.length - 1]) / STD) - 24);
  // Jeder Tipp nennt das Ziel, nicht den Schritt. So stimmt es auch, wenn iOS das Skript für einen Tipp zweimal startet.
  if (a.startsWith("vor-")) s.zurueck = Math.max(0, Math.min(weit, Number(a.slice(4))));
  if (a === "jetzt" || a === "neu") { s.zurueck = 0; s.wahl = -1; }
  if (a.startsWith("quelle-")) s.wahl = Number(a.slice(7));
  if (a === "alle") s.wahl = -1;
  const nur = i => (s.wahl === i ? "alle" : "quelle-" + i);
  z.sichern();
  w.refreshAfterDate = new Date(jetzt + (s.zurueck || s.wahl >= 0 ? 6 : 20) * MIN);

  const ziel = d.zeit[0] - s.zurueck * STD, k = Math.max(0, d.zeit.findIndex(t => t <= ziel)), r = d.reihen[k], g = gruen(r), ca = d.ca[k] ? "~" : "", t0 = d.zeit[k];
  const last = wertBei(d.last, k), hi = neuest(d.rein, k), rein = hi < 0 ? null : d.rein[hi], raus = hi < 0 ? null : d.raus[hi];

  if (f === "accessoryInline") { w.addText(ca + g + " % Ökostrom"); return w; }
  if (f === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const x = w.addText(g + "%"); x.font = Font.boldSystemFont(18); x.centerAlignText();
    const u = w.addText("Öko"); u.font = Font.systemFont(10); u.centerAlignText();
    return w;
  }
  if (f === "accessoryRectangular") {
    w.addText("Ökostrom " + ca + g + " %").font = Font.boldSystemFont(15);
    w.addText("Wind " + gw(r[0]) + " GW").font = Font.systemFont(14);
    w.addText("Stand " + stand(t0)).font = Font.systemFont(12);
    return w;
  }

  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand;
  w.setPadding(rand, rand, rand, rand);
  const mitte = (stapel, was) => { const q = stapel.addStack(); q.addSpacer(); was(q); q.addSpacer(); };
  // Öl ist fast immer 0 und zählt hier zum Rest, dafür stehen am Ende Import und Export
  const felder = [0, 1, 2, 3, 4, 5].map(i => [G[i][0], r[i], G[i][2]]).concat([["Rest", r[6] == null && r[7] == null ? null : (r[6] || 0) + (r[7] || 0), G[7][2]], ["Import", rein, REIN], ["Export", raus, RAUS]]);
  const spitze = Math.max(1, ...felder.map(x => x[1] || 0));
  const saeule = (stapel, [name, v, farbe], breite, hoehe, block, wert) => {
    const q = stapel.addStack(); q.layoutVertically(); q.size = new Size(breite, hoehe); q.addSpacer();
    if (wert) { mitte(q, x => schreib(x, gw(v), Font.semiboldSystemFont(12), WEISS)); q.addSpacer(3); }
    mitte(q, x => { const b = x.addStack(); b.size = new Size(wert ? 25 : 30, Math.max(4, block * (v || 0) / spitze)); b.cornerRadius = Math.min(6, b.size.height / 2); b.backgroundColor = v == null ? LEER : new Color(farbe); });
    q.addSpacer(3); mitte(q, x => schreib(x, name, Font.systemFont(11), wert ? GRAU : WEISS, 0.7));
  };

  if (f === "small") {
    schreib(w, "Ökostrom " + stand(t0), Font.systemFont(12), GRAU);
    schreib(w, ca + g + " %", Font.boldSystemFont(34), WEISS);
    w.addSpacer();
    const q = w.addStack();
    felder.slice(0, 6).sort((x, y) => (y[1] || 0) - (x[1] || 0)).slice(0, 3).forEach(x => saeule(q, x, innen / 3, 56, 36, false));
    return w;
  }

  const gross = f !== "medium", hoch = f === "hoch", K = gross ? 34 : 30, weite = gross ? 24 : 3;
  const kopf = w.addStack(); kopf.centerAlignContent(); kopf.size = new Size(innen, K + 6);
  schreib(kopf, ca + g + " %", Font.boldSystemFont(gross ? 32 : 28), WEISS); kopf.addSpacer(10);
  const neben = kopf.addStack(); neben.layoutVertically();
  schreib(neben, ohneSolar(r, t0) ? "ohne Solar" : "Ökostrom", Font.semiboldSystemFont(14), WEISS);
  schreib(neben, (gross ? "" : "GW, ") + stand(t0), Font.systemFont(13), GRAU);
  kopf.addSpacer();
  knopf(kopf, "chevron.left", gross ? "1 Tag zurück" : "3 Stunden zurück", "vor-" + (s.zurueck + weite), K, s.zurueck >= weit); kopf.addSpacer(8);
  knopf(kopf, "chevron.right", gross ? "1 Tag vor" : "3 Stunden vor", "vor-" + (s.zurueck - weite), K, s.zurueck <= 0); kopf.addSpacer(8);
  if (s.zurueck || s.wahl >= 0) knopf(kopf, "forward.end", "Jetzt", "jetzt", K); else knopf(kopf, "arrow.clockwise", "Aktualisieren", "neu", K);

  if (!gross) {
    w.addSpacer();
    const q = w.addStack(), hoehe = H - 2 * rand - 46, breiten = [0.105, 0.11, 0.095, 0.13, 0.115, 0.1, 0.1, 0.1225, 0.1225];
    felder.forEach((x, i) => saeule(q, x, innen * breiten[i], hoehe, hoehe - 38, true));
    return w;
  }

  w.addSpacer(hoch ? 8 : 5);
  const wahl = s.wahl, luecke = d.zeit.some((t, i) => i >= k && t >= t0 - TAG && ohneSolar(d.reihen[i], t)), titel = w.addStack();
  [[wahl >= 0 ? G[wahl][0] : luecke ? "Ohne Solar" : "Erzeugung", (wahl >= 0 ? "" : ca) + gw(wahl >= 0 ? r[wahl] : summe(r))], ["Verbrauch", gw(last)], ["Import", gw(rein)], ["Export", gw(raus)]].forEach(([name, v], i) => {
    const q = titel.addStack(); q.layoutVertically(); q.size = new Size(innen * [0.28, 0.28, 0.22, 0.22][i], 32);
    const x = q.addStack(); x.centerAlignContent();
    if (i === 1 && wahl < 0) { const l = x.addStack(); l.size = new Size(12, 3); l.cornerRadius = 1.5; l.backgroundColor = WEISS; x.addSpacer(4); }   // Strich: Legende für die Linie im Graphen
    schreib(x, name, Font.systemFont(11), GRAU); x.addSpacer();
    const y = q.addStack(); schreib(y, v + " GW", Font.semiboldSystemFont(14), WEISS); y.addSpacer();
  });
  w.addSpacer(4);

  const hg = H - 2 * rand - (hoch ? 346 : 183), bild = w.addImage(graph(d, k, wahl, innen, hg)); bild.imageSize = new Size(innen, hg);
  w.addSpacer(6);
  const p = prozente(r), blass = i => (wahl >= 0 && wahl !== i ? 0.45 : 1);
  if (hoch) { ganzGross(w, d, k, r, p, innen, last, blass, nur); return w; }

  const zeile = w.addStack();
  G.forEach((x, i) => {
    const q = zeile.addStack(); q.layoutVertically(); q.size = new Size(innen / 8, 38); tippbar(q, x[0] + " zeigen", nur(i));
    mitte(q, y => { const b = y.addStack(); b.size = new Size(26, 5); b.cornerRadius = 2.5; b.backgroundColor = new Color(x[2], blass(i)); });
    q.addSpacer(2);
    mitte(q, y => schreib(y, x[0], Font.systemFont(11), new Color("#FFFFFF", 0.8 * blass(i)), 0.7));
    mitte(q, y => schreib(y, p[i] == null ? "–" : p[i] + " %", Font.semiboldSystemFont(12), new Color("#FFFFFF", blass(i))));
  });
  w.addSpacer();
  const unten = w.addStack(); unten.centerAlignContent();
  const n = stelle(d.preis), spalte = (x, y) => { const q = unten.addStack(); q.layoutVertically(); schreib(q, x, Font.systemFont(11), GRAU); schreib(q, y, Font.semiboldSystemFont(14), WEISS); };
  spalte("Börsenpreis", n < 0 ? "–" : de(d.preis[n].v, 1) + " ct/kWh");
  unten.addSpacer();
  if (n >= 0) {
    const b = unten.addImage(preisBild(d.preis, n, 110, 30)); b.imageSize = new Size(110, 30);
    unten.addSpacer(); spalte("Tief", wann(d.preis.slice(n).reduce((x, y) => (y.v < x.v ? y : x)).zeit));
  }
  return w;
}

// Unterer Teil in ganz groß: alle Quellen, drei Kennzahlen, dann Börsenpreis und Handel nach Land
function ganzGross(w, d, k, r, p, innen, last, blass, nur) {
  [[0, 1, 2, 3], [4, 5, 6, 7]].forEach((reihe, n) => {
    if (n) w.addSpacer(6);
    const z = w.addStack();
    reihe.forEach(i => {
      const s = z.addStack(); s.layoutVertically(); s.size = new Size(innen / 4, 36); tippbar(s, G[i][0] + " zeigen", nur(i));
      const a = s.addStack(); a.centerAlignContent();
      const f = a.addStack(); f.size = new Size(10, 12); f.cornerRadius = 3; f.backgroundColor = new Color(G[i][2], blass(i));
      a.addSpacer(5); schreib(a, G[i][0], Font.systemFont(13), new Color("#FFFFFF", blass(i))); a.addSpacer();
      s.addSpacer(2);
      const b = s.addStack(); b.centerAlignContent();
      schreib(b, gw(r[i]), Font.semiboldSystemFont(13), new Color("#FFFFFF", blass(i))); b.addSpacer(5); schreib(b, p[i] == null ? "in Rest" : p[i] + " %", Font.systemFont(12), new Color("#FFFFFF", 0.75 * blass(i))); b.addSpacer();
    });
  });
  w.addSpacer();
  const tag = d.zeit.map((t, i) => i).filter(i => i >= k && d.zeit[i] >= d.zeit[k] - TAG), oeko = summe(tag.map(i => summe(d.reihen[i].slice(0, 4)))) / Math.max(1, summe(tag.map(i => summe(d.reihen[i])))) * 100;
  const zahlen = w.addStack();
  [["Residuallast", last == null ? "–" : gw(last - (r[0] || 0) - (r[1] || 0)) + " GW"], ["CO₂ je kWh", d.co2[k] == null ? "–" : "ca. " + d.co2[k] + " g"], ["Ökostrom 24 Std.", Math.round(oeko) + " %"]].forEach(([a, b]) => {
    const s = zahlen.addStack(); s.layoutVertically(); s.size = new Size(innen / 3, 34);
    const x = s.addStack(); schreib(x, a, Font.systemFont(11), GRAU); x.addSpacer();
    const y = s.addStack(); schreib(y, b, Font.semiboldSystemFont(15), WEISS); y.addSpacer();
  });
  w.addSpacer();
  const halb = (innen - 18) / 2, z = w.addStack(), hoehe = 112;
  const feld = name => { const s = z.addStack(); s.layoutVertically(); s.size = new Size(halb, hoehe); const q = s.addStack(); schreib(q, name, Font.systemFont(12), GRAU); q.addSpacer(); return s; };
  const zeile = (s, t, f, c) => { const q = s.addStack(); schreib(q, t, f, c); q.addSpacer(); };
  const links = feld("Börsenpreis"), n = stelle(d.preis);
  zeile(links, n < 0 ? "–" : de(d.preis[n].v, 1) + " ct/kWh", Font.semiboldSystemFont(15), WEISS); links.addSpacer(6);
  if (n >= 0) {
    const b = links.addImage(preisBild(d.preis, n, halb, 50)); b.imageSize = new Size(halb, 50); links.addSpacer(3);
    zeile(links, "Tief " + wann(d.preis.slice(n).reduce((a, x) => (x.v < a.v ? x : a)).zeit), Font.systemFont(12), GRAU);
  }
  links.addSpacer(); z.addSpacer(18);
  const laender = handelNach(d, k).slice(0, 6);
  if (laender.length) {
    const rechts = feld("Handel in GW"); rechts.addSpacer(4);
    const b = rechts.addImage(laenderBild(laender, halb, 92)); b.imageSize = new Size(halb, 92); rechts.addSpacer();
  } else {
    const rechts = feld("CO₂ je kWh, 24 Stunden"), werte = tag.map(i => d.co2[i]).reverse();
    zeile(rechts, d.co2[k] == null ? "–" : "ca. " + d.co2[k] + " g", Font.semiboldSystemFont(15), WEISS); rechts.addSpacer(6);
    const b = rechts.addImage(linieBild(werte, halb, 50, "#FF9F66")); b.imageSize = new Size(halb, 50); rechts.addSpacer(3);
    zeile(rechts, Math.min(...werte) + " bis " + Math.max(...werte) + " g", Font.systemFont(12), GRAU); rechts.addSpacer();
  }
}

/* ---------- ZEICHNEN ---------- */

function flaeche(b, h) { const c = new DrawContext(); c.size = new Size(b, h); c.opaque = false; c.respectScreenScale = true; return c; }

// 24 Stunden bis zum gewählten Moment, nach Quellen gestapelt, der Verbrauch als weiße Linie. Ist eine Quelle gewählt: nur sie.
function graph(d, k, wahl, b, h) {
  const c = flaeche(b, h), ende = d.zeit[k], n = d.zeit.map((_, i) => i).filter(i => i >= k && d.zeit[i] >= ende - TAG).reverse(), lagen = wahl < 0 ? STAPEL : [wahl];
  const gb = b - 24, oben = 6, gh = h - oben - 18;
  const max = Math.max(0.05, ...n.map(i => Math.max(summe(lagen.map(q => d.reihen[i][q])), wahl < 0 ? d.last[i] || 0 : 0))) * 1.01;
  const schritt = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find(s => Math.ceil(max / s) <= Math.max(2, Math.floor(gh / 15))) || 50, linien = Math.ceil(max / schritt), kappe = linien * schritt;
  const X = i => (d.zeit[i] - ende + TAG) / TAG * gb, Y = v => oben + gh * (1 - v / kappe), unten = n.map(() => 0);
  for (const q of lagen) {
    const pfad = new Path(), alt = unten.slice();
    n.forEach((i, j) => { unten[j] += d.reihen[i][q] || 0; });
    if (!unten.some((v, j) => v > alt[j])) continue;
    pfad.move(new Point(X(n[0]), Y(unten[0])));
    n.forEach((i, j) => pfad.addLine(new Point(X(i), Y(unten[j]))));
    for (let j = n.length - 1; j >= 0; j--) pfad.addLine(new Point(X(n[j]), Y(alt[j])));
    pfad.closeSubpath();
    c.setFillColor(new Color(G[q][2])); c.addPath(pfad); c.fillPath();
  }
  c.setFont(Font.systemFont(11)); c.setTextColor(GRAU); c.setTextAlignedLeft();
  for (let l = 0; l <= linien; l++) {
    const y = Y(l * schritt);
    c.setFillColor(new Color("#0B2231", 0.35)); c.fillRect(new Rect(0, y - 0.5, gb, 1));
    c.setFillColor(new Color("#FFFFFF", 0.2)); c.fillRect(new Rect(0, y - 0.5, gb, 1));
    if (linien < 6 || gh / linien > 18 || l % 2 === 0) c.drawTextInRect(de(l * schritt, schritt < 1 ? 1 : 0), new Rect(gb + 4, y - 7, 22, 14));
  }
  c.setTextAlignedCenter();
  for (let t = Math.ceil((ende - TAG) / STD) * STD; t < ende; t += STD) {
    const u = new Date(t).getHours(); if (u % 6) continue;
    const x = (t - ende + TAG) / TAG * gb;
    c.setFillColor(new Color("#0B2231", 0.35)); c.fillRect(new Rect(x - 0.5, oben, 1, gh));
    if (x > 18 && x < gb - 18) c.drawTextInRect(u ? u + " Uhr" : tagName(t), new Rect(x - 24, oben + gh + 3, 48, 14));
  }
  if (wahl < 0) for (const [farbe, dicke] of [[GRUND, 5], [WEISS, 2.5]]) {
    const pfad = new Path(); let an = false;
    n.forEach(i => { if (d.last[i] == null) return; const p = new Point(X(i), Y(d.last[i])); if (an) pfad.addLine(p); else pfad.move(p); an = true; });
    if (an) { c.setStrokeColor(farbe); c.setLineWidth(dicke); c.addPath(pfad); c.strokePath(); }
  }
  return c.getImage();
}
function preisBild(preis, n, b, h) {
  const c = flaeche(b, h), max = Math.max(0.1, ...preis.map(x => x.v)), min = Math.min(0, ...preis.map(x => x.v)), s = b / preis.length, y = v => (max - v) / (max - min) * h;
  preis.forEach((x, i) => {
    c.setFillColor(new Color("#FFD445", i === n ? 1 : 0.4));
    c.fillRect(new Rect(i * s, Math.min(y(x.v), y(0)), s * 0.7, Math.max(1, Math.abs(y(x.v) - y(0)))));
  });
  return c.getImage();
}
// Import nach rechts, Export nach links, die größten zuerst
function laenderBild(laender, b, h) {
  const c = flaeche(b, h), zeile = h / 6, max = Math.max(1, ...laender.map(l => Math.abs(l[1]))), links = 74, zahl = 32, breite = (b - links - zahl) / 2, null0 = links + breite;
  laender.forEach(([name, v], i) => {
    const y = i * zeile, lang = Math.max(1.5, Math.abs(v) / max * breite);
    c.setFont(Font.systemFont(11)); c.setTextColor(GRAU); c.setTextAlignedLeft(); c.drawTextInRect(name, new Rect(0, y, links, 14));
    c.setFillColor(new Color(v > 0 ? REIN : RAUS)); c.fillRect(new Rect(v > 0 ? null0 : null0 - lang, y + 3, lang, 8));
    c.setFont(Font.semiboldSystemFont(11)); c.setTextColor(WEISS); c.setTextAlignedRight(); c.drawTextInRect((v > 0 ? "+" : "") + de(v, 1), new Rect(b - zahl, y, zahl, 14));
  });
  return c.getImage();
}
function linieBild(werte, b, h, farbe) {
  const c = flaeche(b, h), max = Math.max(1, ...werte.map(v => v || 0)) * 1.05, pfad = new Path();
  werte.forEach((v, i) => { const p = new Point(2 + i / Math.max(1, werte.length - 1) * (b - 8), h - 2 - (v || 0) / max * (h - 6)); if (i) pfad.addLine(p); else pfad.move(p); });
  c.setStrokeColor(new Color(farbe)); c.setLineWidth(2.5); c.addPath(pfad); c.strokePath();
  return c.getImage();
}

/* ---------- GROSSE ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  let d;
  try { d = await ladeDaten(); } catch (e) {
    const a = new Alert(); a.title = "Keine Daten"; a.message = String(e) + "\n\n" + technik().join("\n"); a.addAction("OK"); await a.presentAlert(); return;
  }
  const helfer = [summe, gruen, prozente, neuest, wertBei, handelNach, de, gw, tagName, uhr, sommer, berlin, hell, ohneSolar].map(String).join("\n");
  const v = new WebView();
  await v.loadHTML(SEITE().replace("__DATEN__", () => JSON.stringify(d)).replace("__QUELLEN__", () => JSON.stringify(G)).replace("__TECHNIK__", () => JSON.stringify(technik())).replace("__HELFER__", () => helfer));
  await v.present(true);
}

function SEITE() { return String.raw`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:#12344A;color:#fff;font:15px/1.35 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none;padding:20px 18px calc(28px + env(safe-area-inset-bottom))}
.kopf{display:flex;align-items:center;gap:12px}.kopf{white-space:nowrap}.kopf b{font-size:40px;line-height:1;font-variant-numeric:tabular-nums}.kopf span{color:#ffffffc0}.kopf strong{display:block;color:#fff}
.kopf button{margin-left:auto}button{font:600 14px -apple-system,Inter,sans-serif;color:#fff;background:#ffffff26;border:0;border-radius:18px;min-height:36px;padding:0 14px}
button[hidden]{display:none}
.zeile{display:flex;justify-content:space-between;margin:20px 0 6px;font-weight:600}.zeile span{color:#ffffffc0;font-weight:400}
canvas{display:block;width:100%;height:300px;touch-action:pan-y}
.hinweis{color:#ffffffa8;font-size:13px;margin:6px 0 16px}
.q{display:grid;grid-template-columns:1fr 1fr;gap:8px}.q button{display:flex;align-items:center;gap:8px;background:#ffffff14;border-radius:12px;min-height:46px;padding:0 12px;font-weight:400;text-align:left}
.q i{width:12px;height:16px;border-radius:4px;flex:none}.q em{font-style:normal;margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums}.q small{color:#ffffffc0;font-size:13px;width:38px;text-align:right;font-variant-numeric:tabular-nums}
.q .aus{opacity:.45}.q .an{background:#ffffff33}
.drei{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 8px;margin:20px 0}.drei span,.k span{display:block;color:#ffffffc0;font-size:13px}.drei b,.k b{font-size:17px}
.land{display:grid;grid-template-columns:96px 1fr 52px;gap:10px;align-items:center;min-height:28px}.land span{color:#fff;font-size:14px}.land i{position:relative;height:10px;background:#ffffff14;border-radius:3px}.land u{position:absolute;top:0;height:10px;border-radius:3px}.land b{font-size:14px;text-align:right;font-variant-numeric:tabular-nums}details{margin-top:14px}summary{min-height:36px;padding:8px 0}#te p{margin:4px 0;-webkit-user-select:text;user-select:text}.k{margin-top:18px}.k canvas{height:70px;margin-top:6px}footer{margin-top:26px;color:#ffffff99;font-size:12px}
</style>
<div class="kopf"><b id="g"></b><span><strong id="gt">Ökostrom</strong><span id="st"></span></span><button id="neu" hidden>Jetzt</button></div>
<div class="zeile"><div id="titel"></div><span id="leg"></span></div>
<canvas id="c"></canvas>
<p class="hinweis">Zieh den Graphen nach rechts, um bis zu 4 Tage zurückzugehen. Tipp auf eine Quelle, um nur sie zu sehen. Alle Werte in GW.</p>
<p class="hinweis" id="ge" hidden>~ heißt: Für diese Zeit gibt es bei Wind oder Solar noch keine Messwerte. Dort steht die Prognose der Netzbetreiber.</p><div class="q" id="q"></div>
<div class="drei"><div><span>Verbrauch</span><b id="v"></b></div><div><span>Import</span><b id="im"></b></div><div><span>Export</span><b id="ex"></b></div><div><span>Residuallast</span><b id="r"></b></div><div><span>CO₂ je kWh</span><b id="co"></b></div></div>
<div class="k"><span>Börsenpreis heute und morgen</span><b id="pt"></b><canvas id="p"></canvas></div>
<div class="k"><span id="lt">Handel nach Land</span><div id="l"></div></div>
<footer>Quellen gerade: <span id="qu"></span>. Daten: Energy-Charts (Fraunhofer ISE), Bundesnetzagentur | SMARD.de, CC BY 4.0, aWATTar. Residuallast ist der Verbrauch ohne Wind und Solar. CO₂ ist geschätzt aus Kohle und Gas mit den Werten des Umweltbundesamts.<details><summary>Technik</summary><div id="te"></div></details></footer>
<script>
const TECHNIK=__TECHNIK__,D=__DATEN__,G=__QUELLEN__,STAPEL=[2,3,0,1,4,5,6,7],MIN=6e4,STD=36e5,TAG=24*STD,$=i=>document.getElementById(i);
__HELFER__
const jetzt=Date.now(),weit=Math.max(0,D.zeit[0]-D.zeit[D.zeit.length-1]-TAG);let zurueck=0,wahl=-1;
const flaeche=(c)=>{const f=devicePixelRatio||1,b=c.clientWidth,h=c.clientHeight;c.width=b*f;c.height=h*f;const x=c.getContext('2d');x.scale(f,f);x.font='12px -apple-system,Inter,sans-serif';return[x,b,h]};
function male(){
 const ende=D.zeit[0]-zurueck;let k=D.zeit.findIndex(t=>t<=ende);if(k<0)k=D.zeit.length-1;const r=D.reihen[k],g=gruen(r),p=prozente(r),t0=D.zeit[k];
 const ca=D.ca&&D.ca[k]?'~':'';$('g').textContent=(g==null?'–':ca+g)+' %';$('ge').hidden=!ca;$('gt').textContent=ohneSolar(r,t0)?'ohne Solar':'Ökostrom';$('st').textContent=tagName(t0)+' '+new Date(t0).getDate()+'.'+(new Date(t0).getMonth()+1)+'., '+uhr(t0);$('neu').hidden=zurueck===0;
 const n=[];for(let i=D.zeit.length-1;i>=0;i--)if(D.zeit[i]>=t0-TAG&&D.zeit[i]<=t0)n.push(i);
 const fehlt=n.some(i=>ohneSolar(D.reihen[i],D.zeit[i]));
 $('titel').textContent=wahl<0?'Erzeugung '+ca+gw(summe(r))+' GW'+(fehlt?' ohne Solar':''):G[wahl][0]+' '+gw(r[wahl])+' GW';$('leg').textContent=wahl<0?'━ Verbrauch':'24 Stunden';
 const[x,b,h]=flaeche($('c')),gb=b-28,ob=8,gh=h-ob-22,lagen=wahl<0?STAPEL:[wahl];
 const max=Math.max(.05,...n.map(i=>Math.max(summe(lagen.map(q=>D.reihen[i][q])),wahl<0?D.last[i]||0:0)))*1.01,s=[.1,.2,.5,1,2,5,10,20,50].find(s=>Math.ceil(max/s)<=10)||50,L=Math.ceil(max/s),kap=L*s;
 const X=t=>(t-t0+TAG)/TAG*gb,Y=v=>ob+gh*(1-v/kap),un=n.map(()=>0);
 for(const q of lagen){const alt=un.slice();n.forEach((i,j)=>un[j]+=D.reihen[i][q]||0);x.beginPath();n.forEach((i,j)=>x.lineTo(X(D.zeit[i]),Y(un[j])));for(let j=n.length-1;j>=0;j--)x.lineTo(X(D.zeit[n[j]]),Y(alt[j]));x.closePath();x.fillStyle=G[q][2];x.fill()}
 x.textBaseline='middle';for(let i=0;i<=L;i++){const y=Y(i*s);x.fillStyle='rgba(255,255,255,.22)';x.fillRect(0,y-.5,gb,1);x.fillStyle='rgba(11,34,49,.3)';x.fillRect(0,y-.5,gb,1);x.fillStyle='rgba(255,255,255,.75)';x.fillText(de(i*s,s<1?1:0),gb+5,y)}
 x.textAlign='center';for(let t=Math.ceil((t0-TAG)/STD)*STD;t<t0;t+=STD){const u=new Date(t).getHours();if(u%6)continue;const a=X(t);x.fillStyle='rgba(11,34,49,.35)';x.fillRect(a-.5,ob,1,gh);x.fillStyle='rgba(255,255,255,.75)';if(a>20&&a<gb-20)x.fillText(u?u+' Uhr':tagName(t),a,h-9)}
 if(wahl<0)for(const[f,w]of[['#12344A',5],['#fff',2.5]]){x.beginPath();n.forEach(i=>{if(D.last[i]!=null)x.lineTo(X(D.zeit[i]),Y(D.last[i]))});x.strokeStyle=f;x.lineWidth=w;x.lineJoin='round';x.stroke()}
 G.forEach((q,i)=>{const e=$('q').children[i];e.className=wahl<0?'':wahl===i?'an':'aus';e.children[1].textContent=gw(r[i]);e.children[2].textContent=p[i]==null?'–':p[i]+' %'});
 const l=wertBei(D.last,k),hi=neuest(D.rein,k),netto=hi>=0&&D.saldo[hi]?' netto':'';$('v').textContent=gw(l)+' GW';$('im').textContent=(hi<0?'–':gw(D.rein[hi]))+' GW'+netto;$('ex').textContent=(hi<0?'–':gw(D.raus[hi]))+' GW'+netto;$('r').textContent=(l==null?'–':gw(l-(r[0]||0)-(r[1]||0)))+' GW';$('co').textContent=D.co2[k]==null?'–':'ca. '+D.co2[k]+' g';
 const la=handelNach(D,k),mx=Math.max(1,...la.map(x=>Math.abs(x[1])));$('lt').textContent=la.length?'Handel nach Land: nach rechts Import, nach links Export':'Handel nach Land: gerade nicht verfügbar';
 $('l').replaceChildren(...la.map(([n,v])=>{const e=document.createElement('div');e.className='land';const w=Math.abs(v)/mx*50;e.innerHTML='<span></span><i><u style="'+(v>0?'left:50%;background:#C9B3FF':'right:50%;background:#FFB38A')+';width:'+w+'%"></u></i><b></b>';e.children[0].textContent=n;e.children[2].textContent=(v>0?'+':'')+de(v,1);return e}))}
G.forEach((q,i)=>{const e=document.createElement('button');e.innerHTML='<i style="background:'+q[2]+'"></i>'+q[0]+'<em></em><small></small>';e.insertBefore(document.createTextNode(''),e.firstChild);e.onclick=()=>{wahl=wahl===i?-1:i;male()};$('q').append(e)});
$('neu').onclick=()=>{zurueck=0;male()};
const c=$('c');let start=null;c.onpointerdown=e=>{start=[e.clientX,zurueck];c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!start)return;const roh=start[1]+(e.clientX-start[0])/(c.clientWidth-28)*TAG;zurueck=Math.min(weit,Math.max(0,Math.round(roh/9e5)*9e5));requestAnimationFrame(male)};c.onpointerup=c.onpointercancel=()=>start=null;
const wann=t=>(new Date(t).toDateString()===new Date(jetzt).toDateString()?'':tagName(t)+' ')+new Date(t).getHours()+' Uhr';
function klein(id,tid,a,farbe,text,best,wort){const n=a.findIndex(x=>jetzt>=x.zeit&&jetzt<x.zeit+STD);if(n<0){$(tid).textContent='noch keine Daten';$(id).style.display='none';return}
 const z=a.slice(n).reduce((u,v)=>best(v.v,u.v)?v:u);$(tid).textContent=text(a[n].v)+', '+wort+' '+wann(z.zeit);const[x,b,h]=flaeche($(id)),max=Math.max(.1,...a.map(v=>v.v)),min=Math.min(0,...a.map(v=>v.v)),s=b/a.length,Y=v=>(max-v)/(max-min)*(h-2)+1;
 a.forEach((v,i)=>{x.globalAlpha=i===n?1:.45;x.fillStyle=farbe;x.fillRect(i*s,Math.min(Y(v.v),Y(0)),s*.72,Math.max(1,Math.abs(Y(v.v)-Y(0))))})}
function alles(){male();klein('p','pt',D.preis,'#FFD445',v=>de(v,1)+' ct/kWh',(a,b)=>a<b,'am günstigsten');}
alles();$('qu').textContent='Strom '+D.quellen.strom+', Preis '+D.quellen.preis+', Handel '+D.quellen.handel;TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',alles);
</script></html>`; }

await starte(baueWidget, zeigeApp);
