// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: brown; icon-glyph: globe;

// ERDGESCHICHTE ALS JAHR: 4,6 Milliarden Jahre auf ein Kalenderjahr verteilt.
// Für die App Scriptable (iPhone, ab Version 1.8). Klein, mittel, groß, ganz groß und Sperrbildschirm.
// Im Widget: Antippen dreht um, die Pfeile blättern durch alle 33 Zeiten. Wichtig: "When Interacting" auf "Run Script".
//
// Bilder und Code: https://github.com/Humpedei/iphone-widgets (Code MIT, Bilder CC0)
// Zeiten: Chronostratigraphische Tabelle der ICS (2024/12). Temperatur und CO2 ab 485 Mio. Jahren: PhanDA, Judd u. a. 2024, Science.
// Sauerstoff: Mills u. a. 2023. Temperatur des Präkambriums: Krissansen-Totton u. a. 2018. Tageslänge: Lantink 2022, Mitchell und Kirscher 2023, de Winter 2020.

/* ---------- EINSTELLUNGEN ---------- */

// true = in den Infos steht auch "Bei uns", wenn eigene Texte gespeichert sind. false = weglassen.
const BEI_UNS = true;

// true = Mitteilungen zu den großen Momenten, zum Beispiel wenn die Dinosaurier aussterben. false = keine. Danach einmal in Scriptable starten.
const MITTEILUNGEN = true;

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-30 00:03";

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

/* ---------- GROSSE MOMENTE ---------- */

// Alter in Mio. Jahren, Titel, Text. Daraus werden die Mitteilungen und die Erd-Uhr in der App.
// Grenzen der Zeiten nach ICS 2024/12, das übrige sind gerundete Angaben aus der Fachliteratur.
const MOMENTE = [
  [4500, "Der Mond entsteht", "Ein etwa marsgroßer Körper trifft die Erde. Aus den Trümmern wird der Mond."],
  [4031, "Ältestes Gestein", "In Kanada bildet sich das älteste Gestein, das man heute noch anfassen kann."],
  [3480, "Es gibt Leben", "Aus dieser Zeit stammen Spuren von Mikroben in Australien. Sie gehören zu den ältesten sicheren Zeichen für Leben."],
  [2400, "Sauerstoff!", "Winzige Bakterien reichern die Luft mit Sauerstoff an. Für viele Lebewesen von damals ist er Gift."],
  [2023, "Einschlag in Südafrika", "Ein riesiger Brocken schlägt den Vredefort-Krater, einen der größten, die man kennt."],
  [1650, "Zellen mit Zellkern", "Aus dieser Zeit stammen frühe Fossilien von Zellen mit Kern. Aus solchen Zellen bestehen auch wir."],
  [717, "Schneeball Erde", "Die Erde friert fast vollständig zu, vielleicht sogar bis zum Äquator."],
  [574, "Die ersten großen Lebewesen", "Im Meer wachsen seltsame, blattförmige Wesen. Mit bloßem Auge gut zu sehen."],
  [538.8, "Das Kambrium beginnt", "In kurzer Zeit entstehen fast alle großen Tiergruppen. Bald gibt es Augen, Panzer und Räuber."],
  [470, "Pflanzen gehen an Land", "Kleine, moosartige Pflanzen besiedeln das Festland. Es wird grün."],
  [445, "Massenaussterben 1 von 5", "Ende des Ordoviziums: Eine Eiszeit lässt die Meere sinken. Rund 85 % der Arten verschwinden."],
  [375, "Fische gehen an Land", "Tiktaalik stützt sich auf kräftige Flossen. Aus solchen Fischen werden die Landwirbeltiere."],
  [372, "Massenaussterben 2 von 5", "Im Devon geht dem Meer der Sauerstoff aus. Es trifft vor allem die Riffe, rund 75 % der Arten sterben aus."],
  [318, "Eier mit Schale", "Die ersten Reptilien legen ihre Eier an Land. Sie brauchen das Wasser nicht mehr."],
  [251.9, "Das größte Massenaussterben", "Nummer 3 von 5: Riesige Vulkane in Sibirien heizen die Erde auf. Im Meer sterben rund 9 von 10 Arten aus."],
  [233, "Die ersten Dinosaurier", "Sie sind noch klein, laufen auf zwei Beinen und leben im Schatten anderer Reptilien."],
  [201.4, "Massenaussterben 4 von 5", "Pangäa zerbricht, Lava strömt aus. Viele Konkurrenten der Dinosaurier verschwinden, jetzt beginnt ihre große Zeit."],
  [150, "Der Urvogel", "Archaeopteryx flattert über die Lagunen im heutigen Bayern. Er hat Federn, aber noch Zähne."],
  [130, "Die ersten Blüten", "Blütenpflanzen breiten sich aus. Bis dahin war die Welt vor allem grün."],
  [66, "Die Dinosaurier sterben aus", "Massenaussterben 5 von 5: Ein rund 10 km großer Asteroid trifft Mexiko. Nur die Vögel überleben als Dinosaurier."],
  [48, "Wale gehen ins Meer", "Ihre Vorfahren hatten vier Beine und liefen an Land. Jetzt lernen sie schwimmen."],
  [33.9, "Die Antarktis vereist", "Am Südpol wächst ein Eisschild. Er ist bis heute da."],
  [14.8, "Einschlag in Süddeutschland", "Ein rund 1 km großer Asteroid schlägt das Nördlinger Ries. In einem Teil der Region überlebt nichts."],
  [6.5, "Mensch und Schimpanse trennen sich", "Ungefähr jetzt gehen die beiden Linien getrennte Wege."],
  [5.333, "Das Mittelmeer läuft voll", "Es war fast ausgetrocknet. Jetzt bricht der Atlantik bei Gibraltar durch."],
  [3.66, "Fußspuren im Vulkanstaub", "In Laetoli in Tansania gehen Vormenschen aufrecht durch frische Asche. Die Spuren gibt es noch."],
  [2.58, "Das Eiszeitalter beginnt", "Von jetzt an wechseln Kaltzeiten und Warmzeiten. Es dauert bis heute an."],
  [1, "Menschen nutzen Feuer", "In einer Höhle in Südafrika brennt etwas. Es ist eine der ältesten Spuren von Feuer bei Menschen."],
  [0.3, "Homo sapiens", "In Afrika leben die ersten Menschen unserer Art. Bis Mitternacht dauert es noch gut eine halbe Stunde."],
  [0.045, "Wir kommen nach Europa", "Hier leben noch Neandertaler. Eine Weile gibt es beide."],
  [0.0117, "Die letzte Kaltzeit endet", "Es wird warm. Bald gibt es Felder, Dörfer und Städte. Noch gut eine Minute."],
  [0.0046, "Die Pyramiden von Gizeh", "In Ägypten entsteht die Cheops-Pyramide. Noch eine halbe Minute."],
  [0.0019, "Das Römische Reich", "Es ist so groß wie nie zuvor. Noch 13 Sekunden."],
  [0, "Heute!", "4,6 Milliarden Jahre sind vorbei. Frohes neues Jahr! Und jetzt glüht die Erde wieder."],
];
const PROBE = 66;   // dieser Moment kommt, wenn man die Mitteilung ausprobiert

