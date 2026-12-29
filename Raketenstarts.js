// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: rocket;

/* * * * * * * * * * * * * * * * * * * * * * * * * * * * * * *
 * This Source Code Form is subject to the terms of the      *
 * Mozilla Public License, v. 2.0.                           *
 * If a copy of the MPL was not distributed with this file,  *
 * You can obtain one at http://mozilla.org/MPL/2.0/.        *
 * * * * * * * * * * * * * * * * * * * * * * * * * * * * * * */

// RAKETENSTARTS: die nächsten Starts mit gemalter Startrampe und Countdown.
// Für die App Scriptable (iPhone, ab Version 1.8). Wichtig beim Widget: "When Interacting" auf "Run Script".
// Der Himmel zeigt, ob es beim Start dort Tag, Dämmerung oder Nacht ist. Die Rakete ist eine grobe Zeichnung ihres Typs.
// Im Widget: Start antippen oder mit den Pfeilen blättern. In der App: "Start abspielen".
//
// Hervorgegangen aus "launch-schedule" von Rik Rosseel: https://github.com/rik-rosseel/launch-schedule
// Daten: Launch Library 2, thespacedevs.com. Alle Uhrzeiten in der Zeitzone vom iPhone.

/* ---------- EINSTELLUNGEN ---------- */

// true = Starlink-Starts weglassen. Geht auch ohne Code: beim Widget unter "Parameter" eintragen: ohne starlink
const OHNE_STARLINK = false;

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

