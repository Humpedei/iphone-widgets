// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: bolt;

// STROMMIX: woraus der Strom in Deutschland gerade kommt.
// Für die App Scriptable (iPhone, ab Version 1.8). Klein, mittel, groß, ganz groß und Sperrbildschirm.
// Im Widget: Tipp links oder rechts in den Graphen geht 3 Stunden zurück oder vor, die Pfeile oben 1 Tag, Tipp auf eine Quelle zeigt nur sie. In der App: Graph mit dem Finger ziehen.
// Einstellen muss man nichts. Wichtig beim Widget: "When Interacting" auf "Run Script".
//
// Daten: Energy-Charts (Fraunhofer ISE), Bundesnetzagentur | SMARD.de (beide CC BY 4.0), aWATTar.
// CO2 je kWh: Braunkohle 1119, Steinkohle 860, Erdgas 394 g (Umweltbundesamt, Climate Change 16/2026), alles andere 0.

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-29 22:32";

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

// Malt die Stromlandschaft. Kennt nur vier Malbefehle, darum läuft sie im Widget (DrawContext) genauso wie in der App (Canvas, dort bewegt).
// p.eck(Punkte, Farbe, Deckkraft), p.kreis(x, y, rx, ry, Farbe, Deckkraft), p.kasten(x, y, b, h, Farbe, Deckkraft), p.strich(Punkte, Farbe, Deckkraft, Dicke)
// o: sonne (Grad über dem Horizont), sonneX 0..1, wolken 0..1, wind 0..1, boden (y in Punkten), hoch (Platz für die Bauwerke), z (Sekunden), grund (Farbe unter der Landschaft)
//    dinge: [{ art, x (Mitte), b (Spaltenbreite), g 0..1 (wie viel es gerade liefert) }]
function landschaft(p, W, H, o) {
  const kl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), z = o.z || 0, by = o.boden;
  const zahl = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const misch = (a, b, t) => { const x = zahl(a), y = zahl(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * kl(t)).toString(16).padStart(2, "0")).join(""); };
  const wuerfel = s => () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };

  /* Himmel */
  const T = [[-20, "#050A18", "#0C1838", "#1D3058"], [-10, "#0A1431", "#28305F", "#6E4A62"], [-4, "#17284F", "#5A4A7C", "#E58A62"], [2, "#24507F", "#8488AC", "#FFBE84"], [10, "#2767A4", "#6BA3CD", "#F8DDB4"], [25, "#1F5F9F", "#4A90C8", "#B7DCEE"]];
  let n0 = 0; while (n0 < T.length - 2 && o.sonne > T[n0 + 1][0]) n0++;
  const t0 = kl((o.sonne - T[n0][0]) / (T[n0 + 1][0] - T[n0][0])), nacht = kl((-o.sonne - 1) / 8), trueb = kl(o.wolken - 0.35) * (1 - nacht);
  const [oben, mitte, rand] = [1, 2, 3].map(n => misch(misch(T[n0][n], T[n0 + 1][n], t0), misch("#5F7488", "#C9D3DA", (n - 1) / 2), trueb * (o.sonne > 4 ? 0.85 : 0.4)));
  for (let y = 0; y < by + 2; y += 2) { const u = y / by; p.kasten(0, y, W, 2.3, u < 0.6 ? misch(oben, mitte, u / 0.6) : misch(mitte, rand, (u - 0.6) / 0.4), 1); }
  if (nacht > 0) {
    const r = wuerfel(23); for (let i = 0; i < 70; i++) { const g = 0.4 + r() * 0.6; p.kreis(r() * W, r() * by * 0.8, g, g, "#FFFFFF", nacht * (0.2 + 0.6 * r()) * (1 - o.wolken * 0.5) * (0.8 + 0.2 * Math.sin(z * 2 + i))); }
    const mx = W * (o.mond || 0.56), my = o.mond ? by * 0.3 : Math.max(by * 0.36, (o.kopf || 60) + 9); for (let i = 5; i > 0; i--) p.kreis(mx, my, 6 + i * 4, 6 + i * 4, "#DCE6FF", 0.035 * nacht); p.kreis(mx, my, 6.5, 6.5, "#F1F3FA", nacht); p.kreis(mx - 2, my - 1, 1.6, 1.4, "#C9D0E0", nacht * 0.7); p.kreis(mx + 2, my + 2, 1.1, 1, "#C9D0E0", nacht * 0.7);
  }
  if (o.sonne > -3) {
    const x = W * (0.08 + 0.84 * o.sonneX), y = by - 8 - Math.max(0, o.sonne) / 62 * by * 0.75, a = 1 - trueb * 0.75;
    for (let i = 14; i > 0; i--) p.kreis(x, y, 8 + i * 5, 8 + i * 5, "#FFE9BE", 0.035 * a); p.kreis(x, y, 9, 9, "#FFF6DE", a);
  }
  { const r = wuerfel(12), farbe = misch(misch("#FFFFFF", rand, o.sonne < 8 ? 0.6 : 0.1), "#1A2542", nacht * 0.75), n = 2 + Math.round(o.wolken * 7);
    for (let w = 0; w < n; w++) { const g = W * (0.07 + 0.07 * r()), x = ((r() * W * 1.4 + z * (1 + 7 * o.wind)) % (W * 1.4)) - W * 0.2, y = by * (0.12 + 0.42 * r()); for (let k = 0; k < 10; k++) p.kreis(x + (r() - 0.5) * g * 2.4, y + (r() - 0.65) * g * 0.24, g * (0.3 + 0.45 * r()), g * (0.08 + 0.08 * r()), farbe, 0.17); } }

  /* Hügel und Wiese */
  const dunkel = c => misch(c, "#0B1728", nacht * 0.62), dunst = misch(rand, mitte, 0.3);
  const huegel = (hub, f, s) => x => by - hub * (0.55 + 0.3 * Math.sin(x * f + s) + 0.15 * Math.sin(x * f * 2.3 + s * 2));
  const kamm = (y, farbe) => { const q = [[-2, by + 9]]; for (let x = -2; x <= W + 4; x += 4) q.push([x, y(x)]); q.push([W + 4, by + 9]); p.eck(q, farbe, 1); };
  const ferne = huegel(by * 0.27, 0.017, 1.1), naehe = huegel(by * 0.15, 0.024, 4);
  kamm(ferne, misch(dunkel("#55788A"), dunst, 0.45));

  /* Windrad: der Flügel dreht sich, wenn Wind da ist */
  const rad = (x, y, h, dreh, a, farbe) => {
    const d = Math.max(0.55, h * 0.022), l = h * 0.56, ny = y - h;
    p.eck([[x - d * 1.3, y], [x - d * 0.6, ny], [x + d * 0.6, ny], [x + d * 1.3, y]], farbe, a);
    for (let i = 0; i < 3; i++) { const w = dreh + i * 2.0944, c = Math.cos(w), s = Math.sin(w), b = d * 1.25; p.eck([[x - s * b * 0.5, ny + c * b * 0.5], [x + c * l * 0.25 - s * b, ny + s * l * 0.25 + c * b], [x + c * l, ny + s * l], [x + s * b * 0.5, ny - c * b * 0.5]], farbe, a); }
    p.kreis(x, ny, d * 1.2, d * 1.2, farbe, a);
  };
  const wd = o.dinge.find(d => d.art === "wind"), tempo = z * (0.5 + 2.4 * o.wind), weiss = misch(dunkel("#F4F7FA"), "#8FA3BD", nacht * 0.35);
  if (wd) { const r = wuerfel(77), n = Math.round(o.wind * 9 + (wd.g > 0.05 ? 1 : 0)); for (let i = 0; i < n; i++) { const x = W * (0.045 + 0.105 * ((i * 4 + 2) % 9)) + r() * 10; rad(x, ferne(x) + 2, by * (0.15 + 0.05 * r()), tempo * 1.2 + r() * 6, 0.75, misch(weiss, dunst, 0.25)); if (nacht) p.kreis(x, ferne(x) + 1 - by * 0.17, 0.9, 0.9, "#FF6257", nacht * 0.8); } }
  kamm(naehe, misch(dunkel("#3F6E5A"), dunst, 0.2));
  { const r = wuerfel(5); for (let i = 0; i < 34; i++) { const x = r() * W, y = naehe(x) + 2, g = 2 + r() * 2.6; p.kreis(x, y, g, g * 0.9, misch(dunkel("#2E5747"), dunst, 0.12), 1); } }
  // Die Wiese geht nach unten in die Farbe der Fläche über, auf der die Werte stehen
  const wiese = dunkel("#33614C");
  p.kasten(0, by - 3, W, 5, misch(wiese, rand, 0.16), 1);
  for (let y = by; y < H; y += 2) { const u = kl((y - by) / 26); p.kasten(0, y, W, 2.3, misch(misch(wiese, o.grund, 0.35), o.grund, u), 1); if (u >= 1) { p.kasten(0, y, W, H - y, o.grund, 1); break; } }

  /* Bauwerke */
  const dampf = (x, y, r, l, a) => { const w = 0.25 + o.wind * 0.75, farbe = misch("#F6F8FB", misch(rand, "#5A6A84", nacht), 0.3); for (let i = 0; i < 16; i++) { const v = (i / 16 + z * 0.06) % 1; p.kreis(x + Math.pow(v, 1.3) * l * 0.85 * w + Math.sin(i * 2.4) * r * 0.25, y - v * l * (1 - 0.35 * w), r * (0.75 + 1.5 * v), r * (0.6 + 1.1 * v), farbe, a * 0.34 * (1 - v)); } };
  const licht = (x, y, b, h) => { if (nacht > 0) { p.kreis(x + b / 2, y + h / 2, b * 1.6, h * 1.6, "#FFC766", 0.12 * nacht); p.kasten(x, y, b, h, "#FFD98A", nacht); } };
  const koerper = (x, y, b, h, c) => { p.kasten(x, y - h, b, h, dunkel(c), 1); p.kasten(x, y - h, b * 0.32, h, "#FFFFFF", 0.1 * (1 - nacht * 0.6)); p.kasten(x + b * 0.72, y - h, b * 0.28, h, "#06101E", 0.2); };
  const schlot = (x, y, b, h, c, ringe) => { koerper(x - b / 2, y, b, h, c); if (ringe) for (const v of [0.72, 0.88]) p.kasten(x - b / 2, y - h * v - h * 0.04, b, h * 0.07, dunkel("#C6463F"), 1); if (nacht) p.kreis(x, y - h, 0.9, 0.9, "#FF6257", 0.9 * nacht); };
  const mast = (x, h, a, farbe) => {
    const d = Math.max(0.6, h * 0.016), s = h * 0.13, t = v => by - h * v;
    for (const q of [-1, 1]) p.strich([[x + q * s, by + 1], [x + q * s * 0.3, t(0.62)], [x, t(1)]], farbe, a, d);
    for (let i = 0; i < 4; i++) { const u = i * 0.155, v = u + 0.155, b0 = s * (1 - u * 1.13), b1 = s * (1 - v * 1.13); p.strich([[x - b0, t(u)], [x + b1, t(v)]], farbe, a * 0.8, d * 0.7); p.strich([[x + b0, t(u)], [x - b1, t(v)]], farbe, a * 0.8, d * 0.7); }
    for (const [v, b] of [[0.66, 0.27], [0.82, 0.2]]) p.strich([[x - h * b, t(v)], [x, t(v + 0.045)], [x + h * b, t(v)], [x - h * b, t(v)]], farbe, a, d);
  };
  // Leitung zwischen zwei Masten, sie hängt durch
  const seil = (x0, y0, x1, y1, a) => { const q = []; for (let i = 0; i <= 10; i++) { const u = i / 10; q.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * Math.abs(x1 - x0) * 0.09]); } p.strich(q, misch(dunkel("#22303D"), "#A9BACB", nacht * 0.4), a, 0.6); };
  const grau = dunkel("#8D9AA8");
  const masten = o.dinge.filter(d => d.art === "import" || d.art === "export");
  if (masten.length === 2) {
    const [a, b] = masten, h = a.b * 1.55, y = v => by - h * v; h && [0.66, 0.82].forEach((v, i) => { const w = h * [0.27, 0.2][i]; for (const q of [-1, 1]) { seil(a.x + q * w, y(v), b.x + q * w, y(v), 0.75); seil(b.x + q * w, y(v), W + 14, y(v) - 5, 0.75); } });
  }

  const BAU = {
    wind(d, s) { rad(d.x, by, Math.min(o.hoch * 0.74, d.b * 2.5) * s, tempo + 0.5, 1, weiss); },
    solar(d, s, an) { // drei schräge Modulreihen
      const reihen = Math.max(1, Math.round(3 * s)), b = d.b * 0.94;
      for (let i = reihen - 1; i >= 0; i--) {
        const f = 1 - i * 0.13, w = b * f, h = d.b * 0.25 * f, y = by - 1 - i * d.b * 0.25, x = d.x - w / 2 + i * 1.2, sch = w * 0.13, c = misch(dunkel("#23508F"), "#9CC7F2", an ? 0.12 + 0.3 * kl(o.sonne / 30) : 0);
        for (const u of [0.2, 0.75]) p.kasten(x + w * u, y - h * 0.4, 0.9, h * 0.4 + 1, grau, 1);
        const P = (u, v) => [x + sch * v + (w - sch) * u, y - h * 0.22 - h * v]; p.eck([P(0, 0), P(0, 1), P(1, 1), P(1, 0)], c, 1);
        if (an && nacht < 0.5) p.eck([P(0.1, 0), P(0.3, 1), P(0.48, 1), P(0.28, 0)], "#FFFFFF", 0.28 * (1 - trueb));
        for (const u of [0.25, 0.5, 0.75]) p.strich([P(u, 0), P(u, 1)], "#DCEBFA", 0.45, 0.5); p.strich([P(0, 0.5), P(1, 0.5)], "#DCEBFA", 0.45, 0.5); p.strich([P(0, 0), P(0, 1), P(1, 1), P(1, 0), P(0, 0)], "#DCEBFA", 0.6, 0.6);
      }
    },
    bio(d, s, an) { // Gärbehälter mit grüner Haube, daneben ein Silo
      const u = d.b * s, x = d.x - u * 0.08, haube = (cx, r, c) => { const q = [], y = by - u * 0.24; for (let i = 0; i <= 14; i++) { const w = Math.PI * i / 14; q.push([cx - Math.cos(w) * r, y - Math.sin(w) * r * 0.72]); } p.eck(q, dunkel(c), 1); p.kreis(cx - r * 0.35, y - r * 0.36, r * 0.24, r * 0.15, "#FFFFFF", 0.2 * (1 - nacht * 0.7)); koerper(cx - r, by, r * 2, u * 0.25, "#C9D2C4"); };
      koerper(x + u * 0.36, by, u * 0.17, u * 0.82, "#AEBBB2"); p.kreis(x + u * 0.445, by - u * 0.82, u * 0.085, u * 0.06, dunkel("#C6D0C9"), 1);
      haube(x + u * 0.12, u * 0.25, "#4F8F47"); haube(x - u * 0.2, u * 0.29, "#66AB57"); licht(x - u * 0.24, by - u * 0.15, u * 0.07, u * 0.07);
      if (an) dampf(x + u * 0.445, by - u * 0.88, u * 0.05, u * 0.45, 0.6);
    },
    wasser(d, s, an) { // Staumauer mit Überlauf
      const b = d.b * 0.92, h = d.b * 0.98 * s, x = d.x - b / 2, P = (u, v) => [x + b * (u + (0.5 - u) * 0.14 * (1 - v)), by - h * v];
      for (const [q, v, c] of [[-1, 0.92, "#4C6F5D"], [1, 0.98, "#456755"]]) { const k = []; for (let i = 0; i <= 12; i++) { const w = Math.PI * i / 12; k.push([d.x + q * b * 0.42 - Math.cos(w) * b * 0.22, by - Math.pow(Math.sin(w), 0.7) * h * v]); } p.eck(k, dunkel(c), 1); }
      p.eck([P(0.02, 0.8), P(0.06, 0.93), P(0.94, 0.93), P(0.98, 0.8)], dunkel("#4FB6CF"), 1);
      p.eck([P(0.14, 0), P(0.02, 0.84), P(0.98, 0.84), P(0.86, 0)], dunkel("#B4BEC6"), 1); p.eck([P(0.14, 0), P(0.02, 0.84), P(0.2, 0.84), P(0.27, 0)], "#FFFFFF", 0.12); p.kasten(x + b * 0.02, by - h * 0.88, b * 0.96, h * 0.07, dunkel("#D6DDE2"), 1);
      const n = an ? 3 : 0; for (let i = 0; i < n; i++) { const u = 0.3 + i * 0.2; p.eck([P(u - 0.045, 0.76), P(u + 0.045, 0.76), P(u + 0.065, 0), P(u - 0.065, 0)], misch("#E9F8FF", "#6E9DBB", nacht * 0.55), 0.92); for (let k = 0; k < 4; k++) { const v = 1 - (k / 4 + z * 0.9 + i * 0.3) % 1; p.kasten(x + b * (u - 0.03), by - h * 0.72 * v, b * 0.06, h * 0.05, "#7CC3E6", 0.5); } }
      if (an) for (let i = 0; i < 9; i++) p.kreis(d.x + b * (i - 4) * 0.075, by - 0.5, b * 0.07, 1.8 + 0.6 * Math.sin(z * 5 + i), "#F2FBFF", 0.5 * (1 - nacht * 0.4));
    },
    kohle(d, s, an) { // zwei Kühltürme und ein Schornstein
      const u = d.b * s, turm = (cx, w, h) => { const n = 9, f = v => 0.5 - 0.19 * Math.sin(Math.min(1, v / 0.78) * Math.PI / 2) + (v > 0.78 ? (v - 0.78) * 0.22 : 0); for (let i = 0; i < n; i++) { const a = i / n * 2 - 1, b = (i + 1.05) / n * 2 - 1, q = []; for (let k = 0; k <= 8; k++) q.push([cx + a * w * f(k / 8), by - h * k / 8]); for (let k = 8; k >= 0; k--) q.push([cx + b * w * f(k / 8), by - h * k / 8]); p.eck(q, misch(dunkel("#D3CDC4"), "#0A1424", Math.abs(a + 0.35) * 0.42), 1); } p.kreis(cx, by - h, w * 0.33, w * 0.045, dunkel("#6E6A66"), 1); };
      schlot(d.x + u * 0.42, by, u * 0.085, u * 1.4, "#B9AFA5", true); turm(d.x + u * 0.16, u * 0.5, u * 0.86); turm(d.x - u * 0.2, u * 0.6, u * 1.02); koerper(d.x + u * 0.16, by, u * 0.36, u * 0.25, "#7F756C"); for (const v of [0.2, 0.3, 0.4]) licht(d.x + u * v, by - u * 0.16, u * 0.04, u * 0.05);
      if (an) { dampf(d.x - u * 0.2, by - u * 1.03, u * 0.17, u * 1.05, 1); dampf(d.x + u * 0.16, by - u * 0.87, u * 0.13, u * 0.8, 0.8); }
    },
    gas(d, s, an) { // Halle, zwei schlanke Schornsteine, Kugelspeicher
      const u = d.b * s; schlot(d.x - u * 0.06, by, u * 0.09, u * 1.15, "#C3CCD4"); schlot(d.x + u * 0.12, by, u * 0.09, u * 1.15, "#C3CCD4"); koerper(d.x - u * 0.2, by, u * 0.64, u * 0.42, "#B07A56"); p.kasten(d.x - u * 0.2, by - u * 0.45, u * 0.64, u * 0.05, dunkel("#DD9A6B"), 1);
      for (const v of [-0.12, 0.02, 0.16, 0.3]) { p.kasten(d.x + u * v, by - u * 0.28, u * 0.07, u * 0.09, dunkel("#5C4638"), 1); licht(d.x + u * v, by - u * 0.28, u * 0.07, u * 0.09); }
      p.kasten(d.x - u * 0.45, by - u * 0.12, u * 0.03, u * 0.12, grau, 1); p.kasten(d.x - u * 0.25, by - u * 0.12, u * 0.03, u * 0.12, grau, 1); p.kreis(d.x - u * 0.335, by - u * 0.23, u * 0.165, u * 0.165, dunkel("#DDE3E8"), 1); p.kreis(d.x - u * 0.38, by - u * 0.28, u * 0.06, u * 0.05, "#FFFFFF", 0.35 * (1 - nacht * 0.6));
      if (an) { dampf(d.x - u * 0.06, by - u * 1.17, u * 0.055, u * 0.6, 0.75); dampf(d.x + u * 0.12, by - u * 1.17, u * 0.055, u * 0.6, 0.75); }
    },
    rest(d, s, an) { // Müllkraftwerk
      const u = d.b * s; schlot(d.x + u * 0.27, by, u * 0.12, u * 1.1, "#D9DEE2", true); koerper(d.x - u * 0.42, by, u * 0.4, u * 0.56, "#7F909C"); koerper(d.x - u * 0.04, by, u * 0.42, u * 0.36, "#93A4AF"); p.eck([[d.x - u * 0.42, by - u * 0.56], [d.x - u * 0.42, by - u * 0.68], [d.x - u * 0.02, by - u * 0.56]], dunkel("#63747F"), 1);
      p.kasten(d.x - u * 0.33, by - u * 0.2, u * 0.16, u * 0.2, dunkel("#43525D"), 1); for (const v of [0.02, 0.13, 0.24]) licht(d.x + u * v, by - u * 0.24, u * 0.06, u * 0.06); if (an) dampf(d.x + u * 0.27, by - u * 1.12, u * 0.06, u * 0.55, 0.7);
    },
    leitung(d, s, an) { // Strommast, die Punkte zeigen, wohin der Strom fließt
      const h = d.b * 1.55, rein = d.art === "import", c = rein ? "#C9B3FF" : "#FFB38A"; mast(d.x, h, 1, misch(dunkel("#5B6875"), "#A9BACB", nacht * 0.35));
      if (an) { const y = by - h * 0.32, l = d.b * 0.2 * (0.7 + 0.5 * s), q = rein ? -1 : 1, v = Math.sin(z * 3) * 1.5 * q; p.kreis(d.x, y, d.b * 0.25, d.b * 0.25, "#0B1A28", 0.8); p.eck([[d.x + q * l * 0.95 + v, y], [d.x + v, y - l * 0.8], [d.x + v, y - l * 0.3], [d.x - q * l * 0.9 + v, y - l * 0.3], [d.x - q * l * 0.9 + v, y + l * 0.3], [d.x + v, y + l * 0.3], [d.x + v, y + l * 0.8]], c, 1); }
    },
  };
  for (const d of o.dinge) (BAU[d.art] || BAU.leitung)(d, 0.5 + 0.5 * Math.sqrt(kl(d.g)), d.g > 0.002);

  /* Schatten oben, damit die Schrift lesbar bleibt */
  const bis = o.kopf || 60; for (let y = 0; y < bis; y += 2) p.kasten(0, y, W, 2, "#07131F", 0.42 * Math.pow(1 - y / bis, 0.8));
}