// Wann ist der Moment im Kalenderjahr? Gerechnet mit der Uhr an der Wand, damit die Sommerzeit nichts verschiebt.
function momentZeit(jahr, alt) { const a = Date.UTC(jahr, 0, 1), e = Date.UTC(jahr + 1, 0, 1), d = new Date(Math.round((a + (e - a) * (1 - alt / EARTH)) / 1000) * 1000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()); }
function momentAlter(a) { return a === 0 ? "heute" : a < 0.02 ? "vor " + dots(Math.round(a * 10000) * 100) + " Jahren" : ago(a); }
function mitteilung(id, titel, text, wann, laut) {
  const n = new Notification(); n.identifier = id; n.threadIdentifier = "erdgeschichte"; n.title = titel; n.body = text;
  if (laut) n.sound = "default";
  n.openURL = URLScheme.forRunningScript(); n.setTriggerDate(wann); return n.schedule();
}
// Plant jeden Moment einmal für die nächsten 12 Monate. iOS merkt sich je App höchstens 64, darum nur unsere eigenen ersetzen und keine fremden anfassen.
async function planeMitteilungen() {
  try {
    const da = (await Notification.allPending()).map(n => n.identifier).filter(i => /^erde-moment-/.test(i));
    if (!MITTEILUNGEN) { if (da.length) await Notification.removePending(da); return "Mitteilungen sind im Skript ausgeschaltet."; }
    let n = 0;
    for (const [alt, titel, text] of MOMENTE) {
      const jahr = heute.p.year; let wann = momentZeit(jahr, alt); if (wann.getTime() < jetzt + 5000) wann = momentZeit(jahr + 1, alt);
      // Nachts kommt es leise, nur an Silvester immer mit Ton
      const h = wann.getHours(), silvester = wann.getMonth() === 11 && wann.getDate() === 31 || alt === 0;
      await mitteilung("erde-moment-" + alt, titel, (alt ? momentAlter(alt).replace(/^./, c => c.toUpperCase()) + ". " : "") + text, wann, silvester || h >= 8 && h < 22); n++;
    }
    return n + " Mitteilungen sind geplant, bis zu einem Jahr im Voraus. Nachts kommen sie ohne Ton, außer an Silvester.";
  } catch (e) { schritte.push("Mitteilungen: " + (e.message || e)); return "Mitteilungen gehen gerade nicht. Erlaubt? iPhone-Einstellungen, Mitteilungen, Scriptable."; }
}
function probeMitteilung() { const m = MOMENTE.find(x => x[0] === PROBE); return mitteilung("erde-probe", "Probe: " + m[1], m[2], new Date(Date.now() + 10000), true).catch(() => {}); }