// Malt die Startszene. Kennt nur vier Malbefehle, darum läuft sie im Widget (DrawContext) genauso wie in der App (Canvas, dort bewegt).
// p.eck(Punkte, Farbe, Deckkraft), p.kreis(x, y, rx, ry, Farbe, Deckkraft), p.kasten(x, y, b, h, Farbe, Deckkraft), p.strich(Punkte, Farbe, Deckkraft, Dicke)
// o: sonne (Grad über dem Horizont), land, modell, x und boden (Anteil), hoehe (Rakete in Punkten), z (Sekunden), flug 0..1, feuer 0..1, dampf 0..1, rauch (Sekunden seit Zündung), drunter (Dunkel ab hier, Anteil), links (Schatten für Text)
function szene(p, W, H, o) {
  const kl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), z = o.z || 0, flug = o.flug || 0, feuer = o.feuer || 0;
  const zahl = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const misch = (a, b, t) => { const x = zahl(a), y = zahl(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * kl(t)).toString(16).padStart(2, "0")).join(""); };
  const wuerfel = s => () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };

  /* Himmel nach dem Sonnenstand am Startplatz */
  const H0 = [[-20, "#04070F", "#0A1332", "#22315F"], [-10, "#08102A", "#262C62", "#8E4C5E"], [-4, "#13214C", "#5A4680", "#F08C5C"], [2, "#20467F", "#8D7BA6", "#FFB673"], [10, "#2460A6", "#6FA3D0", "#FFDDAA"], [25, "#1A55A0", "#4489CB", "#BBDDF0"]];
  let i0 = 0; while (i0 < H0.length - 2 && o.sonne > H0[i0 + 1][0]) i0++;
  const t0 = kl((o.sonne - H0[i0][0]) / (H0[i0 + 1][0] - H0[i0][0])), ton = n => misch(H0[i0][n], H0[i0 + 1][n], t0);
  const weg = kl(flug * 1.25), oben = misch(ton(1), "#01020A", weg), mitte = misch(ton(2), "#03061A", weg * 0.95), rand = misch(ton(3), "#1B3E7A", weg * 0.8);
  const by = H * o.boden + flug * flug * H * 1.6, nacht = kl((-o.sonne - 2) / 9), sterne = Math.max(nacht, kl((flug - 0.3) * 2.5));
  for (let y = 0; y < Math.min(H, by); y += 2) { const u = y / Math.max(1, Math.min(by, H * 1.3)); p.kasten(0, y, W, 2.6, u < 0.55 ? misch(oben, mitte, u / 0.55) : misch(mitte, rand, (u - 0.55) / 0.45), 1); }
  if (sterne > 0) {
    const r = wuerfel(o.saat || 7), n = Math.round(W * H / 900);
    for (let i = 0; i < n; i++) { const x = r() * W, y = r() * Math.min(by, H) * 0.92, g = r(), f = 0.55 + 0.45 * Math.sin(z * (1 + g * 2) + i); const a = sterne * (0.25 + 0.7 * g) * f * (1 - y / Math.max(H, by) * 0.6), s = g > 0.94 ? 1.25 : 0.4 + g * 0.45; p.kreis(x, y, s, s, g > 0.8 ? "#CFE0FF" : "#FFFFFF", a); if (g > 0.94) p.kreis(x, y, s * 3, s * 3, "#BFD4FF", a * 0.14); }
  }
  const sx = W * (o.x > 0.6 ? 0.56 : 0.24), schein = kl(1 - Math.abs(o.sonne - 1) / 12) * (1 - weg);
  if (schein > 0) for (let i = 28; i > 0; i--) p.kreis(sx, by, W * 0.028 * i, H * 0.017 * i, "#FFC58A", 0.024 * schein);
  if (o.sonne > 0 && o.sonne < 16 && !weg) { const y = by - o.sonne / 16 * H * 0.3; for (let i = 5; i > 0; i--) p.kreis(sx, y, 7 + i * 4, 7 + i * 4, "#FFE3B0", 0.08); p.kreis(sx, y, 9, 9, "#FFF4DC", 1); }
  if (o.sonne > -9 && weg < 0.9) { // Wolken: viele flache, fast durchsichtige Ellipsen
    const r = wuerfel((o.saat || 7) + 5), farbe = misch("#FFFFFF", rand, o.sonne < 8 ? 0.65 : 0.12);
    for (let w = 0; w < 6; w++) { const x = ((r() * W * 1.3 + z * (1.5 + w * 0.4)) % (W * 1.3)) - W * 0.15, y = by * (0.2 + 0.55 * r()) + flug * H * 0.9, g = W * (0.07 + 0.08 * r()); for (let k = 0; k < 9; k++) p.kreis(x + (r() - 0.5) * g * 2.6, y + (r() - 0.6) * g * 0.22, g * (0.35 + 0.5 * r()), g * 0.09 * (0.6 + r()), farbe, 0.1 * (1 - weg) * (o.sonne < -4 ? 0.7 : 1)); }
  }

  /* Landschaft */
  const tief = misch("#0A0F1A", "#1E2A33", kl((o.sonne + 6) / 30)), dunst = misch(rand, mitte, 0.35), saat = (o.saat || 7) % 97;
  const kamm = (y, hub, f, farbe, zacken) => { const q = [[-2, H + 4]]; for (let x = -2; x <= W + 4; x += 3) q.push([x, y - hub * (0.5 + 0.28 * Math.sin(x * f + saat) + 0.16 * Math.sin(x * f * 2.3 + saat * 2) + (zacken ? 0.12 * Math.sin(x * f * 7.1 + saat) : 0.05 * Math.sin(x * f * 5)))]); q.push([W + 4, H + 4]); p.eck(q, farbe, 1); };
  if (by < H + 30) {
    const s = W / 364, land = o.land;
    if (land === "kueste") {
      const see = misch(misch(rand, "#0E3350", 0.62), tief, nacht * 0.45); p.kasten(0, by - 9 * s, W, H, see, 1);
      const r = wuerfel(31); for (let i = 0; i < 46; i++) { const x = sx + (r() - 0.5) * W * (schein > 0.1 ? 0.5 : 1.6), l = 4 + r() * 16; p.kasten(x, by - 8 * s + r() * 9 * s, l, 0.7, rand, 0.25 + 0.3 * Math.abs(Math.sin(z * 1.3 + i))); }
      kamm(by + 4 * s, 5 * s, 0.02, misch(tief, dunst, 0.14));
    } else if (land === "huegel") { kamm(by, 44 * s, 0.013, misch(dunst, tief, 0.4)); kamm(by + 2, 24 * s, 0.021, misch(dunst, tief, 0.65)); kamm(by + 5 * s, 8 * s, 0.03, misch(tief, dunst, 0.12)); }
    else if (land === "wueste") { kamm(by, 26 * s, 0.024, misch(dunst, "#4A3A3A", 0.5), true); kamm(by + 1, 9 * s, 0.03, misch(misch("#8C6B4B", rand, 0.25), tief, 0.3 + nacht * 0.45)); kamm(by + 5 * s, 4 * s, 0.05, misch("#5F4A38", tief, 0.45 + nacht * 0.35)); }
    else {
      kamm(by, 20 * s, 0.016, misch(dunst, tief, 0.42)); const r = wuerfel(17);
      for (let lage = 0; lage < 2; lage++) { const c = misch(land === "wald" ? "#12241F" : "#143021", dunst, 0.3 - lage * 0.2); for (let x = -5; x < W + 8; x += (land === "wald" ? 5 : 8) * s) { const h = (land === "wald" ? 13 : 8) * s * (0.6 + r() * 0.8) * (1 + lage * 0.15), y = by + 2 + lage * 4 * s; land === "wald" ? p.eck([[x - 3.6 * s, y + 3], [x, y - h], [x + 3.6 * s, y + 3]], c, 1) : p.kreis(x, y - h * 0.3, 7 * s, h * 0.75, c, 1); } }
      kamm(by + 5 * s, 3 * s, 0.03, misch(tief, dunst, 0.08));
    }
    p.kasten(0, by + 5 * s, W, H, misch(tief, dunst, 0.06), 1);
  }

  /* Startplatz */
  const M = o.modell, hr = o.hoehe, k = hr / M.h, br = k * (M.breit || 1.2), rx = W * o.x, zuck = feuer && flug < 0.5 ? (Math.sin(z * 71) + Math.sin(z * 53)) * 0.35 * feuer : 0;
  const steig = o.mitflug == null ? flug * H * 1.5 : flug * H * o.mitflug, ry = H * o.boden - hr * 0.035 - steig, stahl = misch(misch("#8794A6", rand, 0.25), tief, 0.25 + nacht * 0.2);
  if (by < H + hr * 1.3 && o.rampe !== false) {
    const d = o.x > 0.5 ? -1 : 1, th = hr * (M.turm || 0.93), tb = Math.max(5, hr * 0.06), tx = rx + d * (Math.max(...[M.d, ...(M.seiten || []).map(b => 2 * Math.abs(b.x) + b.d)]) / 2 * br + hr * 0.075);
    if (nacht > 0) { // Scheinwerfer
      for (let i = 22; i > 0; i--) p.kreis(rx, by - hr * 0.42, hr * 0.03 * i, hr * 0.036 * i, "#BBD2FF", 0.013 * nacht);
      for (const q of [-1, 1]) for (let i = 0; i < 12; i++) { const e = 0.3 + i * 0.075, auf = v => rx + q * hr * (0.535 - 0.535 * v); p.eck([[rx + q * hr * 0.53, by + 1], [auf(e) - hr * 0.13 * e, by - hr * e], [auf(e) + hr * 0.13 * e, by - hr * e], [rx + q * hr * 0.54, by + 1]], "#DCE8FF", 0.012 * nacht); }
    }
    for (const q of [-1.9, 1.7]) { const mx = rx + q * hr * 0.23; p.eck([[mx - 1.1, by + 2], [mx - 0.35, by - hr * 1.06], [mx + 0.35, by - hr * 1.06], [mx + 1.1, by + 2]], stahl, 0.75); if (nacht) { const a = 0.45 + 0.55 * Math.abs(Math.sin(z * 1.6 + q)); p.kreis(mx, by - hr * 1.06, 1.3, 1.3, "#FF5A4D", a); p.kreis(mx, by - hr * 1.06, 4, 4, "#FF5A4D", a * 0.25); } }
    for (const q of [-0.5, 0.5]) p.kasten(tx + q * tb - 0.6, by - th, 1.2, th + 2, stahl, 1);
    const felder = Math.round(th / tb / 1.1); for (let i = 0; i < felder; i++) { const a = by - th * i / felder, b = by - th * (i + 1) / felder; p.strich([[tx - tb / 2, a], [tx + tb / 2, b]], stahl, 0.8, 0.7); p.strich([[tx + tb / 2, a], [tx - tb / 2, b]], stahl, 0.8, 0.7); p.kasten(tx - tb / 2, b, tb, 0.8, stahl, 0.9); }
    if (!flug) for (const v of [0.42, 0.68, 0.86]) if (v < (M.turm || 0.93)) p.kasten(Math.min(tx, rx), by - hr * v, Math.abs(tx - rx), 1.5, stahl, 0.95);
    p.eck([[rx - hr * 0.3, by + 5], [rx - hr * 0.2, by - 1], [rx + hr * 0.2, by - 1], [rx + hr * 0.3, by + 5]], misch(stahl, "#1A2230", 0.55), 1);
    p.kasten(rx - hr * 0.075, by - hr * 0.036, hr * 0.15, hr * 0.036, misch(stahl, "#0E1420", 0.35), 1);
  }

  /* Rauch hinter der Rakete */
  const wolke = misch(misch("#F2F4F8", rand, 0.22), "#39435A", nacht * 0.55);
  if (o.rauch > 0 && by < H + 140) {
    const r = wuerfel(99), n = Math.min(120, Math.round(o.rauch * 34));
    for (let i = 0; i < n; i++) { const alt = o.rauch - i / 34, seite = r() > 0.5 ? 1 : -1, v = r(), g = hr * (0.03 + 0.07 * Math.min(1, alt / 2.4)) * (0.7 + r()), x = rx + seite * hr * (0.12 + 0.42 * v) * Math.pow(alt, 0.62), y = by - hr * 0.02 - hr * 0.075 * r() * Math.pow(alt, 0.9), heiss = kl(1 - alt * 0.9) * feuer; p.kreis(x, y, g * 1.25, g, misch(wolke, "#FFB46A", heiss), kl(0.34 - alt * 0.035, 0.03, 0.34)); }
  }
  if (flug > 0) { const r = wuerfel(41), bis = Math.min(H + 30, by), n = 46; for (let i = 0; i < n; i++) { const u = i / n, y = ry + hr * 0.3 + (bis - ry) * u; if (y > H + 30) break; p.kreis(rx + (r() - 0.5) * hr * (0.05 + 0.2 * u) + Math.sin(z * 0.6 + i) * u * 3, y, hr * (0.035 + 0.13 * u) * (0.8 + r() * 0.5), hr * (0.05 + 0.1 * u), misch("#FFD9A6", wolke, u * 3), 0.2 * (1 - u * 0.75) * (1 - weg * 0.6)); } }

  /* Feuer */
  if (feuer > 0) {
    const f = feuer * (0.92 + 0.08 * Math.sin(z * 47) + 0.05 * Math.sin(z * 83)), l = hr * (0.42 + 0.5 * flug), duesen = (M.seiten || []).filter(b => b.feuer !== false).map(b => [b.x, b.d]).concat(M.kernfeuer === false ? [] : [[0, M.d]]);
    for (let i = 26; i > 0; i--) p.kreis(rx, ry + hr * 0.1, hr * 0.028 * i, hr * 0.024 * i, "#FFB15C", 0.016 * f);
    for (const [bx, bd] of duesen) for (const [c, a, b, len] of [["#FF7A2E", 0.35, 1.25, 1], ["#FFB347", 0.7, 0.92, 0.74], ["#FFF3C9", 0.95, 0.6, 0.48]]) {
      const x = rx + bx * br, w = bd / 2 * br * b * (1 + weg * 0.7), y1 = ry + l * len * f * (flug || !(by < H) ? 1 : 0.4), q = []; for (let i = 0; i <= 8; i++) { const v = i / 8; q.push([x + w * (1 + 0.35 * Math.sin(v * 3.1)) * (1 - v * v), ry + (y1 - ry) * v]); } for (let i = 8; i >= 0; i--) q.push([2 * x - q[i][0], q[i][1]]); p.eck(q, c, a);
    }
  }

  /* Rakete */
  const licht = u => 0.5 + 0.62 * Math.exp(-Math.pow((u - 0.66) / 0.27, 2)), toene = (c, u) => { const l = licht(u) + feuer * 0.05, g = misch(misch(c, rand, 0.1 * (1 - nacht)), "#0A1222", nacht * 0.08); return l < 1 ? misch(g, "#050912", (1 - l) * 0.92) : misch(g, "#FFFFFF", (l - 1) * 1.6); };
  const X = x => rx + zuck + x * br, Y = y => ry - y * k;
  const rohr = (x, y0, y1, d0, d1, c) => { const n = Math.max(6, Math.round(Math.max(d0, d1) * br / 1.3)); for (let i = 0; i < n; i++) { const a = i / n - 0.5, b = (i + 1) / n - 0.5 + 0.06 / n; p.eck([[X(x + a * d0), Y(y0)], [X(x + a * d1), Y(y1)], [X(x + b * d1), Y(y1)], [X(x + b * d0), Y(y0)]], toene(c, (i + 0.5) / n), 1); } };
  const kuppe = (x, y0, y1, d, c, spitz) => { const n = Math.max(8, Math.round(d * br / 1.1)), hoch = u => y0 + (y1 - y0) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), spitz ? 1.15 : 1.9)), spitz ? 1 : 0.62); for (let i = 0; i < n; i++) { const a = i / n, b = Math.min(1, (i + 1.06) / n); p.eck([[X(x + (a - 0.5) * d), Y(y0)], [X(x + (a - 0.5) * d), Y(hoch(a))], [X(x + (b - 0.5) * d), Y(hoch(b))], [X(x + (b - 0.5) * d), Y(y0)]], toene(c, (i + 0.5) / n), 1); } };
  const plan = f => p.eck(f.punkte.map(([x, y]) => [X(x), Y(y)]), toene(f.farbe, 0.45), 1);
  (M.hinten || []).forEach(plan);
  (M.seiten || []).forEach(b => { rohr(b.x, 0, b.y1, b.d, b.d1 || b.d, b.farbe); kuppe(b.x, b.y1, b.y2, b.d1 || b.d, b.kappe || b.farbe, b.spitz !== false); if (b.fuss) rohr(b.x, 0, b.y1 * 0.09, b.d, b.d, b.fuss); });
  M.teile.forEach(([y0, y1, d0, d1, c]) => rohr(0, y0, y1, d0, d1, c));
  kuppe(0, M.nase[0], M.nase[1], M.nase[2], M.nase[3], M.nase[4]);
  (M.vorne || []).forEach(plan);

  /* Dampf vom Tanken */
  if (o.dampf > 0) { const r = wuerfel(61); for (let i = 0; i < 26; i++) { const v = (r() + z * 0.11) % 1, y = (i % 2 ? 0.62 : 0.3) + 0.05 * r(); p.kreis(rx + (o.x > 0.5 ? 1 : -1) * (M.d / 2 * br + v * hr * 0.22), by - hr * y + v * hr * 0.09, 1.5 + v * hr * 0.055, 1.2 + v * hr * 0.035, "#FFFFFF", o.dampf * 0.2 * (1 - v)); } for (let i = 0; i < 16; i++) { const v = (r() + z * 0.07) % 1; p.kreis(rx + (i % 2 ? 1 : -1) * v * hr * 0.32, by - 2 - r() * 4, 3 + v * hr * 0.05, 2 + v * hr * 0.025, "#FFFFFF", o.dampf * 0.16 * (1 - v)); } }

  /* Schatten, damit Text lesbar bleibt */
  if (o.links) for (let x = 0; x < W * 0.72; x += 2) p.kasten(x, 0, 2, H, "#050914", o.links * Math.pow(1 - x / (W * 0.72), 1.3));
  if (o.drunter) for (let y = 2 * Math.round(H * (o.drunter - 0.07) / 2); y < H; y += 2) p.kasten(0, y, W, 2, "#070B16", 0.82 * kl((y - H * (o.drunter - 0.07)) / (H * 0.07)));
}

