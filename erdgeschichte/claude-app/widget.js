// Erdgeschichte als Jahr: 4567 Millionen Jahre auf ein Kalenderjahr verteilt. Vorne das Bild der Zeit, hinten die Infos.
// Zeiten: Chronostratigraphische Tabelle der ICS (2024/12). Temperatur und CO2 ab 485 Mio. Jahren: PhanDA, Judd u. a. 2024, Science.
// Sauerstoff: Mills u. a. 2023. Temperatur des Präkambriums: Krissansen-Totton u. a. 2018. Tageslänge: Lantink 2022, Mitchell und Kirscher 2023, de Winter 2020.
const PICTURES = "https://raw.githubusercontent.com/Humpedei/iphone-widgets/main/erdgeschichte/";
const EARTH = 4567, HOUR = 3600000, DAY = 24 * HOUR;
const INK = "#FFFFFF", SOFT = "#FFFFFFD9", ACCENT = "#FFD9A0";
// Datei, Titel, ab wann (Mio. Jahre), Alter im Bild, Temperatur und Sauerstoff (wenn nicht berechnet), Wikipedia, Grundfarben, dann 3 Texte: was passiert, Leben, Erde
const S = [
  ["01-magmaozean", "Magmaozean", 4567, 4567, "über 1.000 °C", "0 %", "Hadaikum", "#773F29", "#4F2110",
    "Die junge Erde ist so heiß, dass ihre Oberfläche schmilzt. Schweres Eisen sinkt ab und bildet den Kern.",
    "Noch keins. Es gibt weder Meere noch eine feste Kruste.",
    "Ständig schlagen Brocken ein und heizen weiter auf. Kontinente gibt es nicht."],
  ["02-mondentstehung", "Mondentstehung", 4500, 4500, "über 1.000 °C", "0 %", "Entstehung_des_Mondes", "#744831", "#5A321D",
    "Ein etwa marsgroßer Körper trifft die Erde. Aus den Trümmern entsteht der Mond.",
    "Noch keins. Der Einschlag schmilzt die Oberfläche wieder auf.",
    "Das Trümmerband lief um die Erde, nicht wie im Bild um den Mond. Der Mond war anfangs viel näher."],
  ["03-erste-kruste-dauerregen", "Dauerregen", 4400, 4400, "unsicher", "0 %", "Hadaikum", "#635E60", "#34302F",
    "Die Oberfläche kühlt ab, Wasserdampf regnet aus. Die ersten Meere entstehen.",
    "Aus dieser Zeit nicht nachgewiesen.",
    "Winzige Zirkone aus Australien sind bis zu 4,4 Mrd. Jahre alt, das älteste bekannte Material der Erde."],
  ["04-urmeer-archaikum", "Urmeer", 4031, 4000, "0 bis 50 °C", "fast 0 %", "Archaikum", "#C07E51", "#4A4126",
    "Das Archaikum beginnt. Fast überall ist Meer, durch gelöstes Eisen war es vielleicht grünlich.",
    "Vermutlich die ersten Einzeller. Sichere Spuren sind etwas jünger.",
    "Der Acasta-Gneis in Kanada ist rund 4 Mrd. Jahre alt, eines der ältesten Gesteine der Welt."],
  ["05-stromatolithen", "Stromatolithen", 3480, 3480, "0 bis 50 °C", "fast 0 %", "Stromatolith", "#C38660", "#5E442E",
    "Bakterien bauen in flachen Buchten Hügel aus Kalk auf, die Stromatolithen.",
    "Nur Einzeller. Die Hügel sind die ältesten Spuren von Leben, die man mit bloßem Auge sieht.",
    "Die Luft enthält fast keinen Sauerstoff, dafür wohl viel CO₂ und Methan."],
  ["06-erste-landmassen", "Erstes Festland", 3000, 3000, "0 bis 50 °C", "fast 0 %", "Kraton", "#A98C80", "#474340",
    "Größere, stabile Landmassen wachsen heran, die Kratone.",
    "Einzeller im Meer. Einige setzen vielleicht schon Sauerstoff frei.",
    "Das Land ist nackter Fels. Flüsse laufen breit auseinander, weil keine Pflanze das Ufer hält."],
  ["07-das-meer-rostet", "Das Meer rostet", 2450, 2400, "0 bis 50 °C", "unter 1 %", "Große_Sauerstoffkatastrophe", "#90858F", "#523126",
    "Sauerstoff aus der Fotosynthese sammelt sich an und lässt das Eisen im Meer rosten.",
    "Für viele Bakterien von damals ist Sauerstoff Gift.",
    "Das rostige Eisen sinkt ab. Aus solchen Bändererzen stammt ein großer Teil des Eisens, das wir nutzen."],
  ["08-erste-vereisung", "Erste Eiszeit", 2300, 2300, "eisig", "unter 1 %", "Paläoproterozoische_Vereisung", "#808D9F", "#3B4750",
    "Die erste große Vereisung. Vermutlich baute der Sauerstoff das wärmende Methan in der Luft ab.",
    "Nur Einzeller. Sie überstehen die Kälte im Wasser.",
    "Spuren der Gletscher liegen am Huronsee in Kanada. Daher heißt sie auch Huronische Eiszeit."],
  ["09-vredefort-einschlag", "Vredefort-Krater", 2023, 2023, "0 bis 50 °C", "unter 2 %", "Vredefort-Krater", "#987D71", "#3F3129",
    "Ein Asteroid von mindestens 10 km Größe schlägt im heutigen Südafrika ein.",
    "Einzeller. Ob sie darunter litten, weiß niemand.",
    "Der Krater war ursprünglich wohl 250 bis 300 km breit, der größte nachgewiesene der Erde."],
  ["10-superkontinent-columbia", "Columbia", 1950, 1800, "0 bis 50 °C", "unter 2 %", "Columbia_(Kontinent)", "#D4A089", "#6C3423",
    "Fast alles Land schließt sich zu einem Superkontinent zusammen. Er heißt Columbia oder Nuna.",
    "Wohl die ersten Zellen mit Zellkern, Vorfahren von Pflanzen, Tieren und Pilzen.",
    "Das Land ist kahle Wüste. Rostroter Sand zeigt, dass nun Sauerstoff in der Luft ist."],
  ["11-ruhige-milliarde", "Ruhige Milliarde", 1600, 1400, "0 bis 50 °C", "unter 2 %", "Mesoproterozoikum", "#AC9195", "#554940",
    "Hunderte Millionen Jahre lang ändert sich wenig. Geologen sagen auch „langweilige Milliarde“.",
    "Bakterien und einfache Algen. Das Land bleibt fast unbelebt.",
    "Der Tag bleibt lange bei rund 19 Stunden stehen, weil sich Kräfte von Mond und Sonne ausgleichen."],
  ["12-superkontinent-rodinia", "Rodinia", 1050, 1000, "0 bis 50 °C", "unter 2 %", "Rodinia", "#A1867B", "#423D2F",
    "Der Superkontinent Rodinia wächst zusammen. An den Nähten falten sich Gebirge auf.",
    "Rotalgen von damals gelten als ältester Nachweis von geschlechtlicher Fortpflanzung.",
    "Ab etwa 750 Mio. Jahren bricht Rodinia wieder auseinander."],
  ["13-schneeball-erde", "Schneeball Erde", 720, 700, "weit unter 0 °C", "unsicher", "Schneeball_Erde", "#BBA79F", "#72737B",
    "Die Erde friert zweimal fast ganz zu, wohl bis an den Äquator.",
    "Einzeller und Algen überleben, vielleicht in Schmelzwasser und an Vulkanen.",
    "Vulkane stoßen weiter CO₂ aus. Nach Millionen Jahren wird es so warm, dass das Eis rasch schmilzt."],
  ["14-ediacarium", "Ediacarium", 635, 560, "unsicher", "unter 10 %", "Ediacarium", "#5B5F50", "#3A3220",
    "Die ersten größeren Lebewesen tauchen auf, meist weich und ohne Schale.",
    "Im Bild: Dickinsonia, flach wie eine Matte, Charnia, geformt wie ein Farn, und die kleine Kimberella.",
    "Nach dem großen Eis kommt mehr Sauerstoff ins Meer."],
  ["15-kambrium", "Kambrium", 538.8, 508, "warm", "5 bis 10 %", "Kambrium", "#4C6464", "#3A3327",
    "In kurzer Zeit entstehen fast alle Tierstämme. Man nennt das Kambrische Explosion.",
    "Im Bild jagt Anomalocaris über Trilobiten. Die kleine Opabinia hatte fünf Augen.",
    "Das Land ist noch kahl. Die meisten Kontinente liegen auf der Südhalbkugel."],
  ["16-ordovizium", "Ordovizium", 486.85, 450, "", "10 bis 15 %", "Ordovizium", "#475D60", "#453D30",
    "Das Leben im Meer wird viel artenreicher. Am Ende folgt ein Massensterben, wohl durch eine Eiszeit.",
    "Im Bild ein Kopffüßer mit geradem Gehäuse, verwandt mit dem Nautilus, dazu Seelilien und Trilobiten.",
    "Gondwana wandert über den Südpol."],
  ["17-silur", "Silur", 443.1, 425, "", "10 bis 15 %", "Silur", "#AA9182", "#624E39",
    "Pflanzen erobern das Land. Die ersten sind winzig und haben keine Blätter.",
    "Im Bild der Seeskorpion Eurypterus. Am Ufer wächst Cooksonia, nur wenige Zentimeter hoch.",
    "Nach der Eiszeit steigt das Meer und bildet warme Flachmeere."],
  ["18-devon", "Devon", 419.62, 375, "", "15 bis 20 %", "Devon_(Geologie)", "#947F6A", "#4C3C28",
    "Fische beherrschen das Meer, an Land wachsen die ersten Wälder.",
    "Im Bild Tiktaalik, ein Fisch mit Hals und kräftigen Flossen, nah verwandt mit den ersten Landwirbeltieren.",
    "Das Jahr hatte rund 400 Tage. Das verraten feine Linien in fossilen Korallen."],
  ["19-karbon", "Karbon", 358.86, 305, "", "über 25 %", "Karbon", "#937F66", "#453925",
    "Riesige Sumpfwälder wachsen. Aus ihnen wird später die Steinkohle.",
    "Im Bild die Riesenlibelle Meganeura, rund 65 cm Spannweite, und Arthropleura, über 2 m lang.",
    "Die Kontinente stoßen zum Superkontinent Pangäa zusammen."],
  ["20-perm", "Perm", 298.9, 280, "", "über 25 %", "Perm_(Geologie)", "#B48C77", "#533826",
    "Fast alles Land gehört zu Pangäa. Im Inneren wird es trocken.",
    "Im Bild Dimetrodon. Er ist kein Dinosaurier, sondern näher mit uns Säugetieren verwandt.",
    "Am Südpol liegt anfangs noch viel Eis, später wird es wärmer."],
  ["21-massensterben", "Massensterben", 254, 252, "", "unsicher", "Perm-Trias-Grenze", "#604B42", "#332821",
    "Das größte Massensterben überhaupt. Im Meer verschwinden wohl über 80 % der Arten.",
    "Auch an Land sterben sehr viele Arten. Die Trilobiten gibt es danach nicht mehr.",
    "In Sibirien fließt gewaltig viel Lava aus. CO₂ heizt das Klima auf, dem Meer fehlt Sauerstoff."],
  ["22-trias", "Trias", 246, 210, "", "um 20 %", "Trias_(Geologie)", "#A38D7E", "#4A3828",
    "Das Leben erholt sich. Die ersten Dinosaurier und Säugetiere erscheinen.",
    "Im Bild Plateosaurus, ein Pflanzenfresser, der bis zu 10 m lang wurde.",
    "Pangäa beginnt langsam zu zerbrechen."],
  ["23-jurameer", "Jurameer", 201.4, 182, "", "um 20 %", "Jura_(Geologie)", "#4A6C68", "#1E3533",
    "Große Teile Mitteleuropas liegen unter einem warmen Flachmeer.",
    "Im Bild der Fischsaurier Stenopterygius zwischen Ammoniten und Belemniten.",
    "Der Atlantik beginnt sich zu öffnen."],
  ["24-oberer-jura", "Oberer Jura", 161.5, 150, "", "um 20 %", "Oberjura", "#A89586", "#4D4735",
    "In einem klaren, warmen Meer lagern sich in Süddeutschland mächtige helle Kalke ab.",
    "Im Bild der Urvogel Archaeopteryx. Gefunden wurde er bisher nur in Bayern.",
    "Schwämme bauen am Meeresboden Riffe. Heute ragen sie oft als Felsen aus der Landschaft."],
  ["25-kreide", "Kreide", 143.1, 67, "", "um 20 %", "Kreide_(Geologie)", "#917E69", "#382F19",
    "Treibhausklima: kaum Eis an den Polen, das Meer steht sehr hoch. Blütenpflanzen breiten sich aus.",
    "Im Bild Triceratops. Er lebte erst ganz am Ende, vor 68 bis 66 Mio. Jahren, in Nordamerika.",
    "Südamerika und Afrika trennen sich, der Südatlantik entsteht."],
  ["26-kreide-einschlag", "Der Einschlag", 66, 66, "", "um 20 %", "Chicxulub-Krater", "#785E52", "#423522",
    "Ein rund 10 km großer Asteroid schlägt im heutigen Mexiko ein.",
    "Etwa drei Viertel aller Arten sterben aus, auch alle Dinosaurier außer den Vögeln.",
    "Staub und Ruß verdunkeln den Himmel, jahrelang wird es kalt. In Indien fließt dazu viel Lava aus."],
  ["27-palaeozaen", "Paläozän", 64, 60, "", "um 20 %", "Paläozän", "#897960", "#312E1B",
    "Nach den Dinosauriern breiten sich die Säugetiere aus.",
    "Im Bild kleine Säugetiere, wie sie damals im Wald lebten. Auch frühe Verwandte der Affen gibt es schon.",
    "Am Ende wird es in wenigen Tausend Jahren 5 bis 8 °C wärmer."],
  ["00-eozaen", "Eozän", 56, 38, "", "um 20 %", "Eozän", "#8C755B", "#4E402A",
    "Eine der wärmsten Zeiten der letzten 66 Mio. Jahre. In Mitteleuropa wachsen Palmen.",
    "Im Bild Palaeotherium, ein früher Verwandter der Pferde, gebaut fast wie ein Tapir.",
    "Indien stößt mit Asien zusammen, der Himalaja wächst. Auch die Alpen heben sich."],
  ["28-oligozaen", "Oligozän", 33.9, 30, "", "um 21 %", "Oligozän", "#B99986", "#4E3F24",
    "Es wird kühler. Am Südpol wächst eine große Eiskappe.",
    "Im Bild Paraceratherium aus Asien, eines der größten Landsäugetiere, fast 5 m hoch an der Schulter.",
    "Der Oberrheingraben sinkt ein, daneben heben sich Schwarzwald und Vogesen."],
  ["29-miozaen", "Miozän", 23.04, 15, "", "um 21 %", "Miozän", "#A68C75", "#493C29",
    "Grasländer breiten sich aus, viele Arten von Menschenaffen leben auch in Europa.",
    "Im Bild Gomphotherium, ein Verwandter der Elefanten mit vier Stoßzähnen.",
    "Vor rund 15 Mio. Jahren schlägt ein Asteroid das Nördlinger Ries."],
  ["30-pliozaen", "Pliozän", 5.333, 3, "", "21 %", "Pliozän", "#AB8C75", "#57432B",
    "Kurz vor den Eiszeiten ist es noch etwas wärmer als heute.",
    "Im Bild Anancus mit seinen über 3 m langen Stoßzähnen. In Afrika gehen Vormenschen aufrecht.",
    "Nord- und Südamerika wachsen bei Panama zusammen."],
  ["31-eiszeit", "Eiszeit", 2.58, 0.03, "", "21 %", "Pleistozän", "#B89E90", "#604B38",
    "Kalt- und Warmzeiten wechseln sich ab. In Kaltzeiten liegt das Meer bis zu 120 m tiefer.",
    "Im Bild Wollhaarmammuts. Uns Menschen, Homo sapiens, gibt es seit etwa 300.000 Jahren.",
    "Gletscher aus den Alpen reichen zeitweise bis an die Donau."],
  ["32-heute", "Heute", 0.0117, 0.005, "ca. 15 °C", "21 %", "Holozän", "#8C755E", "#443920",
    "Seit 11.700 Jahren ist das Klima recht stabil. Hier passt alles hinein, was wir Geschichte nennen.",
    "Im Bild Rehe auf einer Wacholderheide. Solche Heiden gibt es nur, weil Schafe sie abweiden.",
    "Der Mensch verändert das Klima. CO₂ liegt bei über 420 ppm, so viel wie seit Millionen Jahren nicht."],
];
// Eigene Region, freiwillig: Dateiname der Zeit und ein Satz, zum Beispiel "23-jurameer": "Hier war damals Meer.". Steht etwas da, zeigt die Rückseite den Abschnitt "Bei uns".
const HOME = {};
// PhanDA: Alter, Temperatur in °C, CO2 in ppm
const CLIMATE = [0.01,14,280,0.07,11,240,0.45,12,240,1.3,13,250,2.2,14,300,3.1,16,260,4.5,16,300,6.3,17,370,9.4,21,420,12.7,24,560,14.9,24,780,18.2,24,590,21.7,22,580,25.2,23,520,30.6,23,620,35.8,26,800,39.4,28,880,44.5,27,1050,52,32,1180,55.9,34,1270,57.6,26,960,62.6,29,810,69.1,25,940,77.9,28,970,84.7,31,620,87.5,32,720,91.6,36,750,97.2,34,860,106.8,26,810,117.3,32,870,124,31,750,129.6,27,810,135.2,28,840,140.4,27,830,146.2,27,720,152,24,770,158.2,24,740,163.4,20,870,166.7,18,940,169.5,21,900,172.8,23,1090,179.4,26,800,188.6,24,820,197.1,25,1070,203.6,22,1270,216.5,25,1010,232.2,23,950,239.2,19,710,245.7,26,650,250.9,28,710,253.1,18,790,256.9,22,600,264.4,19,470,271.8,14,340,278.8,19,660,286.9,21,760,292,21,470,296.2,20,520,301.3,17,460,305.4,14,430,311.1,18,340,319.3,14,330,326.9,12,350,338.5,13,460,353,22,400,365.2,24,810,375,28,980,382.1,26,1000,389.8,22,710,402.4,25,2030,414.8,29,2020,420.9,33,1280,423.9,34,1240,425.9,26,1190,428.7,21,520,431.8,20,510,435.8,24,630,440.8,19,620,444.1,21,620,449,28,480,455.5,27,480,463.8,31,2550,470.3,31,3240,474.2,32,3330,482,32,3260];
const LENGTHS = [0, 24, 70, 23.5, 400, 22, 540, 21.3, 1000, 19, 2000, 19, 2460, 17, 3200, 13, 4500, 5];   // Alter, Stunden am Tag