// Was die Szene aus den Zahlen macht. Wolken und Wind sind aus Solar- und Windstrom geschätzt, kein Wetterbericht.
function stimmung(r, ms) {
  const sonne = sonnenstand(ms, 51.2, 10.4), klar = 85 * Math.pow(Math.max(0.05, Math.sin(sonne * Math.PI / 180)), 1.3), b = berlin(ms), std = b.getUTCHours() + b.getUTCMinutes() / 60 - (sommer(ms) ? 1 : 0);
  return { sonne, sonneX: Math.max(0, Math.min(1, (std - 4) / 16.5)), wolken: sonne > 6 && r[1] != null ? Math.max(0.1, Math.min(1, 1 - r[1] / klar)) : 0.4, wind: Math.min(1, (r[0] || 0) / 45) };
}
// Ein Bauwerk ist voll groß, wenn es 15 GW liefert. So bleiben die Größen zwischen den Quellen vergleichbar.
function bauwerke(liste, links, breite, groesse) { return liste.map(([art, v], i) => ({ art, x: links + breite * (i + 0.5), b: groesse || breite, g: Math.min(1, (v || 0) / 15) })); }

// Sonnenhöhe in Grad, auf etwa ein Grad genau. Reicht für die Himmelsfarbe.
function sonnenstand(ms, breite, laenge) {
  const g = Math.PI / 180, d = ms / 864e5 - 10957.5, m = (357.529 + 0.98560028 * d) * g, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(m) + 0.02 * Math.sin(2 * m)) * g, e = 23.439 * g;
  const dek = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), stern = (280.4606 + 360.9856473 * d + laenge) * g;
  return Math.asin(Math.sin(breite * g) * Math.sin(dek) + Math.cos(breite * g) * Math.cos(dek) * Math.cos(stern - ra)) / g;
}