const PICTURES = "https://raw.githubusercontent.com/Humpedei/iphone-widgets/main/erdgeschichte/";
const EARTH = 4567, HOUR = 3600000, DAY = 24 * HOUR;
// Datei, Titel, ab wann (Mio. Jahre), Alter im Bild, Temperatur und Sauerstoff (wenn nicht berechnet), Wikipedia, Grundfarben, dann 4 Texte: was passiert, Leben, Erde, bei uns
const S = [
  ["01-magmaozean", "Magmaozean", 4567, 4567, "über 1.000 °C", "0 %", "Hadaikum", "#773F29", "#4F2110",
    "Die junge Erde ist so heiß, dass ihre Oberfläche schmilzt. Schweres Eisen sinkt ab und bildet den Kern.",
    "Noch keins. Es gibt weder Meere noch eine feste Kruste.",
    "Ständig schlagen Brocken ein und heizen weiter auf. Kontinente gibt es nicht.",
    ""],
  ["02-mondentstehung", "Mondentstehung", 4500, 4500, "über 1.000 °C", "0 %", "Entstehung_des_Mondes", "#744831", "#5A321D",
    "Ein etwa marsgroßer Körper trifft die Erde. Aus den Trümmern entsteht der Mond.",
    "Noch keins. Der Einschlag schmilzt die Oberfläche wieder auf.",
    "Das Trümmerband lief um die Erde, nicht wie im Bild um den Mond. Der Mond war anfangs viel näher.",
    ""],
  ["03-erste-kruste-dauerregen", "Dauerregen", 4400, 4400, "unsicher", "0 %", "Hadaikum", "#635E60", "#34302F",
    "Die Oberfläche kühlt ab, Wasserdampf regnet aus. Die ersten Meere entstehen.",
    "Aus dieser Zeit nicht nachgewiesen.",
    "Winzige Zirkone aus Australien sind bis zu 4,4 Mrd. Jahre alt, das älteste bekannte Material der Erde.",
    ""],
  ["04-urmeer-archaikum", "Urmeer", 4031, 4000, "0 bis 50 °C", "fast 0 %", "Archaikum", "#C07E51", "#4A4126",
    "Das Archaikum beginnt. Fast überall ist Meer, durch gelöstes Eisen war es vielleicht grünlich.",
    "Vermutlich die ersten Einzeller. Sichere Spuren sind etwas jünger.",
    "Der Acasta-Gneis in Kanada ist rund 4 Mrd. Jahre alt, eines der ältesten Gesteine der Welt.",
    ""],
  ["05-stromatolithen", "Stromatolithen", 3480, 3480, "0 bis 50 °C", "fast 0 %", "Stromatolith", "#C38660", "#5E442E",
    "Bakterien bauen in flachen Buchten Hügel aus Kalk auf, die Stromatolithen.",
    "Nur Einzeller. Die Hügel sind die ältesten Spuren von Leben, die man mit bloßem Auge sieht.",
    "Die Luft enthält fast keinen Sauerstoff, dafür wohl viel CO₂ und Methan.",
    ""],
  ["06-erste-landmassen", "Erstes Festland", 3000, 3000, "0 bis 50 °C", "fast 0 %", "Kraton", "#A98C80", "#474340",
    "Größere, stabile Landmassen wachsen heran, die Kratone.",
    "Einzeller im Meer. Einige setzen vielleicht schon Sauerstoff frei.",
    "Das Land ist nackter Fels. Flüsse laufen breit auseinander, weil keine Pflanze das Ufer hält.",
    ""],
  ["07-das-meer-rostet", "Das Meer rostet", 2450, 2400, "0 bis 50 °C", "unter 1 %", "Große_Sauerstoffkatastrophe", "#90858F", "#523126",
    "Sauerstoff aus der Fotosynthese sammelt sich an und lässt das Eisen im Meer rosten.",
    "Für viele Bakterien von damals ist Sauerstoff Gift.",
    "Das rostige Eisen sinkt ab. Aus solchen Bändererzen stammt ein großer Teil des Eisens, das wir nutzen.",
    ""],
  ["08-erste-vereisung", "Erste Eiszeit", 2300, 2300, "eisig", "unter 1 %", "Paläoproterozoische_Vereisung", "#808D9F", "#3B4750",
    "Die erste große Vereisung. Vermutlich baute der Sauerstoff das wärmende Methan in der Luft ab.",
    "Nur Einzeller. Sie überstehen die Kälte im Wasser.",
    "Spuren der Gletscher liegen am Huronsee in Kanada. Daher heißt sie auch Huronische Eiszeit.",
    ""],
  ["09-vredefort-einschlag", "Vredefort-Krater", 2023, 2023, "0 bis 50 °C", "unter 2 %", "Vredefort-Krater", "#987D71", "#3F3129",
    "Ein Asteroid von mindestens 10 km Größe schlägt im heutigen Südafrika ein.",
    "Einzeller. Ob sie darunter litten, weiß niemand.",
    "Der Krater war ursprünglich wohl 250 bis 300 km breit, der größte nachgewiesene der Erde.",
    ""],
  ["10-superkontinent-columbia", "Columbia", 1950, 1800, "0 bis 50 °C", "unter 2 %", "Columbia_(Kontinent)", "#D4A089", "#6C3423",
    "Fast alles Land schließt sich zu einem Superkontinent zusammen. Er heißt Columbia oder Nuna.",
    "Wohl die ersten Zellen mit Zellkern, Vorfahren von Pflanzen, Tieren und Pilzen.",
    "Das Land ist kahle Wüste. Rostroter Sand zeigt, dass nun Sauerstoff in der Luft ist.",
    ""],
  ["11-ruhige-milliarde", "Ruhige Milliarde", 1600, 1400, "0 bis 50 °C", "unter 2 %", "Mesoproterozoikum", "#AC9195", "#554940",
    "Hunderte Millionen Jahre lang ändert sich wenig. Geologen sagen auch „langweilige Milliarde“.",
    "Bakterien und einfache Algen. Das Land bleibt fast unbelebt.",
    "Der Tag bleibt lange bei rund 19 Stunden stehen, weil sich Kräfte von Mond und Sonne ausgleichen.",
    ""],
  ["12-superkontinent-rodinia", "Rodinia", 1050, 1000, "0 bis 50 °C", "unter 2 %", "Rodinia", "#A1867B", "#423D2F",
    "Der Superkontinent Rodinia wächst zusammen. An den Nähten falten sich Gebirge auf.",
    "Rotalgen von damals gelten als ältester Nachweis von geschlechtlicher Fortpflanzung.",
    "Ab etwa 750 Mio. Jahren bricht Rodinia wieder auseinander.",
    ""],
  ["13-schneeball-erde", "Schneeball Erde", 720, 700, "weit unter 0 °C", "unsicher", "Schneeball_Erde", "#BBA79F", "#72737B",
    "Die Erde friert zweimal fast ganz zu, wohl bis an den Äquator.",
    "Einzeller und Algen überleben, vielleicht in Schmelzwasser und an Vulkanen.",
    "Vulkane stoßen weiter CO₂ aus. Nach Millionen Jahren wird es so warm, dass das Eis rasch schmilzt.",
    ""],
  ["14-ediacarium", "Ediacarium", 635, 560, "unsicher", "unter 10 %", "Ediacarium", "#5B5F50", "#3A3220",
    "Die ersten größeren Lebewesen tauchen auf, meist weich und ohne Schale.",
    "Im Bild: Dickinsonia, flach wie eine Matte, Charnia, geformt wie ein Farn, und die kleine Kimberella.",
    "Nach dem großen Eis kommt mehr Sauerstoff ins Meer.",
    ""],
  ["15-kambrium", "Kambrium", 538.8, 508, "warm", "5 bis 10 %", "Kambrium", "#4C6464", "#3A3327",
    "In kurzer Zeit entstehen fast alle Tierstämme. Man nennt das Kambrische Explosion.",
    "Im Bild jagt Anomalocaris über Trilobiten. Die kleine Opabinia hatte fünf Augen.",
    "Das Land ist noch kahl. Die meisten Kontinente liegen auf der Südhalbkugel.",
    ""],
  ["16-ordovizium", "Ordovizium", 486.85, 450, "", "10 bis 15 %", "Ordovizium", "#475D60", "#453D30",
    "Das Leben im Meer wird viel artenreicher. Am Ende folgt ein Massensterben, wohl durch eine Eiszeit.",
    "Im Bild ein Kopffüßer mit geradem Gehäuse, verwandt mit dem Nautilus, dazu Seelilien und Trilobiten.",
    "Gondwana wandert über den Südpol.",
    ""],
  ["17-silur", "Silur", 443.1, 425, "", "10 bis 15 %", "Silur", "#AA9182", "#624E39",
    "Pflanzen erobern das Land. Die ersten sind winzig und haben keine Blätter.",
    "Im Bild der Seeskorpion Eurypterus. Am Ufer wächst Cooksonia, nur wenige Zentimeter hoch.",
    "Nach der Eiszeit steigt das Meer und bildet warme Flachmeere.",
    ""],
  ["18-devon", "Devon", 419.62, 375, "", "15 bis 20 %", "Devon_(Geologie)", "#947F6A", "#4C3C28",
    "Fische beherrschen das Meer, an Land wachsen die ersten Wälder.",
    "Im Bild Tiktaalik, ein Fisch mit Hals und kräftigen Flossen, nah verwandt mit den ersten Landwirbeltieren.",
    "Das Jahr hatte rund 400 Tage. Das verraten feine Linien in fossilen Korallen.",
    ""],
  ["19-karbon", "Karbon", 358.86, 305, "", "über 25 %", "Karbon", "#937F66", "#453925",
    "Riesige Sumpfwälder wachsen. Aus ihnen wird später die Steinkohle.",
    "Im Bild die Riesenlibelle Meganeura, rund 65 cm Spannweite, und Arthropleura, über 2 m lang.",
    "Die Kontinente stoßen zum Superkontinent Pangäa zusammen.",
    ""],
  ["20-perm", "Perm", 298.9, 280, "", "über 25 %", "Perm_(Geologie)", "#B48C77", "#533826",
    "Fast alles Land gehört zu Pangäa. Im Inneren wird es trocken.",
    "Im Bild Dimetrodon. Er ist kein Dinosaurier, sondern näher mit uns Säugetieren verwandt.",
    "Am Südpol liegt anfangs noch viel Eis, später wird es wärmer.",
    ""],
  ["21-massensterben", "Massensterben", 254, 252, "", "unsicher", "Perm-Trias-Grenze", "#604B42", "#332821",
    "Das größte Massensterben überhaupt. Im Meer verschwinden wohl über 80 % der Arten.",
    "Auch an Land sterben sehr viele Arten. Die Trilobiten gibt es danach nicht mehr.",
    "In Sibirien fließt gewaltig viel Lava aus. CO₂ heizt das Klima auf, dem Meer fehlt Sauerstoff.",
    ""],
  ["22-trias", "Trias", 246, 210, "", "um 20 %", "Trias_(Geologie)", "#A38D7E", "#4A3828",
    "Das Leben erholt sich. Die ersten Dinosaurier und Säugetiere erscheinen.",
    "Im Bild Plateosaurus, ein Pflanzenfresser, der bis zu 10 m lang wurde.",
    "Pangäa beginnt langsam zu zerbrechen.",
    ""],
  ["23-jurameer", "Jurameer", 201.4, 182, "", "um 20 %", "Jura_(Geologie)", "#4A6C68", "#1E3533",
    "Große Teile Mitteleuropas liegen unter einem warmen Flachmeer.",
    "Im Bild der Fischsaurier Stenopterygius zwischen Ammoniten und Belemniten.",
    "Der Atlantik beginnt sich zu öffnen.",
    ""],
  ["24-oberer-jura", "Oberer Jura", 161.5, 150, "", "um 20 %", "Oberjura", "#A89586", "#4D4735",
    "In einem klaren, warmen Meer lagern sich in Süddeutschland mächtige helle Kalke ab.",
    "Im Bild der Urvogel Archaeopteryx. Gefunden wurde er bisher nur in Bayern.",
    "Schwämme bauen am Meeresboden Riffe. Heute ragen sie oft als Felsen aus der Landschaft.",
    ""],
  ["25-kreide", "Kreide", 143.1, 67, "", "um 20 %", "Kreide_(Geologie)", "#917E69", "#382F19",
    "Treibhausklima: kaum Eis an den Polen, das Meer steht sehr hoch. Blütenpflanzen breiten sich aus.",
    "Im Bild Triceratops. Er lebte erst ganz am Ende, vor 68 bis 66 Mio. Jahren, in Nordamerika.",
    "Südamerika und Afrika trennen sich, der Südatlantik entsteht.",
    ""],
  ["26-kreide-einschlag", "Der Einschlag", 66, 66, "", "um 20 %", "Chicxulub-Krater", "#785E52", "#423522",
    "Ein rund 10 km großer Asteroid schlägt im heutigen Mexiko ein.",
    "Etwa drei Viertel aller Arten sterben aus, auch alle Dinosaurier außer den Vögeln.",
    "Staub und Ruß verdunkeln den Himmel, jahrelang wird es kalt. In Indien fließt dazu viel Lava aus.",
    ""],
  ["27-palaeozaen", "Paläozän", 64, 60, "", "um 20 %", "Paläozän", "#897960", "#312E1B",
    "Nach den Dinosauriern breiten sich die Säugetiere aus.",
    "Im Bild kleine Säugetiere, wie sie damals im Wald lebten. Auch frühe Verwandte der Affen gibt es schon.",
    "Am Ende wird es in wenigen Tausend Jahren 5 bis 8 °C wärmer.",
    ""],
  ["00-eozaen", "Eozän", 56, 38, "", "um 20 %", "Eozän", "#8C755B", "#4E402A",
    "Eine der wärmsten Zeiten der letzten 66 Mio. Jahre. In Mitteleuropa wachsen Palmen.",
    "Im Bild Palaeotherium, ein früher Verwandter der Pferde, gebaut fast wie ein Tapir.",
    "Indien stößt mit Asien zusammen, der Himalaja wächst. Auch die Alpen heben sich.",
    ""],
  ["28-oligozaen", "Oligozän", 33.9, 30, "", "um 21 %", "Oligozän", "#B99986", "#4E3F24",
    "Es wird kühler. Am Südpol wächst eine große Eiskappe.",
    "Im Bild Paraceratherium aus Asien, eines der größten Landsäugetiere, fast 5 m hoch an der Schulter.",
    "Der Oberrheingraben sinkt ein, daneben heben sich Schwarzwald und Vogesen.",
    ""],
  ["29-miozaen", "Miozän", 23.04, 15, "", "um 21 %", "Miozän", "#A68C75", "#493C29",
    "Grasländer breiten sich aus, viele Arten von Menschenaffen leben auch in Europa.",
    "Im Bild Gomphotherium, ein Verwandter der Elefanten mit vier Stoßzähnen.",
    "Vor rund 15 Mio. Jahren schlägt ein Asteroid das Nördlinger Ries.",
    ""],
  ["30-pliozaen", "Pliozän", 5.333, 3, "", "21 %", "Pliozän", "#AB8C75", "#57432B",
    "Kurz vor den Eiszeiten ist es noch etwas wärmer als heute.",
    "Im Bild Anancus mit seinen über 3 m langen Stoßzähnen. In Afrika gehen Vormenschen aufrecht.",
    "Nord- und Südamerika wachsen bei Panama zusammen.",
    ""],
  ["31-eiszeit", "Eiszeit", 2.58, 0.03, "", "21 %", "Pleistozän", "#B89E90", "#604B38",
    "Kalt- und Warmzeiten wechseln sich ab. In Kaltzeiten liegt das Meer bis zu 120 m tiefer.",
    "Im Bild Wollhaarmammuts. Uns Menschen, Homo sapiens, gibt es seit etwa 300.000 Jahren.",
    "Gletscher aus den Alpen reichen zeitweise bis an die Donau.",
    ""],
  ["32-heute", "Heute", 0.0117, 0.005, "ca. 15 °C", "21 %", "Holozän", "#8C755E", "#443920",
    "Seit 11.700 Jahren ist das Klima recht stabil. Hier passt alles hinein, was wir Geschichte nennen.",
    "Im Bild Rehe auf einer Wacholderheide. Solche Heiden gibt es nur, weil Schafe sie abweiden.",
    "Der Mensch verändert das Klima. CO₂ liegt bei über 420 ppm, so viel wie seit Millionen Jahren nicht.",
    ""],
];
// PhanDA: Alter, Temperatur in °C, CO2 in ppm
const CLIMATE = [0.01,14,280,0.07,11,240,0.45,12,240,1.3,13,250,2.2,14,300,3.1,16,260,4.5,16,300,6.3,17,370,9.4,21,420,12.7,24,560,14.9,24,780,18.2,24,590,21.7,22,580,25.2,23,520,30.6,23,620,35.8,26,800,39.4,28,880,44.5,27,1050,52,32,1180,55.9,34,1270,57.6,26,960,62.6,29,810,69.1,25,940,77.9,28,970,84.7,31,620,87.5,32,720,91.6,36,750,97.2,34,860,106.8,26,810,117.3,32,870,124,31,750,129.6,27,810,135.2,28,840,140.4,27,830,146.2,27,720,152,24,770,158.2,24,740,163.4,20,870,166.7,18,940,169.5,21,900,172.8,23,1090,179.4,26,800,188.6,24,820,197.1,25,1070,203.6,22,1270,216.5,25,1010,232.2,23,950,239.2,19,710,245.7,26,650,250.9,28,710,253.1,18,790,256.9,22,600,264.4,19,470,271.8,14,340,278.8,19,660,286.9,21,760,292,21,470,296.2,20,520,301.3,17,460,305.4,14,430,311.1,18,340,319.3,14,330,326.9,12,350,338.5,13,460,353,22,400,365.2,24,810,375,28,980,382.1,26,1000,389.8,22,710,402.4,25,2030,414.8,29,2020,420.9,33,1280,423.9,34,1240,425.9,26,1190,428.7,21,520,431.8,20,510,435.8,24,630,440.8,19,620,444.1,21,620,449,28,480,455.5,27,480,463.8,31,2550,470.3,31,3240,474.2,32,3330,482,32,3260];
const LENGTHS = [0, 24, 70, 23.5, 400, 22, 540, 21.3, 1000, 19, 2000, 19, 2460, 17, 3200, 13, 4500, 5];   // Alter, Stunden am Tag

