// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: plane;

// MILITÄRRADAR: das nächste Militärflugzeug, das seine Position sendet, auf einem gemalten Radar.
// Für die App Scriptable (iPhone, ab Version 1.8). Wichtig beim Widget: "When Interacting" auf "Run Script".
// Einmal in Scriptable öffnen und Standort und Mitteilungen erlauben.
//
// Daten: adsb.fi und adsb.lol (ODbL), freie Netze von Freiwilligen. Geladen wird immer die weltweite Liste,
// die Entfernung rechnet das iPhone selbst aus. Der Standort wird nirgendwohin geschickt. Karte: Natural Earth (gemeinfrei).

/* ---------- EINSTELLUNGEN ---------- */

// Mitteilung, wenn ein Flugzeug voraussichtlich so nah vorbeikommt (km)
const UMKREIS = 25;
// false = keine Mitteilungen
const MITTEILUNGEN = true;

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-30 00:47";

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

/* ---------- KARTE ---------- */

// Küsten, Staatsgrenzen und Bundesländer als Linienzüge. Quelle: Natural Earth (gemeinfrei), verkleinert mit werkzeuge/karte.py
// Je Zeichenfolge eine Linie: Differenzen von Länge und Breite in Hundertstel Grad, bei "welt" in Zehntel Grad
const KARTE = {
  kueste: "ML4GKbN24H19bdN21oljp-1lD1t2du8I1O1E22M2G1C12D2w1 Oz5AY6r0L1j743G1N17T4mN2b9mt6i85cvdv2lodtbc773l2ngbM12Q3hO1d8ra3O8ie4gU1tj YU4KK7z1efw2jqH14D2oF1I1T2ve5i6I1dG2N16lK29y1R1W1tga2kp6 CS6G-6z4H1B48bF1J10P1ph6mX1U1pA12shakC2gW1I1C24rG16iY3G2V1h UR3YFb5dh6z15L2R15V1A1B1rvC1csA1S2M1ng4K1S1qL1c KH2QTa4G1w2k3kx1g4ey2s9M1imV1iV2tcdlD1p62A1dav3tB1z25snaR1opE21G1P2C1a4w1 Kz2OUa6C1x1W1r9H1aR2h0vqD1W2lA10y1g EkMU7h6ak7gH2nN2L107qhqge3ktS1hy1iI1-1bgv3 MY1A_7pmeiJ2M1N2Z1N1jF10rc5P1U1D2bF2sf1lh19L14R1K1T1K13iaiU1S2je6uG5dO1y1K1pw2 wS1ED8cfflo04b7ly1bflI2F1A1Y16O1w1K15K2fm2w278hf7N1t8R2z1rB1mflbej Y_2YK7H1dx24T1nX21P1bz3G1p0llt9x1uz1plJ1E1J1U13M5R2A27o9M1N1U1hy232uA1I1puc6li3qqw2M2y3p4vd ZoYDbI4qO17y66E1hirL4B5z1pZ3tQ28M1f3dj9F11H2vR2eA1fM3dG1gM10W2py3x2S2J5M3D1S3H2pjy2N2J2qJ23G25M3B2iz1Z1N1K1jU1w1K49K2x1iT1B1H2L1ph28nx1br4F1fu71nZ2jm2w1hE15E301z1D2pfnB10L3x1N2aR37Z3qifB1dB33ejf5Z18f7B2mH12L2hT1J2l1L2w1H3jz3R1D1gB197gw2oW2U1-1O1cE1I1amw1C28I43K4G3H5B2R14x2A1z23siX1gF10X1lH1gry1y1oK4E1K1qy1G1je3-1P3lO2y2C3y1S28K1hdqm8sny10v8tw1qI1nmuo6I1X19L2A23iqG1C1sK18B30N2x1x10neR1hX1ihvJ1y15qm0I2C3F1E14y1ceK10P1m8mppX1r2A1I1w1N2J14J1x1H2hbn6iQ1A1A1n2iU2A2C3X2J1F16lqv6M2qpaS1E16qP1G1M1mvieA1ccW20N1C1ey1y24fomE1y11ibK1ccbG7sG13vZ1X4D29lA15R1L1s0 PX1YyaP3bE3S1_2jP167e-2O1_226gK1eE25ruU1uG5qF1gB1pH24D2fY2O1egdaw1uG2mF18F21niN12gaV148edeM2aB1c2ew2g0ex23aM1d39ml56kA3aM11y1hugW29dmK2w1kqx25X1eI2G11qoqE381ci2mrjtA1g7E1I1adcO2nF1j1fu4gk-2cC23O2L22bx1nY14mv1bB1m2x1k19jH15B1B1D18cdB15G1N2mx4B1J2L1B1sjL1bH14l9fi5fF3dhlN19B1lB2cctX2vx3fv6H29qoy1c JY2O-cx2D1md-17pP1U26eltjY1cK13uho40tp9w1dlhC1hhfD150pB1nB22hP1V2x1P5rx5Z1H7vpx1p7x166bR2bR9uV1qqe9aL1dx3u6az2fL759O1C1hw2aE3-1G16B14L2hugj4akE2of4T2nF1iemH1cL56Z2fF1omcM4gi5w2gQ50msP1bZ2eC4O1P6qD6x1P3oK1gK2dJ1M1-2jy2eN26pe-16P1s8a-19x1iueK2h8lE2a8vA181w1z3s-2cF1eR20A1iC30I6L2lbG1dbvh7D14Y1rdlE19kty2G2o4K1hiY2ueM4x2m-1G3kO3X1st8kD1y2K23E2z1M2M1-1dC2e0U1A36W2T1Y16I2oQ10B19 Sz1CKab0U11H12 Yx1-JaJ17K2av1 AG3GI8G11j8T28ihM14 wH3MJ8e2B4kr3Y1hU20 -D3KK8F1a6eU2fP17 IB6Ix9dealS3lN3u yI4YLbqx1o4mme7y1ajw1z16feB1nL25C2f WM4UKbldU1b1kv6 Aw7USc7kV15O1x1gk KG8Ixdx11I1f9i zQ1QYdJ4Z1O6G10sz27 KK5Cz7B1z16P1i4qoo43cw1Y1_1f UF5S-6cC1b5hB1eB1iedu AF5EC7rlS2sf8F1d M-4SD7kri88A1bax1p QE5AI7L16vhQ1fI1efe Wz5EH7n1ljI18ukr5 Ay5OC7D1jo0E1mb8b9 -X4QI728j2dgh5Q1R11y1 EZ4SG7c12iJ1aw1p Oy5EN7v5sH1nfqlw1s0M1tc WB5WQ7rk4cbaT2hdhK1jmii2vna9K1bw14bgi79s O-4AW7fbbax110tq3cc2dk1iI1f1 YV4--7jrqdo84gdij0 Yw5EX7dbe5K169kz17 EA2WP6x105ts9qc8clg NrSOaegfsT1B1htA11E1q XvGXahop4dhcrI152o LA1ExbP1qB173by1b7ppdG3a4uf6 FC1OZax2n5lE1e3vO1idK1 zB1G-a6fvf6fe0M1-1F1d T7yWb931sl1vlo3grV19A1lw14671R1O1M3l3fe _qYJaN154pA1pw2A1j1x1o XfQObndO1ep0 PhQMbN144kP167rm28dG12w192i PF1QycH18M1p3i XF1Iwc7eB1cO1H13i zK1-zcE15m6x1gz118d VH1yAcU1rly1A156sx2iF15w1D1 LiKObsli6N1w1d5i9 VG1KFbW2G17al0I1kqy17sH3D1alT18f92ji5d9E1fH1lobmg TD1UBbibM148vw2C178R285U1rgddL1789z1dgfM15gh xJ1MEbP1579y2dikna PJ1QCbl01t8ji31S1 H_1ONap5G13mf1mz14 KZ3CUbo0aiP2m6x1b11glbgpU118k OB4IHcr72cv0y1py1a9c OT3IGbhdk94cy18D14 wG3WBbJ3D44x2kaS3K6h6dj GY2QVahD1G2jgsD2w1 wR2CQacqx1cdgf0vv2F1y1foiK1b0kla -I2wUa74ttS2cL1e YE2SSan0T1oD113x1Q2r-1a5qf4 Sw2CTatasjw10ta AZ1CUa6vO13bkH1g Az2MTanlejQ1O2F1D1 EB2WQadbS199gt6 GA2CCbb9s5w1iL11 WQ1AUatt3regU18N12ew1 B8GZ9N1jE2dqiL1g Uw2QH8N1549G14g92m5877 IpMW7F131fU2t8ehqx1a K8EQ7pz1C17G1A11a96F17 AY2SV8x1upnO1ro4di CZ2yS8O1z1g8z3C2y1F1 KZ2UP8fay2R1N1I1 KW2OT80M1rC1734L1y1T11m SI3MH891M2hB2k -x4IK7x1qbE17rl2bvkaenM176e Ey4MI7tiddE1D1ieg3tq yx4EN7c83E1pz11fk4 UY3SS7lE1gkhaB19K1Z1I1f3an8 SoIzaN15O1fq4pi KH4KUbmedcx12jfA1nk09c -W4WScF190bo3Y1gF1a MW5-QddrW1eH1e QO1YHc5qR1bibG11 -Q1-Jcw265kZ2lA13 wK2IYc9fC2iX11 YK2EZchiD1x1O168a CY3WSdR1cA1B1o1A1cF1g GJ4WUdY2cw2w12iT2px69G2tO14 Ay4WSdx215nS11is My5QXducD1cD28R1hQ1hQ24 CP4IVdV3z13by10ejw3A1hw1 yR4-Vdd8ndy1tO1oJ1c yT2OGdJ20z2v6hC1gg5U1aA2uB10 wN2AFdrD1O1maov5 MM3IOdH1cv3ncR1nqjT14f75H1vdS1bO2C1g7I281qsefk YV3WRdv7F1K1fD1D2t3l96R17npt1ady44K1A1w2cQ1uhg I-2UHdB37x2r0dG22Y1mQ10icw1bw2ku3W3M16iH1w1z17hvX1ny1y1nW1Y1E1bgN3P17no9tN1Z1z1 I-2GLdbnx14dnN16z1lufI1aW1dw2camX1K1 OB2AScJ2lU25eene wvMUbq9jQ15F1 LL4wyeY2hqrO25H3L14ncpoA1A2gG15K1Z5lbR41bM2N1P2_32X2mz2K1N1E2L2s RW4ITdU6vA95J1nx4l8hz59qtL300tN3t AQ8IIdF5qE5z26f6N1V2R4gbS2hsvcR1J2R20J1P1qX13mqP2y1Z30J2kN4L2Z4vD2F1B3t3N1w4N3H21X1B1B11D7W1L24_2K1J2gP13hz1P19atU3H2M31G1fmJ1hrF3rT6C1F1C1z3C1H15J2ix1ogE1n85C1J2O2G1mw1Q1hA1P3U1R4kY1mT2i7u_18L2E18gT3w1K6dfdY1z1A8B16jA2cG4F1C9pU5x1S45w4cy5y1Q2uC4I2y1I2J1cvU2R3oN3w22hN12P4O1L28H4y2RbA3N3iT1bX4iJ30L1z1X1bC1goU1Z2b4kX32V1ui8Q4dioJ6K14rF12L1nD5kJ119dB1strL24hM1_4m3cC79G6y11qx2oJ246gx1gx29_3G1R10H1jP2B3gQ296_13S2ucuZ4mD2r-1tL10pbB1J1L2jaK1f6y1A1diR2vT4T29jH2p9mI1S1M3E2x2cz1dT3w1L2x1w1pH2F1H2hT1t5R1X1olE1P1eP15jfjaT2fP20U2vy1L1H3A1z11hlH34hH1G1x1N14T2F1W1W13y2D2p_1L2gE2D35F1B1H2d-1tR13J2uz1r4x1L2bZ1X1P1lN10X1j0nG52s5X3jx2cJ13B1dcz1q9phanX1C2F4v8dO1127H15B28N1t3rQ12Q1i9x1M1hE12jx1z1oV2kD3X1I51q119T67J17X2F1-1nz20N2trF1aD1S5eD2nN5fO1rz2bP2x2rV1W1jA3w1N2L1D11tiB4D1B1J1y2cP6J2D6J4E11uz1s1K5Q1ogreM2qu9T1jC1j_3z16vP22_1f_1K1H29vl3qX1cP19H1j69E13ahF29lpY2Z1D3M1F32Z3x1F1F1C36y17w4ca7L3b1bw13n7V3gV33F1D1K3clbz3bx1eH2lx1vn8j57py1hI5hU34P1bV23J3mH330x1O2H1z2bmL1A2h-3eY17I1w1cfC37m2w1O1hpafE11L3n0rP1C1D2bT28x6fmL2odO2oB3L1uL1M2hD19T14bV2O4S2S1U1E1ey4iT1hB1R11Q1H2z1dtz2H1kdK26V2vX1aJ1tdL2C12E1oI5Q1Z2N1bD1G1tQ1aP1px3s957N1C1F1E4N1S11dvs5ugop-20I4qC7U31mC2mjsU1tM1ek3O1S15M1y1e6y18F2C1F1M3lB129hkX3A154H1knu56N1u7gN1i4G2H3Y2V13x1D11sz1h3L1aA3H3fz2S2by3gE25y1qnY1A1uw1eC136qG56E1dE3S3A1E29E1y1K1h-1G1M2nI1S1cpkP3aW42C8Y2oA1G18bcR2dx18w2gG4w2nS1Z1o4kL2w1D1A1X19diJ12lcnM5esS17jC1Q1E2D1k3A1M1bK2urc3G1W1fW1m8iB12I1cgoO167aG13w2M1sb2iI19C1uG5Q1Q1-1A3U1H2C2S2w2vC1E1b7u-128mK14bcw11uQ1sdG1gC2pS3iE19C26w15K1g8B1E4B1hz2mprbchB24H2f_5T4D5D2J15z1F1l0gpP2jB21kvz11F2N2M1z2fV1C2L2l7edF1B3gF2y1dE1c8fO2lw23nB2W16w1uW1B1z1D1U2y1C66uiM3gA3skbU1efqM1bA12C1E17F1E4qO1fM4my2msd5npauvS2B1y42W2L11b75x6qD1x1D13J18B1vR1i0J1x1rT58B2kZ6idnP69x2j6fR3hbT1epA10x1pQ1X1A2hK1mC15J1N3gF3V2L1T17D2otK1x3U1joz5tR1N1lX1T1D17z16B5A1B29D3X15X1eU2G2gS1R2D3T1tR25lV1V2L1N33x1cJ1-1E2l7aT2w1J10B5lF2px29F2P1FbF2J3G1kN1-3b4z1Z3w1J1C2R11P2S1V2cZ2X1Z13L2F1J3e7eO1E19kT1bF2ot5dgR13uE1R1sbC1L18I1K1fI1S2S1ngU16sA2memfG18A1E1fgD20F1k4I2I1M1fw2y1A1x4vF3N2x5bB2D2E1hY1eI1W1o4s59Z1piz19H1L1ncJ2a5F6y3z1cZ3U1N11dX1d1ls4q9ex2y2d-2Z1B1aH2Q1Z13T18nx31ovkpz1B1Q1H22P29vR1ujJ1atmT45F3rZ2Z1x19n6V1Z3V2H2fnK1D1z11S1pp1L2sV1bshK17C16I19B27V28z6_1D4pB1D12x3z1vP7J2bB1W1bP3tz6inW1T30U1_22J2C1vT23hehnfeF20L1lZ1O1J1a_2pB20Z2hB1f0z1y22udz21O1nB2pO1dotO24Y2pU13E1hy164nI14obdvu5G26M1hV1ax1lA1n7J1S1X1w4D1oN3z162bO2L1M1Z2T1I2N1ux1H5kiedx1pJ1D6tnN3nD4qx1fJ3uT5jF8K1J1bz67_3G1L3z1jz1Z1fD12Z1vbpmx1E1djF1I1agJ1hnq3D1v2vk1lz1qbgZ5vZ3Z1P3H1D1lH3ojI18C1U1w1ctffN1J1h8F1O2eqjF16eH6B1L2M2iW4lA2w1E36mg3hw3D2A1gvR1A2V2O2vy184gg3C1W1K1gS12Y1G1I38M29U1aE29A2oQ1fK3w4-1y1C34kahsW1K3M4U2x2G1D1W2O1Y2E4O4Q1gtqw2M1O6K1G7y4jI14ks6R1K3I1C2-4M2y1ly3lC2e2dO15ilM2p-15W2quy1I3y2Q4A1K3-2I1eE3jQ5F2y2R41J1E15Y2L25tw16A2pC6z5Y2J1w1aw39-1R2S10ufnpS2eA1D10J1A2x1Y13kbE3N61z1J19hjJ1P3ehA20I1-1S1w1eK2y2su3egbI2V1E1H1cfmO2K4kau1I1v-2bG1z2Q1noM2B3U2F5M2L7W2Q1K2D18Z41Z3-1F3W2V2M5J5Q2V1K1tA36mk5sy1V1S18G1I1k2hG3A1A1qQ1bw1curP1tmF2K1R1m0Q2A3Y2P1aF2O3T2B21I2B2U2N1arM24C3tA5H3z3A1x13W4F1I4F2q2I3x3K2vL1x7cH2W2L1W2J4w3_1A241pH18ndO2D3o46osx1A3iC29kgO2F1w295lJ136hX6G2vtP14T1Z1M3z3jZ1-1z2eO1o8Y1x2aH1c5oy2m2U2z2R2W6aaM1lsty2mhsD18vQ1Y2uE3B20Y29sV1eR2-1D4G1K16S1sj1pK1uey1d1vA1eP4K58Y2W1i3B1O2z1iJ1Q1bJ1C10sK17W1N14sN1A1kgA2hA1ppA1z2ily2w25M2K1-1h-1qU4tO1J1E44H3_19J1O3Q2y3C1M1U1S24M1iW3lA18kI1H5w2H1A3z3Q2O2U18U2E1G1C16u7imiw5M1S1f0oM2y129H1C3gy1A3jI2C12M2sU2M2sU1U3gw1u5nA218U1tU1U1N3-1fK1cH1tx5gw1fY173dF17a7G13U2z1M4kK1nw18etB7J3kd-14S1vE10y1haB1vD2G1nO17G2uC1A1O1iG21I2Y1G10C1hE3cC1w2N2cvfz16F2fT2I2x1y3G1gy1y1avR1x1A5C3W28U1kK19Q1y1W18E1uw42M2w1A14F1lo1Q18iiA10eJ1B5J1ctR18P1fD14sJ1y13O2X1Z10jvdof9_1T28z1T2lz2w1tbI1fZ1rO3z1Y1R1E17u8y2T1I3pC7z5S9N4A2V4bP1V1V1z7X2X24H2qN6B1B8Q1V1A1R1jj2J1w1pO1p6D2fP1kz1w16sr6P1jN8cR6V1F5N2F1F1T25Z2oP29V4e7T1O1py39N5px1jS1l95N636on4r5ojn9N11D1sR1bR10L3N2dD3-4gH1P1y1x17vE1dN1z1uJ1K15T1fpabfJ1Y13R1phW1pkaE1tC2d1N1tduR1Y1r4hL157ti8O52J1D1H3fedI3ebni4C1w1A11A2nu8O1L2-2vI3uw1dc6C1U3U39Y4T1E2D2O2rscU4gG6w4G4L1u4C3-1ibaB1H2B2uZ1D1R2stgJ5x2X1H3F7 WF2WK6V3w1cclcdC1nebjz131A1P15retolG1eI1O3M2S2M3fk7W1N2Q1lW1asS1y1y1O1w1qfE1j1z1pD19vtna8irw12A1_184dd79eckt6J3t_1B1R5r_2E1J168nZ19B2ghiv7flB1fT4F1H3O1z60P1jJ33H2z1F8fZ5D2vjD1J1H26x3B1P2Z1N3R1V58pU1L1x1z15X1e_3nX1aF1eR1C1J1U10mc8n6H1jX17R2F6J3x5z4x2P4R1X1z1",
  grenze: "KX6UK6Y10g88qa445 yw7UK6bG1aq MQ6CX6p4B1dt4973kfcB12R1fF1g OP4wya0ik6S19I2U1K4cM41A6tG23w1tK252hw1mu5y1aQ2dafg5omO1iO1N1E1aW3auf4dG1biijM1K1Y1w2A1s5qcO21 ww7YM6L1z1 ww7YM6C1y1hgagkgU12hiA1qow1fG1x1ekm9af479T10 UO4ANaO15Y28qbY1iu1kA1A13O2w1apM100kD1ey1K10w1sE1w2gms-11A1s_1eqy2 GS2WM9P1C1t4loF2K1l0pgV1y2ow1X1E1nE1g1mlS1G1I18y13ggw14ceq8e3oky5E1lkc8K19mvm188 -G5ODbH2gB3dvcZ1M1J4G139tcZ4B1 -G5ODbw136fW1rB1T2G10O1X1kV19n Oz4K-aU3M1S2kC35W14w1fw1aW37-1dC24G2qK1F1S3jY3B2-1f Yw4MLdz33K1x1lz1R1pS1bR1nT5qR4er54x2P1L1T3sH3D1F1T1H2lbfY1R15lz6L3cz1T2rz37iz2tx3B5L4S2ncV1z1vT4eN2fV3L26lF1D1I1V1lf0x2C1X1rN3U2z1U1B1x1V1P2bY1J3jz2_1D1L19N1R1oX1vD2x13pA1j2z1rt1 Yw4MLdc6K250y1E1cw20K4N2mrS5dK2cskW6H1uaw1A1y2ey1k4W1Y1O2Y2K1U31Y3us0E3L1O4tC1D1_2V1ov QD1yR9uC2V1ohm2i UfI_9gH1w1pg7S1eon8py29ix1c6E10I1h3T1M21S1C181dz1gx1s1S1jK1x1U16 EC1EV9raL1N13lw1x1hj YU8yH8h4fppmp4J3z1p0ha8qF4M1jkJ1gB11tcF25Z26H1mT18R2w1p3F2cd3jp wz4G_75aH16H1A27O1eaaY1 Ow4SB82shG1N1oz1G1 Kz8Mz8-1hmeI3bsss0ehy2z1clC138d ML8-w8-4kW305ay14 KQ1IUaE1z1-13C2hG2ao5 YD2EL604 WT8AU7k4 M-3Cw9S1ck7uoU11g8eme4cE1A1i1iw1y12gA2E20mW1I1w28S1A1 SR3KR9m16jA10kmC1iC1B1s71x1w14s7ksE1eQ10O1fq6ggM31O1dqpE3r zJ1GUavbx1P1D2dw1lF2l0dM1p6bM1fW11w1m7cC1mG1D1u90jS26 SR3KR93kH1u5oN16T1qvdL1u78ue7gT1bR1qR1amB1B2rR2w2G1uriR19bcH1eH2ehuR1a1nx15 wZ3CU7q9o4coe0dA1keO1euy2s8gqdK1 GG4OK92w1w1oM1I2 GS2WM9A1fchw23oaE15kuq4aG1k4i9u4K2lq0K1l-11y1cA2jej UE8-D7k4-1M1y19uaS3rw11y1ik1g92D1gdy2E1w17 OA3YA9w1mE188mdk8a3qA1aci7eH1cy1gE1dU167qoy1 YH1y_8m9O2kO1bE1kss5mw2A18D1A1rA157fy1x1e43w1O1U12C1y10kx1O2akni0hM1aom4ebw115oaC1 Gx2YA97kb4H1pN1i5eR1a WT8AE74uH1u3I18aH2E1M1Q2tc5W2ji2G1jgbw1G28eO1qkK1n UO4ANa5E1fc_2C1n5 wJ1wJa1T1vB2_158vI13ebbx1P1pglbbH1bv5B1cH1fO1B2nJ1adR1nC1pbt YX1AC96afw1 WK1ON81iE1I17g_13P2E1by1C1G17mN1ilu0ac4u0M1kesD2E22eI1o yR5ILdL3nE2bV1X1gB1qvy4py4J29nH4V2x1F1C5_4C1X12lH2bk9F1_1E1949J1z1A1x1y2dnF1otI2p8v_1T1H1bS2L1U4V1C2_1z2N2zcJ7D5J2D4T2 -w6AQd1L1L11T2mhF1H4pz1D1L1f ED3Qy9D16f91lv0rhV1f9bgh3B1F2peddfclj5V1cv3H1A1D1z1H26lfP1a78 CS3y_8L13rlx19J38D1oX1iT2A2B2w1 M-3Cw9f6J36x2x1B14z1h ED3Qy9rsjI1B10 yL5GC8p4B2dV1y1J15pdX17dnt57f KB1CZ9O1td969s94pz1hbl Gx2YA9M11sdw10sw1m8I32K2i3rM1L1C8z1 QR2Uy93bT1r3b89G15tx1q95ts9utt3 -8EG8rmR3sdvR26L15P1sV15x1sP2gngdbh2aC1X1efk -8EG8e8G170j SaQF8w2ty1eW2faeC1aw25 -8EG84vQ1c wz4G_7E24g8A17E1gG1A1W32o8cus2 UC4yE8x15jntef0T1jbD1t0 QH4KE8jaD4l QH4KE8g4kmfC16G1M18K1I18iF1w1H1kz1y2aK1A1e6mga EL4Iy8gM2vO1P1mL1G1 EP3wG8gp EP3wG8_1q_1G1p0 A_3SH8q62isg0y1A1c8hI1fA1z1w1f1fE2frT1hb8f A_3SH8n559r22F1 -T3yM86fK2T1y2hy2re90b Yw4MLdU1b4dU6J2G5tO1lgns1w2z1rd9P2U178hrj2jC2_1_1R2avC1dO1z27X1 KqCxabfR1j_1gt7fq KB1CZ9L12lgmmaE1B1apiR11ledohbh1hipdpan71dr6 QD1yR9C1bG1J1uam58dO28w1hE3h2fX1N1H1_2hx3if MX1wF9z2uX11Z1ox1hy17n9N12R19Z16 OX1KD9kE1la YX1AC9h08G1 YH1y_8N1M1ambsx22D1j8fdbB197eqe4k9giuO1uaC1G1gy2W1jeecy18cbs0U1w1 FK1IE7hO2csO1U1y16cut1J1U1cO1K1E1au7ap6x1y2D1C1Q24sogI1puI1y17k2A2hK1M4E3jmJ163E1beF38bfB1dV1cJ11J1ddiiofmb2_1hB1l GS2WM93z1d973B1cnH1Z2vrhC1H19x1q3477z1D1c7kf6F15R1g3jZ27P2vP15b2loR26dz1B1h4gp6joH1ej9p1 OA3YA9lb3nB16x2fJ33z2F1F5o EP3wG8mgfs1I1w16aE1A1oA1bfM1M10 -T3yM8mcu5ag1cL1S1y28X2C26y1sy1cA1l6D17D12z1E1z4cB1bvgt7F2aF1mpfP14L1F1P1A1F12fR2E2N1mX1ijY4T3C1d4rE2X1bd WS3KU816i6287y1e22aw15i028L2C1corg6clA1ei -F3UL9C1M1A21U1cy2A1eC1U2K1K14 CH3yI9T1I2gG1 CH3yI9y13U2H1w64eG1oaM3cw1mS1ha4I2uw1K1I24E17I28S1D1O2c OY2YZ9G1K2lG1B1c4mrE1uO1dy1pmey1loH2K1M1K18mD1O4 wL4SH9lw1B14bgx1ajun0 SO5IN8F26x1ax1y1r5d8L14z2uT3hR1dV1rlj_1jR6oD15F6mX17960iw1q_1w1 M-3Cw9opI1lqpc24T1K1t-2x1dnd3A1lx1705 EL4Iy8M13gcM22G2eaey21k8mny1fg6s5Q1nG3is3I1g0qdu8ci2G17y1j8D139R1l0V1V1H1 IZ3-F8R1dbuf0F2X2gj3D1 IC5QJ9y10C1jE2D3S1X1Y2D2y1z20B1r_2c_1h9st wL4SH9w2qG1hQ10C3fM24-1F1i0w3C1I4guG1-1c YI4SO9S1988rm4qfM1cey2W1C4w3Q16oo0ily1ogT2U24gdq Qy4OVay31w1fE3rA30chC1jrZ1iD1 MC6QBaz1G18M1ju8cX1Q1w1A1O10A1hW13W1o8cK1e2gL1q3sN1iV26gI1R2y1H1O1l8gsB2u6qusx1Q1ii2y1T1kx1oJ1cV10X2x1pk6w1B2gL1fJ1uT15pg MC6QBaE29w1cw1E1G2bA2iS30A1hC1R1W1D13bP17uz2bfU13I1dC26kru3qZ15B1A1x1g3I1iK15C1pC10odsgA4ow1noz1C2B1k46ig4C1hE11S1pO18qnw11w2vY126x2H1B1D19cjO1hF11tH1E19az17bm5z1H2n9T44P1B1R1bf9hL1g7fj2h ML8-w8C1z1iF19tjhsZ177A2nU16S1tI1F1 Gw7Mw7Q1hamuc6y1Q1cjK1oA2U17qlG21S4Q1O17y2x1S31A4uG4S1y51I3osimdan -G5ODbC1S1M1elcx1W16I1jC2y2Q1sK1O1irm GK4UPaVjk WT8AE7mz2kb SO1QK6H2G1D1W25Q1asE1qiw1U1uqy16O1mI1dE10O1dukO3ruw1meqw1e3m UE8-D719L3X2F2hnp9Z1kP10x1pB25D3D1z2X1j_b_5 yL7YK6E3S1 WO7CL6fI1 CA1QR9I1hy1aw19 CV8Ww83b UJ2YO87967gc18b1 IC5QJ9K1qI23w2mS1bI1jabE13c51dg28becM15ux1G12gz1fV1O2H15rcx1-1pcl3z1G1n97L15pkj9Z1ejh1sJ1b5jgz1bpF1l1hL1z12tV1d -L5Y-aN1bP1x1blF36j3pjJ17 GM5yY8M1v-1b4gm3y2mA14y19sl MB4CU8w17ofS17A1pm4uou6sbifz15bjI1D1 MK1KN89417 SJ2-B8 R9SK6pO1aO1fG10M2fC1cknsasx2I1hq -N6Aw9eou1I1jC11q7khM12kh2jE1b GB7AZ80B1jpa7pbkN1 OP4wyadC1ik4K19cP2C1K1K1S2sgmbA2H2C5 YT8wU7c9",
  land: "YY1WKa CA2ENa QQ1YR98l33c37l43hd5nfjf9 Ow2-JaE1be0 KG2AX9e527m7 KC2wIae9k2s7 KC2wIalad5B2y15cl0 Ow2-Ja16re18822aba6aj157L1h16725b CA2ENa07a19134p90nA1d2l3334f019z1d7f WO1UY9158b9bb4954d99g5ejd15752d5376315b237d5mfy2eqf0dglc1nfcl wZ1SKach858425g0i6m9s6 Yy2Uyad54952l1f69039d9b37279f152h9 QN2QyaD1af7b2b7F1035p3d2dl4n976b1b618d81 SD1OR9Q10y2kE15e7c48hbb87k5jp03g7 QT1AIataN1623m3gpe0e36485a46a56449453 CR1ALao32f7576 Yy2UyaM172371ctw25g5ghn9ib2bM10eho2sdu0a3gg7648 IE2MHac235c125e4i735e5g3m243k1497d8d55707h8005a4a582hF18b7dG1x1a2s9c4y1985g1m9y12ff4fnf -U1YR971cb92p333257099724c426026b1l87gf14b93jc91 Y-1UX9bdf7d1d25jf519t21b613bj3fah0h776j559a14b320f8f42278135631771297585 C-1Axa987107b8h9856299va768128c20c9a6640046142dcl05470 IE2MHa35911bh5v574D12d9z138nqla25bab9115qhd56533gbd769j727X137590g97767b70bor KG2AX98838cac366e08ec0a444721850a856w16ick1849cd69gH14 -X2Ayar6J1bd4l0hbjlD11L12ncJ154q5ala WO1UY9ac98eagag3mcek3es0a414aa5ij576eeg6G1424523co6c369k426oc4854m8 WO1UY9d2fg1e51ha28d2754b50b525h9F153b51l15497F19953b96b38lf3947176p7b869b1 AR2IDa67a6agh8504ate5al79236d507d22j953943A14s71682w17 C-1Axa536bk36bu75b5470835be535r25547h04582a779d1dz1e106a4c10t wX1Wyab114iG1r12cd06an4661c9ar01cc01664f42ce6cc384476h779p3n21gb8r1fbn069m94r65hdp4h9r1d5b436k66an6ae3682beh3la5af235437990F1jz11h3 KC2wIao146o3665ae8i2a5k234C1aacq2M1jC11o725E1205a0uig5acm3g6gkc2kek05ci5afA1184k13dnhu1se KG2AX9f594N159ab22ef2j96l3h9433964698b3921198t0557017q923l037j25m76919a90diD1ed7 SX1yF9ccm2sei1k46526801g76a67a4c38aohG1dggie443oca01e44ba46g7ca27c6dc6e3g62lmh418526ala3e601a5208a2bc4e76bbh05kd58chmb55695324g91p6p359c10364410bp359t0",
  welt: "FC3zN1O14E1lB11P1k X3Sx1bv_19gm9kG1oC199d AU2P1E2psvw1b69h14dC2_1T1aB1E1parb2ff5B2ot5mmfC1P2C1dbjqy1ct0x1qC1aw178D1mbC1y1E2h ID2W2O1M1O1tB1H1crmhn15vhd9N116l7vkn77at21qjm0A1ceu14gw18os LW1YK1b7P16C1eqb PW1KM1P16Q15 LY1EN19hpkA11 zT1MK1P289mH2qC37M1nw44S19z1hZ30 NB2YM1ffr6I1a HB2EN1t7u8 JF1Obe5v52cg0 LM1ObsbF16e6 JP1MeM2dO2H1D27eavoZ1c08_1dS1q Ty1yw1nte86bK178N1l20knhheX10C1-1ui65 JQ1SE1I2rh5F1eL1j7ap1qI1E1b DN1EJ1k6G2rC16A2lA1pz19G4z1D1B1T1sp1y2V15dH2kQ1z1_2kH2A1V19h8eeK24qA1X2O1x18R33X2gk8r05kA1qQ160pC2qw1x1C16 xX1GK1M23H2B1x1iuo T-1KJ10mY10eF1x17N2oG14 Hz2IL1C147jR3bx16G1aR30K1q-3j9qA1j VI2OL1I2sW12hlP37 ZH2MK1U3hT4P1T1kkM1A22 xE3UB1i9B16k4 T_2EA1m7B1hdgua ZO2Ux1k25lgfB1o8c HK2EvC1tH16L1o5gY1f FH3YD1W1bT121a Zx2ON1-29mhJ3a5i OkAmy16vldac6 Kgymv7n848Q17 -uV7i_1d02nR1_4x1drcdI12umC19E18oC18souQ169 JuTM1E14U1dct_5jlgG3I1 JF1BO1U21qg8rR22z1c BK1NI1A12A1K1ux2H336m Z_1ZI1K31c9X20tc PI2xK1K24tbL18 NL2ZJ1y27x28 QD3Bdqlvatw1A1j I_2F2af557kx1mC1j O-2P3v9rcu46a29c0ge1cc24fjh Uz3_469x1msb Uw3F3mtd67o OK3xphnf798agrkiG1F1W1y1fy1J1O11vL1 yG3Dr-1-18fg84htv89v5hx1pdP186mS1u GY2Lpc17J1B15pU1y17q6 WK2zkB1f9hH21B1lX1iei0y1L1K3a77igdfC1eQ12dO1A1Q2kG1y28ha47aI1M1s8qlo1kO1E18fgc4W1lo6a9jh9x1-2R1mq8M2gy1sH2e6gfkL2M1riB1k14lI1P1aD1dB2P1N25x1F2vrc2arhX1gjC1ta2orhkM1z1D1x1K1X1mD3d AP1S43jp9bI18w1y1J1 YM2T1m56fV1a4cq0 -L2I1glbD1dC1ao WI2iK1atnB203dihM1gz1py1z2j0agn19E1d52P1b3762C1dekY1mmE17 CH2J6pei4ib95 WH2F5w1819V13gcc5 -F2D5g5L15oi85 Wz2_3O298dS1fl7T5C1ekM19 Ex2lanof5T1l0F1y1L2U3x2G2I15-1Z1C1dqp7fk7 QI2E66ic03bgilH17k wL2E52n5h7k790nnc0ob8x1bw1u69y1g1gg94h KA2Ibf61iI1e9rf9 AI2EflL1bw1sy16h SU2MohjdZ1Z19rldmN2dkfdvb9984ijkw2G1-12kA1e9E1siY1m4aH1 IW2Mre84lr5hjve9ll03kaem2cI1Q1v K5Opa6cd1ph5bG1a1 K5Qqe83v9o U7yz15pnku6 P2QA1o0ljG12lx1k1Q1X1o3lB1D21H1dA1sB1cm67ou14cB1g3kb99umA1g0 x9OF1irpdH2hN2ak8H1aA14F1acew12udW3g GV2Ox1A1Z2t6briz1fcbd7O4km4d yG2W5phK1Y14fnp KI2IbbJ2K192pnm37dcr28c71dkg-1w15 KK2Q76nf66h959sc6bgo7 HM1K5y1egy1u2w1oe5fd4J1eg7mo86gy1vE10q9caM12f569w192fw1bE1D1-13S1x1gH1a3dt65A110jgcW1j6lo6A29U1B1w15iH17x1D2N2b_2vL2llP17X1thj7T1x3N3L19H1ky1N1jz1X2b4B1X172jo26bx1h7tx1b5dE1h7hZ1P1kvR1bbjB2w1 RM1M4gz2pn9nnbfB11lo9vD1aj57slI2P4W2T1mh4tdX4bp2B2z1Z2718F1lJ2c36qe59F1n85x1hfu5tz1eD2 RK1_w1E2pgoy16inQ1h79t6ldl2Z1kL1y1 wsIO1C42J2dT1c Kx1yK1U2C1K6q0dx6B1Z1B1uz1F3iC1I1 AhyO1T2dL3iK38W2b KfSM1H19x1iG14A1b K9WN1C18W2lL3H1J3W1-20 RM1M45mhepd8f73Z1mnu75b60oD1A148F2cB2K1B19F4Q1D1w14udsX3Y3hI1x1c2vG3H4b7H1C11qT1y1iipkz1A2nkF1cH2O31O1cS1fS1w13ah3C1X2A19una3gR1C1F1Q1N12x2qL4sl34dF2f6um656z2B1e9hfP2F1_3vK4w2eqF19pev72ib8p3tefk8cmkI2edce8P27Z1qE2ig019G10B3K1caY1aqiG3mK1dS69K4pC4qe7keK1jse2fU18U4rr9I32kbmaj8c8E12-2n-143ci4w170hcgg0akJ1k2moeK1bslh9C131jsgod5didA1w12mW13q9dlcjB1dN14tz1z2n1bl3J1B19D1u1ix1s4S3D1S134z1I1F1qsnG1w18y1sfw1neomfM1S22M1pA106F1y1fscw1uw2x27dW2x18fm92nR2B1_30Z2z2O1uC2ii9hbcB1Y15kmelL3L1d21iA1gR1325D2x13fgdF2dA10F11hB1bc8lfn4edq2ld2e5cJ1L3P20roZ15x1f09eD1M2r5pg_134jT2aD2J16tfB2E1D2udY1gc8ay1w2a6djN1941D19bK22w1d9J2sz1 NP1w6mfM1gw1h VI1Gcy11y1j77D14dfjcF12I18hou3 E9Wne27vR1k4aI10 Kn-rO1p UO2-kuiibz1lbg Ba-bdU1Q1U2w3E23qasM1uky1G2bG2sw5ee109i4996dbB1y3tahA2lke0oscQ4B1G1ekdA12gas-14G1t2H1dfaD19F1cpuagbamiu28eC11M1iy10-1ly2c1m_2Q1uk98seN2j0bu337L1db448j6mc54P1alvf1lJ1mtn1nf5cn2n3eb91p6sP1h42td0f8J1C22sB2A1lw1h51gf2f56pO1F1g009Q1p37rc9bg719jh718mdkx2y1vo5kpaL1pz201nH1hlx18bH1D1J10jflkL102sd8eG1bI1seW35ac4E1z1w1t81eY115oi9K1g6gI1eiuA28eadu8w1G1c7fe7pjqtw1aw1dC2mG19w1g3w1aci8w1f6sj41c-26majaD3dvi3C18cK2C1tix15jd4bD2x1dry1nhll5hP1n2bfn0N1O2D1nr3padA2K3O1S2y2U2E1I28ugG24-1dp5mbk6U2fY2v0dR1fD3cw1d2tG1b9ke6M1bg6beK1kA17cefcacdcU17a9n10be5Q4I1g1jbG3emboclcc6-4x1eaJ1i88bmw2E1S134bjfkj3rmbL1F1m1S1w1ba8el23agkpgA1e3ek97jm19ey18K2bhi1k-36fcocM8qoiM18y15r5K1149K24Y1h39V2lE23adG1aU4f2eG21w1babb7U1nkkw17U32fis8Q5bC2rU32g71fo5I44y1ho6fea8E33S2h MM3QE1P17A1J1z14F2fz2z1reP1f98J15tx1oblR1x1bD2x2hQ3Y4S2guT2F1fqP17N1vgdF250et4p9Z33J4R2-1hy18slnZ2D3z3rbna_2B2E1X17x1P1d8O1H1ocuj6_1jaE1N2H1I1tmew17_1P1S1_13B2P3H3B3r7lB1sP1B1A2_31x1L2Z11qz3C2hP2I2F2oP2T1uV1M33baE2vK3z1nn62I1V1Y2h03jx259pX3R27J3L1L1L2w5hI3F19N2W2x35N2chsz1b_1srI1F11U1D3gk4z1I12M1K18H1Y1B1F1z2L1x1V1f3fB2vD3rhQ2_4y76sjB1tK1W2Z4cz2Q3X3bdC1py4w11rx2_3P4D4lF1w1D6pD1Z2Z1eR2V1v7Z1L2L2L1l_10N1hx1e3M1X1Y2hA3N1M2C1Q4z1O3Z1K2cw3hmP19vE1L13J2rP1aV1htaT4Q4jO1qU2 _K3QG1L1g SK2D5s0H2z1aiC1i LM3ZQ1ic-27U2cK7tw63I3cN6q_1Q1Y33Q2kN5oZ1I1K49w4I1y6iS93Q3gw1jG7bZ1S1Q4jK4kA8rO4kw1W3-5E2Z4Z2y3N3z6V1z41C2nR2pIcL2E5uI47-8A1nkR336sAbY1Q6Q2C4d-4y1-1hQ1gy17Q2ay2fW24E4E1-2p-9M2G4H1S1cw39kT2GbW3y1jW33I4A1A2pQ4kY3rA2gM35U3c6iM1x1w52y2twex2T4V2A2P1L4F1w6V1Q6h LM3AH1C3z1ch5gS13E1hP1b9l_1mH105epl LM3SI1M13L19 DC1Hw1Q1eg9vbz18 yH1Huw193bv14o XM1Uferhg4c _D1It67y13h7n82c CtYrM1A1G1cA110vx110dj2kto56x1ikklz113hoj1D1X11ve5oesg2F2S2 FE1CvS1fR1g LQ1yD1G18ndh6 _K1AG1z154ky111b HY1OH16hB2cw1ew17 Ny2SJ1I3B2v16dD28N4dL2uy38J32A1gx26geA2kabK16q9oay1p3sC10 XN1MJ1bkO2dB25 KT2YJ1I1audF24 QY2yL1O13l7B2aG12 US2OL1-39ffF33D1eA1g PZ1YL18vv1T1sM26 Ew2ON1K1jN37A2s QW1QO1G16S2tL1jz4uQ1e _X1IO1E2eY2jE1j_1jJ20Z1K1 DV1CP1S7o-a9X5T1N39F2Z1N56osy27B1U1C34P30L2s DtQP1A5iC70-3fP6dG525hQ4eE2bX4lcR3P2jqlN12Y1vF2ehnO21ZaX2z3J3D4E2L1E2-1S1P1bhuY13T2mT1I2R1cL40V1iY28x4cU4sJ1eG3y1K38Q25Q1aS3dJ1i Py2wK1G13hbng NN2Ey1amx1eH2w2D1htmD160Y5 BF2GkM14G2rW2aQ1N1g5cgu7E1X1C19 PV1y9aw1o0joaaC10 NT1-93C1 XT1w9u929 NS1A8M1A1A14 FQ1W6D14 NI1I7vp7pa1gF1C10ehG109van99it zL131rJ1rrD1nc2k JH1X6j00ufbB1cfE1ii4qY1k XF1Fy1v00K1 XG1Rw1x26tS1I1W2hO1qG25C1qO1dU1I1W21M1ma4q LA1BlgG2 zy1xglx1V16gC1X1qB1y1 HA1Pc6B1G158vm05x1 HB1E5vL1ef Fz1C1D1bla7kao9kd4 xy1K1t40d92 Fw1Q2nF1v4 JaM8W11X15 Aizi3ll9demki1 J5Gh0z1x202N1j10D1P25 J5AhI2L1 P7A9eH1 N8Y70frf B7U7qbmamF1 z7E4ow1 D5W43nkf1p E5ynfD2un8z1 C7Sk1drj9l UfUj9v6_4 S2wc0J1dp_1d 8G9cD1o50d V1A35qcC13s mS3lC3 iY6gB14X1 E2G7gE1Y2hS2g ynUdJ70 G9Ge4vghdH2nh9pkt YeEc2L2h2lZ1kt O9Q4fn0tuL1 y7K10nz11 C8K14jk19naD159rclh8bfb waK1mss3 Ge-6iL1 Umw9o36gG19M1D1 -eV62D1F100_1qr MeZay13 ykRgfbbc6kg1 WfxbS1H2sb -iR9O1n1D2tD1 P5Cqe8C1hlz10N1 Y1OqR12H1g Y3-uC19br W8Qx1iR1 M6GtA14w1b Gcwy1I29a_1nx1J28J2y1 CfAA1Y15 MhCB1dD1 QhAz1S1b1fC1rr5aj G4Kx1dR1 Cdwz1I28w1f Wb-uB1h WdEuc9x1vN19J1m MbOqP1K148Y15 AeSudfl6V1fh6 Iaytpjv0 QgAuur2p YhGrraR2738 CeQr5B1 Ce-tK26 YjOw1E14w1x1-2j7x1tf MhEqB1309Z10bk IeWpD19 wq-pE17 wpArK3hmpv0 YhCH1sr0N2udz2L1 AmSj9D1 IuSipQ1B1uey1pu Sx1Enw1gA10I2t2f Cx1KalK1 UqCacqE2bG1w1W18 YcCH1W1n8B1 EuYhz1a Ez1Of90dH1 SuwtjqvekG1mb2eG1my3lm8W236avey1kde86W4sA136lK1119C2k75C2x2caqbu6M2B1 II1KqbfS1bpfn22gr5fnf2erbl OF1Inf6jb3fthz16 IG1Cns2w1qkz1ugy11 CO1Mqz2p7dx10lj yK1QoqD1 WY1Sh3nD19jR1f41z195 yT1KhJ16B2C1n2 MT1yhoky19 WY1Shsf0vjf1nm4gn5fo9g407 O-1Ucahe03D1W1ew1P17pH11df6n Az2Y82B1x1d8bB19 Y_1ye-1iU1z1 W_1Y3h91aj6 SF2O2D14pV1f3h6L1dfo YS1WuU2uC3lw1K1w2d4fs7w24w1jI13G2mK15 SJ2-oQ1C1q51aC1kcb CM2AoF1h AU2P10x4 IuAqfbre KqEnjf5D1H1j AsUpuL1 TI2QuEh088adS1bw24Q3X11D2I2o4eC10C1sA20K1M1s5eD1 woEbtj9P1 Ytw5T1X1p0z1l CqK2l8nht4J1o MoZ2tw1H2G1 J5Gh1bP13lF1rlhH1H11 Y6WA1qo6M2k1w2M2ocC13ee CpJ6T1pV12 MkT5epf_1a5 QlB70F1mj2pfhbc2w1pc EjC20n81pv5B1 yjL16jtl ScUqaagl VI1Eb0y1 OuA70B1lt WlKiby1 Aiw6kes9kq5ic4a00tgn -eI5c6cse2khk2 ElQ2_1d KmY2B17 QlB7dA1 H1wmiV1 pCkJ1d1dthB2n0l QM1Cmmn1f GV1IhW1uu42lm1 Rz1U3hB18f Tx1Q39h6x1 UqW635mrO2n CqK2hl0F2cf YkUsw15 yL1CkB2T2n2lluN1H10bd ZB1E35dF1dx16avi5fdpdra wsWod5eH1 wsEnN10 KqEnL37bj EoYkD1ll8 MoAkH1dkj99rfl4 AtCiB12T1E1R1k Mw1YbY1keE19e My1Ce_167o EC1GmdR1qJ1hh yC1QiA1tctrb7l OF1In0cJ1iz1o9kr29krcx1j49l0 wL1CnJ2j6hdnj08bjtL1bbrH2bva yK1QoP222cs2 QS1UuvdbtD16dz1N1bix1bf CO1MqV3idfx16f9 II1KqR1v58p2bA1neV13B2G1P1b2F2 wz1WpB1kv9 SO1Yijrw2rw3j0u MT1yhibK125k -V1Udbw17b9aouN161en87bebfdc56F1 O-1Ucz1dhpuH1dls_1jD1 Y_1yekx1o08hhbobI1T12x1 Az2Y8h89df8 QhAz1x1b YjOw1nfF3cz15 OgUy1jpD17 YcCH1O29Y1w1il YhCH1O1a QgAuG11orx1n CeQrN1C1 I9-vT1fsr M8Oudrx20 w6StF12 QaIuz26 AaGtL17 M6GtrhH10 S4Utthgd E4UscJ1 O3-u_1w1 Y3Uvnex13 x3Qfv0kZ5X319f P7A9L1E1B19 -5-i8pbV1kx1a4ol M7SeV4R2 S2wcl11c_4G3 G9Gef7F1k QfUd0D1n007 YeEcZ4I2j9 Ge-6B1vH19flR19 O9Q45sje4aq0jW1 Y8W74hR1X2b7j8hbdv B7U7H14 _4I64vbh D5W4f7bo71 H6E5hw1p3fh 8G9t2V1tnz13p H3M6P13 T1w6t0lg 0Y6V102r E2G72vjv0H1 waK11bT1c C8K1z10 y7K1x10 YeK5E2B2 AhE3X11v77dV1kjt Umw9L1_2 Elw63nfbmbox1 UqW6j4cs Clj0mmA1jK1 EjC2lmx13bg ObC2hJ2np7z1rt9al5 AiT16x1 GiV26D1mz1 CjB5x11bf0P1o72lf2x1w1r3B1i -eV6x139I2v8llt1nI1L23 wjlC22 MkT5F1i UkT8X1f2d -iR9r9B1B1B14 MeZaz17Z1cP21b8z15 Ofxbpb78J170B2j00X1 IiVdJ1trB1L14x1rd1jE1 MjZdz14 YjzgbC2 VF1qbeJ150bc1f9cv9_1 RH1R2fcekf8J10bkx1m zL13B2w1 ZF1Bed3jO18knA1 HA1PchgR13hP1 zy1xga4ab0fL2x2 _z1Xic2w2B1cd3l LH1_acm5ucM1fw1 ytEow1g1fi9 N8Y7X13 KcLf0F2r9x1i99 BD1Xdp47fbep6fh JH1X6o0y1mq21z1mhI2p6N1E101jghdD1 QS1UuW1tcL1U2lktW20Q2lI3qsg2sw15K2C1K10vsL17kI1 -E2Cvo7scy1w2Q14K1dA1X1y17w1vM2eB1z2F117P1 -K1Qlr5gt GM1-lH19",
};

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
const STUFEN = [10, 25, 50, 100, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000, 6000, 12000, 21000];
function stufe(km) { return STUFEN.find(s => s >= km * 1.08) || 21000; }
// Reichweite: das gewählte Flugzeug und, wenn sie nicht viel weiter weg sind, die nächsten Nachbarn
function reichweite(alle, x) { const grenze = Math.max(60, 3 * alle[0].km); return stufe(Math.max(x.km, ...alle.slice(0, 5).map(y => y.km).filter(k => k <= grenze))); }