const API = "https://api.energy-charts.info/", SMARD = "https://www.smard.de/app/chart_data/", AWATTAR = "https://api.awattar.de/v1/marketdata";
const SPEICHER = 120, STAND = 3;   // 5 Tage im Speicher. STAND erhöhen, wenn sich der Aufbau der gespeicherten Daten ändert.
const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.75), LEER = new Color("#FFFFFF", 0.18), GRUND = new Color("#12344A"), REIN = "#C9B3FF", RAUS = "#FFB38A", TIEF = "#8ED973";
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

const SMARD_HANDEL = [["Belgien", 4998, 4712], ["Dänemark", 4403, 4545], ["Frankreich", 4404, 4546], ["Luxemburg", 4405, 4547], ["Niederlande", 4406, 4548], ["Norwegen", 4722, 4724], ["Österreich", 4407, 4549], ["Polen", 4408, 4550], ["Schweden", 4409, 4551], ["Schweiz", 4410, 4552], ["Tschechien", 4412, 4553]];   // Export, Import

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
    try { return await hole(API + pfad); } catch (e) { if (!e.code || e.code === 429 || e.code >= 500) merke("strommix-pause", { bis: jetzt + 10 * MIN }); throw e; }
  };
  const still = (name, p) => p.catch(e => { schritte.push(name + ": " + e.message); return null; });
  const tag = n => berlin(jetzt + n * TAG).toISOString().slice(0, 10), spanne = "country=de&start=" + tag(-5) + "&end=" + tag(0);
  const [strom, handelEc, preis] = await Promise.all([
    holeStrom(ec, spanne, still),
    still("Handel", ec("cbet?" + spanne)),
    alt && preisReicht(alt.preis) ? { preis: alt.preis, quelle: alt.quellen.preis } : holePreis(ec, tag, still),
  ]);
  if (!strom && !alt) throw new Error("Keine Quelle antwortet. Nächster Versuch in 10 Minuten.");
  Object.assign(neu, strom || alt, { geholt: strom ? jetzt : alt.geholt + 5 * MIN });
  neu.quellen = { strom: strom ? strom.quelle : alt.quellen.strom, preis: preis ? preis.quelle : "keine", handel: alt ? alt.quellen.handel : "keine" };
  neu.preis = preis ? preis.preis : alt ? alt.preis : [];
  if (strom) {
    const gut = c => !!c && (c.countries || []).some(l => l && l.data && l.data.some(v => v != null)), zweite = gut(handelEc) ? null : await still("Handel von SMARD", handelVonSmard(neu.zeit));
    handelDazu(neu, zweite || handelEc, alt); if (zweite && neu.quellen.handel === "Energy-Charts") neu.quellen.handel = "SMARD";
  }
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