const between = (table, width, column, a) => {
  let i = 0; while (i + width < table.length && table[i + width] < a) i += width;
  const j = Math.min(i + width, table.length - width); if (a <= table[i] || i === j) return table[i + column];
  return table[i + column] + (table[j + column] - table[i + column]) * Math.min(1, (a - table[i]) / (table[j] - table[i]));
};
const parts = ms => { const d = new Date(ms); return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() }; };
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
// Wie weit ist das Jahr? 0 am 1. Januar um 0 Uhr, 1 am Ende des 31. Dezember
const yearOf = (ms) => { const p = parts(ms), first = Date.UTC(p.year, 0, 1), days = (Date.UTC(p.year + 1, 0, 1) - first) / DAY; return { p, days, done: ((Date.UTC(p.year, p.month - 1, p.day) - first) / DAY + (p.hour + p.minute / 60) / 24) / days }; };
// Das Bild rückt alle 6 Stunden weiter, an Silvester ab Mittag jede Stunde und in der letzten Stunde alle 10 Minuten
const slotOf = p => (p.month < 12 || p.day < 31 || p.hour < 12 ? 360 : p.hour < 23 ? 60 : 10);
const slotStart = (ms) => { const p = parts(ms); return ms - ms % 60000 - (p.hour * 60 + p.minute) % slotOf(p) * 60000; };
const exact = (ms) => EARTH * (1 - yearOf(ms).done);
const ageAt = (ms) => Math.min(exact(slotStart(ms)), S[sceneAt(exact(ms))][2]);
const sceneAt = age => { let i = 0; while (i + 1 < S.length && S[i + 1][2] >= age) i++; return i; };
const dateOf = (age, year) => { const first = Date.UTC(year, 0, 1), length = Date.UTC(year + 1, 0, 1) - first, d = new Date(Math.min(first + length - 1000, first + length * (1 - age / EARTH))); return d.getUTCDate() + ". " + MONTHS[d.getUTCMonth()]; };
const de = (v, digits) => v.toFixed(digits).replace(".", ","), dots = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ".");
const ago = a => a >= 1000 ? "vor " + de(a / 1000, 2).replace(/0$/, "") + " Mrd. Jahren" : a >= 10 ? "vor " + Math.round(a) + " Mio. Jahren" : a >= 1 ? "vor " + de(a, 1) + " Mio. Jahren" : a > 0.0117 ? "vor " + dots(a >= 0.1 ? Math.round(a * 100) * 10000 : Math.round(a * 1000) * 1000) + " Jahren" : "seit 11.700 Jahren";
const eon = a => a > 4031 ? "Hadaikum" : a > 2500 ? "Archaikum" : a > 538.8 ? "Proterozoikum" : a > 251.9 ? "Erdaltertum" : a > 66 ? "Erdmittelalter" : a > 23.04 ? "Paläogen" : a > 2.58 ? "Neogen" : "Quartär";

const facts = (s, a) => {
  const hours = between(LENGTHS, 2, 1, a), known = a <= 483;
  return {
    warm: s[4] || (known ? "ca. " + Math.round(between(CLIMATE, 3, 1, a)) + " °C" : "warm"), air: s[5],
    day: a > 4500 ? "unklar" : a > 4031 ? "unter 10 Std." : (a > 0.5 ? "ca. " : "") + (a > 400 ? Math.round(hours) : de(hours, 1).replace(",0", "")) + " Std.",
    sun: (a < 1 ? "100" : a < 100 ? de(100 / (1 + 0.4 * a / EARTH), 1) : Math.round(100 / (1 + 0.4 * a / EARTH))) + " %",
    co2: a < 0.0117 ? "über 420 ppm" : known ? "ca. " + dots(Math.round(between(CLIMATE, 3, 2, a) / 10) * 10) + " ppm" : a > 538.8 ? "wohl viel" : "viel",
    days: a > 4031 ? "unklar" : (a > 0.5 ? "ca. " : "") + Math.round(8766 / hours),
  };
};