// Grobe Bauformen in Metern. Keine Aufschriften, keine Logos.
function modellFuer(name) {
  const w = "#EEF1F5", g = "#C9D0D8", s = "#23272E", n = String(name || ""), st = "#BCC4CC";
  const seiten = (anzahl, x, y1, y2, d, farbe, mehr) => (anzahl > 1 ? [-1, 1] : [1]).map(q => Object.assign({ x: q * x, y1, y2, d, farbe }, mehr));
  const einfach = (h, d, c, nase, mehr) => Object.assign({ h, d, teile: [[0, h * 0.56, d, d, c], [h * 0.56, h * 0.6, d, d, s], [h * 0.6, h * 0.76, d, d, c]], nase: [h * 0.76, h, nase || d * 1.15, c] }, mehr);
  if (/falcon heavy/i.test(n)) return { h: 70, d: 3.7, breit: 1.35, teile: [[0, 41, 3.7, 3.7, w], [41, 47, 3.7, 3.7, s], [47, 57, 3.7, 3.7, w]], nase: [57, 70, 5.2, w], seiten: seiten(2, 4.1, 42, 48, 3.7, w) };
  if (/falcon/i.test(n)) return { h: 70, d: 3.7, breit: 1.45, teile: [[0, 41, 3.7, 3.7, w], [0, 3, 4.1, 3.9, s], [41, 47, 3.7, 3.7, s], [47, 57, 3.7, 3.7, w]], nase: [57, 70, 5.2, w], vorne: [{ farbe: s, punkte: [[-2.5, 0], [-1.6, 10], [-1.1, 0]] }, { farbe: s, punkte: [[2.5, 0], [1.6, 10], [1.1, 0]] }] };
  if (/starship|super heavy/i.test(n)) return { h: 121, d: 9, breit: 1.25, turm: 1.12, teile: [[0, 69, 9, 9, st], [69, 72, 9, 9, "#4A5058"], [72, 106, 9, 9, st]], nase: [106, 121, 9, st], hinten: [{ farbe: "#30353D", punkte: [[-4, 74], [-7.6, 76], [-7.6, 86], [-4, 92]] }, { farbe: "#30353D", punkte: [[4, 74], [7.6, 76], [7.6, 86], [4, 92]] }, { farbe: "#30353D", punkte: [[-4, 106], [-6.6, 107], [-5.4, 113], [-3, 115]] }, { farbe: "#30353D", punkte: [[4, 106], [6.6, 107], [5.4, 113], [3, 115]] }, { farbe: "#6A727C", punkte: [[-4, 64], [-6.4, 64], [-6.4, 67], [-4, 67]] }, { farbe: "#6A727C", punkte: [[4, 64], [6.4, 64], [6.4, 67], [4, 67]] }] };
  if (/electron|haste/i.test(n)) return einfach(18, 1.25, "#2B2F37", 1.35, { breit: 1.5 });
  if (/new glenn/i.test(n)) return einfach(98, 7, w, 7.2, { breit: 1.3 });
  if (/ariane/i.test(n)) return { h: 60, d: 5.4, breit: 1.3, teile: [[0, 33, 5.4, 5.4, w], [33, 36, 5.4, 5.4, g], [36, 42, 5.4, 5.4, w]], nase: [42, 60, 5.4, w], seiten: seiten(2, 4.7, 14, 19, 3.4, w, { kappe: g }) };
  if (/vega|avio/i.test(n)) return { h: 35, d: 3.4, breit: 1.35, teile: [[0, 13, 3.4, 3.4, w], [13, 14, 3.4, 2.5, g], [14, 22, 2.5, 2.5, w], [22, 25, 2.5, 3.3, g]], nase: [25, 35, 3.3, w] };
  if (/soyuz|sojus/i.test(n)) return { h: 46, d: 2.7, breit: 1.45, teile: [[0, 27, 2.7, 2.9, g], [27, 29, 2.7, 2.7, "#7A828C"], [29, 36, 2.7, 2.7, g]], nase: [36, 46, 3.6, w], seiten: seiten(2, 2.6, 14, 19.5, 2.7, "#AEB6BE", { d1: 1.9, fuss: "#D77A3A" }) };
  if (/proton|angara/i.test(n)) return { h: 58, d: 4.1, breit: 1.3, teile: [[0, 40, 4.1, 4.1, w], [40, 43, 4.1, 4.1, g]], nase: [43, 58, 5, w], seiten: seiten(2, 3.8, 22, 26, 3, w) };
  if (/^h3|^h-?ii/i.test(n)) { const f = Number((n.match(/-\d(\d)/) || [])[1] || 0); return { h: 58, d: 5.2, breit: 1.25, teile: [[0, 37, 5.2, 5.2, "#D8843A"], [37, 40, 5.2, 5.2, w], [40, 45, 5.2, 5.2, w]], nase: [45, 58, 5.2, w], seiten: f ? seiten(2, 4.2, 12, 16, 2.6, w) : [] }; }
  if (/vulcan/i.test(n)) return { h: 62, d: 5.4, breit: 1.25, teile: [[0, 33, 5.4, 5.4, w], [3, 9, 5.4, 5.4, "#B8352F"], [33, 47, 5.4, 5.4, g]], nase: [47, 62, 5.4, w], seiten: seiten(2, 3.7, 18, 22, 1.7, w) };
  if (/atlas/i.test(n)) return { h: 60, d: 3.8, breit: 1.35, teile: [[0, 32, 3.8, 3.8, "#A9653F"], [32, 45, 3.8, 3.8, w]], nase: [45, 60, 5, w], seiten: seiten(2, 2.9, 15, 18, 1.6, w) };
  if (/sls|space launch system/i.test(n)) return { h: 98, d: 8.4, breit: 1.15, teile: [[0, 62, 8.4, 8.4, "#D07F3C"], [62, 70, 8.4, 5.2, w], [70, 84, 5.2, 5.2, w]], nase: [84, 98, 5, w, true], seiten: seiten(2, 6.3, 48, 54, 3.7, w) };
  if (/lvm|gslv|pslv/i.test(n)) return { h: 44, d: 4, breit: 1.3, teile: [[0, 24, 4, 4, w], [24, 27, 4, 4, "#8E3B34"], [27, 33, 4, 4, w]], nase: [33, 44, 5, w], seiten: seiten(2, 3.8, 17, 21, 3.2, w, { fuss: "#8E3B34" }) };
  if (/(long march|chang ?zheng) ?-?(5|7|3b|3c|2f|8|10)/i.test(n)) return { h: 55, d: 4.4, breit: 1.25, teile: [[0, 33, 4.4, 4.4, w], [33, 35, 4.4, 4.4, "#3F6FB5"], [35, 42, 4.4, 4.4, w]], nase: [42, 55, 4.9, w], seiten: seiten(2, 3.8, 22, 27, 2.9, w, { fuss: "#3F6FB5" }) };
  if (/long march|chang ?zheng/i.test(n)) return einfach(46, 3.4, w, 3.6, { breit: 1.35 });
  if (/zhuque|tianlong|nova|neutron/i.test(n)) return einfach(62, 4.4, st, 4.8, { breit: 1.3 });
  return einfach(32, 2.2, w, 2.4, { breit: 1.4 });
}