// Handel nach Land von SMARD: je Land eine Reihe Export (über 0) und eine Import (unter 0). Nur die letzten 30 Stunden, das sind schon 22 Dateien.
// Fehlt ein Land, bleibt die Viertelstunde leer, sonst wäre die Summe falsch.
async function handelVonSmard(zeiten) {
  const zeit = zeiten.filter(t => t >= zeiten[0] - 30 * STD), reihen = await Promise.all(SMARD_HANDEL.map(async ([name, raus, rein]) => ({ name, a: await smard(raus, zeit), b: await smard(rein, zeit) })));
  const sek = zeit.map(t => t / 1000), ganz = sek.map(s => reihen.every(l => l.a.has(s) && l.b.has(s)));
  if (!ganz.some(Boolean)) throw new Error("keine vollständigen Daten");
  return { unix_seconds: sek, countries: reihen.map(l => ({ name: l.name, data: sek.map((s, i) => (ganz[i] ? -(l.a.get(s) + l.b.get(s)) / 1000 : null)) })) };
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

// Import und Export: je Land von Energy-Charts oder SMARD. Fehlt das, der Saldo. Fehlt auch der, Verbrauch minus Erzeugung.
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

  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand, klein = f === "small", mittel = f === "medium", hoch = f === "hoch", p = prozente(r);
  // Öl ist fast immer 0 und zählt hier zum Rest. Import und Export stehen als Strommasten daneben.
  const plus = (x, y) => (x == null && y == null ? null : (x || 0) + (y || 0));
  const felder = [["wind", 0], ["solar", 1], ["bio", 2], ["wasser", 3], ["kohle", 4], ["gas", 5]].map(([art, i]) => [art, r[i], G[i][0], G[i][2], i, p[i]]).concat([["rest", plus(r[6], r[7]), "Rest", G[7][2], 7, plus(p[6], p[7])], ["import", rein, "Import", REIN], ["export", raus, "Export", RAUS]]);
  const wahl = s.wahl === 6 ? 7 : s.wahl, zeigt = klein ? felder.slice(0, 7).sort((x, y) => (y[1] || 0) - (x[1] || 0)).slice(0, 3).sort((x, y) => (x[0] === "kohle") - (y[0] === "kohle")) : felder;   // Kohle nach rechts, sonst zieht der Dampf hinter die große Zahl
  const kante = klein || mittel ? 9 : rand, breite = innen / zeigt.length, fuss = hoch ? 47 : 33;   // fuss: Platz für Farbe, Name und Wert unter jedem Bauwerk
  const hs = klein || mittel ? H - kante : Math.round(H * (hoch ? (H > 540 ? 0.42 : 0.4) : 0.445));   // so weit reicht die Landschaft
  w.backgroundImage = male(r, t0, B, H, hs - fuss - 4, zeigt, rand, breite, klein, hoch ? breite * 1.14 : breite);
  w.setPadding(rand, rand, kante, rand);
  const mitte = (stapel, was) => { const q = stapel.addStack(); q.addSpacer(); was(q); q.addSpacer(); };

  /* Landschaft: oben der Anteil, unter jedem Bauwerk sein Wert */
  const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, hs - rand);
  if (klein) {
    const x = o.addStack(); schreib(x, "Ökostrom " + stand(t0), Font.systemFont(12), WEISS); x.addSpacer();
    const y = o.addStack(); schreib(y, ca + g + " %", Font.boldSystemFont(32), WEISS); y.addSpacer();
  } else {
    const K = mittel ? 30 : 34, weite = mittel ? 3 : 24, tief = sonnenstand(t0, 51.2, 10.4) > 0 ? new Color("#07131F", 0.42) : new Color("#5B7389", 0.55), kopf = o.addStack(); kopf.centerAlignContent(); kopf.size = new Size(innen, K + 6);
    schreib(kopf, ca + g + " %", Font.boldSystemFont(mittel ? 28 : 32), WEISS); kopf.addSpacer(9);
    const neben = kopf.addStack(); neben.layoutVertically();
    schreib(neben, ohneSolar(r, t0) ? "ohne Solar" : "Ökostrom", Font.semiboldSystemFont(14), WEISS);
    schreib(neben, stand(t0) + ", in GW", Font.systemFont(12), new Color("#FFFFFF", 0.88));
    kopf.addSpacer();
    knopf(kopf, "chevron.left", mittel ? "3 Stunden zurück" : "1 Tag zurück", "vor-" + (s.zurueck + weite), K, s.zurueck >= weit, tief); kopf.addSpacer(7);
    knopf(kopf, "chevron.right", mittel ? "3 Stunden vor" : "1 Tag vor", "vor-" + (s.zurueck - weite), K, s.zurueck <= 0, tief); kopf.addSpacer(7);
    if (s.zurueck || wahl >= 0) knopf(kopf, "forward.end", "Jetzt", "jetzt", K, false, tief); else knopf(kopf, "arrow.clockwise", "Aktualisieren", "neu", K, false, tief);
  }
  o.addSpacer();
  const reihe = o.addStack();
  zeigt.forEach(([, v, name, farbe, i, anteil]) => {
    const q = reihe.addStack(), blass = wahl >= 0 && wahl !== i ? 0.45 : 1; q.layoutVertically(); q.size = new Size(breite, fuss);
    if (!klein && !mittel && i != null) tippbar(q, name + " zeigen", wahl === i ? "alle" : "quelle-" + i);
    mitte(q, x => { const b = x.addStack(); b.size = new Size(breite * 0.6, 3); b.cornerRadius = 1.5; b.backgroundColor = new Color(farbe, blass); });
    q.addSpacer(1);
    mitte(q, x => schreib(x, name, Font.systemFont(klein ? 11 : 10.5), new Color("#FFFFFF", 0.85 * blass), 0.7));
    mitte(q, x => schreib(x, gw(v), Font.semiboldSystemFont(13), new Color("#FFFFFF", blass), 0.7));
    if (hoch && i == null) q.addSpacer(13); else if (hoch) mitte(q, x => schreib(x, anteil == null ? "–" : anteil + " %", Font.systemFont(10.5), new Color("#FFFFFF", 0.75 * blass), 0.7));
  });
  if (klein || mittel) return w;

  /* Karte: Kennzahlen und darunter der Graph dazu */
  const luft = 8, unten = hoch ? (H > 540 ? 128 : 118) : 57, karteH = H - hs - rand - unten - 2 * luft, ci = innen - 20;
  const karte = (ziel, b, h) => { const q = ziel.addStack(); q.layoutVertically(); q.size = new Size(b, h); q.cornerRadius = 13; q.backgroundColor = new Color("#FFFFFF", 0.075); q.setPadding(7, 10, 7, 10); return q; };
  const satz = (ziel, links, rechts) => { const q = ziel.addStack(); q.centerAlignContent(); schreib(q, links, Font.semiboldSystemFont(12), WEISS, 0.75); q.addSpacer(); if (rechts) { q.addSpacer(4); schreib(q, rechts, Font.systemFont(11), GRAU, 0.75); } };
  const tag = d.zeit.map((t, i) => i).filter(i => i >= k && d.zeit[i] >= t0 - TAG), luecke = tag.some(i => ohneSolar(d.reihen[i], d.zeit[i]));
  w.addSpacer(luft);
  const c = karte(w, innen, karteH), wert = wahl === 7 ? plus(r[6], r[7]) : wahl >= 0 ? r[wahl] : summe(r);
  if (hoch) {
    const oeko = Math.round(summe(tag.map(i => summe(d.reihen[i].slice(0, 4)))) / Math.max(1, summe(tag.map(i => summe(d.reihen[i])))) * 100);
    satz(c, wahl >= 0 ? G[wahl][0] + ", 24 Stunden" : "Letzte 24 Stunden", "im Schnitt " + oeko + " % Öko"); c.addSpacer(4);
  }
  const titel = c.addStack();
  [[wahl >= 0 ? G[wahl][0] : luecke ? "Ohne Solar" : "Erzeugung", (wahl >= 0 ? "" : ca) + gw(wert) + " GW"], ["Verbrauch", gw(last) + " GW"], ["Residuallast", last == null ? "–" : gw(last - (r[0] || 0) - (r[1] || 0)) + " GW"], ["CO₂ je kWh", d.co2[k] == null ? "–" : "ca. " + d.co2[k] + " g"]].forEach(([name, v], i) => {
    const q = titel.addStack(); q.layoutVertically(); q.size = new Size(ci * [0.25, 0.265, 0.245, 0.24][i], 30);
    const x = q.addStack(); x.centerAlignContent();
    if (i === 1 && wahl < 0) { const l = x.addStack(); l.size = new Size(9, 3); l.cornerRadius = 1.5; l.backgroundColor = WEISS; x.addSpacer(3); }   // Strich: Legende für die Linie im Graphen
    schreib(x, name, Font.systemFont(10.5), GRAU, 0.7); x.addSpacer();
    const y = q.addStack(); schreib(y, v, Font.semiboldSystemFont(13), WEISS, 0.7); y.addSpacer();
  });
  c.addSpacer(3);
  const hg = karteH - 14 - 33 - (hoch ? 19 : 0), zurueck = s.zurueck < weit ? Math.min(weit, s.zurueck + 3) : null, vor = s.zurueck > 0 ? Math.max(0, s.zurueck - 3) : null;
  // Ziehen geht im Widget nicht. Darum ist der Graph zwei Tippflächen: links 3 Stunden zurück, rechts 3 Stunden vor.
  const ganz = graph(d, k, wahl, ci, hg, zurueck != null, vor != null), haelfte = Math.round(ci / 2), g2 = c.addStack();
  [[0, haelfte, zurueck, "3 Stunden zurück"], [haelfte, ci - haelfte, vor, "3 Stunden vor"]].forEach(([x, b, nach, name]) => {
    const q = g2.addStack(), t = flaeche(b, hg); q.size = new Size(b, hg); if (nach != null) tippbar(q, name, "vor-" + nach);
    t.drawImageInRect(ganz, new Rect(-x, 0, ci, hg)); const i = q.addImage(t.getImage()); i.imageSize = new Size(b, hg);
  });
  w.addSpacer(luft);

  const n = stelle(d.preis), preis = n < 0 ? "–" : de(d.preis[n].v, 1) + " ct/kWh", tief = n < 0 ? "" : "Tief " + wann(tiefster(d.preis, n).zeit);
  if (!hoch) { // Preis: links die Zahl, daneben über die ganze Breite der Tagesverlauf
    const q = karte(w, innen, unten); q.layoutHorizontally(); q.centerAlignContent();
    const x = q.addStack(); x.layoutVertically(); x.size = new Size(92, unten - 14); schreib(x, s.zurueck ? "Börsenpreis jetzt" : "Börsenpreis", Font.systemFont(10.5), GRAU, 0.7); schreib(x, preis, Font.semiboldSystemFont(14), WEISS, 0.7); if (n >= 0) schreib(x, tief, Font.systemFont(10), new Color(TIEF), 0.7);
    if (n >= 0) { const b = q.addImage(preisBild(d.preis, n, ci - 92, unten - 14)); b.imageSize = new Size(ci - 92, unten - 14); } else q.addSpacer();
    return w;
  }
  const z2 = w.addStack(), halb = (innen - luft) / 2, hi2 = halb - 20, hb = unten - 14 - 34, links = karte(z2, halb, unten);
  satz(links, s.zurueck ? "Preis jetzt" : "Börsenpreis", tief); links.addSpacer(1); { const q = links.addStack(); schreib(q, preis, Font.semiboldSystemFont(14), WEISS); q.addSpacer(); } links.addSpacer(2);
  if (n >= 0) { const b = links.addImage(preisBild(d.preis, n, hi2, hb)); b.imageSize = new Size(hi2, hb); } else links.addSpacer();
  z2.addSpacer(luft);
  const rechts = karte(z2, halb, unten), laender = handelNach(d, k).slice(0, 6);
  if (laender.length) {
    satz(rechts, "Handel in GW", "+ Import"); rechts.addSpacer(3);
    const b = rechts.addImage(laenderBild(laender, hi2, unten - 14 - 19)); b.imageSize = new Size(hi2, unten - 14 - 19);
  } else {
    const werte = tag.map(i => d.co2[i]).filter(v => v != null);
    satz(rechts, "CO₂ je kWh", "24 Stunden"); rechts.addSpacer(1); { const q = rechts.addStack(); schreib(q, werte.length ? Math.min(...werte) + " bis " + Math.max(...werte) + " g" : "–", Font.semiboldSystemFont(14), WEISS); q.addSpacer(); } rechts.addSpacer(2);
    const b = rechts.addImage(verlaufBild(tag.map(i => [d.zeit[i], d.co2[i]]).reverse(), hi2, hb, "#FF9F66")); b.imageSize = new Size(hi2, hb);
  }
  return w;
}
function tiefster(preis, n) { return preis.slice(n).reduce((a, x) => (x.v < a.v ? x : a)); }