const heute = yearOf(jetzt), dran = sceneAt(exact(jetzt)), alter = ageAt(jetzt);
// Die Texte "Bei uns" stehen nur in der eigenen Fassung. Sie werden auf dem iPhone gemerkt, damit sie bleiben, wenn der Updater die öffentliche Fassung holt.
const EIGENE = S.some(s => s[12]) ? S.map(s => s[12]) : null, GEMERKT = lies("erde-bei-uns"), ORTSTEXTE = EIGENE || GEMERKT;
if (EIGENE && JSON.stringify(EIGENE) !== JSON.stringify(GEMERKT)) merke("erde-bei-uns", EIGENE);
function beiUns(s) { const t = BEI_UNS && ORTSTEXTE && ORTSTEXTE[S.indexOf(s)]; return t ? [["Bei uns", t]] : []; }
const WEISS = new Color("#FFFFFF"), WEICH = new Color("#FFFFFF", 0.85), GOLD = new Color("#FFD9A0");

/* ---------- BILDER ---------- */

// iOS zeigt in Widgets keine Bilder an, die viel größer als das Widget sind, und gibt nur etwa 30 MB Speicher her.
// Darum wird jedes Bild einmal zugeschnitten, verkleinert und abgedunkelt, und dann nur noch das kleine geladen.
async function bildFuer(name, f, B, H) {
  const klein = pfadZu("erde-" + name + "-" + f + "-" + B + "x" + H + "-3.jpg");
  if (lager.fileExists(klein)) { const b = lager.readImage(klein); if (b) return b; }
  try {
    const gross = pfadZu("erde-" + name + ".jpg");
    if (!lager.fileExists(gross)) lager.write(gross, await hole(PICTURES + name + ".jpg", "daten"));
    const roh = Image.fromData(lager.read(gross));
    if (!roh) { lager.remove(gross); throw new Error("Datei unlesbar"); }
    const b = zuschneiden(roh, f, B, H);
    lager.write(klein, Data.fromJPEG(b));
    schritte.push("Bild neu gemacht");
    return b;
  } catch (e) { schritte.push("Bild: " + e.message); return null; }
}
function zuschneiden(bild, f, B, H) {
  const m = Math.min(2, Math.sqrt(480000 / (B * H))), b0 = Math.round(B * m), h0 = Math.round(H * m), hoch = f === "hoch", gross = f === "large";
  const c = new DrawContext(); c.size = new Size(b0, h0); c.opaque = true; c.respectScreenScale = false;
  const mass = Math.max(b0 / bild.size.width, (h0 + (gross ? 36 * m : 0)) / bild.size.height), b = bild.size.width * mass, h = bild.size.height * mass;
  c.drawImageInRect(bild, new Rect((b0 - b) / 2, (h0 - h) / 2 + (gross ? 18 * m : 0), b, h));
  const schleier = (von, bis, a0, a1) => {
    const n = Math.max(1, Math.round((bis - von) / 3));
    for (let i = 0; i < n; i++) { const y0 = Math.round(von + (bis - von) * i / n), y1 = Math.round(von + (bis - von) * (i + 1) / n); c.setFillColor(new Color("#080A0C", a0 + (a1 - a0) * (i + 0.5) / n)); c.fillRect(new Rect(0, y0, b0, y1 - y0)); }
  };
  schleier(0, h0 * (hoch ? 0.3 : gross ? 0.4 : 0.62), 0.7, 0);
  schleier(h0 * (hoch ? 0.72 : gross ? 0.58 : 0.55), h0, 0, hoch || gross ? 0.88 : 0.7);
  return c.getImage();
}

// Das Jahr in Tagen: was vorbei ist, leuchtet, der gezeigte Tag ist weiß. Farben: Hadaikum, Archaikum, Proterozoikum und die Zeit der Tiere.
const GRUND = new Color("#080A0C", 0.4), TAGE = heute.days, MONATSANFANG = Array.from({ length: 13 }, (_, m) => Math.round((Date.UTC(heute.p.year, m, 1) - Date.UTC(heute.p.year, 0, 1)) / DAY));
function tagVon(alt) { return Math.max(0, Math.min(TAGE - 1, Math.floor((1 - alt / EARTH) * TAGE))); }
function tagFarbe(i, vorbei) { const v = (i + 0.5) / TAGE * EARTH; return new Color(v < 536 ? "#A8584A" : v < 2067 ? "#B39A80" : v < 4028.2 ? "#D07F66" : "#EAD9A8", vorbei ? 1 : 0.3); }
function rund(c, x, y, b, h, r, farbe) { const p = new Path(); p.addRoundedRect(new Rect(x, y, b, h), r, r); c.addPath(p); c.setFillColor(farbe); c.fillPath(); }
function leer(b, h) { const c = new DrawContext(); c.size = new Size(b, h); c.opaque = false; c.respectScreenScale = true; return c; }
// Nur in ganz groß, sonst ist kein Platz: jede Spalte ist eine Woche ab Montag, jedes Kästchen ein Tag
function kalender(b, tag) {
  const s = (b - 2) / 54, k = s - 1.2, c = leer(b, Math.ceil(7 * s + 15)), los = (new Date(Date.UTC(heute.p.year, 0, 1)).getUTCDay() + 6) % 7, ort = i => [1 + Math.floor((i + los) / 7) * s, 1.5 + (i + los) % 7 * s];
  for (let i = 0; i < TAGE; i++) { const [x, y] = ort(i); if (i > tag) rund(c, x, y, k, k, 1.1, GRUND); if (i !== tag) rund(c, x, y, k, k, 1.1, tagFarbe(i, i < tag)); }
  const [x, y] = ort(tag); rund(c, x - 1.5, y - 1.5, k + 3, k + 3, 2, new Color("#141414")); rund(c, x - 0.8, y - 0.8, k + 1.6, k + 1.6, 1.6, new Color("#FFFFFF"));
  c.setFont(Font.systemFont(9)); c.setTextColor(WEICH); c.setTextAlignedLeft();
  for (let m = 0; m < 12; m++) c.drawTextInRect(MONTHS[m].slice(0, 3), new Rect(1 + Math.ceil((MONATSANFANG[m] + los) / 7) * s, 7 * s + 2, 26, 12));
  return c.getImage();
}
// Alle anderen Größen: 12 Monate, bis zum gezeigten Tag gefüllt
function monate(b, tag, namen) {
  const c = leer(b, namen ? 27 : 16), X = i => i / TAGE * b;
  for (let m = 0; m < 12; m++) {
    const von = MONATSANFANG[m], bis = MONATSANFANG[m + 1], x0 = X(von), n = (X(bis) - x0 - 1.5) / (bis - von);
    if (bis > tag + 1) { const i = Math.max(von, tag + 1); c.setFillColor(GRUND); c.fillRect(new Rect(x0 + (i - von) * n, 3, (bis - i) * n, 10)); }
    for (let i = von; i < bis; i++) { c.setFillColor(tagFarbe(i, i <= tag)); c.fillRect(new Rect(x0 + (i - von) * n, 3, n, 10)); }
    if (namen) { const dran = tag >= von && tag < bis; c.setFont(dran ? Font.boldSystemFont(10) : Font.systemFont(10)); c.setTextColor(dran ? WEISS : WEICH); c.setTextAlignedCenter(); c.drawTextInRect(MONTHS[m][0], new Rect(x0, 15, X(bis) - x0, 12)); }
  }
  const x = Math.max(0, Math.min(b - 5, X(tag + 0.5) - 2.5)); rund(c, x, 0, 5, 16, 2.5, new Color("#141414")); rund(c, x + 1, 1, 3, 14, 1.5, new Color("#FFFFFF"));
  return c.getImage();
}