// Sonnenhöhe in Grad, auf etwa ein Grad genau. Reicht für die Himmelsfarbe.
function sonnenhoehe(ms, breite, laenge) {
  const g = Math.PI / 180, d = ms / 864e5 - 10957.5, m = (357.529 + 0.98560028 * d) * g, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(m) + 0.02 * Math.sin(2 * m)) * g, e = 23.439 * g;
  const dek = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), stern = (280.4606 + 360.9856473 * d + laenge) * g;
  return Math.asin(Math.sin(breite * g) * Math.sin(dek) + Math.cos(breite * g) * Math.cos(dek) * Math.cos(stern - ra)) / g;
}
function landFuer(ort) {
  const t = String(ort || "");
  if (/vandenberg|kodiak|mahia|semnan|shahrud|sohae|esrange/i.test(t)) return "huegel";
  if (/baikonur|jiuquan|taiyuan|dongfeng|xichang|corn ranch|van horn|woomera|koonibba|mojave/i.test(t)) return "wueste";
  if (/plesetsk|vostochny|svobodn|yasny/i.test(t)) return "wald";
  if (/guiana|kourou|alc[aâ]ntara/i.test(t)) return "dschungel";
  return "kueste";
}

const LL = "https://ll.thespacedevs.com/", WEGE = [LL + "2.3.0/launches/upcoming/?format=json&limit=25&mode=normal", LL + "2.2.0/launch/upcoming/?format=json&limit=25"];
const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.78), GOLD = new Color("#FFD27A");
const STATUS = { 1: ["Startklar", "#4ADE80"], 2: ["Termin offen", "#FB923C"], 5: ["Angehalten", "#F87171"], 6: ["Fliegt gerade", "#60A5FA"], 8: ["Unbestätigt", "#FACC15"] };
const ZWECK = { "Communications": "Kommunikation", "Earth Science": "Erdbeobachtung", "Government/Top Secret": "Militär/Geheim", "Human Exploration": "Bemannte Raumfahrt", "Resupply": "Versorgungsflug", "Test Flight": "Testflug", "Navigation": "Navigation", "Astrophysics": "Astrophysik", "Planetary Science": "Planetenforschung", "Lunar Exploration": "Mondmission", "Heliophysics": "Sonnenforschung", "Dedicated Rideshare": "Sammelflug", "Tourism": "Tourismus", "Technology": "Technik", "Space Situational Awareness": "Weltraumüberwachung" };
const LAND = { USA: "USA", CHN: "China", JPN: "Japan", NZL: "Neuseeland", IND: "Indien", RUS: "Russland", KAZ: "Kasachstan", GUF: "Französisch-Guayana", NOR: "Norwegen", KOR: "Südkorea", IRN: "Iran", ISR: "Israel", AUS: "Australien", GBR: "Großbritannien", PRK: "Nordkorea", BRA: "Brasilien", SWE: "Schweden", DEU: "Deutschland" };
const BAHN = { LEO: "Erdnahe Bahn", SSO: "Sonnensynchrone Bahn", GTO: "Richtung Geostationär", GEO: "Geostationäre Bahn", ISS: "Zur ISS", PO: "Polare Bahn", MEO: "Mittlere Bahn", Sub: "Kurzer Sprung ins All", TLI: "Zum Mond", LO: "Mondbahn", "Mars TMI": "Zum Mars" };
const TAGE = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."], MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/* ---------- DATEN ---------- */