/* ---------- ZEICHNEN ---------- */

function stift(c, m) {
  const f = (h, a) => new Color(h, Math.max(0, Math.min(1, a))), P = ([x, y]) => new Point(x * m, y * m);
  const weg = (q, zu) => { const w = new Path(); q.forEach((a, i) => (i ? w.addLine(P(a)) : w.move(P(a)))); if (zu) w.closeSubpath(); c.addPath(w); };
  return {
    eck(q, h, a) { c.setFillColor(f(h, a)); weg(q, true); c.fillPath(); },
    kreis(x, y, rx, ry, h, a) { if (rx <= 0 || ry <= 0) return; c.setFillColor(f(h, a)); c.fillEllipse(new Rect((x - rx) * m, (y - ry) * m, 2 * rx * m, 2 * ry * m)); },
    kasten(x, y, b, h0, h, a) { if (b <= 0 || h0 <= 0) return; c.setFillColor(f(h, a)); c.fillRect(new Rect(x * m, y * m, b * m, h0 * m)); },
    strich(q, h, a, d) { c.setStrokeColor(f(h, a)); c.setLineWidth(d * m); weg(q); c.strokePath(); },
  };
}
// Das ganze Widget als ein Bild, unter 480.000 Pixeln. Unter der Landschaft geht es einfarbig weiter.
function male(r, ms, B, H, boden, zeigt, links, breite, klein, groesse) {
  const m = Math.min(2, Math.sqrt(470000 / (B * H))), c = new DrawContext(); c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  landschaft(stift(c, m), B, H, Object.assign(stimmung(r, ms), { boden, hoch: boden - (klein ? 58 : 50), kopf: klein ? 66 : 58, mond: klein ? 0.86 : 0, z: 1.7, grund: GRUND.hex.startsWith("#") ? GRUND.hex : "#" + GRUND.hex, dinge: bauwerke(zeigt, links, breite, groesse) }));
  return c.getImage();
}
// Grundlinie mit Uhrzeiten unter einem kleinen Bild, damit es nicht in der Luft hängt
function grundlinie(c, b, y, von, bis, eng) {
  c.setFillColor(new Color("#FFFFFF", 0.4)); c.fillRect(new Rect(0, y, b, 1)); c.setFont(Font.systemFont(9)); c.setTextColor(GRAU); c.setTextAlignedCenter();
  for (let t = Math.ceil(von / STD) * STD; t < bis; t += STD) {
    const u = new Date(t).getHours(), x = (t - von) / (bis - von) * b; if (u % (eng ? 12 : 6)) continue;
    c.setFillColor(new Color("#FFFFFF", 0.4)); c.fillRect(new Rect(Math.min(b - 1, x), y, 1, 3));
    if (x > 8 && x < b - 10) c.drawTextInRect(u ? String(u) : tagName(t), new Rect(x - 12, y + 2, 24, 11));
  }
}