const between = (table, width, column, a) => {
  let i = 0; while (i + width < table.length && table[i + width] < a) i += width;
  const j = Math.min(i + width, table.length - width); if (a <= table[i] || i === j) return table[i + column];
  return table[i + column] + (table[j + column] - table[i + column]) * Math.min(1, (a - table[i]) / (table[j] - table[i]));
};
const FORMATS = new Map();
const parts = (ms, zone) => { if (!FORMATS.has(zone)) FORMATS.set(zone, new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })); const p = {}; for (const { type, value } of FORMATS.get(zone).formatToParts(new Date(ms))) p[type] = Number(value); return p; };
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
// Wie weit ist das Jahr? 0 am 1. Januar um 0 Uhr, 1 am Ende des 31. Dezember
const yearOf = (ms, zone) => { const p = parts(ms, zone), first = Date.UTC(p.year, 0, 1), days = (Date.UTC(p.year + 1, 0, 1) - first) / DAY; return { p, days, done: ((Date.UTC(p.year, p.month - 1, p.day) - first) / DAY + (p.hour + p.minute / 60) / 24) / days }; };
// Das Bild rückt alle 6 Stunden weiter, an Silvester ab Mittag jede Stunde und in der letzten Stunde alle 10 Minuten
const slotOf = p => (p.month < 12 || p.day < 31 || p.hour < 12 ? 360 : p.hour < 23 ? 60 : 10);
const slotStart = (ms, zone) => { const p = parts(ms, zone); return ms - ms % 60000 - (p.hour * 60 + p.minute) % slotOf(p) * 60000; };
const exact = (ms, zone) => EARTH * (1 - yearOf(ms, zone).done);
const ageAt = (ms, zone) => Math.min(exact(slotStart(ms, zone), zone), S[sceneAt(exact(ms, zone))][2]);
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
const t = (s, font, weight = "regular", o = {}) => Text(s, { font, weight, color: INK, lineLimit: 1, ...o });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };

widget = {
  layout: 2,
  initialState: { back: false, pick: null, day: "" },   // pick: die gewählte Zeit beim Blättern, gilt nur am selben Tag
  refreshMinutes: 360,
  timeline(ctx) {
    const zone = ctx.timeZone, { days } = yearOf(ctx.now, zone), age = exact(ctx.now, zone), out = [];
    let at = slotStart(ctx.now, zone);
    while (at < ctx.now + 13 * HOUR || out.length < 4) { at += slotOf(parts(at, zone)) * 60000; out.push(at); }
    for (const s of S) { const start = Math.ceil((ctx.now + (age - s[2]) / EARTH * days * DAY) / 60000) * 60000; if (start > ctx.now && start < at) out.push(start); }
    return [...new Set(out)].sort((a, b) => a - b).slice(0, 16).map(at => ({ at, state: {} }));
  },
  actions: {
    flip(ctx) { ctx.state.back = !ctx.state.back; },
    step(ctx, args) {
      const { p } = yearOf(ctx.now, ctx.timeZone), day = p.year + "-" + p.month + "-" + p.day, now = sceneAt(exact(ctx.now, ctx.timeZone));
      const from = ctx.state.day === day && ctx.state.pick != null ? ctx.state.pick : now, to = (from + args.by + S.length) % S.length;
      ctx.state.pick = to === now ? null : to; ctx.state.day = day;
    },
    today(ctx) { ctx.state.pick = null; },
  },
  leftOut: { small: ["flip", "step", "today"] },

  render(ctx) {
    const f = ctx.family, w = ctx.width, h = ctx.height, zone = ctx.timeZone, year = yearOf(ctx.now, zone), live = ageAt(ctx.now, zone), now = sceneAt(exact(ctx.now, zone));
    const picked = ctx.state.pick != null && ctx.state.day === year.p.year + "-" + year.p.month + "-" + year.p.day, i = picked ? ctx.state.pick : now;
    const s = S[i], a = picked ? s[3] : live, v = facts(s, a), small = f === "small", back = ctx.state.back && !small, medium = f === "medium", tall = f === "extraLarge", inner = w - 40;
    const date = picked ? dateOf(a, year.p.year) : year.p.day + ". " + MONTHS[year.p.month - 1];

    const veil = (y, height, from, to) => Rectangle({ fill: { linear: ["#080A0C" + from, "#080A0C" + to] }, width: w, height, offset: { x: 0, y } });
    const lower = f === "large" ? 36 : 0;   // in Groß sitzt das Motiv etwas tiefer, unter dem Titel
    const picture = Image(PICTURES + s[0] + ".jpg", { mode: "fill", media: true, width: w, height: h + lower, margin: { bottom: -lower }, label: s[1] });
    const scene = back ? [picture, Rectangle({ fill: "#0B0D10D4", width: w, height: h })]
      : [picture, veil(0, h * (medium || small ? 0.62 : tall ? 0.3 : 0.4), "B3", "00"), veil(h * (medium || small ? 0.55 : tall ? 0.68 : 0.58), h * (medium || small ? 0.45 : tall ? 0.32 : 0.42), "00", medium || small ? "B3" : "E0")];
    const turn = (body, label = back ? "Bild zeigen" : "Infos zeigen") => Button({ action: "flip", label }, body);
    const arrow = (icon, by, label) => Button({ action: "step", args: { by } }, Icon(icon, { label, font: 17, weight: "semibold", color: INK, width: 32, height: 32, frameAlign: "center" }));
    const travel = HStack({ spacing: 8 }, picked ? Button({ action: "today" }, HStack({ height: 32, padding: { horizontal: 12 }, clip: "capsule", background: "#FFFFFF33" }, t("Heute", 13, "semibold", { fixedSize: true }))) : null, arrow("caret-left", -1, "Frühere Zeit"), arrow("caret-right", 1, "Spätere Zeit"));
    // Das Jahr als Gesteinsband: Hadaikum, Archaikum, Proterozoikum und die Zeit der Tiere. Die Marke steht am gezeigten Tag.
    const band = width => { const cuts = [[536, "#7A2E22"], [1531, "#8E6A4E"], [1961.2, "#B0573C"], [538.8, "#D8C08A"]], at = 1 - a / EARTH; return ZStack({ align: "leading", width, height: 16, label: Math.round(at * 100) + " Prozent der Erdgeschichte" }, HStack({ spacing: 0, width, height: 8, clip: "capsule" }, cuts.map(([part, fill]) => Rectangle({ fill, width: width * part / EARTH, height: 8 }))), Capsule({ fill: INK, width: 5, height: 16, border: { color: "#000000AA", width: 1 }, offset: { x: (width - 5) * at, y: 0 } })); };
    const root = (...kids) => ZStack({ align: "topLeading", fullBleed: true, width: w, height: h, containerBackground: { linear: [s[7], s[8]] }, tint: ACCENT, color: INK }, scene, kids);
    const title = (font, o = {}) => t(s[1], font, "bold", { design: "serif", minScale: 0.7, ...o });

    if (small) return root(VStack({ align: "leading", spacing: 2, padding: 20, width: w, height: h }, title(17), t(ago(a).replace(" Jahren", " J."), 13, "medium", { minScale: 0.7 }), Spacer({ minLength: 0 }), band(w - 40)));

    if (medium) return root(VStack({ align: "leading", spacing: 0, padding: 20, width: w, height: h },
      HStack({ align: "center", spacing: 8, height: 32, maxWidth: "infinity" }, turn(title(17, { ...LEFT, height: 32 })), travel),
      Spacer({ minLength: 8 }),
      turn(back ? VStack({ align: "leading", spacing: 4, maxWidth: "infinity", height: 82 }, t(eon(a) + ", " + ago(a), 13, "semibold", { color: ACCENT, ...LEFT }), Text(s[9], { font: 13, color: INK, lineLimit: 4, lineGap: 1, ...LEFT }), Spacer({ minLength: 0 }))
        : VStack({ align: "leading", spacing: 0, maxWidth: "infinity", height: 82 }, Spacer({ minLength: 0 }), HStack({ spacing: 8, maxWidth: "infinity" }, t(ago(a), 13, "semibold", LEFT), t(date, 13, "medium", { fixedSize: true })), Rectangle({ fill: "clear", width: 1, height: 6 }), band(inner)))));

    const head = [HStack({ align: "center", spacing: 8, height: 32, maxWidth: "infinity" }, turn(t(date, 13, "semibold", { ...LEFT, height: 32, color: SOFT })), travel)];
    if (!back) {
      const cell = (name, value, align) => VStack({ align: "leading", spacing: 2, fixedSize: true }, t(name, 11, "medium", { color: SOFT }), t(value, 13, "semibold"));
      return root(VStack({ align: "leading", spacing: 0, padding: { top: 14, bottom: 20, leading: 20, trailing: 20 }, width: w, height: h }, head, Spacer({ minLength: 8, height: 8 }),
        turn(VStack({ align: "leading", spacing: 2, maxWidth: "infinity" }, title(tall ? 32 : 28, LEFT), t(eon(a) + ", " + ago(a), 15, "medium", { ...LEFT, minScale: 0.8 }))),
        Rectangle({ fill: "clear", width: 1, height: 8 }),
        turn(Rectangle({ fill: "clear", maxWidth: "infinity", maxHeight: "infinity" })),
        Rectangle({ fill: "clear", width: 1, height: 8 }),
        turn(VStack({ align: "leading", spacing: 12, maxWidth: "infinity" }, HStack({ align: "top", spacing: 0, maxWidth: "infinity" }, [cell("Temperatur", v.warm), Spacer({ minLength: 4 }), cell("Sauerstoff", v.air), Spacer({ minLength: 4 }), cell("Tageslänge", v.day), Spacer({ minLength: 4 }), cell("Sonne", v.sun)]), band(inner)))));
    }

    // Rückseite: was passiert, Leben, Erde und, wenn eingetragen, die eigene Region. Ganz groß zeigt dazu alle Werte.
    const part = (icon, name, text) => HStack({ align: "top", spacing: 8, maxWidth: "infinity" }, Icon(icon, { font: 17, style: "fill", color: ACCENT, width: 22, height: 18, label: name }),
      VStack({ align: "leading", spacing: 1, maxWidth: "infinity" }, tall ? t(name, 13, "semibold", { color: ACCENT, ...LEFT }) : null, Text(text, { font: 13, color: INK, lineLimit: tall ? 4 : 3, lineGap: tall ? 2 : 0, ...LEFT })));
    const value = (name, say) => VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, t(name, 11, "medium", { color: SOFT, ...LEFT }), t(say, 13, "semibold", { ...LEFT, minScale: 0.7 }));
    const table = VStack({ spacing: 8 }, HStack({ spacing: 8 }, value("Temperatur", v.warm), value("Sauerstoff", v.air), value("CO₂", v.co2)), HStack({ spacing: 8 }, value("Tageslänge", v.day), value("Tage im Jahr", v.days), value("Sonnenstärke", v.sun)));
    return root(VStack({ align: "leading", spacing: 0, padding: { top: 14, bottom: 14, leading: 20, trailing: 20 }, width: w, height: h },
      HStack({ align: "center", spacing: 8, height: 32, maxWidth: "infinity" }, turn(title(17, { ...LEFT, height: 32 })), travel), Rectangle({ fill: "clear", width: 1, height: 8 }),
      turn(VStack({ align: "leading", spacing: tall ? 12 : 7, maxWidth: "infinity", maxHeight: "infinity" }, tall ? t(eon(a) + ", " + ago(a), 15, "medium", LEFT) : null, tall ? table : null,
        part("clock", "Was passiert", s[9]), part("paw-print", "Leben", s[10]), part("globe", "Erde", s[11]), HOME[s[0]] ? part("map-pin", "Bei uns", HOME[s[0]]) : null, Spacer({ minLength: 0 }))),
      Rectangle({ fill: "clear", width: 1, height: 8 }),
      Link("https://de.wikipedia.org/wiki/" + encodeURI(s[6]), HStack({ spacing: 6, height: 32, padding: { horizontal: 14 }, clip: "capsule", background: "#FFFFFF2E" }, t("Mehr auf Wikipedia", 13, "semibold", { fixedSize: true }), Icon("arrow-up-right", { font: 13, color: INK, label: "öffnet Wikipedia" })))));
  },

  lockScreen: {
    circular: ctx => { const { done } = yearOf(ctx.now, ctx.timeZone); return Gauge({ value: Math.round(done * 100), min: 0, max: 100, valueLabel: Math.round(done * 100) + "%", label: "Erdgeschichte", style: "circularCapacity" }); },
    rectangular: ctx => { const a = ageAt(ctx.now, ctx.timeZone), s = S[sceneAt(exact(ctx.now, ctx.timeZone))], v = facts(s, a); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(s[1], { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.8 }), Text(ago(a), { font: 15, lineLimit: 1, minScale: 0.7 }), Text(v.warm, { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => Text("Erde: " + S[sceneAt(exact(ctx.now, ctx.timeZone))][1]),
  },
};