async function ladeDaten() {
  const alt = lies("raketen");
  if (alt && (jetzt - alt.zeit < 15 * MIN || (aktion() && jetzt - alt.zeit < 12 * STD))) return alt;
  for (const weg of WEGE) {
    try {
      const a = await hole(weg);
      if (!a || !Array.isArray(a.results) || !a.results.length) throw new Error("keine Starts");
      const neu = { zeit: jetzt, starts: a.results.map(kurz) };
      schritte.push("Quelle " + weg.slice(LL.length, LL.length + 5)); merke("raketen", neu);
      return neu;
    } catch (e) { schritte.push(weg.slice(LL.length, LL.length + 5) + ": " + e.message); if (e.code === 429) break; }   // nur 15 Abfragen je Stunde frei
  }
  if (alt) return alt;
  throw new Error("Die Datenquelle antwortet nicht. Nächster Versuch in 10 Minuten.");
}
// Nur das Nötige, für beide Fassungen der Quelle gleich
function kurz(s) {
  const teile = String(s.name || "").split(" | "), pad = s.pad || {}, ort = pad.location || {}, k = (s.rocket && s.rocket.configuration) || {}, m = s.mission || {}, b = s.image || null;
  const land = LAND[ort.country_code || (pad.country && pad.country.alpha_3_code) || pad.country_code] || "", platz = String(ort.name || pad.name || "").split(",")[0].trim();
  return {
    id: String(s.slug || s.id || s.name), rakete: k.name || teile[0], nutzlast: teile[1] || m.name || "", zweck: ZWECK[m.type] || "", bahn: (m.orbit && BAHN[m.orbit.abbrev]) || "",
    ort: [platz, land].filter(Boolean).join(", "), platz: String(ort.name || ""), breite: Number(pad.latitude) || 0, laenge: Number(pad.longitude) || 0,
    status: s.status ? s.status.id : 0, zeit: Date.parse(s.net), genau: s.net_precision && s.net_precision.id != null ? s.net_precision.id : (s.status && s.status.id === 1 ? 1 : 5),   // 0 Sekunde, 1 Minute, 2 Stunde, bis 5 Tag, 6 Woche, 7 Monat
    live: s.webcast_live === true, link: s.slug ? "https://spacelaunchnow.app/launch/" + s.slug : "", foto: typeof b === "string" ? b : b ? b.thumbnail_url || b.image_url || "" : "", von: (b && b.credit) || "",
  };
}
function auswahl(d) {
  const ohne = OHNE_STARLINK || /ohne\s*starlink/i.test(String(args.widgetParameter || ""));
  return d.starts.filter(s => STATUS[s.status] && !isNaN(s.zeit) && s.zeit > jetzt - 6 * STD && !(ohne && /starlink/i.test(s.nutzlast))).sort((a, b) => a.zeit - b.zeit);
}