function flaeche(b, h) { const c = new DrawContext(); c.size = new Size(b, h); c.opaque = false; c.respectScreenScale = true; return c; }

// 24 Stunden bis zum gewählten Moment, nach Quellen gestapelt, der Verbrauch als weiße Linie. Ist eine Quelle gewählt: nur sie.
function graph(d, k, wahl, b, h, zurueck, vor) {
  const c = flaeche(b, h), ende = d.zeit[k], n = d.zeit.map((_, i) => i).filter(i => i >= k && d.zeit[i] >= ende - TAG).reverse(), lagen = wahl < 0 ? STAPEL : wahl === 7 ? [6, 7] : [wahl];
  const gb = b - 24, oben = 6, gh = h - oben - 18;
  const max = Math.max(0.05, ...n.map(i => Math.max(summe(lagen.map(q => d.reihen[i][q])), wahl < 0 ? d.last[i] || 0 : 0))) * 1.01;
  const schritt = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 30, 40, 50].find(s => Math.ceil(max / s) <= Math.max(2, Math.floor(gh / 15))) || 50, linien = Math.ceil(max / schritt), kappe = linien * schritt;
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
  // Pfeile zeigen, dass man links und rechts tippen kann
  const r = Math.min(12, gh * 0.24), my = oben + gh / 2;
  for (const [an, x, q] of [[zurueck, r + 5, -1], [vor, gb - r - 5, 1]]) if (an) {
    c.setFillColor(new Color("#07131F", 0.5)); c.fillEllipse(new Rect(x - r, my - r, 2 * r, 2 * r));
    const pfeil = new Path(); pfeil.move(new Point(x - q * r * 0.2, my - r * 0.45)); pfeil.addLine(new Point(x + q * r * 0.25, my)); pfeil.addLine(new Point(x - q * r * 0.2, my + r * 0.45));
    c.setStrokeColor(WEISS); c.setLineWidth(2); c.addPath(pfeil); c.strokePath();
  }
  return c.getImage();
}
// Heute und, sobald bekannt, morgen. Hell: jetzt. Grün: die günstigste Stunde, die noch kommt.
function preisBild(preis, n, b, h) {
  const c = flaeche(b, h), hb = h - 13, max = Math.max(0.1, ...preis.map(x => x.v)), min = Math.min(0, ...preis.map(x => x.v)), s = b / preis.length, y = v => (max - v) / (max - min) * hb, tief = preis.indexOf(tiefster(preis, n));
  preis.forEach((x, i) => {
    c.setFillColor(i === n ? new Color("#FFD445") : i === tief ? new Color(TIEF) : new Color("#FFD445", i < n ? 0.25 : 0.5));
    c.fillRect(new Rect(i * s + s * 0.1, Math.min(y(x.v), y(0)), s * 0.8, Math.max(1.5, Math.abs(y(x.v) - y(0)))));
  });
  if (min < 0) { c.setFillColor(new Color("#FFFFFF", 0.4)); c.fillRect(new Rect(0, y(0), b, 0.7)); }
  grundlinie(c, b, hb, preis[0].zeit, preis[preis.length - 1].zeit + STD, preis.length > 30 && b < 200);
  return c.getImage();
}
// Import nach rechts, Export nach links, die größten zuerst
function laenderBild(laender, b, h) {
  const c = flaeche(b, h), zeile = h / 6, max = Math.max(1, ...laender.map(l => Math.abs(l[1]))), links = 65, zahl = 27, breite = (b - links - zahl) / 2 - 1, null0 = links + breite;
  c.setFillColor(new Color("#FFFFFF", 0.4)); c.fillRect(new Rect(null0 - 0.5, 0, 1, zeile * laender.length));
  laender.forEach(([name, v], i) => {
    const y = i * zeile, lang = Math.max(1.5, Math.abs(v) / max * breite);
    c.setFont(Font.systemFont(11)); c.setTextColor(new Color("#FFFFFF", 0.88)); c.setTextAlignedLeft(); c.drawTextInRect(name, new Rect(0, y, links, 14));
    c.setFillColor(new Color(v > 0 ? REIN : RAUS)); c.fillRect(new Rect(v > 0 ? null0 + 0.5 : null0 - 0.5 - lang, y + 3, lang, 8));
    c.setFont(Font.semiboldSystemFont(11)); c.setTextColor(WEISS); c.setTextAlignedRight(); c.drawTextInRect((v > 0 ? "+" : "") + de(v, 1), new Rect(b - zahl, y, zahl, 14));
  });
  return c.getImage();
}
function verlaufBild(punkte, b, h, farbe) {
  const c = flaeche(b, h), hb = h - 13, gut = punkte.filter(x => x[1] != null); if (gut.length < 2) return c.getImage();
  const von = punkte[0][0], bis = punkte[punkte.length - 1][0], max = Math.max(1, ...gut.map(x => x[1])) * 1.08, P = ([t, v]) => new Point((t - von) / (bis - von) * b, hb - v / max * hb);
  const voll = new Path(), rand = new Path(); voll.move(new Point(P(gut[0]).x, hb)); gut.forEach((x, i) => { voll.addLine(P(x)); if (i) rand.addLine(P(x)); else rand.move(P(x)); }); voll.addLine(new Point(P(gut[gut.length - 1]).x, hb)); voll.closeSubpath();
  c.setFillColor(new Color(farbe, 0.35)); c.addPath(voll); c.fillPath(); c.setStrokeColor(new Color(farbe)); c.setLineWidth(2); c.addPath(rand); c.strokePath();
  grundlinie(c, b, hb, von, bis);
  return c.getImage();
}