// Der nächste große Moment mit Countdown. Unter zwei Tagen zählt iOS jede Sekunde selbst herunter, sonst stehen die Tage da.
function naechste(n) { return [heute.p.year, heute.p.year + 1].flatMap(j => MOMENTE.map(m => [momentZeit(j, m[0]).getTime(), m[1]])).filter(x => x[0] > jetzt).sort((a, b) => a[0] - b[0]).slice(0, n); }
function kurzZeit(ms) { const p = parts(ms); return p.day + ". " + MONTHS[p.month - 1].slice(0, 3) + ", " + p.hour + ":" + String(p.minute).padStart(2, "0"); }
function countdown(o, f, innen) {
  const [a, b] = naechste(2), hoch = f === "hoch", mittel = f === "medium", rechts = mittel ? 84 : 100, H = mittel ? 18 : 34;
  const q = o.addStack(); q.size = new Size(innen, H); q.centerAlignContent();
  const l = q.addStack(); l.layoutVertically(); l.size = new Size(innen - rechts, H);
  const z = l.addStack(); if (!mittel) { schreib(z, "Als Nächstes, " + kurzZeit(a[0]), Font.mediumSystemFont(11), WEICH); z.addSpacer(); l.addSpacer(2); }
  const y = mittel ? z : l.addStack(); schreib(y, (mittel ? "Nächstes: " : "") + a[1], Font.semiboldSystemFont(mittel ? 13 : 14), WEISS, 0.7); y.addSpacer();
  const c = q.addStack(); c.size = new Size(rechts, H); c.centerAlignContent(); c.addSpacer();
  if (a[0] - jetzt < 2 * DAY) { const u = c.addDate(new Date(a[0])); u.applyTimerStyle(); u.font = Font.boldMonospacedSystemFont(mittel ? 14 : 18); u.textColor = GOLD; u.lineLimit = 1; u.minimumScaleFactor = 0.6; u.rightAlignText(); }
  else schreib(c, "in " + Math.floor((a[0] - jetzt) / DAY) + " Tagen", Font.semiboldSystemFont(mittel ? 13 : 15), GOLD);
  if (hoch) { o.addSpacer(3); const d = o.addStack(); schreib(d, "Danach: " + b[1] + ", " + kurzZeit(b[0]), Font.systemFont(11), WEICH, 0.7); d.addSpacer(); }
}

/* ---------- WIDGET ---------- */