function zwei(n) { return String(n).padStart(2, "0"); }
// Zeigt nur so viel, wie wirklich feststeht: keine erfundene Uhrzeit
function termin(s, knapp) {
  const d = new Date(s.zeit);
  if (s.genau <= 2) { const t = TAGE[d.getDay()] + " " + zwei(d.getDate()) + "." + zwei(d.getMonth() + 1) + ".", u = (s.genau === 2 ? "ca. " : "") + zwei(d.getHours()) + ":" + zwei(d.getMinutes()); return knapp ? t + " " + u : t + ", " + u + " Uhr"; }
  const t = zwei(d.getUTCDate()) + "." + zwei(d.getUTCMonth() + 1) + ".";
  return s.genau <= 5 ? TAGE[d.getUTCDay()] + " " + t : s.genau === 6 ? "Woche um " + t : s.genau === 7 ? "im " + MONATE[d.getUTCMonth()] : String(d.getUTCFullYear());
}
function rest(ms) { const t = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return t ? t + (t === 1 ? " Tag " : " Tage ") + h + " Std." : h ? h + " Std. " + m + " Min." : m + " Min."; }
function fliegt(s, ms) { return s.status === 6 || (s.status === 1 && s.genau <= 1 && ms >= s.zeit && ms < s.zeit + 8 * 6e4); }

/* ---------- WIDGET ---------- */

function kappen(t, n) { return t.length <= n ? t : t.slice(0, n - 1).replace(/[\s,]+\S{0,3}$/, "") + "…"; }

function stift(c, m) {
  const f = (h, a) => new Color(h, Math.max(0, Math.min(1, a))), P = ([x, y]) => new Point(x * m, y * m);
  const weg = (q, zu) => { const w = new Path(); q.forEach((a, i) => (i ? w.addLine(P(a)) : w.move(P(a)))); if (zu) w.closeSubpath(); c.addPath(w); };
  return {
    eck(q, h, a) { c.setFillColor(f(h, a)); weg(q, true); c.fillPath(); },
    kreis(x, y, rx, ry, h, a) { c.setFillColor(f(h, a)); c.fillEllipse(new Rect((x - rx) * m, (y - ry) * m, 2 * rx * m, 2 * ry * m)); },
    kasten(x, y, b, h0, h, a) { if (b <= 0 || h0 <= 0) return; c.setFillColor(f(h, a)); c.fillRect(new Rect(x * m, y * m, b * m, h0 * m)); },
    strich(q, h, a, d) { c.setStrokeColor(f(h, a)); c.setLineWidth(d * m); weg(q); c.strokePath(); },
  };
}
function male(s, f, B, H) {
  const m = Math.min(2, Math.sqrt(480000 / (B * H))), c = new DrawContext(); c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  const oben = [f === "hoch", f === "large"], hs = oben[0] ? H * 0.5 : oben[1] ? H * 0.6 : H, los = fliegt(s, jetzt);
  szene(stift(c, m), B, H, {
    modell: modellFuer(s.rakete), land: landFuer(s.platz), sonne: sonnenhoehe(s.zeit, s.breite, s.laenge), saat: 5 + s.id.length * 7 + s.id.charCodeAt(0), x: f === "small" ? 0.8 : f === "medium" ? 0.71 : 0.82, boden: hs / H * (hs === H ? 0.87 : 0.94), hoehe: hs * (los ? 0.5 : hs === H ? 0.8 : 0.78),
    dampf: s.genau <= 1 && s.zeit - jetzt < 2 * STD && !los ? 1 : 0, flug: los ? 0.3 : 0, mitflug: hs / H * 0.5, feuer: los ? 1 : 0, rauch: los ? 4 : 0, links: 0.55, drunter: hs === H ? 0 : hs / H,
  });
  return c.getImage();
}