/* ---------- GROSSE ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  let d;
  try { d = await ladeDaten(); } catch (e) {
    const a = new Alert(); a.title = "Keine Daten"; a.message = String(e) + "\n\n" + technik().join("\n"); a.addAction("OK"); await a.presentAlert(); return;
  }
  const helfer = [summe, gruen, prozente, neuest, wertBei, handelNach, de, gw, tagName, uhr, sommer, berlin, hell, ohneSolar, landschaft, stimmung, bauwerke, sonnenstand].map(String).join("\n");
  const v = new WebView();
  await v.loadHTML(SEITE().replace("__DATEN__", () => JSON.stringify(d)).replace("__GRUND__", () => JSON.stringify("#12344A")).replace("__QUELLEN__", () => JSON.stringify(G)).replace("__TECHNIK__", () => JSON.stringify(technik())).replace("__HELFER__", () => helfer));
  await v.present(true);
}

function SEITE() { return String.raw`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;overflow-x:hidden;background:#12344A;color:#fff;font:15px/1.35 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none;padding:0 14px calc(28px + env(safe-area-inset-bottom))}
.oben{position:relative;margin:0 -14px}#s{width:100%;height:auto;aspect-ratio:430/330;touch-action:auto}.kopf{position:absolute;left:18px;right:14px;top:calc(18px + env(safe-area-inset-top));display:flex;align-items:center;gap:12px;text-shadow:0 1px 4px #0006}.karte{background:#ffffff13;border-radius:16px;padding:12px 14px;margin-top:10px}.karte .zeile{margin-top:0}.kopf{white-space:nowrap}.kopf b{font-size:40px;line-height:1;font-variant-numeric:tabular-nums}.kopf span{color:#ffffffe6}.kopf strong{display:block;color:#fff}
.kopf button{margin-left:auto}button{font:600 14px -apple-system,Inter,sans-serif;color:#fff;background:#5b738999;border:0;border-radius:18px;min-height:36px;padding:0 14px}
button[hidden]{display:none}
.zeile{display:flex;justify-content:space-between;margin:20px 0 6px;font-weight:600}.zeile span{color:#ffffffc0;font-weight:400}
canvas{display:block;width:100%;height:300px;touch-action:pan-y}
.hinweis{color:#ffffffa8;font-size:13px;margin:6px 0 16px}
.q{display:grid;grid-template-columns:1fr 1fr;gap:8px}.q button{display:flex;align-items:center;gap:8px;background:#ffffff14;border-radius:12px;min-height:46px;padding:0 12px;font-weight:400;text-align:left}
.q i{width:12px;height:16px;border-radius:4px;flex:none}.q em{font-style:normal;margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums}.q small{color:#ffffffc0;font-size:13px;width:38px;text-align:right;font-variant-numeric:tabular-nums}
.q .aus{opacity:.45}.q .an{background:#ffffff33}
.drei{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 8px}.drei span,.k span{display:block;color:#ffffffc0;font-size:13px}.drei b,.k b{font-size:17px}
.land{display:grid;grid-template-columns:96px 1fr 52px;gap:10px;align-items:center;min-height:28px}.land span{color:#fff;font-size:14px}.land i{position:relative;height:10px;background:#ffffff14;border-radius:3px}.land u{position:absolute;top:0;height:10px;border-radius:3px}.land b{font-size:14px;text-align:right;font-variant-numeric:tabular-nums}details{margin-top:14px}summary{min-height:36px;padding:8px 0}#te p{margin:4px 0;-webkit-user-select:text;user-select:text}.k canvas{height:96px;margin-top:8px}footer{margin-top:26px;color:#ffffff99;font-size:12px}
</style>
<div class="oben"><canvas id="s"></canvas><div class="kopf"><b id="g"></b><span><strong id="gt">Ökostrom</strong><span id="st"></span></span><button id="neu" hidden>Jetzt</button></div></div>
<div class="karte"><div class="zeile"><div id="titel"></div><span id="leg"></span></div>
<canvas id="c"></canvas>
<p class="hinweis">Zieh den Graphen nach rechts, um bis zu 4 Tage zurückzugehen. Tipp auf eine Quelle, um nur sie zu sehen. Alle Werte in GW. Die Landschaft oben geht mit.</p>
<p class="hinweis" id="ge" hidden>~ heißt: Für diese Zeit gibt es bei Wind oder Solar noch keine Messwerte. Dort steht die Prognose der Netzbetreiber.</p></div><div class="q" style="margin-top:10px" id="q"></div>
<div class="karte drei"><div><span>Verbrauch</span><b id="v"></b></div><div><span>Import</span><b id="im"></b></div><div><span>Export</span><b id="ex"></b></div><div><span>Residuallast</span><b id="r"></b></div><div><span>CO₂ je kWh</span><b id="co"></b></div></div>
<div class="karte k"><span>Börsenpreis heute und morgen</span><b id="pt"></b><canvas id="p"></canvas></div>
<div class="karte k"><span id="lt">Handel nach Land</span><div id="l"></div></div>
<footer>Quellen gerade: <span id="qu"></span>. Daten: Energy-Charts (Fraunhofer ISE), Bundesnetzagentur | SMARD.de, CC BY 4.0, aWATTar. Residuallast ist der Verbrauch ohne Wind und Solar. Wolken und Wind im Bild sind aus Solar- und Windstrom geschätzt. CO₂ ist geschätzt aus Kohle und Gas mit den Werten des Umweltbundesamts.<details><summary>Technik</summary><div id="te"></div></details></footer>
<script>
const TECHNIK=__TECHNIK__,D=__DATEN__,G=__QUELLEN__,STAPEL=[2,3,0,1,4,5,6,7],MIN=6e4,STD=36e5,TAG=24*STD,$=i=>document.getElementById(i);
__HELFER__
// Bewegte Landschaft: 25 Bilder je Sekunde, nur solange sie zu sehen ist
let bildZeit=0,lage=null;const stift=x=>{const f=(h,a)=>{x.fillStyle=h;x.globalAlpha=Math.max(0,Math.min(1,a))},w=q=>{x.beginPath();q.forEach(a=>x.lineTo(a[0],a[1]))};return{eck(q,h,a){f(h,a);w(q);x.closePath();x.fill()},kreis(cx,cy,rx,ry,h,a){if(rx<=0||ry<=0)return;f(h,a);x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.fill()},kasten(a0,b0,b,h0,h,a){if(b<=0||h0<=0)return;f(h,a);x.fillRect(a0,b0,b,h0)},strich(q,h,a,d){x.strokeStyle=h;x.globalAlpha=Math.max(0,Math.min(1,a));x.lineWidth=d;w(q);x.stroke()}}};
function szeneMalen(z){if(!lage)return;const c=$('s'),f=Math.min(2,devicePixelRatio||1),W=c.clientWidth,H=c.clientHeight,b=(W-20)/9,x=c.getContext('2d');if(c.width!==Math.round(W*f)){c.width=Math.round(W*f);c.height=Math.round(H*f)}x.setTransform(f,0,0,f,0,0);const by=H-46;
 landschaft(stift(x),W,H,Object.assign(stimmung(lage.r,lage.t),{boden:by,hoch:by-70,kopf:96,z,grund:__GRUND__,dinge:bauwerke(lage.d,10,b,b*1.12)}));
 x.globalAlpha=1;x.textAlign='center';lage.d.forEach((d,i)=>{const m=10+b*(i+.5);x.fillStyle=d[3];x.fillRect(m-b*.3,by+4,b*.6,3);x.fillStyle='rgba(255,255,255,.88)';x.font='12px -apple-system,Inter,sans-serif';x.fillText(d[2],m,by+21,b-2);x.fillStyle='#fff';x.font='600 14px -apple-system,Inter,sans-serif';x.fillText(gw(d[1]),m,by+38,b-2)})}
function lauf(t){if(t-bildZeit>38&&scrollY<$('s').clientHeight&&!document.hidden){bildZeit=t;szeneMalen(t/1000)}requestAnimationFrame(lauf)}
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
 const l=wertBei(D.last,k),hi=neuest(D.rein,k),rest=r[6]==null&&r[7]==null?null:(r[6]||0)+(r[7]||0);lage={r,t:t0,d:[['wind',0],['solar',1],['bio',2],['wasser',3],['kohle',4],['gas',5]].map(([a,i])=>[a,r[i],G[i][0],G[i][2]]).concat([['rest',rest,'Rest',G[7][2]],['import',hi<0?null:D.rein[hi],'Import','#C9B3FF'],['export',hi<0?null:D.raus[hi],'Export','#FFB38A']])};if(!bildZeit)szeneMalen(1.7);const netto=hi>=0&&D.saldo[hi]?' netto':'';$('v').textContent=gw(l)+' GW';$('im').textContent=(hi<0?'–':gw(D.rein[hi]))+' GW'+netto;$('ex').textContent=(hi<0?'–':gw(D.raus[hi]))+' GW'+netto;$('r').textContent=(l==null?'–':gw(l-(r[0]||0)-(r[1]||0)))+' GW';$('co').textContent=D.co2[k]==null?'–':'ca. '+D.co2[k]+' g';
 const la=handelNach(D,k),mx=Math.max(1,...la.map(x=>Math.abs(x[1])));$('lt').textContent=la.length?'Handel nach Land: nach rechts Import, nach links Export':'Handel nach Land: gerade nicht verfügbar';
 $('l').replaceChildren(...la.map(([n,v])=>{const e=document.createElement('div');e.className='land';const w=Math.abs(v)/mx*50;e.innerHTML='<span></span><i><u style="'+(v>0?'left:50%;background:#C9B3FF':'right:50%;background:#FFB38A')+';width:'+w+'%"></u></i><b></b>';e.children[0].textContent=n;e.children[2].textContent=(v>0?'+':'')+de(v,1);return e}))}
G.forEach((q,i)=>{const e=document.createElement('button');e.innerHTML='<i style="background:'+q[2]+'"></i>'+q[0]+'<em></em><small></small>';e.insertBefore(document.createTextNode(''),e.firstChild);e.onclick=()=>{wahl=wahl===i?-1:i;male()};$('q').append(e)});
$('neu').onclick=()=>{zurueck=0;male()};
const c=$('c');let start=null;c.onpointerdown=e=>{start=[e.clientX,zurueck];c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!start)return;const roh=start[1]+(e.clientX-start[0])/(c.clientWidth-28)*TAG;zurueck=Math.min(weit,Math.max(0,Math.round(roh/9e5)*9e5));requestAnimationFrame(male)};c.onpointerup=c.onpointercancel=()=>start=null;
const wann=t=>(new Date(t).toDateString()===new Date(jetzt).toDateString()?'':tagName(t)+' ')+new Date(t).getHours()+' Uhr';
function klein(id,tid,a,farbe,text,best,wort){const n=a.findIndex(x=>jetzt>=x.zeit&&jetzt<x.zeit+STD);if(n<0){$(tid).textContent='noch keine Daten';$(id).style.display='none';return}
 const z=a.slice(n).reduce((u,v)=>best(v.v,u.v)?v:u);$(tid).textContent=text(a[n].v)+', '+wort+' '+wann(z.zeit);const[x,b,h]=flaeche($(id)),max=Math.max(.1,...a.map(v=>v.v)),min=Math.min(0,...a.map(v=>v.v)),s=b/a.length,hb=h-18,Y=v=>(max-v)/(max-min)*hb;const tief=a.indexOf(z);
 a.forEach((v,i)=>{x.globalAlpha=i===n||i===tief?1:i<n?.3:.55;x.fillStyle=i===tief&&i!==n?'#8ED973':farbe;x.fillRect(i*s,Math.min(Y(v.v),Y(0)),s*.72,Math.max(1,Math.abs(Y(v.v)-Y(0))))});x.globalAlpha=1;x.fillStyle='rgba(255,255,255,.4)';x.fillRect(0,hb,b,1);x.textAlign='center';a.forEach((v,i)=>{const u=new Date(v.zeit).getHours();if(u%6)return;x.fillStyle='rgba(255,255,255,.4)';x.fillRect(i*s,hb,1,4);x.fillStyle='rgba(255,255,255,.75)';if(i&&i*s<b-14)x.fillText(u?u:tagName(v.zeit),i*s,h-3)})}
function alles(){male();klein('p','pt',D.preis,'#FFD445',v=>de(v,1)+' ct/kWh',(a,b)=>a<b,'am günstigsten');}
alles();requestAnimationFrame(lauf);$('qu').textContent='Strom '+D.quellen.strom+', Preis '+D.quellen.preis+', Handel '+D.quellen.handel;TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',alles);
</script></html>`; }

await starte(baueWidget, zeigeApp);