// Karte rund um den Standort: jede Linie als Punkte in km nach Osten und Norden. Nah dran fein mit Bundesländern, weit weg die ganze Welt grob.
function kartenlinien(ich, km) {
  const Z = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_", nah = km <= 1500 && ich.lat > 34 && ich.lat < 71 && ich.lon > -24 && ich.lon < 44, linien = [];
  for (const art of nah ? ["land", "grenze", "kueste"] : ["welt"]) for (const s of KARTE[art].split(" ")) {
    const q = []; let i = 0, x = 0, y = 0, naechster = Infinity;
    const zahl = () => { let n = 0, m = 0, v; do { v = Z.indexOf(s[i++]); n |= (v & 31) << m; m += 5; } while (v > 31); return n & 1 ? -(n + 1) / 2 : n / 2; };
    while (i < s.length) { x += zahl(); y += zahl(); const e = strecke(ich, nah ? { lon: x / 100, lat: y / 100 } : { lon: x / 10, lat: y / 10 }), a = e.grad * Math.PI / 180; q.push([Math.sin(a) * e.km, Math.cos(a) * e.km]); naechster = Math.min(naechster, e.km); }
    linien.push({ art, q, naechster });
  }
  return linien;
}
// Nur was im Kreis liegt: jedes Stück am Rand abschneiden
function imKreis(q, r) {
  const aus = []; let zug = null;
  for (let i = 1; i < q.length; i++) {
    const [ax, ay] = q[i - 1], dx = q[i][0] - ax, dy = q[i][1] - ay, a = dx * dx + dy * dy, b = ax * dx + ay * dy, w = b * b - a * (ax * ax + ay * ay - r * r);
    if (!a) continue; if (w <= 0 || a > 25e6) { zug = null; continue; }
    const t0 = Math.max(0, (-b - Math.sqrt(w)) / a), t1 = Math.min(1, (-b + Math.sqrt(w)) / a); if (t0 >= t1) { zug = null; continue; }
    if (!zug || t0 > 0) { zug = [[ax + dx * t0, ay + dy * t0]]; aus.push(zug); }
    zug.push([ax + dx * t1, ay + dy * t1]); if (t1 < 1) zug = null;
  }
  return aus;
}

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
// o: karte (aus kartenlinien), x, y, r (Kreis in Punkten), km (Reichweite), liste [{ km, grad, kurs, art, hex }], wahl (hex), weg [{ km, grad }], strahl (Grad), umkreis (km), z (Sekunden), dunkelAb (ab hier wird es unten dunkler)
function radar(p, W, H, o) {
  const T = "#5FE3C4", G = "#FFD27A", bei = (km, grad) => { const a = grad * Math.PI / 180, d = km / o.km * o.r; return [o.x + Math.sin(a) * d, o.y - Math.cos(a) * d]; };
  p.kasten(0, 0, W, H, "#061418", 1);
  const weit = Math.max(W, H) * 0.95; for (let i = 14; i > 0; i--) p.kreis(o.x, o.y, weit * i / 14, weit * i / 14, "#1C6A66", 0.045);
  for (const l of o.karte || []) for (const z of imKreis(l.q, o.km)) p.strich(z.map(([a, b]) => [o.x + a / o.km * o.r, o.y - b / o.km * o.r]), "#9FEFDD", l.art === "land" ? 0.5 : 0.62, l.art === "land" ? 0.7 : 1);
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
  w.backgroundImage = maleRadar(B, H, { x: mitte.x, y: mitte.y, r, km: reichweite(alle, x), karte: kartenlinien(ich, reichweite(alle, x)), liste: alle, wahl: x.hex, weg: klein ? [] : wegVon(x, ich), strahl: (x.grad + 24) % 360, umkreis: UMKREIS, dunkelAb: mittel ? 0 : H - unten - 24 });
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
  const helfer = [achtel, strecke, weiter, vorbei, stufe, reichweite, kartenlinien, imKreis, flieger, radar, komma, kmText, hoeheText, uhrText, zeileUnter, aussicht].map(String).join("\n") + "\nconst " + Object.entries({ RICHTUNG, HIMMEL, UMRISS, FORM, ARTEN, STUFEN, KARTE, UMKREIS, MIN }).map(([n, w]) => n + "=" + JSON.stringify(w)).join(",") + ";";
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
<footer><p id="al"></p><a class="p" href="https://radar.test/probe">Mitteilung ausprobieren</a><p>Antippen und das iPhone gleich sperren, nach 10 Sekunden kommt sie.</p><p>Zu sehen ist nur, was seine Position sendet. Manche Militärflugzeuge tun das nicht. Zwischen zwei Meldungen rechnet das Radar die Bewegung weiter. Dein Standort bleibt auf dem iPhone. Daten: adsb.fi und adsb.lol (ODbL), Karte: Natural Earth.</p><details><summary>Technik</summary><div id="te"></div></details></footer></main><script>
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
function zoom(k){const i=STUFEN.indexOf(fest||zielKm);fest=STUFEN[Math.max(0,Math.min(STUFEN.length-1,i+k))]}
$('mi').onclick=()=>zoom(1);$('pl').onclick=()=>zoom(-1);
$('c').onclick=e=>{const r=$('c').getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,n=ziele.map(z=>[Math.hypot(z[0]-x,z[1]-y),z[2]]).sort((a,b)=>a[0]-b[0])[0];if(n&&n[0]<34){fest=fest||zielKm;wahl=n[1];zeig()}};
const KNAH=kartenlinien(ICH,100),KFERN=kartenlinien(ICH,9999);let zielKm=100,vor=0;function bild(t){const x=alle.find(y=>y.hex===wahl)||alle[0];zielKm=fest||(x?reichweite(alle,x):100);const dt=Math.min(.1,(t-vor)/1000);vor=t;sicht=Math.exp(Math.log(sicht)+(Math.log(zielKm)-Math.log(sicht))*Math.min(1,dt*5));if(Math.abs(sicht/zielKm-1)<.004)sicht=zielKm;
 const r=Math.min(W/2-14,H/2-30),mx=W/2,my=H/2+14,km=sicht===zielKm?sicht:Math.round(sicht),weg=x&&x.kurs!=null&&x.kmh>90?Array.from({length:40},(_,i)=>strecke(ICH,weiter(x,x.kurs,x.kmh/160*i))):[];
 radar(p,W,H,{x:mx,y:my,r,km,karte:km<=1500?KNAH:KFERN,liste:alle.slice(0,150),wahl:x&&x.hex,weg,strahl:t/1000*50%360,umkreis:UMKREIS,z:t/1000,dunkelAb:H-46});al(1);
 ziele=alle.filter(y=>y.km<=km).map(y=>{const a=y.grad*Math.PI/180,d=y.km/km*r;return[mx+Math.sin(a)*d,my-Math.cos(a)*d,y.hex]});requestAnimationFrame(bild)}
$('al').textContent=__ALARM__;TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',mass);mass();zeig();sicht=alle.length?reichweite(alle,alle[0]):100;setInterval(zeig,1000);setInterval(()=>{if(!document.hidden)location.href='https://radar.test/neu'},20000);requestAnimationFrame(bild);
</script></body></html>`; }

await starte(baueWidget, zeigeApp);