async function baueWidget(f) {
  const d = await ladeDaten(), alle = auswahl(d), w = new ListWidget();
  if (!alle.length) { w.backgroundColor = new Color("#0A1332"); schreib(w, "Gerade ist kein Start gemeldet.", Font.systemFont(14), WEISS, 0.8, 3); w.refreshAfterDate = new Date(jetzt + 60 * MIN); return w; }
  const z = zustand({ wahl: "" }, 10), a = aktion() || "", st = z.wert;
  if (a.startsWith("start-")) st.wahl = a.slice(6);
  z.sichern();
  const nr = Math.max(0, alle.findIndex(s => s.id === st.wahl)), s = alle[nr], erster = alle[0], ms = s.zeit - jetzt;
  // Neu malen: alle 30 Minuten, zum Tanken 2 Stunden vorher, beim Start und wenn er vorbei ist
  const wann = [jetzt + 30 * MIN, erster.genau <= 2 && erster.zeit - 2 * STD, erster.genau <= 2 && erster.zeit + 20000, erster.genau <= 2 && erster.zeit + 9 * MIN, nr && jetzt + 11 * MIN].filter(t => t && t > jetzt);
  w.refreshAfterDate = new Date(Math.max(Math.min(...wann), jetzt + 1 * MIN));

  if (f === "accessoryInline") { w.addText(erster.rakete + " " + termin(erster, true)); return w; }
  if (f === "accessoryCircular") { w.addAccessoryWidgetBackground = true; const t = w.addText(erster.zeit > jetzt ? rest(erster.zeit - jetzt).split(" ").slice(0, 2).join(" ") : "Start"); t.font = Font.boldSystemFont(14); t.centerAlignText(); t.minimumScaleFactor = 0.6; return w; }
  if (f === "accessoryRectangular") { [[erster.rakete, Font.boldSystemFont(15)], [erster.nutzlast, Font.systemFont(13)], [termin(erster, true), Font.systemFont(13)]].forEach(([t, schrift]) => { const q = w.addText(t || " "); q.font = schrift; q.lineLimit = 1; q.minimumScaleFactor = 0.7; }); return w; }

  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand, klein = f === "small", mittel = f === "medium", hoch = f === "hoch";
  w.backgroundImage = male(s, f, B, H); w.setPadding(rand, rand, rand, rand);
  const zeile = (ziel, was) => { const q = ziel.addStack(); q.centerAlignContent(); was(q); q.addSpacer(); return q; };
  const los = fliegt(s, jetzt), [wort, farbe] = STATUS[los ? 6 : s.status];
  const hs = hoch ? H * 0.5 : f === "large" ? H * 0.6 : H, o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, hs - (klein || mittel ? 2 * rand : rand + 14));
  zeile(o, q => schreib(q, s.rakete, Font.boldSystemFont(klein ? 17 : hoch ? 28 : mittel ? (H < 160 ? 17 : 20) : 24), WEISS, 0.6));
  if (!klein) zeile(o, q => schreib(q, kappen(s.nutzlast || " ", mittel ? 34 : 32), Font.mediumSystemFont(hoch ? 15 : 13), WEISS, 0.7).textOpacity = 0.9);
  if (!klein) { o.addSpacer(mittel ? (H < 160 ? 1 : 5) : 8); zeile(o, q => { const p = q.addStack(); p.setPadding(2, 8, 2, 8); p.cornerRadius = 8; p.backgroundColor = new Color(s.live ? "#EF4444" : farbe); schreib(p, s.live ? "Live" : wort, Font.boldSystemFont(10), new Color(s.live ? "#FFFFFF" : "#07101E")); }); }
  o.addSpacer();
  const gross = klein ? 19 : mittel ? (H < 160 ? 20 : 26) : hoch ? 38 : 32;
  if (los) zeile(o, q => schreib(q, "Abgehoben", Font.boldSystemFont(gross), GOLD));
  else if (s.genau <= 2 && ms > 0 && ms < TAG) {   // läuft auf dem Home-Bildschirm von selbst jede Sekunde weiter
    const q = o.addStack(), t = q.addDate(new Date(s.zeit)); t.applyTimerStyle(); t.font = Font.boldMonospacedSystemFont(gross); t.textColor = GOLD; t.lineLimit = 1; t.minimumScaleFactor = 0.6; t.leftAlignText(); q.addSpacer();
  } else zeile(o, q => schreib(q, s.genau > 2 ? termin(s) : ms <= 0 ? (klein ? "Jetzt" : "Startzeit erreicht") : rest(ms), Font.boldSystemFont(gross - (ms <= 0 && !klein ? 10 : 4)), GOLD, 0.6));
  if (s.genau <= 2 || klein) zeile(o, q => schreib(q, klein ? termin(s, true) : termin(s), Font.semiboldSystemFont(klein ? 11 : hoch ? 16 : 13), WEISS, 0.7));
  if (klein) return w;
  if (mittel) {
    const q = o.addStack(); q.centerAlignContent(); schreib(q, s.ort, Font.systemFont(11), GRAU, 0.7); q.addSpacer(); q.addSpacer(6);
    const bis = Math.min(alle.length, 10), k = i => "start-" + alle[i].id, dunkel = new Color("#000000", 0.45);
    knopf(q, "chevron.left", "Vorheriger Start", nr ? k(nr - 1) : "", 28, !nr); q.addSpacer(6); knopf(q, "chevron.right", "Nächster Start", nr < bis - 1 ? k(nr + 1) : "", 28, nr >= bis - 1, dunkel);
    return w;
  }
  zeile(o, q => schreib(q, s.ort, Font.systemFont(12), GRAU, 0.7));
  if (hoch) { o.addSpacer(3); zeile(o, q => schreib(q, [s.zweck, s.bahn].filter(Boolean).join(", ") || " ", Font.systemFont(12), GRAU, 0.7)); }
  w.addSpacer(14);
  const platz = H - hs - rand, n = Math.min(alle.length, Math.floor((platz + 2) / 31)), von = Math.max(0, Math.min(nr - n + 1, alle.length - n));
  const zeilen = alle.slice(von, von + n);
  zeilen.forEach((x, i) => {
    if (i) w.addSpacer((platz - n * 29) / Math.max(1, n - 1));
    const q = w.addStack(), dran = x.id === s.id; q.size = new Size(innen, 29); q.centerAlignContent(); q.cornerRadius = 9; q.setPadding(0, 8, 0, 8); tippbar(q, x.rakete + " zeigen", "start-" + x.id, new Color("#FFFFFF", dran ? 0.16 : 0.01));
    const p = q.addStack(); p.size = new Size(7, 7); p.cornerRadius = 3.5; p.backgroundColor = new Color(STATUS[x.status][1]); q.addSpacer(8);
    schreib(q, kappen(x.rakete + (x.nutzlast ? ", " + x.nutzlast : ""), Math.floor((innen - 142) / 6.7)), Font.mediumSystemFont(13), WEISS, 0.85); q.addSpacer();
    const t = q.addStack(); t.size = new Size(108, 20); t.centerAlignContent(); t.addSpacer(); schreib(t, termin(x, true), Font.systemFont(13), GRAU, 0.8);
  });
  return w;
}