async function baueWidget(f) {
  const w = new ListWidget(), z = zustand({ hinten: false, wahl: -1 }, 20), st = z.wert, a = aktion();
  // Jeder Tipp nennt das Ziel, nicht den Schritt. So stimmt es auch, wenn iOS das Skript für einen Tipp zweimal startet.
  if (a === "hinten" || a === "vorne") st.hinten = a === "hinten";
  if (a && a.startsWith("zeit-")) st.wahl = Number(a.slice(5));
  if (a === "heute" || st.wahl === dran) st.wahl = -1;
  z.sichern();

  // Neu malen, wenn das Jahr ein Stück weiter ist: alle 6 Stunden, an Silvester öfter, und wenn eine neue Zeit beginnt
  let weiter = slotStart(jetzt) + slotOf(heute.p) * MIN;
  if (S[dran + 1]) weiter = Math.min(weiter, jetzt + (exact(jetzt) - S[dran + 1][2]) / EARTH * heute.days * DAY + MIN);
  if (st.hinten || st.wahl >= 0) weiter = Math.min(weiter, jetzt + 21 * MIN);
  // Ist der nächste große Moment vorbei, soll der Countdown zum übernächsten wechseln
  w.refreshAfterDate = new Date(Math.min(Math.max(weiter, jetzt + 5 * MIN), Math.max(naechste(1)[0][0] + 2000, jetzt + MIN)));

  const nr = st.wahl < 0 ? dran : st.wahl, s = S[nr], alt = st.wahl < 0 ? alter : s[3], x = facts(s, alt), datum = st.wahl < 0 ? heute.p.day + ". " + MONTHS[heute.p.month - 1] : dateOf(alt, heute.p.year);
  if (f === "accessoryInline") { w.addText("Erde: " + S[dran][1]); return w; }
  if (f === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const t = w.addText(Math.round(heute.done * 100) + "%"); t.font = Font.boldSystemFont(18); t.centerAlignText();
    const u = w.addText("Erde"); u.font = Font.systemFont(10); u.centerAlignText();
    return w;
  }
  if (f === "accessoryRectangular") {
    const y = facts(S[dran], alter);
    [[S[dran][1], Font.boldSystemFont(15)], [ago(alter), Font.systemFont(14)], [y.warm, Font.systemFont(12)]].forEach(([t, schrift]) => { const q = w.addText(t); q.font = schrift; q.lineLimit = 1; q.minimumScaleFactor = 0.7; });
    return w;
  }

  const [B, H] = masse(f), rand = f === "small" ? 14 : 16, innen = B - 2 * rand, hinten = st.hinten;
  // Nur eins von beiden setzen: Bild oder Verlauf
  const bild = hinten ? null : await bildFuer(s[0], f, B, H);
  if (bild) w.backgroundImage = bild;
  else { const g = new LinearGradient(); g.colors = [new Color(dunkler(s[7])), new Color(dunkler(s[8]))]; g.locations = [0, 1]; w.backgroundGradient = g; }
  w.setPadding(rand, rand, rand, rand);

  // Knöpfe und Tippfläche liegen nebeneinander, nie ineinander: eine Tippfläche um andere herum reagiert auf dem iPhone nicht.
  const klein = f === "small", K = klein ? 30 : f === "medium" ? 28 : 34, serif = n => new Font("Georgia-Bold", n), dunkel = new Color("#000000", bild ? 0.4 : 0.3);   // dunkle Knöpfe, damit man sie auf jedem Bild sieht
  const drehen = q => knopf(q, hinten ? "photo" : "info", hinten ? "Bild zeigen" : "Infos zeigen", hinten ? "vorne" : "hinten", K, false, dunkel);
  if (!klein) {
    const q = w.addStack(), i = st.wahl < 0 ? dran : st.wahl, mittel = f === "medium"; q.centerAlignContent(); q.size = new Size(innen, K);
    schreib(q, mittel ? s[1] : datum, mittel ? serif(st.wahl < 0 ? 20 : 17) : Font.semiboldSystemFont(14), mittel ? WEISS : WEICH, 0.7); q.addSpacer(); q.addSpacer(6);
    if (st.wahl >= 0) { const h = q.addStack(); h.size = new Size(mittel ? 48 : 58, K); h.cornerRadius = K / 2; h.centerAlignContent(); tippbar(h, "Heute", "heute", new Color("#000000", 0.4)); schreib(h, "Heute", Font.semiboldSystemFont(12), WEISS); q.addSpacer(6); }
    knopf(q, "chevron.left", "Frühere Zeit", "zeit-" + (i + S.length - 1) % S.length, K, false, dunkel); q.addSpacer(6); knopf(q, "chevron.right", "Spätere Zeit", "zeit-" + (i + 1) % S.length, K, false, dunkel); q.addSpacer(6); drehen(q);
  }
  const fuss = klein ? 34 : hinten && f === "hoch" ? 44 : 0, hoehe = H - 2 * rand - (klein ? 0 : K) - fuss;
  const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, hoehe); tippbar(o, hinten ? "Bild zeigen" : "Infos zeigen", hinten ? "vorne" : "hinten");
  const zeile = was => { const q = o.addStack(); q.centerAlignContent(); was(q); q.addSpacer(); };
  if (hinten) rueckseite(o, zeile, f, s, x, alt, serif, hoehe); else vorderseite(o, zeile, f, s, x, alt, datum, serif);
  const streifen = (ziel, breite) => { const jahr = f === "hoch" ? kalender(breite, tagVon(alt)) : monate(breite, tagVon(alt), !klein), b = ziel.addImage(jahr); b.imageSize = jahr.size; };
  if (!hinten && !bild) { zeile(q => schreib(q, "Bild lädt nicht", Font.systemFont(10), WEICH)); o.addSpacer(2); }
  if (klein) { w.addSpacer(4); const q = w.addStack(); q.centerAlignContent(); q.size = new Size(innen, K); if (!hinten) streifen(q, innen - K - 8); q.addSpacer(); drehen(q); }
  else if (!hinten) streifen(o, innen);
  else if (fuss) {
    w.addSpacer(10);
    const q = w.addStack(), l = q.addStack(); l.size = new Size(160, 34); l.cornerRadius = 17; l.centerAlignContent(); l.backgroundColor = new Color("#FFFFFF", 0.15); l.url = "https://de.wikipedia.org/wiki/" + encodeURI(s[6]);
    schreib(l, "Mehr auf Wikipedia", Font.semiboldSystemFont(13), WEISS); q.addSpacer();
  }
  return w;
}
function dunkler(hex) { return "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.42).toString(16).padStart(2, "0")).join(""); }

function vorderseite(o, zeile, f, s, x, alt, datum, serif) {
  if (f === "small") {
    zeile(q => schreib(q, s[1], serif(17), WEISS, 0.7)); o.addSpacer(2);
    zeile(q => schreib(q, ago(alt).replace(" Jahren", " J."), Font.mediumSystemFont(13), WEISS, 0.7));
    o.addSpacer(); return;
  }
  if (f === "medium") {
    o.addSpacer();
    countdown(o, f, masse(f)[0] - 32); o.addSpacer(3);
    const q = o.addStack(); schreib(q, ago(alt), Font.semiboldSystemFont(13), WEISS); q.addSpacer(); schreib(q, datum, Font.mediumSystemFont(13), WEISS);
    o.addSpacer(7); return;
  }
  o.addSpacer(2);
  zeile(q => schreib(q, s[1], serif(f === "hoch" ? 36 : 28), WEISS, 0.7)); o.addSpacer(2);
  zeile(q => schreib(q, eon(alt) + ", " + ago(alt), Font.mediumSystemFont(15), WEISS));
  o.addSpacer();
  // In groß bleibt ohne die Werte mehr vom Bild frei, sie stehen in der App
  if (f === "hoch") { werte(o, [["Temperatur", x.warm], ["Sauerstoff", x.air], ["Tageslänge", x.day], ["Sonne", x.sun]]); o.addSpacer(10); }
  countdown(o, f, masse(f)[0] - 32);
  o.addSpacer(12);
}
function werte(o, liste, breite) {
  const q = o.addStack();
  liste.forEach(([a, b], i) => { if (i && !breite) q.addSpacer(); const c = q.addStack(); c.layoutVertically(); if (breite) c.size = new Size(breite, 32); schreib(c, a, Font.mediumSystemFont(11), WEICH); c.addSpacer(2); if (!breite) { schreib(c, b, Font.semiboldSystemFont(13), WEISS); return; } const z = c.addStack(); schreib(z, b, Font.semiboldSystemFont(13), WEISS); z.addSpacer(); });
}

function rueckseite(o, zeile, f, s, x, alt, serif, hoehe) {
  const texte = [["Was passiert", s[9]], ["Leben", s[10]], ["Erde", s[11]]].concat(beiUns(s));
  const absatz = ([a, b], n, zeilen, luft) => { schreib(o, a, Font.semiboldSystemFont(n - 1), GOLD); schreib(o, b, Font.systemFont(n), WEISS, 0.75, zeilen); if (luft == null) o.addSpacer(); else o.addSpacer(luft); };
  if (f === "small") { zeile(q => schreib(q, s[1], serif(14), WEISS, 0.7)); o.addSpacer(3); schreib(o, s[9], Font.systemFont(13), WEISS, 0.7, Math.floor((hoehe - 21) / 15.6)); o.addSpacer(); return; }
  if (f === "medium") {
    const n = masse(f)[1] < 160 ? 11.5 : 13;   // kleinere iPhones
    o.addSpacer(n < 13 ? 2 : 5); absatz(texte[0], n, 2, n < 13 ? 2 : 4); absatz(texte[1], n, 2); return;
  }
  const hoch = f === "hoch";
  zeile(q => schreib(q, s[1], serif(hoch ? 28 : 22), WEISS, 0.7));
  zeile(q => schreib(q, eon(alt) + ", " + ago(alt), Font.mediumSystemFont(hoch ? 14 : 13), WEICH));
  o.addSpacer(hoch ? 14 : 8);
  if (hoch) { const drittel = (masse(f)[0] - 32) / 3; werte(o, [["Temperatur", x.warm], ["Sauerstoff", x.air], ["CO₂", x.co2]], drittel); o.addSpacer(8); werte(o, [["Tageslänge", x.day], ["Tage im Jahr", String(x.days)], ["Sonnenstärke", x.sun]], drittel); o.addSpacer(14); }
  texte.forEach(t => absatz(t, hoch ? (masse(f)[1] < 520 ? 13 : 14) : 12.5, hoch ? 4 : 2, hoch ? (masse(f)[1] < 520 ? 6 : 11) : 4));
  o.addSpacer();
}

/* ---------- INFOS IN DER APP ---------- */

async function zeigeApp() {
  const v = new WebView();
  v.shouldAllowRequest = r => { if (/^https:\/\/mitteilung\.test/.test(r.url)) { probeMitteilung(); return false; } if (/^https:\/\/de\.(m\.)?wikipedia\.org/.test(r.url)) { Safari.open(r.url); return false; } return true; };
  const zeiten = S.map((s, i) => {
    const a = i === dran ? alter : s[3], f = facts(s, a);
    return { bild: PICTURES + s[0] + ".jpg", titel: s[1], farbe: s[8], datum: i === dran ? heute.p.day + ". " + MONTHS[heute.p.month - 1] : dateOf(a, heute.p.year), wann: eon(a) + ", " + ago(a), platz: 1 - a / EARTH,
      werte: [["Temperatur", f.warm], ["Sauerstoff", f.air], ["CO₂", f.co2], ["Tageslänge", f.day], ["Tage im Jahr", String(f.days)], ["Sonnenstärke", f.sun]],
      texte: [["Was passiert", s[9]], ["Leben", s[10]], ["Erde", s[11]]].concat(beiUns(s)), wiki: "https://de.wikipedia.org/wiki/" + encodeURI(s[6]) };
  });
  // Das Bild von heute kommt aus dem Speicher vom iPhone, falls es schon da ist. Die Widget-Fassungen werden hier gleich mitgemacht.
  for (const f of ["small", "medium", "large", "hoch"]) { const [B, H] = masse(f); await bildFuer(S[dran][0], f, B, H); }
  try { const p = pfadZu("erde-" + S[dran][0] + ".jpg"); if (lager.fileExists(p)) zeiten[dran].bild = "data:image/jpeg;base64," + lager.read(p).toBase64String(); } catch (e) { schritte.push("Bild für die App: " + e.message); }
  const geplant = await planeMitteilungen(), momente = MOMENTE.map(([a, t, x]) => [a, t, x.replace(/ (Noch|Bis Mitternacht) [^.]*\.$/, ""), momentAlter(a)]);
  await v.loadHTML(SEITE().replace("__MOMENTE__", () => JSON.stringify(momente)).replace("__GEPLANT__", () => JSON.stringify(geplant)).replace("__ZEITEN__", () => JSON.stringify(zeiten)).replace("__DRAN__", () => String(dran)).replace("__TECHNIK__", () => JSON.stringify(technik().concat(schritte))));
  await v.present(true);
}

function SEITE() { return String.raw`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:#0B0D10;color:#fff;font:16px/1.45 -apple-system,Inter,sans-serif}
.bild{position:relative;height:62vh;min-height:360px;overflow:hidden;touch-action:pan-y;-webkit-user-select:none;user-select:none}
.bild img{width:100%;height:100%;object-fit:cover;display:block}
.bild:after{content:"";position:absolute;inset:0;background:linear-gradient(#080A0C99,#080A0C00 28%,#080A0C00 55%,#0B0D10)}
.ueber{position:absolute;z-index:1;left:20px;right:20px;bottom:10px;text-shadow:0 1px 6px #0009}
h1{font:700 34px/1.15 Georgia,serif;margin:0 0 4px}.ueber p{margin:0;color:#ffffffe0}
nav{position:absolute;z-index:1;left:12px;right:12px;top:calc(14px + env(safe-area-inset-top));display:flex;gap:8px;justify-content:flex-end}
button,.wiki{font:600 15px -apple-system,Inter,sans-serif;color:#fff;background:#0009;border:0;border-radius:22px;height:44px;min-width:44px;padding:0 16px}
button[hidden]{display:none}.pf{font-size:24px;padding:0 0 4px}
main{padding:14px 20px calc(36px + env(safe-area-inset-bottom))}
.band{position:relative;height:8px;border-radius:4px;background:linear-gradient(90deg,#7A2E22 11.7%,#8E6A4E 11.7% 45.3%,#B0573C 45.3% 88.2%,#D8C08A 88.2%);margin:8px 0 20px}
.band i{position:absolute;top:-4px;width:6px;height:16px;border-radius:3px;background:#fff;box-shadow:0 0 0 1px #000a;transform:translateX(-50%)}
.uhr{background:#ffffff14;border-radius:16px;padding:14px 16px;margin-bottom:20px}.uhr small{display:block;font-size:12px;color:#ffffffc0}.uhr .j{font:700 25px/1.25 Georgia,serif;font-variant-numeric:tabular-nums;margin-bottom:10px}
.uhr b{font-weight:600}.uhr p+small{margin-top:10px}.uhr #le{font-size:14px;color:#ffffffd9}.uhr.neu{animation:neu 2.5s}@keyframes neu{0%{background:#FFD9A0;color:#000}}
.uhr summary{margin-top:8px;font-weight:600;font-size:14px;min-height:44px;padding:12px 0 0}#ml div{display:grid;grid-template-columns:106px 1fr;gap:10px;padding:7px 0;border-top:1px solid #ffffff1f;font-size:14px}#ml .weg{opacity:.55}#ml small{font-size:12px}
.probe{display:inline-flex;align-items:center;height:44px;padding:0 16px;margin:12px 0 6px;border-radius:22px;background:#ffffff2e;color:#fff;text-decoration:none;font:600 15px -apple-system,Inter,sans-serif}#gp{font-size:12px;color:#ffffffc0}
.werte{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 10px;margin-bottom:8px}.werte span{display:block;font-size:12px;color:#ffffffc0}.werte b{font-size:15px;font-weight:600}
h2{font-size:14px;color:#FFD9A0;margin:18px 0 2px}main p{margin:0}
.wiki{display:inline-flex;align-items:center;margin-top:24px;background:#ffffff2e;text-decoration:none}
summary{min-height:36px;padding:8px 0}#te p{margin:4px 0}footer{margin-top:22px;font-size:12px;color:#ffffff99}
</style>
<div class="bild" id="b"><img id="i" alt=""><nav><button id="h" hidden>Heute</button><button class="pf" id="z" aria-label="Frühere Zeit">‹</button><button class="pf" id="v" aria-label="Spätere Zeit">›</button></nav><div class="ueber"><h1 id="t"></h1><p id="w"></p></div></div>
<main><div class="band"><i id="m"></i></div><div class="uhr" id="u"><small>Auf der Erd-Uhr ist es gerade</small><div class="j" id="j"></div><small>Als Nächstes</small><p><b id="nt"></b><br><span id="nz"></span></p><small id="lz"></small><p><b id="lt"></b></p><p id="le"></p>
<details><summary>Alle großen Momente</summary><div id="ml"></div><a class="probe" href="https://mitteilung.test/">Mitteilung ausprobieren</a><p id="gp"></p></details></div><div class="werte" id="k"></div><div id="x"></div><a class="wiki" id="l">Mehr auf Wikipedia</a>
<footer>Ein Tag im Jahr entspricht rund 12,5 Millionen Jahren. Viele Werte sind Schätzungen. Die Bilder sind mit KI gemalt.<details><summary>Technik</summary><div id="te"></div></details></footer></main>
<script>
const TECHNIK=__TECHNIK__,Z=__ZEITEN__,DRAN=__DRAN__,$=i=>document.getElementById(i);let n=DRAN;
function zeig(){const s=Z[n];document.body.style.setProperty('--f',s.farbe);$('b').style.background=s.farbe;$('i').src=s.bild;$('t').textContent=s.titel;$('w').textContent=s.datum+' · '+s.wann;$('h').hidden=n===DRAN;$('m').style.left=s.platz*100+'%';$('l').href=s.wiki;
 $('k').replaceChildren(...s.werte.map(([a,b])=>{const d=document.createElement('div'),x=document.createElement('span'),y=document.createElement('b');x.textContent=a;y.textContent=b;d.append(x,y);return d}));
 $('x').replaceChildren(...s.texte.flatMap(([a,b])=>{const x=document.createElement('h2'),y=document.createElement('p');x.textContent=a;y.textContent=b;return[x,y]}));
 for(const k of[1,-1])new Image().src=Z[(n+k+Z.length)%Z.length].bild}
const geh=k=>{n=(n+k+Z.length)%Z.length;zeig()};$('z').onclick=()=>geh(-1);$('v').onclick=()=>geh(1);$('h').onclick=()=>{n=DRAN;zeig()};
let x0=null,y0=0;const b=$('b');b.ontouchstart=e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY};b.ontouchend=e=>{if(x0==null)return;const d=e.changedTouches[0].clientX-x0,q=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(d)>45&&Math.abs(d)>Math.abs(q)*1.5)geh(d<0?1:-1)};
const M=__MOMENTE__,E=4567,TG=864e5,zwei=v=>String(v).padStart(2,'0'),punkte=v=>String(v).replace(/\B(?=(\d{3})+$)/g,'.');$('gp').textContent=__GEPLANT__+' Zum Ausprobieren antippen und das iPhone gleich sperren, nach 10 Sekunden kommt sie.';
// Alles in der Uhrzeit an der Wand, als wäre sie UTC
const wand=()=>{const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds(),d.getMilliseconds())};
const zeit=(y,a)=>{const s=Date.UTC(y,0,1);return Math.round((s+(Date.UTC(y+1,0,1)-s)*(1-a/E))/1000)*1000};
const text=t=>{const d=new Date(t);return d.getUTCDate()+'. '+['Jan','Feb','März','Apr','Mai','Juni','Juli','Aug','Sep','Okt','Nov','Dez'][d.getUTCMonth()]+', '+zwei(d.getUTCHours())+':'+zwei(d.getUTCMinutes())};
const bis=ms=>{const s=Math.ceil(ms/1000),t=Math.floor(s/86400),h=Math.floor(s/3600)%24,m=Math.floor(s/60)%60;return t>1?'in '+t+' Tagen':t?'in 1 Tag und '+h+' Std.':h?'in '+h+' Std. '+m+' Min.':m?'in '+m+' Min. '+s%60+' Sek.':'in '+s+(s===1?' Sekunde':' Sekunden')};
let war=null;function tick(){const w=wand(),y=new Date(w).getUTCFullYear(),s=Date.UTC(y,0,1),alle=[y-1,y,y+1].flatMap(j=>M.map(m=>[zeit(j,m[0]),m])),n=alle.find(x=>x[0]>w),l=alle.filter(x=>x[0]<=w).pop();
 $('j').textContent='vor '+punkte(Math.round(E*1e6*(1-(w-s)/(Date.UTC(y+1,0,1)-s))))+' Jahren';$('nt').textContent=n[1][1];$('nz').textContent=bis(n[0]-w)+' · '+text(n[0]);
 if(war===l[0])return;if(war!==null){$('u').classList.remove('neu');void $('u').offsetWidth;$('u').classList.add('neu')}war=l[0];
 $('lz').textContent='Zuletzt · '+text(l[0])+' · '+l[1][3];$('lt').textContent=l[1][1];$('le').textContent=l[1][2];
 $('ml').replaceChildren(...M.map(m=>{const z=zeit(y,m[0]),d=document.createElement('div'),a=document.createElement('span'),b=document.createElement('span'),c=document.createElement('b'),e=document.createElement('small');a.textContent=text(z);c.textContent=m[1];e.textContent=m[3];if(z<=w)d.className='weg';b.append(c,e);d.append(a,b);return d}))}
tick();setInterval(tick,100);
zeig();TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});
</script></html>`; }

await starte(baueWidget, zeigeApp);