/* ---------- GROSSE ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  let alle;
  try { alle = auswahl(await ladeDaten()); } catch (e) { const a = new Alert(); a.title = "Keine Daten"; a.message = String(e) + "\n\n" + technik().join("\n"); a.addAction("OK"); await a.presentAlert(); return; }
  const v = new WebView(), helfer = [szene, modellFuer, sonnenhoehe, landFuer, termin, rest, zwei, fliegt].map(String).join("\n");
  v.shouldAllowRequest = r => { if (/^https:\/\/spacelaunchnow\.app/.test(r.url)) { Safari.open(r.url); return false; } return true; };
  await v.loadHTML(SEITE().replace("__DATEN__", () => JSON.stringify(alle)).replace("__STATUS__", () => JSON.stringify(STATUS)).replace("__TAGE__", () => JSON.stringify(TAGE)).replace("__MONATE__", () => JSON.stringify(MONATE)).replace("__TECHNIK__", () => JSON.stringify(technik())).replace("__HELFER__", () => helfer));
  await v.present(true);
}

function SEITE() { return String.raw`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}body{background:#070b16;color:#fff;font:15px/1.4 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none}
#b{position:relative;height:66vh;min-height:430px;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y}
#t{position:absolute;left:20px;right:20px;top:calc(18px + env(safe-area-inset-top));pointer-events:none;text-shadow:0 1px 10px #0008}h1{font-size:34px;line-height:1.1}#n{font-size:17px;margin-top:4px;max-width:62%}
#c{font-size:42px;font-weight:700;color:#ffd27a;font-variant-numeric:tabular-nums;letter-spacing:-.5px;margin-top:14px}#w{font-weight:600}
#k{position:absolute;left:20px;right:20px;bottom:18px;display:flex;gap:10px;align-items:center}button,a.k{font:600 15px/1 inherit;font-family:inherit;color:#fff;background:#0009;border:0;border-radius:22px;height:44px;padding:0 18px;text-decoration:none;display:grid;place-items:center}#s{background:#ffd27a;color:#1a1204;margin-right:auto}
main{padding:20px 20px calc(30px + env(safe-area-inset-bottom));max-width:640px;margin:auto}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px}dt{color:#ffffffa0}figure{margin:20px 0;border-radius:16px;overflow:hidden;background:#fff1}figure img{display:block;width:100%;max-height:360px;object-fit:cover}figcaption{font-size:12px;color:#ffffffa0;padding:8px 12px}
.r{justify-items:stretch;display:grid;grid-template-columns:8px 1fr auto;gap:10px;align-items:center;width:100%;height:auto;min-height:48px;padding:8px 12px;border-radius:12px;background:none;text-align:left;font-weight:500;line-height:1.3}.r.an{background:#fff2}.r i{width:8px;height:8px;border-radius:4px}.r span{color:#ffffffa8;font-weight:400;white-space:nowrap}
footer{font-size:12px;color:#ffffff90;margin-top:20px}summary{padding:8px 0;min-height:36px}#te p{margin:4px 0}
</style></head><body><div id="b"><canvas id="a"></canvas><div id="t"><h1 id="r"></h1><div id="n"></div><div id="c"></div><div id="w"></div></div><div id="k"><button id="s">Start abspielen</button><button id="v" aria-label="Vorheriger Start">‹</button><button id="x" aria-label="Nächster Start">›</button></div></div>
<main><dl id="d"></dl><figure id="f" hidden><img alt=""><figcaption></figcaption></figure><div id="l"></div><footer>Daten: Launch Library 2, thespacedevs.com. Der Himmel ist aus dem Sonnenstand am Startplatz zur Startzeit berechnet. Die Rakete ist eine grobe Zeichnung ihres Typs.<details><summary>Technik</summary><div id="te"></div></details></footer></main><script>
const D=__DATEN__,STATUS=__STATUS__,TAGE=__TAGE__,MONATE=__MONATE__,TECHNIK=__TECHNIK__,$=i=>document.getElementById(i);
__HELFER__
let nr=0,los=0,ton=null,W=0,H=0;const c=$('a').getContext('2d',{alpha:false}),dpr=Math.min(2,devicePixelRatio||1);
const p={eck(q,f,a){c.globalAlpha=Math.min(1,a);c.fillStyle=f;c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.fill()},kreis(x,y,rx,ry,f,a){if(a<=0||rx<=0||ry<=0)return;c.globalAlpha=Math.min(1,a);c.fillStyle=f;c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill()},kasten(x,y,b,h,f,a){c.globalAlpha=Math.max(0,Math.min(1,a));c.fillStyle=f;c.fillRect(x,y,b,h)},strich(q,f,a,d){c.globalAlpha=a;c.strokeStyle=f;c.lineWidth=d;c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}};
function mass(){W=$('b').clientWidth;H=$('b').clientHeight;$('a').width=W*dpr;$('a').height=H*dpr;c.setTransform(dpr,0,0,dpr,0,0)}
const zeile=(k,v)=>{if(!v)return;const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=k;b.textContent=v;$('d').append(a,b)};
function zeig(){const s=D[nr];los=0;stumm();$('s').textContent='Start abspielen';$('r').textContent=s.rakete;$('n').textContent=s.nutzlast;$('w').textContent=termin(s);$('d').replaceChildren();zeile('Status',STATUS[s.status][0]);zeile('Ort',s.ort);zeile('Zweck',s.zweck);zeile('Ziel',s.bahn);const h=sonnenhoehe(s.zeit,s.breite,s.laenge);zeile('Himmel',s.genau>2?'':h<-12?'Nacht':h<0?'Dämmerung':h<10?'Tiefe Sonne':'Tag');
 const f=$('f');f.hidden=true;if(s.foto){const i=f.querySelector('img');i.onload=()=>{f.hidden=false};i.onerror=()=>{f.hidden=true};i.src=s.foto;f.querySelector('figcaption').textContent='Foto'+(s.von?': '+s.von:'')}
 [...$('l').children].forEach((e,i)=>e.classList.toggle('an',i===nr));$('v').style.opacity=nr?1:.35;$('x').style.opacity=nr<D.length-1?1:.35}
D.forEach((s,i)=>{const e=document.createElement('button');e.className='r';e.innerHTML='<i></i><b></b><span></span>';e.children[0].style.background=STATUS[s.status][1];e.children[1].textContent=s.rakete+(s.nutzlast?', '+s.nutzlast:'');e.children[1].style.fontWeight=500;e.children[2].textContent=termin(s,true);e.onclick=()=>{nr=i;zeig();scrollTo({top:0,behavior:'smooth'})};$('l').append(e)});
$('v').onclick=()=>{if(nr){nr--;zeig()}};$('x').onclick=()=>{if(nr<D.length-1){nr++;zeig()}};
/* Grollen: gefiltertes Rauschen, wird mit dem Abheben laut und dann leiser */
function grollen(){try{const A=window.AudioContext||window.webkitAudioContext,k=new A(),n=k.sampleRate*3,b=k.createBuffer(1,n,k.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=(l+.03*(Math.random()*2-1))/1.03;d[i]=l*4}const q=k.createBufferSource(),f=k.createBiquadFilter(),g=k.createGain(),t=k.currentTime;q.buffer=b;q.loop=true;f.type='lowpass';f.frequency.value=260;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0,t+3);g.gain.linearRampToValueAtTime(.9,t+4.2);g.gain.linearRampToValueAtTime(.7,t+8);g.gain.linearRampToValueAtTime(0,t+17);q.connect(f);f.connect(g);g.connect(k.destination);q.start();ton=k}catch(e){}}
function stumm(){if(ton){ton.close();ton=null}}
$('s').onclick=()=>{if(los){los=0;stumm();$('s').textContent='Start abspielen'}else{los=performance.now();grollen();$('s').textContent='Zurück'}};
const weich=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
function bild(jetztMs){const s=D[nr],z=jetztMs/1000,T=los?(jetztMs-los)/1000-3:0,feuer=los?weich(T+.6):0,flug=los?Math.min(1,Math.pow(Math.max(0,T-1.2)/13,1.9)):0,hh=H*.6;c.save();if(feuer&&flug<.5){const w=2.2*feuer*(1-flug*2);c.translate((Math.random()-.5)*w,(Math.random()-.5)*w)}
 szene(p,W,H,{modell:modellFuer(s.rakete),land:landFuer(s.platz),sonne:sonnenhoehe(s.zeit,s.breite,s.laenge),saat:5+s.id.length*7+s.id.charCodeAt(0),x:.7,boden:.84,hoehe:hh,z,dampf:los?1-feuer:s.zeit-Date.now()<72e5&&s.genau<2?1:.6,flug,feuer,rauch:los?Math.max(0,T+.3):0,mitflug:.12,links:.35});c.restore();c.globalAlpha=1;
 const m=s.zeit-Date.now();$('c').textContent=los?(T<0?'T − '+Math.ceil(-T):'T + '+Math.floor(T)):s.genau>2?'':m<0?(fliegt(s,Date.now())?'Abgehoben':'Startzeit erreicht'):m<864e5?[m/36e5,m/6e4%60,m/1e3%60].map(v=>zwei(Math.floor(v))).join(':'):rest(m);
 if(los&&T>16.5){los=0;stumm();$('s').textContent='Nochmal abspielen'}requestAnimationFrame(bild)}
TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',mass);mass();if(D.length){zeig();requestAnimationFrame(bild)}else $('r').textContent='Gerade ist kein Start gemeldet';
</script></body></html>`; }

await starte(baueWidget, zeigeApp);
