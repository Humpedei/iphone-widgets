// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: moon;

// ASTRO: Sonne (echte Bilder, wenige Minuten alt), Sonnensystem, Mond und Himmel zum Umschalten.
// Für die App Scriptable (iPhone, ab Version 1.8). Wichtig beim Widget: "When Interacting" auf "Run Script".
// Einmal in Scriptable öffnen und den Standort erlauben. Ohne Standort gilt die Mitte Deutschlands.
//
// Nur die Sonnenbilder kommen aus dem Netz (NASA/SDO, Zahlen von NOAA), alles andere rechnet das iPhone. Der Standort bleibt auf dem Gerät.
// Soll ein Widget mit einer bestimmten Ansicht anfangen: beim Widget unter "Parameter" sonne, planeten, mond oder himmel eintragen.

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-30 23:49";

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

/* ---------- HIMMELSDATEN ---------- */

// Gebaut mit werkzeuge/sterne.py. Zeichenpaare zur Basis 64: Ort = Rektaszension und Deklination + 90 in Zehntel Grad, Land = Länge + 180 und Breite + 90.
// Sterne (dazu Helligkeit und Farbe) und Linien der Sternbilder stammen aus d3-celestial, dafür gilt:
//
// Copyright (c) 2015, Olaf Frohn
// All rights reserved.
//
// Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
//
// 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
//
// 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
//
// 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
//
// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
//
// Landflächen: Natural Earth (gemeinfrei)
const STERNE = "fRbt18f05R9bxrh4exyn4AfmHEk8f8colggocicOh7hYeUjh3Q58k5dUfekCw-4El3Kxftncta4dn3aOgFoDvtckp3CG9YqJibisrsRQ9srbt_4Ls3Mwl9sayn4AsqnNfYt6gn9yu4hMj3v9tm59vEFa8hv3cJf3v4cMiyw5lD3bw9d9dUw4PV6Kw7dkdNw4j86Hw5ufmQx87_lTxiH88Ix7pXnKxtgL9YxlwllNy6jE4NywFj7myge3l5yaDq3iyBfygEy8kw5xy9LU5dy65Ys1zleZbgz3mbcJzB4-hLzvoehazv1JbgzsIm9ZA5x58oAs0liDA72KjEAEdBczA5yPpGABRf6LAEFdg2Ab7mkuA84SkHAzrJgmAa2enzA7tM6qB8iV7QB3lN4PBcAxifB9lq7iBFvqmFB9LMknBl1BmVBvG4m7BCc-e1C50nnjCgw25JC5BxayC6Dt8JCvyt6GC5yd7uC5pTmUC9yAijCrOYfDDCFw7-D5127tDurVmtD9EgbDD9S3itDFhm9vE6NYnSEdlZ5uE5MIjoEsS6gsE878eJEFCZcqE9wF6HE4qlhhFbBKa-F7d0biFcst69F5sMblF6IF9pF9zRcCF7AVf4Fv4vhkFbdh8LG6e3jUG6tuaqGq3nnuGbwDgYGkz67lG4bCjgGCph6mGqtB3hG4F38fG4h58hGEH09qGAKmfKGCC4dvGECsnHGqp740G4tMdSGfd7d9G4vh8lG9yPbAGbFzeOHvc2dhHbCIhrHrErgkHvsK4VH4F2mfHrAy7EH4cRaQHoD7j0Hl101_HkCW9GH4Hia6Hs0xgsH4j3ahHhBk4aHe99j3HdER5pHCF66hH58VhRI6uzfOIrP4bzIc4F4sIeKil7I8eZhBIEzV3lI8Qi4FIA6-7NIbIWaOIghufnI6ukk3I6Bt9_I49jkkI4Cla4IeOtdcIp7emrImmY3VIdRgiOIpg16aIwtjbvI8POe1Ir9jbZJEdchnJ5mVhOJoGr9kJsvdasJqFJ7PJiIMgfJ854jyJbqal1Jvz-piJ9Dy88J4Pl8eJ68JlyJ6eT9nJ5gyamJ6sxayJzbPkWJjtY3rJ4y4k3JcJLisKuLJbMKofOh_KAokkzKEJ1oFKsGU8kKEkWe_KspobyKxrb4eK7Mm6HKsdJ8uKvl4lAKcDP5kKDEshYKaz87vK4lXjsKDmk5aLDEsjQLBfy7kL6mom9LiEcolL6H-9SL6b-kwL5yu3WLdblfaLibYaALBDMfyLvFP8iLwNKiOLsTsqcLtz_7KL3CedlLrH1dDLrOmp6L4fY4pLcLkdYL7hz7jMCx49VMuzka7MFIvjbM78U2uME1yiVMxEJaaM4RJbCM9cebyM6n-38M7A8niMvaJ5uM6oI4rM6eFhBMEER5gM52B6NMq7fk8MDsLm-MaEk7kMhGacyMsIP9LMv9Y4jMqqmguM8ilabMw4uo1M5cHdIM3fRg5MhjYnzMpJyezNeA375N4kBf4NmvRd-Nad6fDN5o74vNDujeCNDP_naNDawgzNc3t7jND9qg1N6wq7zN4zF5XNqMFnKNqRcfMN64riINiBw84N4FGipNnME3KNblx4SN4o6hKNeIOdjN6o7kNO91Xn6Ok2HcuOviE5OO4zNjhOr6oeAOawq7rO5nKgIO7Dbk9Oq44bBOngu9JOHqwjfOAzfkoOrHf6UO4Rt63Oag18_O6hchwOfRwoqOtKRh7ODRxhWOr8KcyOqmJfDOink5yO7I9jiO8IsaNOvPZf2Oaawh4OsjpfwOCr595OrB6dyO7FkbGOda58OO6dzbMOaxB6TO4H1prOiLe3KOn0NcIPw5l61P6qybMPuDz88P4i9hUPrlflsP8y4iQPyA18pPDh7gFPaLBc7Pq3RlGPycqd0P6dtaAPirNemPisZ4EPA3icOPtg8joPakl5PP5mj7LPfAD9HPzF44BP66FilP680fuPqnSc8PsuA2VPwFE3ZPv3BgtPr8ZhRP7ib88PGDE7sPAR_kHP6rA3FPbMmgmPga9gwQsmlnXQfAZguQ9Gt6fQ6QIe4QgAgiDQeAH9qQ4w_o8Q7N14XQxboeYQ5kt8UQ4KogZQySiaMQw1smvQ44y60QpbQkvQvmT4jQsrBlyQwOObtQe7PaGQEG6iEQrSBeBQqbwesQ4dXbSQfit7KQsB9eNQbGufAQbKIf4Qp8kcBQq8OhRQ6e3mzQsNqkXQE86fBQ6yEenQ8FYmZQwOS1-QsREcUQF4nctQvCnh4QeNPk0Qglg6JQvFKevQ9d24jRldKaPRsfcc-R6IKaHRsJIm9RbQOlXR96HmPRG8PkKRgahgPRsdfdGR4jM3LRvkm6ORlDs4SRDMrgzR7OhaARsPSi1RhgM33RshqiqRsn5niRepy4TRryrgdR9MLcBR87ql5RspxjqRtqvi_Rk7w9yRjhX9UR5AxfJRdJdmqRrLqlnRxaN9iRroy4VReARibR8TollRs4NewR8lRjQR9r1oVRECJeoR8FplgR4otbsRBwM7vR4yI1KRB8M3YRv8Nj7R8avgARrkW4CR6oKfxR5oV6yRetp2PR5GviAR8GKaNRcKqp3Rq9X7tSudA65SbeX8SSpo17vS9tso-S6tC6vS9BngxSiH7huSvHAcOSy2ek5SbaTbRSucY8xSvC747SuCQ1LSqG3jVSzQqdSS78RhUS7kz6US8wN74S4ywdbSgBo9wS4KBeeSl0o6XSs4sh5S7nai8SwzE6tS7Sk70Ss6VcHSugbaiSHlGerS7sWdZS9KLjzSsmGdVSyqD5zS5vI7WSw9wf0S9jMdtS8te6eS4zn6JS5AzbMSsChljS5DTiVS8JobiSdNSeUSj127fSc3A6pSr6QmkSnaPdyS4i32KStq74SSwBNaRS7GeexS92H5sS6i1cASsi89ySbkwgWSuN7kwS94RpoS8fwb3St9KlxT8e27oTvl8kCThly4lT4Jr77T6Ju7KT6LvlxTBSPaXTuak8MTBdLkbTvh43sTnkk8zTrsB5UT5B98QT7KV2HT7QJ7hTsRohMTt9ljGT8OzlcTq4IaNTDeFd5Tyop2wTfvtmGTbSC4-Tglc3ITbqKfJTgB-b1Ta";
const BILDER = {"And":["Andromeda","4SkH2KjE1yiV0liD 2fhK1ShT1wiF1yiV1sjlTpkRR_kH TpkRTvk_Toll 2KjE2ek51Zkv2Kls3RlG Tvk_TJlk"],"Ant":["","mf8sow9dpG8h"],"Aps":["","yI1KCj1NDc1ZCQ1L"],"Aqr":["Wassermann","MLcBMYcGOtdcPOe1QqdSQIe4QYe3REcUSDcESiaM OtdcPQbV POe1QecS QIe4Qzei SPaXSDcETybi"],"Aql":["Adler","KmfKKxftKIf4LkdYKBeeJyezIMgfKxftJyezIOdj"],"Ara":["","ER5gF44BDs4SDP5kDR5MF66hER5p"],"Ari":["Widder","6Fil4-hL4vhk4sh5"],"Aur":["Fuhrmann","e3l5colgb-kwbCjgcMiye3jUe3l5e3mzcolgbPkWbQkv"],"Boo":["Bärenhüter","wkgPwDgYxrh4y4iQy4k3zfkozNjhyAijxrh4yrgd y4k3xtlhxmmaxPmbxtlh"],"Cae":["","aB72aZ7xb18hbV8x"],"Cam":["","bDmubTnwbvor90pd8-oj8bnr bvorePoVgqq6"],"Cnc":["Krebs","l2fXkwgWkshrkBiA kwgWjpfw"],"CVn":["","ukk3tsky"],"CMa":["Großer Hund","eZbgfRbtgyamgL9Ygu9Jgn9yeT9n hm9vgL9Y fRbtggbpgzbEgbccggbp"],"CMi":["Kleiner Hund","hYeUhufn"],"Cap":["Steinbock","LAc7LJbMM0biMHa7MW9TOhaAP4bzOObtO6bsNtboLAc7"],"Car":["Kiel des Schiffs","fy7kf05RlD3bn-38p740oI4ro74vlN4PjE4NiE5Oj86Hkw5xlN4P p740q24kq74pqi4Fq74Spy4ToI4r"],"Cas":["Kassiopeia","4uo13nnu2enz1BmV0nnj"],"Cen":["Zentaur","qD5zst69te6etM6qw25JwF6Hwq7rwq7zx58oyd7uz87v wq7zvh8l yn4Aw25Jw-4E te6esB5Ur14O"],"Cep":["Kepheus","M2nWMFnKNYnSOXngQam-P_naQJncRwoqTsqcOmp6NYnS Omp6Rwoq"],"Cet":["Walfisch","6oeA66eY5Ofp6sfF71ft78eJ6oeA6fe75sdC4nct44bB1Jbg0NcI2Hcu3icO4nct"],"Cha":["","ju23oR1Opd1vsS1Hs71SoR1O"],"Cir":["","zS4Uyu3WA44P"],"Col":["","eX8SdJ8udh8LcY8x dJ8ue27o"],"Com":["","uTgPuYirtbiv"],"CrA":["","Iv8hIO8hIW89IX7XIT7LIG7vI87iHw7t"],"CrB":["Krone","Asi-AgiDAxifARibB6i9BqihBAiL"],"Crv":["Rabe","stadsxaysMbltjbvtuaqsxay"],"Crt":["","recyqMcnqybMpNbdqfawqIb8qMbjrybcr-bo qybMqMbj"],"Cru":["Kreuz des Südens","t_4LsK4V ta4dtm59"],"Cyg":["Schwan","NKiOMIjoLMknKil7JIm9Jdmq Mwl9LMknKLjzJLis"],"Del":["Delfin","MbfRMmgmMrgzMJgBMBgrMmgm"],"Dor":["","a061aJ5ud24jdu3PdR4dd24jbY55aJ5u"],"Dra":["Drache","FYmZG4m7F2mfF7mIFYmZJ1oFH0pdEcolCsnHBBneA8niw_o8tso-r1oV H0pdH1pr J1oFKqp3"],"Equ":["","NSeUNOfENEfF"],"Eri":["Eridanus","c2dhbadzaPdy9Sd09jbZ8Rcb8Kcy8kcB6VcH6qbV6tba78ao7PaG8maI8TasaN9iak8Ma58O8-8q8v7N7Q7l6-7N6i7R5L6D5l614y603Q58"],"For":["","7w9y6D904T9v"],"Gem":["Zwillinge","eFhBeZhBfOh_gSiOhMj3ibishQihhchwgAhifygEfRg5 hchwh7gF"],"Gru":["","RY5QRt63Rf6LQK7fPV6KRf6L QJ7hQb7DPP7VPl8e"],"Her":["Herkules","Cnh4CIhrD7j0Dbk9CRkIChljBSl5BekJ D7j0DTiV Dbk9EsjQ G3jVENjTEsjQDTiVEshYFGipG6iEGviA ErgkCIhr"],"Hor":["","9X7t6m686a5T6i5z7b4L6_43"],"Hya":["Wasserschlange","kBf4kFe-kseCkheBkeeZkBf4kWe_lGermGdVmbcJn7bMnSc8otbspobyr595rS8Nvdasx49VyO9I"],"Hyi":["","101_8U2u6f3p5y3l4v3w4F4s"],"Ind":["","Mm6HMC5ZN14XPv5uO05KMm6H"],"Lac":["","QvmeQOlXQKlxQpllQMkPR9k_QKlxQxlPQvme QMkPQ7khQcjZ"],"Leo":["Löwe","nNfYnKgIoehaqlhhrJgmqmgunNfY oehao6hKnai8mVhO"],"LMi":["","nLjAotjmpxjqoyjPnLjAmsjM"],"Lep":["Hase","ejbLdXbSdzbMd0bicebybYaAcRaQdtaAdKaP cfc3cebycvc0"],"Lib":["Waage","zka7yPbAzRcCAzbMAD9HAH9q yPbAAzbM"],"Lup":["","B98QAJ8IA18pz_7Kz67lyt6GzF5XzU6BA375Ay7EBw84BM8k z_7KAy7E"],"Lyn":["","eRnigjnchtlMjFkQl8kClRjQlXjs"],"Lyr":["Leier","HYjYHXkgHEk8HYjYIkjRIvjbI9jiHYjY"],"Men":["","eu2oc-29by2nbR2X"],"Mic":["","MR8OMN7cO27INX92Nh91MR8O"],"Mon":["","i1cAj5dCgUd_fcc-eFd5 gUd_fYese_eOfmfdfGfD"],"Mus":["","rA3FsQ3stB3htY3ruA2Vtp2PtB3h"],"Nor":["","BM70CA6ECi6eBE6oBM70"],"Oct":["","xT0_Rn1mOS1-xT0_"],"Oph":["Schlangenträger","GacyFKevFzeOFdg2DMfyCJeoC4dvCedlCZcqEgbD DMfyCZcqCKbuCAbbCsaYCwaq FzeOEgbDEJaaEW9p"],"Ori":["Orion","engodShfeehdeygieafAdUfecJf3bxfG bGelbwesboeYblfabnftbxfGbBgbbVguc6gw cicOcHdIc-e1cJf3d6fDdUfedkdNdBcz dkdNd9dUc-e1"],"Pav":["","LU5dME3KLe3KIf4mH64tGx47FE3ZHU2WKV2HME3KOg3S"],"Peg":["Pegasus","PZjgRgiOS3it0liD0xgsS6gsRpf-RcfMPZf2OYfD S6gsS3itRxhWRohMPSi1O-i4"],"Per":["Perseus","8Nj799j39ljG9jkk8PkK8Jly8tlC7_lT7emr6HmP6Qmk7plQ7ql57mku7ukg7fk86_kh71ku7mku 9ElY9ZlE9Klx8Jly 7plQ6qlM43l_"],"Phe":["","127t2B6N3t7j3A6p2H5s2B6N0o6X127t"],"Pic":["","fY4pdH5idA65"],"Psc":["Fische","2UhW2PiN37il2UhW2Phm3Bgt47fw4New4seA3-eX3xf12Ufg2tfj1WfgUef9TueYT0f4SJeWSBeBSZehTzemTKeDTueY SBeBS4eG"],"PsA":["","Ra9SRQ9sRM8_RD8XQP91PV8WO-8WP59fPV8WRa9S"],"Pup":["","fy7kh58hhO9EhX9UilabiEavj3ahiV7Qj86H ilabiia1i89yhO9E"],"Pyx":["","iV7Qkk8zkt8UkK9L"],"Ret":["","9Y4ja14P9l4u8M3Y9Y4j"],"Sge":["","K6gUKogZKRh7 K9gPKogZ"],"Sgr":["Schütze","GU8kH88IH09qHia6GKaN Jr77Ju7KIF9pH-9SHia6 KI7xKT8zKK9ZJ-abJxafJ9a7Im9ZH-9SH09qGr9kH88IIF9pIP9LIm9ZIKaHIWaOJeb6JobiJobA IKaHIsaNIjaxIm9Z"],"Sco":["Skorpion","Bt9_BxayBKa- BxayCla4CG9YCW9GDt8JDy88DE7sEk7kFj7mFJ7PFw7-Fa8h"],"Scl":["","2j9uTQ9HSF8_Tc8a"],"Sct":["","HAcOI2dlHScFHlbOHAcO"],"Ser":["","EgbDFkbGGacyGkcOH1dDIpeK"],"Sex":["","nMe0n9cPoCdFoEd-"],"Tau":["Stier","dchnaOgFawgza9gwahgPawh4cMiy a9gw9qg186fB9wf0 86fB80fu8ue8"],"Tel":["","GE6UHf6UHk6p"],"Tri":["","4riI54jy5njm4riI"],"TrA":["","Dq3iBk4azV3lDq3i"],"Tuc":["","Qi4FSC4-1f4e0O3X003QQE3WQi4F"],"UMa":["Großer Bär","sLm-pXnKpTmUrVmtsLm-ufmQvqmFwllN rVmtrBlyqwjfqvi_ rBlyqal1okkz qal1o7kN pXnKmlnXjYnzn5nipTmU pTmUn8mxmom9l4lA lflsmom9"],"UMi":["Kleiner Bär","AUqeCcpWz-piyPpGAUqeDjqUF7rC5Ys1"],"Vel":["","kw5xlZ5unk5yph6mo17vmj7Llq7ij86H"],"Vir":["Jungfrau","rBf5rNemsWdZtMdSuTddvtckxsd8ywdb uzfOujeCtMdS uTddvRd-wUejyEen"],"Vol":["","lc3IjM3Lj43mh43sgM33j43mlc3I"],"Vul":["","JbhqJGhXKEhRKXiqLviq"]};
const LAND = "iQ1AiK1qhT1vhN1xit1wiG1E 3g1F2Z1E2z1O2Y1Q l41Ulh1Pln1Akf1qjT1qjG1ujI1yka1Ekx1U 9c2B9B2B982w8-2z 8w2B8M2x8f2B cG2Rd02Qd62Lco2Lc92R hr2-ho2Oh12Lgq2Pgq2TgB2XgT2YgX3dh93j i-42is3Yim3Rir3Kib3HhT3sig3giu31iE2zi42jh626g425gD1VfZ1QfY1Igm1xiP1cj214km1jls1flM1mnH1xnv1HmA1Fmy1RnD25pp2lpH2rpK2vpz2xpK2Fqd2Mqx2Xq-2Tr32_rt2Vs12Ys62Utl39tD38tQ30ue38uv34v939vG31wn33x83bxr3nya3aAF3OAY3MBj3zBK3sC93yCV3tD13gCK35CX31CL2RD32NDe2PDH39Eg3dEv3pF43AFI3AFU3KG93AHJ3AIc3QIK3DJU3NKu3DKS3zLo3HMV3INc3KNf3TND3COT3DP23tPo3oPZ3jQf3mRo32SN2WST2PSB2zS52sRI2aRH21RT1SSe1MRq1IR61rSC0-Ug0RUg000000000R090X0U0T1A0Z3r0K4X0I5N0O5P0S480_4f1g3E1p4C1n5g1x4N1G3T1J3r1U3o234v1-5j275i2i702t9d2ral2zaB2paL2sbk2kcq2jcv2nc72vbX2Kd52Ae32Dec2Kfp2xfB2Fgr2xhC2LhD2Uhr3bhC3rhz3zii3-i-4ajc49 hy5Gh-5xhV5shG5vhv5ogH5Egt5Qh15Dhj5Thq5S i-65j660j45ZiF5ViA5- D76jCT6iCV6uD96p OS7IPj7HPk7vPf7kPc7nP57gOY7hOL7EOL7J Ta7HTm7DT77iTb7dSX7aSO6VSs6OS96VST7rT17GT87L Tq8qTx8gTy8nTM89U18bTY7YTQ7ZTE7DTv7CTr7DTw7LTt7RTi7VTq80Tr8eT68HTn8z SfaCR_aHRMaX zZbYA0bDzVbDzWbrzvabzea4z0aayWaLz4aXz0bmz4byznbCzBbOzQcc OAbWODbPOKbSOSbKP0b6PoaUPxaBPHaAPJapQ39_Q89HQ198Pu8aPj8aO_7-ON84OO89OA80O688NY8rNJ8wNK8INw8zNH8QNG8XNo8DNg8HN78-MF99LR92Ly8WLt8NKT8MKA8BKm8CK68KKe92K29DJR9_JW9XJSa4J-9ZJSagJZaGJ-azKnaRL1a_LmbwLqbnLvbpLrbuLubzLzbxLNbSL_bWMcbLMobKMmbQMyc7MScbMKcjMQclNhcaNtcdNyc8Nob_NjbKO2bjOdbwOhc8Opcp K_cuKKcAKTcC LAcvLrcuLwcDLPcMM1cM KzcPKLcJKtcGKncG LlcPLkcKL5cHKTcM R7cNQScW J6d0Jpc_Jsd3KdcMK2cIJqcPICc_IJd9 Qvd0Qod3Qjdi PUddPCd5PjdbPyddPAdiPIddPQdkPPdqPVdr MxdBMAdtMedyM7dyM9dE Q3dnQ0dkPYduPHdFPJdH N5dUN8dENjdyNrdJNLdPOKdtOYddPcd7Pfd2P6d1P8cWPHcqPfcvOYcPOLcUOxcOOycGOqcDNTcPNEcMNPcXNHdeN1dxMWdrMMdEN1dKMOdKMxdXMQe0 LIeiLte6KWe6KUd_L1dSLpd-L7dNLodfLedfLjdnL7dmL2dGKXdDKYddKOdeKPdxKIdEKUeaL1ehLled MfefMee7M9e8M8e1McdYM5e1M2eeM7eq IGd9Ivd9IadqHyemH1eXHneUHSepI1epIme5IidZIJdB KzemKKedKyecKvdYKmdRKhdsKgdvK5drJRdBJFdxJBdCJmdDJae8JheoJoelJwenJyevJOezKnf9KMeWKteA LUfoLVfcLSf3LOfdLKf8LKeYLyf2LyfeLsfiLkffLbfcLrfrLufmLLfuLKfCLSfx EQf2EHf0EDf8EFfCEMfxEWff LwfHLmfuLgfBLkfHLlfNLrfNLpfHLxfQ KFfxKsfoKKfIKPfSKRfK LLf-LOfOLGfRLJfILEfFLBfNLzfTLFfWLzg2 L5gZLegZLhgLL9gzL9gjLwgeLxg1Lpg6LlgcLjg8LcgeK-gfL2glKVgqKTgEKXgAK_gZ hUgWhEgThEgY g7gTfVgWf-gZgegT gOhbhch8htg-hpgWh2gXg-gQgQgWgvgXgRg_gGh8 Jng_JfgWJ7gZJ6h6JmhdJuh9 fHhEgyhff-hbg5hgfLhsfihAfmhCeShvfhhI g1hOfUhWfWi0 L4hEK_hwKVhMK_hVL7i1Lch- NajpN6jgN2jjMWjbMQjeMVjp xyjFxijuxbjz vRjFwfjBv_jxvPjB uzk2uvjOuijTu4jYu6k1 tAkwtGkptFkctskctqku OajTO3jzNAjuNmjjNfjmNfjuMCjnMMjfMziWMui-Mwj7MmjhMSjCNljDNvjVNCjQNWk2O1keN_kqO3kwOekyOjkcOak2 tEkGtAkyttkHtCkO ODk-ORl0OTkROFkOOwkEOgkLObkAO0kAN-kKO3kROekSOklc iblmislkijlgi4lni8lq iulLi3lTi6lU 8RlF8vlI87lU84m08ulX jnl_jglSjnlWjtlTjqlQjNlMjKlFjRlHjWlvjNlmjGlojGlyjulpjolpjvlujllwiTlwiYlDiUlFjal_jum8 7pmw7zmx7wmm7Eme7Ame7lmq7kmy OAl_OLlKOwlNOqlzOzloOzlhOrlnOllgOllQOgmbOhmpOqmuOmmyOrmA r4mfqAmaqImlqDmvqYmHrfmC u7mMu1mEtRmOu4mR 4em_3_m-3Zn346n64nn4 rGnervn4rQn5rFmQrPmPsdmlspmjsjmasmm5sem0relWrCm6rjmcrumfromkrqmrrFmqrHmwromErmmOrgmJrbmYrmne 2gnr1Znu2fnv flnTf9nOf0nRf7nV 1jo21NnZ1FnW1knZ eQolfDo1ffo1f9o5eNnXeJo0ewn_eEo4eJol pTotpRomq0ofpdn_oAo4oKo8ooodoGofolokororoHosoWolp9or ghozg6ozg4oEghoLgpoE 0Oou0Vor0Soz1hox1Boo1boi16o70Coi0goi0bol0dop01on06oi00oe00oS0PoA dcoTd5oQcyoWcHoZcOp1 0dp900p800pf0apg0opd d_oXd-oNecoVeooOeloHeuoAeMoQeNo_feoZfroUfkoJfroEfqozf7oseKouevoce5o4dZo0dYnWdAnMdqnBdlnhdAngdJm_dXn1eSmJfhmHfjmpfFm4fSmifGmDfWmHgbmVg3n9fTngg3nrfXnPgCnQg-nDhgnDhjnihAnahOngi2nviym-iumTjbmCjfmujqmpjrmdiMlWhMlWh1lohplDhZlMi6lHhZlBi3liixlfiHlqiOlfhWkThPkUhOl1i4l9hFl7hGl4h5kOh4kHhckAgDktgVktgAksgrk9glkfgpk4ghjUgjj_gdkcgdk1g6k2gdj_gjjEfri-friMfDihfAi0fsi0fni7fbirfbiDe_iNeRiIeEiQeciPe8iOeciFe2iDduiJd2ivcWimcZi7cRhAd5h5dogVdMg_dYh5e1hmexhreAhkeqgXelgZekgFefgzeSgAf6gtf2fPfifufqfsfIfAg8fqgjfygrfPgGfQgWg0h1fZgVfSgXfvh2fDg-fOhafShdf-hufKhOfKh_fFi5fKitfLilfIiofDiEfyiFfqiVfkjdf0jIe-k7eKkfenkkelkde6kge3kye2kydUkGd-l7dQladFlmdIlUdDmkdkmAdhmJcXmFcGm5c1l_bhlLaFlAaulaaqkIabkza1kv9BjK8Ijm8Dj08Ni_8Ijc8zjg8jj786iU81ip80ir7Jil7GhZ7Fh-7via7wid7qhY7hhU72hD6YhA6RhU6IhQ6zhl69hu5Vh45Pg-5Fgr5Vgk6tgz6Lgk6Ogt6Wgw7bgI77gN7sgG7vgD7igx7kgI7XgE8ggI8hg-90gZ9zh39Mhaa-h8bdgZbmggbOfGcYfsd7fvdbfqdlfGdFfudKfvdVfDecfPeifUeug5eGfWfnfIftfzflfEfffvfcftfif5foeSfFeRfAeLfDeLfPerg5etg9dUgfdlgCd2gxbZgXbFhbbHhqbAhEaCiCatiYacj2adiOb2hIaYhEaChXaBi8a9ipaiiya5iI9Pje9Djo9iju8Ikn8HkM8Nlb8FlC8VlA8-lr8YlK8em089mf7Zmk7Xms7wmL7bn96Ona6hnn59nB4-nz50ns4rnk4unz4FnC4CnF44nm4bnh42n93omQ2omA3vn43Cnh3hnc34nj2Qnf2Rno2ynq2bnH2qnX30o22Vo830oc2mo81Tol2rou2zou2yop2Top24oM2aoR2EoW2Rp33Gpe41p75Ip26PoR7Sp27Zo-87p58uoX8Ip28JoW99o-aloMa7oHaZoIb7oCbioHb8oLbeoPbyoQchoEcMoGcKoMcToOd7oKd7oBddoJdloJdqoTd3p1d4pcdgpjdDpddRp2dIoZ aipvadpraApuaNppaZpubephbjplbcpvbvpvbGprbPpacmp0cloYc5oXcboTc8oQbpoTaroN9Pp0aAp49Jp59Ep99_pd9upg9Jpr bPpybGpsbrpzbupA gdpvfGpsfwpB eCpweKppeTpxfhpCfyprfxplf-prgypigzpdgSpghop5hGoUhooPitoxi9oehJoshworhvolhXo8i1n-h-nThoo1hOnLh2nVgsobf_o6fSoafZohgAojgBorgNoBgHoJg7oRgeoTg3o-fOp2eTp0ehp4e9p8ejpce5pce2pmeapveKpC cspCcZpzcPpud3pqd1phcMpdc7ppcsprchpy OApwN_pyO8pC dApsdppkdepld8ptddpDd_pD 9jpe8Vp98tpj8NpB8DpH99pI9MpGa5pz9wpp PHpPPwpLOZpQ dwpOdqpKd0pNd5pSdjpU OPpUOHpMNSpKNypRNDpXNQpZ cLq3cTp_cOpOcnpPcnpUc7pUc6p_ bep-bBpYbDpTbxpOaCpIalpLaGpQ9ZpO9LpQa6q1b5pTaTq0b0q4 B7p7Axp8AcpfAbpkAEpAAvpBATpKAQpPBIp_COq5CVq1BhpHAOpoAQpf dlq7dQq4dZq0dWpZecpUftpVfDpRfGpNfzpLempIdIpMdDpXdtp_cZq4d1q8 9-qc9Zq59Rq18XpZ9xqb ISq6IUq1Jvq3JZpWJXpRJepGJOpEJTpxKcpCLopuLppBL-pAMepuMjpoMdpkMFp8MPpiN3peN_pfNTpoO5psPvpmQ2p8Q-p9R6p5R5oZRhoWSmoYSEoPSQoSSIoZSNp1TBo_UgoSUgoeTSoaUanWU8nPTSnRThnJSLnrSxnyS7nqS2nuRHnrRsnaREn4RDmSRtmRRpmJRtmFRcmzR8moQVmmQSmbQEm2QqmKQvmYQEn6QUn9RJnDRRnSRFnRRznIR9nxR1nKQDnGQenqQmnjPNngPNnnPynpPlnkOmniNfmDNvmCNKmuN_myOdmnOemeO6m4O1lENKljNdkSM_kMMPkRMskDMpktM3kiM2kcMnjQMjjzLVjsLRjPLZjRLSjZLDk1LJkgLzkjL3k9LekoL8ktKKkdKAkcKvk7KJjWKRjUL0j_LgjXLhjRL3jPKMjxKWjsLbj1LbiVL5iTLdiKL9iuL3itKHhVKfhEJshqJohfJjhfJjhqJ5htIHhaIFh3J9gtJdgaJcfVIAfqIzfDIjfKIaf-HUg2HWgaHNgaHEfwHLfwHRfeIeeXIqehIjegH-ewHNf5HxfoHvfiHAfSHkgJH2gxGSgAGTgWGqhEGhhEGfhuFKhrFFheFrh7E-gGEHgzEDfIEffkE6ftDDgADuhqD9hlCYhxD0hBCZhECGhPCwi2BLh_B6i5AZijAHidAbirzZiNzEiMzMipz-ifA4hYA6i8Aci6AehQAAhRAYicB0hSBjhMBuhzBaheB9h1ANgMAkgEAigwzLggyXg2yOgsyOgIyfhpy9hNx_hTxDitxyitxBiHxrioxciLxJhPxHhHxVhwx_g-y8gUyhgzyVg0yPfVz6fIA7fYA2fwzKeVzqexyrdGybd9yid0ygcLytcoywbNyjbtx-bkxAa-xIaDxHajxea3xh9-xa9Awy8Ywa8NvG8Nvh8Ev08LuX8-u-97uw9RujaHt-bftYbtu5bZugccuhcpt_ditwdVtGeztCeFtteQt3eLsPf3srf1rQePrqeUqZeLqKeQqcfdpQfNpyf-pxgcpognpzgBpDgVpuhvpUibqEiLqCiYqHjar3jprdjGrOjAsnjOtDjWtKjUtKjPtTjRtOjMtRjFtLjmuwj7uBi-v7iPvhiWvhj6vvjcwFiVw-j0x8iVxqiWxyi_xMjuxOjPxzjQxdjJx5jOwNjJwsjPwfk2wkkawekfwpkowEkpwIkww_kvxnkExEkEy7ktyskuyFkEyDkKxTl8y6liy1lmyfltxCljxCldxRlbxPl7xrl0xll2xnl6xdl9xolfxllhwXlmwMl6wEl5wtkKwEkvwskuwgkmwdksw1ktvRkrvYklvTkkvGknvUjZvLj_vOjWvIjVvMjMvFjMvxjQvrk3vaknvbkBuEkTutl7ukl4ujlcubldu3lau6kZuvkEuDkEuDkzv1kmu_kiuNkouIkiuQkeuPk9uFk0uBj_uFkauykku1kBtNkNtKkXtxl0t9kPsDkPsCkDsgkus5kds9k7rPjPrsjPrijHr7jRqLjRqMk3qFk7qMksqGkOqUkVrRkSrWkYrYlgrGlwrrlArqlHrUlGrRlSr-lNsllVsom1sKm8sTmntpmrtwmwtpmLttm_tOn5tLmZtRmVtFmLtHmCtRmwu5mBulmuuUmFvdmAvtmIvrmYvwn2vFn6vNm-vVm-vYncvOnevNnkwwnnwHnswxnxvJnqvtnzvvnJvrnSvvnYw6ofvToovColvsoevuo8uWnTuPnFv4ntuXniuMnfuDmRurmSulmKu9mKtMnntsnbten9t1nesWnMtNo9usoGv8o-vKp2vZpawypcx1p5wQp2w_oYx9o_xRoTyzoDyzowy8ooxkouxAonxBo8xWo2xRocxYofyko9ysocymojyJoty_opz5owyZoCz2oIyXoOznoLzsoFzgoEzgoyznovAxoRAFoQAvoKBkoRBvoLBHoRBwoXBCo_CRoJCYoOCBoXCFo_CzpaCRpjCYpsDupsDwpmDmpeDwp4DuoSDFoMDhorDsoqDToGDNoLDRoSDGoTDEoYDMp6DzpeDRplDPpsDZpnDVpdE4pcD_pjEgpnETpiEKpqEJpAFIpDFApJFMpPHUq0I4q9IsqdIJqaIvq7 duqbd4qe aWqdapqdaxqhaZqg v_qfvFqavnqdvuqfvoqjvJql a_qmazqm daqhcPqhcKqpdcqk cvqjczqfbIqkbSqnbFqt IzqjHGqfI5qtICqn u_qxvvqqv6qmuPq4uiqaurqducqgtMqxuOqB w6qEwqqBvKquv1qzuSqD A7qFzAqAzpqCzvqGz8qGAbqH HLqpG-qqGoqDH7qNHOqy eyqxeKqtdYqidsqodBqud7qxd1qCdpqKdlqMdIqNeqqD hrr3iuq-hzqPhVqPh0qyg7qtglqsgeqqgmqlfGq8fZq4fyp-e9q1e8q6eqq8elqfeSqbeoqkeRqtezqDfmqFesqFdQqTeNq_f8qXfgr1fLr3 nVr7oUq_n9qWoHqRowqMpGqTqeqNp0qCpnqBp3qop3qcpfq6oLq2p2pZp4pQoVpQp6pHoMpGoYpCoUpzospxoFpmogpnoHpfoKp7otp5o9peocp8o0p2oFp1nPoNnaoJmOovlWojlIn_lsnTlwnLlmntl8nskVnBkBnBksnGk4o0jZogjLopjPowjIoAjSoMk5oPkbo_jNoVjBoYjEp8k6p6jqphjBpqjbpLizpZhrpZg-q6hIqah2qcgHqggIqkhTquhXqyhwqBiJqUjSqTkgqYlbqRkPqWkQq-m6r7";
const STAEDTE = [["Berlin",52.5,13.4],["London",51.5,-0.1],["Paris",48.9,2.3],["Madrid",40.4,-3.7],["Rom",41.9,12.5],["Wien",48.2,16.4],["Warschau",52.2,21],["Stockholm",59.3,18.1],["Athen",38,23.7],["Istanbul",41,29],["Moskau",55.8,37.6],["Kiew",50.5,30.5],["Lissabon",38.7,-9.1],["Hamburg",53.6,10],["München",48.1,11.6],["Köln",50.9,7],["Mailand",45.5,9.2],["Barcelona",41.4,2.2],["Dublin",53.3,-6.3],["Oslo",59.9,10.8],["Bukarest",44.4,26.1],["Kairo",30,31.2],["Algier",36.8,3.1],["Lagos",6.5,3.4],["Nairobi",-1.3,36.8],["Kinshasa",-4.3,15.3],["Johannesburg",-26.2,28],["Kapstadt",-33.9,18.4],["Dakar",14.7,-17.5],["Addis Abeba",9,38.8],["Riad",24.7,46.7],["Dubai",25.2,55.3],["Teheran",35.7,51.4],["Karatschi",24.9,67],["Delhi",28.6,77.2],["Mumbai",19.1,72.9],["Kalkutta",22.6,88.4],["Dhaka",23.8,90.4],["Bangkok",13.8,100.5],["Singapur",1.4,103.8],["Jakarta",-6.2,106.8],["Hongkong",22.3,114.2],["Shanghai",31.2,121.5],["Peking",39.9,116.4],["Seoul",37.6,127],["Tokio",35.7,139.7],["Osaka",34.7,135.5],["Manila",14.6,121],["Sydney",-33.9,151.2],["Melbourne",-37.8,145],["Perth",-31.95,115.9],["Auckland",-36.8,174.8],["Honolulu",21.3,-157.9],["Anchorage",61.2,-149.9],["Los Angeles",34.1,-118.2],["Seattle",47.6,-122.3],["Denver",39.7,-105],["Mexiko-Stadt",19.4,-99.1],["Houston",29.8,-95.4],["Chicago",41.9,-87.6],["Miami",25.8,-80.2],["New York",40.7,-74],["Toronto",43.7,-79.4],["Bogotá",4.7,-74.1],["Lima",-12,-77],["Santiago",-33.4,-70.7],["Buenos Aires",-34.6,-58.4],["São Paulo",-23.6,-46.6],["Rio de Janeiro",-22.9,-43.2],["Recife",-8,-34.9],["Reykjavik",64.1,-21.9],["Nowosibirsk",55,82.9],["Jekaterinburg",56.8,60.6],["Wladiwostok",43.1,131.9],["Taschkent",41.3,69.2],["Azoren",37.7,-25.7]];

/* ---------- MALEN ---------- */

// p ist ein Stift mit eck, kreis, kasten, strich, schrift. Dieselben Bilder laufen im Widget (DrawContext) und bewegt in der App (Canvas).
const Z64 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const PFARBE = { Merkur: "#B9AFA5", Venus: "#F6E3B4", Erde: "#5AA9E6", Mars: "#E2744A", Jupiter: "#E3BE93", Saturn: "#EBD59B", Uranus: "#9FE0E4", Neptun: "#5B83EE" };
function mische(a, b, k) { const f = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = f(a), y = f(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, "0")).join(""); }
function zahl64(s, i) { return Z64.indexOf(s[i]) * 64 + Z64.indexOf(s[i + 1]); }
// Einmal entpacken, danach aus dem Gedächtnis
function himmelsliste() {
  if (himmelsliste.da) return himmelsliste.da; const sterne = [], bilder = [];
  for (let i = 0; i < STERNE.length; i += 6) sterne.push({ ra: zahl64(STERNE, i) / 10, de: zahl64(STERNE, i + 2) / 10 - 90, m: Z64.indexOf(STERNE[i + 4]) / 10 - 1.5, f: Z64.indexOf(STERNE[i + 5]) / 20 - 0.4 });
  for (const [name, s] of Object.values(BILDER)) bilder.push({ name, zuege: s.split(" ").map(z => { const q = []; for (let i = 0; i < z.length; i += 4) q.push({ ra: zahl64(z, i) / 10, de: zahl64(z, i + 2) / 10 - 90 }); return q; }) });
  return himmelsliste.da = { sterne, bilder };
}
function landliste() { return landliste.da || (landliste.da = LAND.split(" ").map(z => { const q = []; for (let i = 0; i < z.length; i += 4) q.push([zahl64(z, i + 2) / 10 - 90, zahl64(z, i) / 10 - 180]); return q; })); }
function verlauf(p, B, von, bis, oben, unten) { const n = 44, h = (bis - von) / n; for (let i = 0; i < n; i++) p.kasten(0, von + i * h, B, h + 1, mische(oben, unten, (i / (n - 1)) ** 1.3), 1); }
// ruhig = [x, y]: rechts davon und darunter steht Text, dort sind die Sterne kaum zu sehen
function weltraum(p, B, H, zahl, ruhig) {
  p.kasten(0, 0, B, H, "#050816", 1); for (let i = 6; i > 0; i--) p.kreis(B * 0.72, H * 0.2, B * 0.13 * i, B * 0.1 * i, "#2B2F6B", 0.05);
  let s = 7; const z = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < zahl; i++) { const r = 0.4 + z() ** 4 * 0.9; const x = z() * B, y = z() * H, a = 0.25 + z() * 0.5; p.kreis(x, y, r, r, "#FFFFFF", ruhig && (x > ruhig[0] || y > ruhig[1]) ? a * 0.22 : a); }
}
// Schatten auf einer Kugel. k = beleuchteter Anteil, hell = Richtung der hellen Seite im Uhrzeigersinn ab oben, weich = Breite der Dämmerung
function schatten(p, x, y, r, k, hell, farbe, deckt, weich) {
  const u = [sg(hell), -cg(hell)], v = [cg(hell), sg(hell)], n = weich ? (r > 60 ? 16 : 8) : 2, a = 1 - (1 - deckt) ** (1 / n), N = r > 30 ? 18 : 8;
  for (let j = 0; j < n; j++) {
    const c = 1 - 2 * k + (n > 1 ? (j / (n - 1) - 0.5) * weich : 0); if (c <= -1) continue; const q = [], m = Math.min(1, c);
    for (let i = -N; i <= N; i++) { const s = Math.sin(i / N * Math.PI / 2), w = Math.sqrt(1 - s * s) * m; q.push([x + (v[0] * s + u[0] * w) * r, y + (v[1] * s + u[1] * w) * r]); }
    for (let i = N; i >= -N; i--) { const s = Math.sin(i / N * Math.PI / 2), w = -Math.sqrt(1 - s * s) * 1.012; q.push([x + (v[0] * s + u[0] * w) * r, y + (v[1] * s * 1.012 + u[1] * w) * r]); }
    p.eck(q, farbe, a);
  }
}
// Meere: Länge, Breite, Größe in Grad, Streckung
const MEERE = [[-16, 34, 19, 1], [-57, 20, 17, 1], [-50, 2, 15, 1.1], [-38, 38, 10, 1.2], [18, 27, 11.5, 1], [30, 9, 13.5, 1.1], [58.5, 17, 8, 1.15], [51, -5, 12, 0.8], [35, -15, 6, 1], [-16, -20, 12, 1], [-39, -24, 7.5, 1], [-23, -9, 8, 1.2], [3, 13, 5, 1.1], [-20, 57, 7, 2.6], [12, 56, 6, 2.6], [-3, 2, 5, 1.2]];
function mondbild(p, x, y, r, k, hell, achse, fein) {
  p.kreis(x, y, r, r, "#CBC6B9", 1); if (fein) for (let i = 1; i < 9; i++) p.kreis(x, y, r * (1 - i * 0.05), r * (1 - i * 0.05), "#EFEBDF", 0.12); else p.kreis(x, y, r * 0.86, r * 0.86, "#EFEBDF", 0.8);
  const bei = (lo, la) => { const a = cg(la) * sg(lo), b = sg(la), z = cg(la) * cg(lo); return [x + (a * cg(achse) + b * sg(achse)) * r, y + (a * sg(achse) - b * cg(achse)) * r, z]; };
  const fleck = (lo, la, g, s, f, a) => { const q = []; for (let i = 0; i < 16; i++) { const w = i * 22.5, wackel = 1 + 0.1 * sg(w * 3 + lo * 7) + 0.06 * sg(w * 5 + la * 11), t = bei(lo + g * s * wackel * cg(w) / cg(la), la + g * wackel * sg(w)); q.push([t[0], t[1]]); } p.eck(q, f, a); };
  if (fein) {
    for (const [lo, la, g, s] of MEERE) for (const e of [1.16, 1.06, 0.96, 0.84, 0.66]) fleck(lo, la, g * e, s, "#7C7B7F", 0.145);
    const [tx, ty] = bei(-11, -43); for (let i = 0; i < 11; i++) { const e = bei(-11 + 70 * cg(i * 33 + 10), Math.max(-80, Math.min(60, -43 + (45 + 14 * sg(i * 77)) * sg(i * 33 + 10)))); if (e[2] > 0.1) p.strich([[tx, ty], [e[0], e[1]]], "#FFFFFF", 0.1, r * 0.018); }
    for (const [lo, la, g] of [[-11, -43, 2.6], [-20, 10, 2.8], [-38, 8, 1.7], [-47, 24, 1.6], [-9, 51.6, 2], [61, -9, 3], [34, -11.5, 2], [-3, -30, 3.4], [-2, -13, 3.6], [26, -21, 2.6], [40, -41, 3], [-40, -50, 3]]) { fleck(lo, la, g * 1.5, 1, "#FFFFFF", 0.22); fleck(lo, la, g * 0.75, 1, "#9A968C", 0.45); }
  } else if (r > 5) for (const [lo, la, g, s] of MEERE.slice(0, 10)) fleck(lo, la, g, s, "#85848A", 0.45);
  if (k < 0.995) schatten(p, x, y, r, k, hell, fein ? "#060A18" : "#0A1022", fein ? 0.955 : 0.9, fein ? 0.16 : 0);
}

/* Himmel: Blick zum Horizont. Der Horizont ist eine gerade Linie, 90 Grad nach links und rechts passen ins Bild.
   o: t, ort, mx, y0 (Horizont), r (Punkte je Einheit, 2 Einheiten = 90 Grad), az (Blickrichtung), grenze (schwächste Sterne), namen, s (Schriftgröße) */
function malHimmel(p, B, H, o) {
  const T = jahrh(o.t), s0 = sonne(o.t), so = hoehe(s0, o.t, o.ort), h = so.h, dunkel = Math.max(0, Math.min(1, (-h - 3) / 9));
  const auf = (hh, az) => { const d = az - o.az, z = cg(hh) * cg(d); if (z < -0.35) return null; const k = 2 / (1 + z) * o.r; return [o.mx + cg(hh) * sg(d) * k, o.y0 - sg(hh) * k]; };
  const STUFE = [[-18, "#040817", "#111E3B"], [-12, "#081232", "#2A3A62"], [-6, "#142A5E", "#8B5F74"], [-2, "#27508F", "#EFA072"], [3, "#3A78BE", "#F7D3A0"], [12, "#2A73C8", "#B7DCF4"], [90, "#1D65BF", "#9FCFF1"]];
  let i = STUFE.findIndex(x => x[0] > h); if (i < 0) i = STUFE.length - 1; const a = STUFE[Math.max(0, i - 1)], b = STUFE[i], k = a === b ? 0 : (h - a[0]) / (b[0] - a[0]); verlauf(p, B, 0, o.y0 + 4, mische(a[1], b[1], k), mische(a[2], b[2], k));
  if (h > -14 && h < 14) { const q = auf(Math.max(-3, h), so.az); if (q) for (let j = 10; j > 0; j--) p.kreis(q[0], q[1], o.r * 0.17 * j, o.r * 0.1 * j, h < 0 ? "#FFB070" : "#FFE2A8", 0.055 * (1 - Math.abs(h) / 14)); }
  const drin = q => q && q[0] > -20 && q[0] < B + 20 && q[1] > -20, ort = x => { const g = praezession(x.ra, x.de, T), w = hoehe(g, o.t, o.ort); return w.h > -1.5 ? auf(w.h, w.az) : null; }, felder = [];
  const frei = (x, y, b0, h0) => !felder.some(f => Math.abs(f[0] - x) < (f[2] + b0) / 2 && Math.abs(f[1] - y) < (f[3] + h0) / 2);
  if (dunkel > 0) {
    // Milchstraße: weiche Flecken entlang der galaktischen Ebene
    for (let l = 0; l < 360; l += 6) for (const v of [-4, 3]) { const c = v + 3 * sg(l * 5), w = 122.932 - l, de = Math.asin(sg(c) * sg(27.128) + cg(c) * cg(27.128) * cg(w)) / G, ra = 192.859 + Math.atan2(cg(c) * sg(w), sg(c) * cg(27.128) - cg(c) * sg(27.128) * cg(w)) / G, q = ort({ ra: rund(ra), de }); if (drin(q)) { const g = o.r * (0.2 + 0.05 * sg(l * 9) + 0.08 * Math.max(0, cg(l))); for (const e of [1.55, 1, 0.5]) p.kreis(q[0], q[1], g * e, g * e, "#AEBEF0", (0.021 + 0.013 * Math.max(0, cg(l))) * dunkel); } }
    const L = himmelsliste();
    for (const x of L.bilder) { let mx = 0, my = 0, n = 0, alle = 0; for (const z of x.zuege) { let q = []; const los = () => { if (q.length > 1) p.strich(q, "#8FB0F0", 0.34 * dunkel, 0.8); q = []; }; for (const y of z) { const e = ort(y); alle++; if (e && drin(e)) { q.push(e); mx += e[0]; my += e[1]; n++; } else los(); } los(); } x.mitte = n > alle * 0.7 ? [mx / n, my / n] : null; }
    for (const x of L.sterne) { if (x.m > o.grenze) break; const q = ort(x); if (!drin(q)) continue; const g = Math.max(0.55, 2.5 - 0.5 * x.m), f = x.f < 0.1 ? "#CFE0FF" : x.f < 0.7 ? "#FFFFFF" : x.f < 1.2 ? "#FFE9C9" : "#FFCFA0"; if (x.m < 1.2) p.kreis(q[0], q[1], g * 2.6, g * 2.6, f, 0.14 * dunkel); p.kreis(q[0], q[1], g, g, f, dunkel * (x.m < 2.5 ? 1 : 0.8)); }
  }
  if (h > -1) { const q = auf(h, so.az); if (drin(q)) { for (let j = 6; j > 0; j--) p.kreis(q[0], q[1], 9 + j * 5, 9 + j * 5, "#FFF1C4", 0.1); p.kreis(q[0], q[1], 9, 9, "#FFF8E2", 1); felder.push([q[0], q[1], 24, 24]); if (o.namen) { p.schrift("Sonne", q[0], q[1] + 18, o.s, "#FFFFFF", 0.9); felder.push([q[0], q[1] + 18, 36, 12]); } } }
  const m = mond(o.t), mh = hoehe(m, o.t, o.ort), mq = mh.h > -1 ? auf(mh.h, mh.az) : null;
  if (drin(mq)) { const l = mondlage(o.t, o.ort), g = o.mond || 9, ph = mondphase(o.t); for (let j = 4; j > 0; j--) p.kreis(mq[0], mq[1], g + j * 4, g + j * 4, "#E8ECFF", 0.05 * ph.anteil + 0.01); mondbild(p, mq[0], mq[1], g, ph.anteil, l.hell, l.achse, false); felder.push([mq[0], mq[1], g * 2 + 6, g * 2 + 6]); if (o.namen) { p.schrift("Mond", mq[0], mq[1] + g + 8, o.s, "#FFFFFF", 0.9); felder.push([mq[0], mq[1] + g + 8, 34, 12]); } }
  for (const name of ["Venus", "Jupiter", "Saturn", "Mars", "Merkur"]) {
    const x = planet(name, o.t), w = hoehe(x, o.t, o.ort); if (w.h < 0 || h > (x.hell < -1.5 ? 0 : -6)) continue; const q = auf(w.h, w.az); if (!drin(q)) continue; const g = Math.max(2.2, 3.1 - x.hell * 0.35);
    p.kreis(q[0], q[1], g * 2.6, g * 2.6, PFARBE[name], 0.18); p.kreis(q[0], q[1], g, g, PFARBE[name], 1); p.kreis(q[0], q[1], g * 0.5, g * 0.5, "#FFFFFF", 0.6); felder.push([q[0], q[1], 12, 12]);
    if (o.namen) { const br = name.length * o.s * 0.62, wo = [[0, g + 9], [0, -g - 8], [br / 2 + g + 5, 0], [-br / 2 - g - 5, 0]].find(([u, v]) => q[1] + v < o.y0 - 4 && q[0] + u > br / 2 + 3 && q[0] + u < B - br / 2 - 3 && frei(q[0] + u, q[1] + v, br, o.s + 2)); if (wo) { p.schrift(name, q[0] + wo[0], q[1] + wo[1], o.s, "#FFE3A8", 1); felder.push([q[0] + wo[0], q[1] + wo[1], br, o.s + 2]); } }
  }
  if (o.namen && dunkel > 0.6 && o.bildnamen) for (const x of himmelsliste().bilder) { if (!x.name || !x.mitte) continue; const [u, v] = x.mitte, br = x.name.length * (o.s - 1) * 0.6; if (u < br / 2 + 4 || u > B - br / 2 - 4 || v > o.y0 - 14 || v < o.bildnamen) continue; const y = [v, v + 11, v - 11].find(z => frei(u, z, br, o.s)); if (y == null) continue; p.schrift(x.name, u, y, o.s - 1, "#A9C0F5", 0.62 * dunkel); felder.push([u, y, br, o.s]); }
  // Landschaft
  const hell = Math.max(0, Math.min(1, (h + 8) / 16)), huegel = (f, hoch, w1, w2, u) => { const q = [[0, H + 2]]; for (let i = 0; i <= 40; i++) { const g = o.az * 1.2 + i / 40 * B / o.r * 40; q.push([i / 40 * B, o.y0 + u - hoch * (0.5 + 0.3 * sg(g * w1) + 0.2 * sg(g * w2 + 70))]); } q.push([B, H + 2]); p.eck(q, f, 1); };
  huegel(mische("#0B1526", "#3B5E63", hell), 11, 3, 7, 2); huegel(mische("#060B14", "#1C3530", hell), 7, 5, 11, 6); p.kasten(0, o.y0 + 8, B, H - o.y0, mische("#060B14", "#1C3530", hell), 1);
  for (const [n, z] of [["N", 0], ["NO", 45], ["O", 90], ["SO", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]]) { const q = auf(0, z); if (q && q[0] > 8 && q[0] < B - 8 && Math.abs(halb(z - o.az)) < 100) p.schrift(n, q[0], o.y0 + (o.kompass || 13), o.s, "#DCE8FF", n.length > 1 ? 0.6 : 0.9); }
}

/* Mond, groß. o: t, ort, x, y, r, woche (Höhe der Reihe mit den nächsten sieben Tagen) */
function malMond(p, B, H, o) {
  weltraum(p, B, H, 90, o.ruhig); const f = mondphase(o.t), l = mondlage(o.t, o.ort);
  for (let i = 9; i > 0; i--) p.kreis(o.x, o.y, o.r * (1 + i * 0.045), o.r * (1 + i * 0.045), "#C9D4FF", 0.028 * (0.3 + f.anteil));
  mondbild(p, o.x, o.y, o.r, f.anteil, l.hell, l.achse, true);
  if (o.woche) for (let i = 0; i < 7; i++) { const t = o.t + (i + 1) * TAGMS, g = mondphase(t), x = B * (i + 0.5) / 7 * 0.94 + B * 0.03; p.kreis(x, o.woche, 14.5, 14.5, "#FFFFFF", 0.07); mondbild(p, x, o.woche, 12.5, g.anteil, g.w < 180 ? 90 : 270, 0, false); p.schrift(["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(t).getDay()], x, o.woche + 24, 10, "#FFFFFF", 0.75); }
}

/* Sonnensystem von oben. Die Richtungen stimmen, die Abstände sind gestaucht, damit alle ins Bild passen. o: t, x, y, r, namen, s */
function malPlaneten(p, B, H, o) {
  weltraum(p, B, H, 110, o.ruhig); const T = jahrh(o.t), namen = Object.keys(BAHN), g = o.r / 160, bahn = i => o.r * (0.19 + 0.81 * i / 7) * 0.955;
  for (let i = 9; i > 0; i--) p.kreis(o.x, o.y, o.r * 0.034 * i + 4, o.r * 0.034 * i + 4, "#FFB84D", 0.05); p.kreis(o.x, o.y, 9 * g + 1.5, 9 * g + 1.5, "#FFD25E", 1); p.kreis(o.x, o.y, 6 * g + 1, 6 * g + 1, "#FFF2C2", 0.9);
  const bei = (r, l) => [o.x + cg(l) * r, o.y - sg(l) * r], ring = (r, f, a, d) => { const q = []; for (let i = 0; i <= 72; i++) q.push(bei(r, i * 5)); p.strich(q, f, a, d); };
  let s = 11; const z = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 110; i++) { const q = bei((bahn(3) + bahn(4)) / 2 + (z() - 0.5) * o.r * 0.045, z() * 360 + o.t / TAGMS * 0.2); p.kreis(q[0], q[1], 0.6, 0.6, "#D8C7A8", 0.45); }
  const orte = namen.map((n, i) => { const v = bahnort(n, T); return { n, r: bahn(i), l: rund(Math.atan2(v[1], v[0]) / G) }; });
  for (const q of orte) { ring(q.r, "#9FB4E8", 0.2, 0.7); for (let j = 0; j < 14; j++) p.strich([bei(q.r, q.l - j * 4), bei(q.r, q.l - (j + 1) * 4.2)], PFARBE[q.n], 0.75 * (1 - j / 14) ** 1.6, 1.6); }
  const GR = { Merkur: 3, Venus: 4.8, Erde: 5, Mars: 3.9, Jupiter: 9.5, Saturn: 7.5, Uranus: 6.2, Neptun: 6.2 }, felder = orte.map(q => { const [x, y] = bei(q.r, q.l); return [x, y, 14 * g, 14 * g]; });
  for (const q of orte) {
    const [x, y] = bei(q.r, q.l), r = GR[q.n] * g + 0.6, f = PFARBE[q.n]; p.kreis(x, y, r * 1.7, r * 1.7, f, 0.14);
    const saturnring = (a, b) => { const w = []; for (let i = a; i <= b; i++) w.push([x + cg(i * 15) * r * 2, y + sg(i * 15) * r * 0.7 - cg(i * 15) * r * 0.35]); p.strich(w, "#D9C58F", 0.95, 1.8 * g + 0.3); };
    if (q.n === "Saturn") saturnring(12, 24); p.kreis(x, y, r, r, f, 1);
    if (q.n === "Jupiter") { for (const [u, w] of [[-0.35, 0.1], [0.15, 0.13], [0.55, 0.07]]) p.kreis(x, y + u * r, r * Math.sqrt(1 - u * u) * 0.98, w * r, "#A8744C", 0.6); p.kreis(x + r * 0.35, y + r * 0.32, r * 0.2, r * 0.12, "#C8553A", 0.9); }
    if (q.n === "Erde") { p.kreis(x - r * 0.2, y - r * 0.2, r * 0.42, r * 0.36, "#6FBF73", 0.9); p.kreis(x + r * 0.35, y + r * 0.35, r * 0.25, r * 0.3, "#6FBF73", 0.9); const m = mond(o.t).l; p.kreis(x + cg(m) * r * 2.1, y - sg(m) * r * 2.1, 1.3 * g + 0.4, 1.3 * g + 0.4, "#E8E6DF", 1); }
    schatten(p, x, y, r, 0.5, Math.atan2(o.x - x, y - o.y) / G, "#050816", 0.55, 0); if (q.n === "Saturn") saturnring(0, 12);
  }
  if (o.namen) for (const q of orte) { const [x, y] = bei(q.r, q.l), r = GR[q.n] * g, br = q.n.length * o.s * 0.62, wo = [[0, r + 9], [0, -r - 9], [br / 2 + r + 6, 0], [-br / 2 - r - 6, 0], [br / 2 + r, r + 8], [-br / 2 - r, r + 8]].find(([u, v]) => { const X = x + u, Y = y + v; return X - br / 2 > 2 && X + br / 2 < B - 2 && Y > o.obenFrei && !felder.some(f => Math.abs(f[0] - X) < (f[2] + br) / 2 && Math.abs(f[1] - Y) < (f[3] + o.s) / 2); }) || [0, r + 9]; p.schrift(q.n, x + wo[0], y + wo[1], o.s, "#FFFFFF", 0.85); felder.push([x + wo[0], y + wo[1], br, o.s]); }
}

// Schneidet eine Fläche am Rand der Kugel ab. q = Punkte [x, y, z], s = 1 für die Vorderseite, -1 für die Rückseite. Die Lücken am Rand schließt der kürzere Bogen.
function halbkugel(q, s) {
  const n = q.length, da = v => s * v[2] >= 0, los = q.findIndex(v => !da(v)); if (los < 0) return q; if (!q.some(da)) return [];
  const aus = []; let raus = null, erster = null; const rand = (a, b) => { const k = a[2] / (a[2] - b[2]); return Math.atan2(a[1] + (b[1] - a[1]) * k, a[0] + (b[0] - a[0]) * k); };
  const bogen = (a, b) => { const d = halb((b - a) / G) * G, m = Math.max(1, Math.ceil(Math.abs(d) / 0.1)); for (let i = 0; i <= m; i++) aus.push([Math.cos(a + d * i / m), Math.sin(a + d * i / m), 0]); };
  for (let i = 1; i <= n; i++) { const a = q[(los + i - 1) % n], b = q[(los + i) % n]; if (!da(a) && da(b)) { const w = rand(a, b); if (raus === null) { erster = w; aus.push([Math.cos(w), Math.sin(w), 0]); } else bogen(raus, w); } if (da(b)) aus.push(b); if (da(a) && !da(b)) raus = rand(a, b); }
  bogen(raus, erster); return aus;
}

/* Erde aus dem All. o: t, ort (Markierung), lat, lon (Mitte des Bildes), x, y, r */
function malErde(p, B, H, o) {
  weltraum(p, B, H, 110, o.ruhig); const { x, y, r } = o;
  const auf = (la, lo) => { const d = lo - o.lon; return [cg(la) * sg(d), cg(o.lat) * sg(la) - sg(o.lat) * cg(la) * cg(d), sg(o.lat) * sg(la) + cg(o.lat) * cg(la) * cg(d)]; };
  for (let i = 7; i > 0; i--) p.kreis(x, y, r * (1 + i * 0.016), r * (1 + i * 0.016), "#6FB7FF", 0.07);
  p.kreis(x, y, r, r, "#1B5C96", 1); for (let i = 1; i < 7; i++) p.kreis(x - r * 0.03 * i, y - r * 0.04 * i, r * (1 - 0.09 * i), r * (1 - 0.09 * i), "#3C8CC8", 0.1);
  for (const l of landliste()) {
    const q = halbkugel(l.map(([a, b]) => auf(a, b)), 1); if (!q.length) continue;
    let a = 0, b = 0; for (const v of l) { a += v[0] / l.length; b += v[1] / l.length; }
    p.eck(q.map(v => [x + v[0] * r, y - v[1] * r]), a < -60 || (a > 64 && b > -62 && b < -18) ? "#E4ECEF" : "#4E8A55", 1);
  }
  const s = sonnenort(o.t), v = auf(s.lat, s.lon); schatten(p, x, y, r, (1 + v[2]) / 2, Math.atan2(v[0], v[1]) / G, "#030716", 0.8, 0.34);
  for (const [, la, lo] of STAEDTE) { const q = auf(la, lo), h = q[0] * v[0] + q[1] * v[1] + q[2] * v[2]; if (q[2] < 0.06 || h > -0.04) continue; const a = Math.min(1, -h * 6), g = r / 130; p.kreis(x + q[0] * r, y - q[1] * r, 3.4 * g, 3.4 * g, "#FFC867", 0.2 * a); p.kreis(x + q[0] * r, y - q[1] * r, 1.2 * g, 1.2 * g, "#FFE7B0", a); }
  const q = auf(o.ort.lat, o.ort.lon); if (q[2] > 0) { const X = x + q[0] * r, Y = y - q[1] * r; p.kreis(X, Y, 7, 7, "#FF6B5E", 0.3); p.kreis(X, Y, 3.4, 3.4, "#FFFFFF", 1); p.kreis(X, Y, 2.3, 2.3, "#FF5A4C", 1); }
}

/* ---------- NETZ UND STANDORT ---------- */

async function lade(url, art) {
  const r = new Request(url); r.timeoutInterval = 8;
  const a = art === "bild" ? await r.load() : await r.loadString(), q = r.response || {}, kopf = {};
  if (q.statusCode && q.statusCode !== 200) throw new Error("Fehler " + q.statusCode);
  for (const [n, w] of Object.entries(q.headers || {})) kopf[n.toLowerCase()] = String(w);
  return { a, kopf };
}
// Der Standort bleibt auf dem iPhone, auf rund 1 km gerundet. Fehlt er, gilt die Mitte Deutschlands.
async function meinOrt() {
  const alt = lies("astro-ort"); if (alt && config.runsInWidget && jetzt - alt.zeit < 60 * MIN) return alt;
  let wecker;
  try {
    Location.setAccuracyToKilometer();
    const o = await Promise.race([Location.current(), new Promise((_, nein) => { wecker = new Timer(); wecker.timeInterval = config.runsInWidget ? 4000 : 15000; wecker.schedule(() => nein(new Error("dauert zu lange"))); })]);
    const neu = { lat: Math.round(o.latitude * 100) / 100, lon: Math.round(o.longitude * 100) / 100, zeit: jetzt }; merke("astro-ort", neu); return neu;
  } catch (e) { schritte.push("Standort: " + (e.message || e)); return alt || lies("militaerradar-ort") || { lat: 51, lon: 10, ersatz: true }; } finally { if (wecker) wecker.invalidate(); }
}
// foto = Bild aus dem Netz, das der Stift einsetzen soll
function stift(c, m, foto) {
  const f = (h, a) => new Color(h, Math.max(0, Math.min(1, a))), P = ([x, y]) => new Point(x * m, y * m);
  const weg = (q, zu) => { const w = new Path(); q.forEach((a, i) => (i ? w.addLine(P(a)) : w.move(P(a)))); if (zu) w.closeSubpath(); c.addPath(w); };
  return {
    eck(q, h, a) { c.setFillColor(f(h, a)); weg(q, true); c.fillPath(); },
    kreis(x, y, rx, ry, h, a) { c.setFillColor(f(h, a)); c.fillEllipse(new Rect((x - rx) * m, (y - ry) * m, 2 * rx * m, 2 * ry * m)); },
    kasten(x, y, b, h0, h, a) { c.setFillColor(f(h, a)); c.fillRect(new Rect(x * m, y * m, b * m, h0 * m)); },
    strich(q, h, a, d) { c.setStrokeColor(f(h, a)); c.setLineWidth(d * m); weg(q); c.strokePath(); },
    bild(x, y, b, h0) { if (foto) c.drawImageInRect(foto, new Rect(x * m, y * m, b * m, h0 * m)); },
    schrift(t, x, y, g, h, a) { c.setFont(Font.semiboldSystemFont(g * m)); c.setTextColor(f(h, a)); c.setTextAlignedCenter(); c.drawTextInRect(t, new Rect((x - 60) * m, (y - g * 0.62) * m, 120 * m, g * 1.4 * m)); },
  };
}

/* ---------- RECHNEN ---------- */

// Alles in Grad, Zeiten in Millisekunden. Formeln: Meeus (Sonne, Mond) und JPL-Bahnelemente 1800 bis 2050 (Planeten). Reicht für ein Bild, nicht für ein Teleskop.
const G = Math.PI / 180, STUNDE = 3600000, TAGMS = 24 * STUNDE;
const sg = x => Math.sin(x * G), cg = x => Math.cos(x * G), rund = x => (x % 360 + 360) % 360, halb = x => rund(x + 180) - 180;
const tageSeit = ms => ms / TAGMS - 10957.5;   // Tage seit 1.1.2000, 12 Uhr
const jahrh = ms => (tageSeit(ms) + 0.0008) / 36525;   // mit rund 70 Sekunden Unterschied zur gleichmäßigen Zeit
function schiefe(T) { return 23.43929 - 0.0130042 * T; }
// Ekliptik (Länge, Breite) in Rektaszension und Deklination
function zuHimmel(l, b, T) { const e = schiefe(T); return { ra: rund(Math.atan2(sg(l) * cg(e) - Math.tan(b * G) * sg(e), cg(l)) / G), de: Math.asin(sg(b) * cg(e) + cg(b) * sg(e) * sg(l)) / G }; }

function sonne(ms) {
  const T = jahrh(ms), M = 357.52911 + 35999.05029 * T, l = 280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sg(M) + 0.019993 * sg(2 * M) + 0.000289 * sg(3 * M) - 0.00569 - 0.00478 * sg(125.04 - 1934.136 * T);
  return Object.assign({ l: rund(l), b: 0, ae: 1.00014 - 0.01671 * cg(M) - 0.00014 * cg(2 * M) }, zuHimmel(l, 0, T));
}
const MONDL = [[0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743], [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831], [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403]];
const MONDB = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200]];
function mond(ms) {
  const T = jahrh(ms), D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, N = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  let l = 218.3164477 + 481267.88123421 * T, b = 0, km = 385000.56;
  for (const [d, m, n, f, sl, sr] of MONDL) { const w = d * D + m * M + n * N + f * F; l += sl * 1e-6 * sg(w); km += sr * 1e-3 * cg(w); }
  for (const [d, m, n, f, sb] of MONDB) b += sb * 1e-6 * sg(d * D + m * M + n * N + f * F);
  l = rund(l - 0.00478 * sg(125.04 - 1934.136 * T)); return Object.assign({ l, b, km }, zuHimmel(l, b, T));
}
// Halbachse, Exzentrizität, Neigung, mittlere Länge, Perihel, Knoten, je mit Änderung im Jahrhundert
const BAHN = {
  Merkur: [0.38709927, 3.7e-7, 0.20563593, 1.906e-5, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  Venus: [0.72333566, 3.9e-6, 0.00677672, -4.107e-5, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  Erde: [1.00000261, 5.62e-6, 0.01671123, -4.392e-5, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  Mars: [1.52371034, 1.847e-5, 0.0933941, 7.882e-5, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  Jupiter: [5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  Saturn: [9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  Uranus: [19.18916464, -0.00196176, 0.04725744, -4.397e-5, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.9542763, 0.40805281, 74.01692503, 0.04240589],
  Neptun: [30.06992276, 0.00026291, 0.00859048, 5.105e-5, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
};
// Ort um die Sonne herum, in Astronomischen Einheiten
function bahnort(name, T) {
  const b = BAHN[name], w = i => b[i] + b[i + 1] * T, a = w(0), e = w(2), n = w(4), L = w(6), p = w(8), k = w(10), M = halb(L - p);
  let E = M + e / G * sg(M); for (let i = 0; i < 6; i++) E -= (E - e / G * sg(E) - M) / (1 - e * cg(E));
  const x = a * (cg(E) - e), y = a * Math.sqrt(1 - e * e) * sg(E), o = p - k, u = x * cg(o) - y * sg(o), v = x * sg(o) + y * cg(o);
  return [u * cg(k) - v * cg(n) * sg(k), u * sg(k) + v * cg(n) * cg(k), v * sg(n)];
}
function planet(name, ms) {
  const T = jahrh(ms), e = bahnort("Erde", T); let p = bahnort(name, T), d = [0, 1, 2].map(i => p[i] - e[i]), ae = Math.hypot(...d);
  p = bahnort(name, T - ae * 0.0057755 / 36525); d = [0, 1, 2].map(i => p[i] - e[i]); ae = Math.hypot(...d);   // so lange war das Licht unterwegs
  const l = rund(Math.atan2(d[1], d[0]) / G + 1.39697 * T), b = Math.asin(d[2] / ae) / G, r = Math.hypot(...p);
  const wert = { l, b, ae, r, sonnenlaenge: rund(Math.atan2(p[1], p[0]) / G) }, s = Math.acos(Math.max(-1, Math.min(1, (r * r + ae * ae - 1) / (2 * r * ae)))) / G, h = { Merkur: [-0.42, 0.038, -0.000273, 0.000002], Venus: [-4.4, 0.0009, 0.000239, -0.00000065], Mars: [-1.52, 0.016], Jupiter: [-9.4, 0.005], Saturn: [-9.2, 0.044], Uranus: [-7.19, 0.002], Neptun: [-6.87] }[name];
  wert.hell = 5 * Math.log10(r * ae) + h.reduce((a, x, i) => a + x * s ** i, 0); return Object.assign(wert, zuHimmel(l, b, T));
}
// Sterne: Koordinaten vom Jahr 2000 auf heute drehen
function praezession(ra, de, T) { const m = 1.2812 * T, n = 0.5567 * T; return { ra: rund(ra + m + n * sg(ra) * Math.tan(Math.max(-88, Math.min(88, de)) * G)), de: de + n * cg(ra) }; }
// Höhe über dem Horizont und Richtung (0 = Norden, 90 = Osten). km: nur beim Mond, er steht vom Boden aus tiefer als vom Erdmittelpunkt aus.
function hoehe(q, ms, ort) {
  const h = 280.46061837 + 360.98564736629 * tageSeit(ms) + ort.lon - q.ra, s = sg(ort.lat) * sg(q.de) + cg(ort.lat) * cg(q.de) * cg(h); let a = Math.asin(Math.max(-1, Math.min(1, s))) / G;
  const az = rund(Math.atan2(-cg(q.de) * sg(h), sg(q.de) * cg(ort.lat) - cg(q.de) * cg(h) * sg(ort.lat)) / G);
  if (q.km) a -= Math.asin(6378 / q.km * cg(a)) / G; return { h: a, az, stunde: halb(h) };
}
const koerper = name => name === "Sonne" ? sonne : name === "Mond" ? mond : ms => planet(name, ms);
// Alle Durchgänge durch eine Höhe zwischen zwei Zeiten: [Zeit, +1 auf / -1 unter]
function durchgaenge(name, von, bis, ort, grenze) {
  const f = koerper(name), wert = t => hoehe(f(t), t, ort).h - grenze, aus = [], S = 12 * 60000; let a = wert(von);
  for (let t = von; t < bis; t += S) { const b = wert(t + S); if (a * b < 0) { let u = t, o = t + S, wu = a; for (let i = 0; i < 9; i++) { const m = (u + o) / 2, w = wert(m); if (w * wu > 0) { u = m; wu = w; } else o = m; } if (o <= bis) aus.push([Math.round((u + o) / 2), b > a ? 1 : -1]); } a = b; }
  return aus;
}
function tagesanfang(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
// Auf- und Untergang am Kalendertag, null wenn es an dem Tag keinen gibt
function aufUnter(name, ms, ort) { const a = tagesanfang(ms), d = durchgaenge(name, a, tagesanfang(a + 26 * STUNDE), ort, -0.833), z = r => { const x = d.find(y => y[1] === r); return x ? x[0] : null; }; return { auf: z(1), unter: z(-1) }; }
// Die laufende oder nächste Nacht: von der Dämmerung am Abend bis zur Dämmerung am Morgen (Sonne 6 Grad unter dem Horizont)
function nacht(ms, ort) {
  const d = durchgaenge("Sonne", ms - 20 * STUNDE, ms + 40 * STUNDE, ort, -6), m = d.find(x => x[1] === 1 && x[0] > ms); if (!m) return null;
  const a = d.filter(x => x[1] === -1 && x[0] < m[0]).pop(); return a ? { von: a[0], bis: m[0] } : null;
}
// Wann steht ein Planet nachts gut sichtbar am Himmel? Mindestens 8 Grad hoch
function sichtbar(name, n, ort) {
  if (!n) return null; const teile = []; let von = null, best = null;
  for (let t = n.von; t <= n.bis + 1; t += (n.bis - n.von) / 48) { const p = planet(name, t), o = hoehe(p, t, ort), so = hoehe(sonne(t), t, ort).h; if (o.h > 8 && (p.hell < 2 && (p.hell < -1 || so < -9))) { if (von == null) von = t; if (!best || o.h > best.h) best = { h: o.h, az: o.az, t }; teile.push(t); } }
  return best ? { von, bis: teile[teile.length - 1], best } : null;
}

// Mond: Winkel zur Sonne (0 = Neumond, 180 = Vollmond) und beleuchteter Anteil
function mondphase(ms) { const m = mond(ms), s = sonne(ms), w = rund(m.l - s.l), i = Math.acos(cg(m.b) * cg(m.l - s.l)) / G; return { w, anteil: (1 - cg(i)) / 2, km: m.km }; }
function phasenname(ms) {
  const a = Math.floor(mondphase(tagesanfang(ms)).w / 90), b = Math.floor(mondphase(tagesanfang(ms) + TAGMS).w / 90), w = mondphase(ms).w; if (a !== b) return ["Neumond", "Erstes Viertel", "Vollmond", "Letztes Viertel"][b];
  return w < 90 ? "Zunehmende Sichel" : w < 180 ? "Zunehmender Mond" : w < 270 ? "Abnehmender Mond" : "Abnehmende Sichel";
}
// Nächster Zeitpunkt, an dem der Winkel erreicht ist
function naechstePhase(ziel, ms) { let t = ms + rund(ziel - mondphase(ms).w) / 12.19 * TAGMS; for (let i = 0; i < 6; i++) t += halb(ziel - mondphase(t).w) / 12.19 * TAGMS; return t < ms ? naechstePhase(ziel, ms + 5 * TAGMS) : t; }
// Wie der Mond am Himmel gekippt ist, im Uhrzeigersinn ab oben: hell = Richtung der hellen Seite, achse = Nordpol des Mondes
function mondlage(ms, ort) {
  const m = mond(ms), s = sonne(ms), o = hoehe(m, ms, ort), pos = q => Math.atan2(cg(q.de) * sg(q.ra - m.ra), sg(q.de) * cg(m.de) - cg(q.de) * sg(m.de) * cg(q.ra - m.ra)) / G, e = schiefe(jahrh(ms));
  const q = Math.atan2(sg(o.stunde), Math.tan(ort.lat * G) * cg(m.de) - sg(m.de) * cg(o.stunde)) / G; return { hell: q - pos(s), achse: q - pos({ ra: 270, de: 90 - e }) };
}
// Über welchem Ort steht die Sonne senkrecht?
function sonnenort(ms) { const s = sonne(ms); return { lat: s.de, lon: halb(s.ra - 280.46061837 - 360.98564736629 * tageSeit(ms)) }; }

/* ---------- SONNE: ECHTE BILDER ---------- */

// Bilder: NASA/SDO und die Teams von AIA und HMI, Ersatz: SOHO (ESA/NASA). Zahlen: NOAA SWPC. Kein Abruf enthält den Standort.
// r = Radius der Sonnenscheibe als Anteil der Bildbreite, mb = Größe des Films
const FILTER = [
  { k: "0171", soho: "eit_171", name: "Korona", text: "Gasbögen in der Korona, rund 600.000 Grad heiß", r: 0.405, mb: 6 },
  { k: "0304", soho: "eit_304", name: "Chromosphäre", text: "Unterste Gashülle, rund 50.000 Grad heiß", r: 0.405, mb: 12 },
  { k: "0193", soho: "eit_195", name: "Heiße Korona", text: "Über 1 Million Grad, aus dunklen Löchern strömt Sonnenwind", r: 0.405, mb: 4 },
  { k: "HMIIC", soho: "hmi_igr", name: "Oberfläche", text: "Rund 5.500 Grad heiß, dunkel sind die Sonnenflecken", r: 0.472, mb: 4 },
];
const SWPC = "https://services.swpc.noaa.gov/";
const SONNENZAHLEN = {
  ausbruch: [SWPC + "json/goes/primary/xray-flares-latest.json", s => { const x = JSON.parse(s)[0]; if (!/^[ABCMX]/.test(x.max_class)) throw new Error("leer"); return { klasse: x.max_class, um: Date.parse(x.max_time) }; }],
  kp: [SWPC + "products/noaa-planetary-k-index.json", s => { const x = JSON.parse(s).pop(), w = Number(x.Kp); if (!(w >= 0)) throw new Error("leer"); return w; }],
  wind: [SWPC + "products/summary/solar-wind-speed.json", s => { const w = Number(JSON.parse(s)[0].proton_speed); if (!(w > 0)) throw new Error("leer"); return w; }],
  flecken: [SWPC + "text/daily-solar-indices.txt", s => { const w = Number(s.trim().split("\n").pop().trim().split(/\s+/)[4]); if (!(w >= 0)) throw new Error("leer"); return w; }],
};
// Antippen nimmt den Speicher. Sonst werden alle vier Bilder geholt, damit das Umschalten sofort geht.
async function holeSonne(f, gezeigt) {
  const st = Object.assign({ bild: {}, zahl: {} }, lies("astro-sonne")), alter = Math.max(...FILTER.map(x => jetzt - ((st.bild[x.k] || {}).geholt || 0)));
  if ((aktion() && st.bild[FILTER[f].k]) || alter < (gezeigt ? 15 * MIN : 3 * STD)) return st;
  await Promise.all(FILTER.map(async x => {
    for (const [quelle, url] of [["SDO", "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_" + x.k + ".jpg"], ["SOHO", "https://soho.nascom.nasa.gov/data/realtime/" + x.soho + "/512/latest.jpg"]]) {
      if (quelle === "SOHO" && st.bild[x.k] && jetzt - st.bild[x.k].von < 12 * STD) return;   // ein gespeichertes SDO-Bild ist besser
      try { const { a, kopf } = await lade(url, "bild"); if (!Image.fromData(a)) throw new Error("Datei unlesbar"); lager.write(pfadZu("sonne-" + x.k + ".jpg"), a); st.bild[x.k] = { geholt: jetzt, von: Date.parse(kopf["last-modified"]) || jetzt, quelle }; return; } catch (e) { schritte.push(quelle + " " + x.k + ": " + e.message); }
    }
  }).concat(Object.entries(SONNENZAHLEN).map(async ([n, [url, lesen]]) => { try { st.zahl[n] = { w: lesen((await lade(url)).a), geholt: jetzt }; } catch (e) { schritte.push("NOAA " + n + ": " + e.message); } })));
  merke("astro-sonne", st); return st;
}
function aufnahme(b, t) { if (!b) return "Bild fehlt noch"; const alt = tagesanfang(b.von) !== tagesanfang(t); return "Aufnahme ca. " + (alt ? datum(b.von) + ", " : "") + uhr(Math.floor(b.von / 300000) * 300000) + " Uhr"; }
function sonnentexte(st, f, t) {
  const z = (n, h) => { const x = st.zahl[n]; return x && t - x.geholt < h * 3600000 ? x.w : null; }, a = z("ausbruch", 24), kp = z("kp", 9), wind = z("wind", 9), fl = z("flecken", 96), klasse = a && a.klasse.replace(".", ","), frisch = a && t - a.um < 86400000;
  const wort = a ? { M: "kräftig", X: "sehr stark" }[a.klasse[0]] || "klein" : "", wann = a ? (tagesanfang(a.um) === tagesanfang(t) ? "" : TAGE[new Date(a.um).getDay()] + ", ") + uhr(a.um) + " Uhr" : "", licht = kp === null ? "" : kp < 6 ? "unwahrscheinlich" : kp < 8 ? "im Norden möglich" : "möglich";
  const liste = [a && ["Letzter Ausbruch", klasse + " (" + wort + "), " + wann], fl !== null && ["Sonnenflecken-Zahl", String(fl)], wind !== null && ["Sonnenwind", wind + " km/s"], kp !== null && ["Magnetfeld der Erde", "Kp " + String(Math.round(kp * 10) / 10).replace(".", ",") + ", " + (kp < 4 ? "ruhig" : kp < 5 ? "unruhig" : "Sturm")], licht && ["Polarlicht in Deutschland", licht]].filter(Boolean);
  return { titel: frisch && a.klasse[0] === "X" ? "Sehr starker Sonnenausbruch" : frisch && a.klasse[0] === "M" ? "Kräftiger Sonnenausbruch" : a ? "Die Sonne ist gerade ruhig" : FILTER[f].name, zeilen: [FILTER[f].text, [a && "Letzter Ausbruch " + klasse + ", " + wann, wind !== null && "Sonnenwind " + wind + " km/s"].filter(Boolean).join(" · ") || "Messwerte sind gerade nicht erreichbar"], listentitel: "Sonnenwetter", liste: liste.length ? liste : [["Messwerte", "gerade nicht erreichbar"]] };
}
// o: x, y, r (Scheibe), f (Filter), da (Bild vorhanden), unten (ab hier Text), rechts (ab hier Text)
function malSonne(p, B, H, o) {
  const w = o.r / FILTER[o.f].r; p.kasten(0, 0, B, H, "#000000", 1);
  if (o.da) { p.bild(o.x - w / 2, o.y - w / 2, w, w); if (FILTER[o.f].r < 0.45) p.kasten(o.x - w / 2, o.y + w * 0.457, w * 0.56, w * 0.045, "#000000", 1);   // die Beschriftung im Bild abdecken
    const d = w * Math.min(0.006, (0.495 - FILTER[o.f].r) / 14); for (let i = 0; i < 14; i++) { const a = 1 - i / 14, l = o.x - w / 2 + i * d, u = o.y - w / 2 + i * d; p.kasten(l - 0.5, o.y - w / 2, d + 0.5, w, "#000000", a); p.kasten(o.x + w / 2 - (i + 1) * d, o.y - w / 2, d + 0.5, w, "#000000", a); p.kasten(o.x - w / 2, u - 0.5, w, d + 0.5, "#000000", a); p.kasten(o.x - w / 2, o.y + w / 2 - (i + 1) * d, w, d + 0.5, "#000000", a); } }   // die Korona reicht bis zum Bildrand, dort weich auslaufen
  else { for (let i = 9; i >= 0; i--) p.kreis(o.x, o.y, o.r * (1 + i * 0.05), o.r * (1 + i * 0.05), "#FFB23E", i ? 0.05 : 1); }
  const n = 16; if (o.unten) { for (let i = 0; i < n; i++) p.kasten(0, o.unten - 34 + i * 3, B, 3, "#000000", (i + 1) / n); p.kasten(0, o.unten - 34 + n * 3, B, H, "#000000", 1); }
  if (o.rechts) { for (let i = 0; i < n; i++) p.kasten(o.rechts - 44 + i * 3, 0, 3, H, "#000000", (i + 1) / n); p.kasten(o.rechts - 44 + n * 3, 0, B, H, "#000000", 1); }
  if (o.oben) for (let i = 0; i < 12; i++) p.kasten(0, i * o.oben / 12, B, o.oben / 12 + 0.3, "#000000", 0.62 * (1 - i / 12));
}

/* ---------- TEXTE ---------- */

const ARTEN = { sonne: { name: "Sonne", schritt: 0, wort: "Ansicht" }, himmel: { name: "Himmel", schritt: 3600000, wort: "Stunde" }, mond: { name: "Mond", schritt: 86400000, wort: "Tag" }, planeten: { name: "Sonnensystem", schritt: 30 * 86400000, wort: "Monat" }, erde: { name: "Erde", schritt: 3 * 3600000, wort: "3 Stunden" } };
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"], TAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const uhr = ms => { const d = new Date(ms); return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); };
const datum = ms => { const d = new Date(ms); return d.getDate() + ". " + MONATE[d.getMonth()]; };
const zehner = ms => uhr(Math.round(ms / 600000) * 600000);
function wannText(ms, t) { const n = Math.round((tagesanfang(ms) - tagesanfang(t)) / TAGMS); return n === 0 ? "heute" : n === 1 ? "morgen" : "in " + n + " Tagen"; }
function himmelswort(az) { return ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"][Math.round(rund(az) / 45) % 8]; }
function hochwort(h) { return h < 15 ? "tief" : h < 35 ? "halbhoch" : "hoch"; }
function liste(w) { return w.length < 2 ? w.join("") : w.slice(0, -1).join(", ") + " und " + w[w.length - 1]; }
function aufUnterText(name, t, ort) { const x = aufUnter(name, t, ort), a = x.auf && "auf " + uhr(x.auf), u = x.unter && "unter " + uhr(x.unter); return name + " " + (a && u ? (x.auf < x.unter ? a + ", " + u : u + ", " + a) : a || u || (hoehe(koerper(name)(t), t, ort).h > 0 ? "geht heute nicht unter" : "geht heute nicht auf")); }
// Sternschnuppen kehren jedes Jahr wieder. Finsternisse: sichtbar in Deutschland, vorab mit dem Astronomie-Paket ephem berechnet.
const SCHNUPPEN = [[0, 4, "Sternschnuppen: Quadrantiden"], [3, 22, "Sternschnuppen: Lyriden"], [4, 6, "Sternschnuppen: Eta-Aquariiden"], [7, 12, "Sternschnuppen: Perseiden"], [9, 21, "Sternschnuppen: Orioniden"], [10, 17, "Sternschnuppen: Leoniden"], [11, 14, "Sternschnuppen: Geminiden"]];
const FINSTER = [["2027-08-02T09:09Z", "Sonnenfinsternis, teilweise"], ["2028-01-26T15:52Z", "Sonnenfinsternis, teilweise"], ["2028-12-31T16:52Z", "Mondfinsternis, total"], ["2029-06-26T03:02Z", "Mondfinsternis, total"], ["2029-12-20T22:42Z", "Mondfinsternis, total"], ["2030-06-01T05:21Z", "Sonnenfinsternis, teilweise"], ["2032-10-18T19:02Z", "Mondfinsternis, total"], ["2033-04-14T19:13Z", "Mondfinsternis, total"]];
function ereignisse(t) {
  const j = new Date(t).getFullYear(), aus = [], ab = tagesanfang(t);
  for (const [m, d, n] of SCHNUPPEN) for (const y of [j, j + 1]) aus.push([new Date(y, m, d, 12).getTime(), n]);
  for (const [z, n] of FINSTER) aus.push([Date.parse(z), n]);
  [[0, "Frühlingsanfang"], [90, "Sommersonnenwende"], [180, "Herbstanfang"], [270, "Wintersonnenwende"]].forEach(([w, n]) => { let x = t + rund(w - sonne(t).l) / 0.98565 * TAGMS; for (let i = 0; i < 4; i++) x += halb(w - sonne(x).l) / 0.98565 * TAGMS; aus.push([x, n]); });
  return aus.filter(x => x[0] >= ab).sort((a, b) => a[0] - b[0]);
}
function ortszeit(zone, t) { try { return new Date(t).toLocaleTimeString("de-DE", { timeZone: zone, hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }

// Was zu einer Ansicht zu sagen ist: titel, zeilen (kurz), listentitel, liste [[links, rechts]]
function infos(art, t, ort) {
  if (art === "himmel") {
    const h = hoehe(sonne(t), t, ort).h, n = nacht(t, ort), namen = ["Merkur", "Venus", "Mars", "Jupiter", "Saturn"], da = namen.map(x => { const p = planet(x, t); return { x, p, o: hoehe(p, t, ort) }; }).filter(x => x.o.h > 5 && h < (x.p.hell < -1.5 ? -2 : -7)).sort((a, b) => a.p.hell - b.p.hell), m = hoehe(mond(t), t, ort);
    const s = aufUnter("Sonne", t, ort), titel = h > -0.8 ? (s.unter && s.unter > t ? "Die Sonne geht um " + uhr(s.unter) + " unter" : "Die Sonne steht " + Math.round(h) + "° hoch") : da.length ? liste(da.slice(0, 3).map(x => x.x)) + (da.length > 1 ? " sind zu sehen" : " ist im " + himmelswort(da[0].o.az) + " zu sehen") : m.h > 5 ? "Der Mond steht im " + himmelswort(m.az) : h > -7 ? "Es dämmert" : "Zeit für die Sterne";
    const e = ereignisse(t)[0], v = n ? namen.map(x => [x, sichtbar(x, n, ort)]) : [];
    return { titel, zeilen: [aufUnterText("Sonne", t, ort) + " · " + aufUnterText("Mond", t, ort), e[1] + " " + (wannText(e[0], t).startsWith("in") ? "am " + datum(e[0]) : wannText(e[0], t))], listentitel: n && t > n.von ? "In dieser Nacht" : "In der kommenden Nacht", liste: v.map(([x, w]) => [x, w ? zehner(w.von) + " bis " + zehner(w.bis) + ", " + hochwort(w.best.h) + " im " + himmelswort(w.best.az) : "nicht zu sehen"]) };
  }
  if (art === "mond") {
    const f = mondphase(t), p = [[0, "Neumond"], [90, "Erstes Viertel"], [180, "Vollmond"], [270, "Letztes Viertel"]].map(([w, n]) => [naechstePhase(w, t), n]).sort((a, b) => a[0] - b[0]), g = p.find(x => /mond/.test(x[1]));
    return { titel: phasenname(t), zeilen: [Math.round(f.anteil * 100) + " % beleuchtet · " + Math.round(f.km / 1000) + ".000 km entfernt", g[1] + " " + wannText(g[0], t) + " · " + aufUnterText("Mond", t, ort).slice(5)], listentitel: "Die nächsten Mondphasen", liste: p.map(([z, n]) => [n, TAGE[new Date(z).getDay()] + ", " + datum(z) + ", " + uhr(z) + " Uhr"]) };
  }
  if (art === "planeten") {
    const w = Object.keys(BAHN).filter(n => n !== "Erde").map(n => [n, planet(n, t)]), nah = w.slice().sort((a, b) => a[1].ae - b[1].ae)[0], mio = ae => { const x = ae * 149.5979; return (x < 1000 ? String(Math.round(x)) : (x / 1000).toFixed(2).replace(".", ",")) + (x < 1000 ? " Mio. km" : " Mrd. km"); }, licht = ae => { const m = Math.round(ae * 8.317); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + m % 60 + " min"; };
    return { titel: nah[0] + " ist uns am nächsten", zeilen: [mio(nah[1].ae) + " entfernt, das Licht braucht " + licht(nah[1].ae), "Zur Sonne sind es " + mio(sonne(t).ae) + " · Abstände im Bild gestaucht"], listentitel: "Entfernung von uns und Reisezeit des Lichts", liste: w.map(([n, x]) => [n, mio(x.ae) + " · " + licht(x.ae)]) };
  }
  const h = hoehe(sonne(t), t, ort).h, s = sonnenort(t), o = STAEDTE.filter(x => Math.abs(x[1]) < 56), naechste = l => o.slice().sort((a, b) => Math.abs(halb(a[2] - l)) - Math.abs(halb(b[2] - l)))[0][0], d = durchgaenge("Sonne", t, t + 26 * STUNDE, ort, -0.833)[0];
  return { titel: "Bei dir ist " + (h > -0.833 ? "Tag" : h > -6 ? "Dämmerung" : "Nacht") + (d ? ", Sonne " + (d[1] > 0 ? "auf " : "unter ") + uhr(d[0]) : ""), zeilen: ["Mittag ist gerade bei " + naechste(s.lon) + ", Mitternacht bei " + naechste(s.lon + 180), "Die Sonne steht senkrecht über " + Math.abs(Math.round(s.lat)) + "° " + (s.lat < 0 ? "Süd" : "Nord")], listentitel: "Uhrzeit woanders",
    liste: [["Los Angeles", "America/Los_Angeles"], ["New York", "America/New_York"], ["Delhi", "Asia/Kolkata"], ["Tokio", "Asia/Tokyo"], ["Sydney", "Australia/Sydney"]].map(([n, z]) => { const c = STAEDTE.find(x => x[0] === n), k = hoehe(sonne(t), t, { lat: c[1], lon: c[2] }).h; return [n, ortszeit(z, t) + " Uhr, " + (k > -0.833 ? "Tag" : k > -6 ? "Dämmerung" : "Nacht")]; }) };
}

/* ---------- WIDGET ---------- */

const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.78), GOLD = new Color("#FFD98A");
const REIHE = ["sonne", "planeten", "mond", "himmel"], SYMBOL = { sonne: "sun.max.fill", planeten: "circle.circle", mond: "moon.fill", himmel: "sparkles" };

// Wo das Bild je Größe sitzt. unten = so viel Platz brauchen Texte und Tasten
function maleAnsicht(art, f, B, H, unten, t, ort, filter, foto, az) {
  const m = Math.min(2, Math.sqrt(470000 / (B * H))), c = new DrawContext(); c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  const p = stift(c, m, foto), klein = f === "small", mittel = f === "medium", hoch = f === "hoch", seite = mittel ? H / 2 + 4 : B / 2, frei = H - unten, ruhig = mittel ? [H, H] : [B, frei];
  if (art === "sonne") malSonne(p, B, H, { f: filter, da: !!foto, x: mittel ? H / 2 + 6 : B / 2, y: klein ? frei / 2 + 6 : mittel ? H / 2 : hoch ? frei / 2 + 14 : frei / 2 + 16, r: klein ? 50 : mittel ? 74 : hoch ? Math.min(B * 0.37, frei / 2 - 34) : frei / 2 - 26, unten: mittel ? 0 : frei + (klein ? 8 : 4), rechts: mittel ? H + 26 : 0, oben: klein || mittel ? 0 : 64 });
  else if (art === "himmel") malHimmel(p, B, H, { t, ort, mx: B / 2, y0: frei - (klein || mittel ? 0 : 6), r: B / 2 / (klein ? 1.15 : 1.8), az, grenze: klein ? 3 : mittel ? 3.4 : hoch ? 4 : 3.7, namen: !klein, bildnamen: klein || mittel ? 0 : 62, s: klein ? 8 : 9.5, kompass: klein || mittel ? 11 : 13, mond: klein ? 8 : 9 });
  else if (art === "mond") malMond(p, B, H, { t, ort, ruhig, x: seite, y: klein ? frei / 2 + 4 : mittel ? H / 2 : hoch ? 158 : frei / 2 + 12, r: klein ? frei / 2 - 8 : mittel ? H / 2 - 18 : hoch ? 112 : frei / 2 - 26, woche: hoch ? frei - 46 : 0 });
  else if (art === "planeten") malPlaneten(p, B, H, { t, ruhig, x: seite, y: klein ? frei / 2 + 2 : mittel ? H / 2 : hoch ? frei / 2 + 24 : frei / 2 + 8, r: klein ? frei / 2 - 3 : mittel ? H / 2 - 8 : hoch ? Math.min(B / 2 - 12, frei / 2 - 28) : frei / 2 - 10, namen: !klein && !mittel, obenFrei: 50, s: 9 });
  else malErde(p, B, H, { t, ort, ruhig, lat: ort.lat * 0.55, lon: ort.lon, x: seite, y: klein ? frei / 2 + 4 : mittel ? H / 2 : hoch ? frei / 2 + 24 : frei / 2 + 12, r: klein ? frei / 2 - 7 : mittel ? H / 2 - 16 : hoch ? Math.min(B / 2 - 30, frei / 2 - 36) : frei / 2 - 24 });
  return c.getImage();
}

async function baueWidget(f) {
  const ort = await meinOrt(), wunsch = (/himmel|mond|planeten|sonne(?!nsys)/.exec(String(args.widgetParameter || "").toLowerCase().replace("sonnensystem", "planeten")) || ["sonne"])[0], a = aktion() || "";
  // Ansicht und Blickrichtung bleiben, bis du etwas anderes antippst. Die verschobene Zeit springt nach 5 Minuten zurück auf jetzt.
  const z = zustand({ art: wunsch, schritt: 0, seit: 0, filter: 0, blick: 180 }, 1e7), st = z.wert; if (!REIHE.includes(st.art)) st.art = wunsch; if (jetzt - st.seit > 5 * MIN) st.schritt = 0;
  if (a.startsWith("ansicht-") && ARTEN[a.slice(8)]) { st.art = a.slice(8); st.schritt = 0; } if (a.startsWith("zeit-")) { st.schritt = Math.max(-400, Math.min(400, Number(a.slice(5)) || 0)); st.seit = jetzt; } if (a.startsWith("filter-")) st.filter = (Number(a.slice(7)) || 0) % FILTER.length; if (a.startsWith("blick-")) st.blick = rund(Number(a.slice(6)) || 0); if (!Number.isFinite(st.blick)) st.blick = 180; z.sichern();
  const az = st.blick, links = "blick-" + rund(az - 45), rechts = "blick-" + rund(az + 45);
  const art = st.art, was = ARTEN[art], t = jetzt + st.schritt * was.schritt, w = new ListWidget(), filter = st.filter || 0, sonnig = art === "sonne", bilder = f.startsWith("accessory") ? null : await holeSonne(filter, sonnig), datei = pfadZu("sonne-" + FILTER[filter].k + ".jpg"), foto = sonnig && lager.fileExists(datei) ? lager.readImage(datei) : null, i = sonnig && bilder ? sonnentexte(bilder, filter, jetzt) : infos(sonnig ? "mond" : art, t, ort); w.refreshAfterDate = new Date(jetzt + 15 * MIN);

  if (f.startsWith("accessory")) {
    const ph = mondphase(jetzt), n = phasenname(jetzt), v = Math.round(ph.anteil * 100) + " %"; if (f === "accessoryInline") { w.addText(n + ", " + v); return w; }
    const teile = f === "accessoryCircular" ? [["Mond", Font.systemFont(10)], [v, Font.boldSystemFont(16)]] : [[n + ", " + v, Font.boldSystemFont(14)], [infos("himmel", jetzt, ort).titel, Font.systemFont(12)], [infos("mond", jetzt, ort).zeilen[1].split(" · ")[0], Font.systemFont(12)]];
    if (f === "accessoryCircular") w.addAccessoryWidgetBackground = true; teile.forEach(([x, s]) => { const q = w.addText(x); q.font = s; q.lineLimit = 1; q.minimumScaleFactor = 0.6; if (f === "accessoryCircular") q.centerAlignText(); }); return w;
  }
  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand, klein = f === "small", mittel = f === "medium", hoch = f === "hoch", unten = klein ? (art === "himmel" ? 58 : 48) : mittel ? (art === "himmel" ? 56 : 0) : hoch ? 122 + 22 + i.liste.length * 19 : 122;
  w.backgroundImage = maleAnsicht(art, f, B, H, unten, t, ort, filter, foto, az); w.setPadding(klein ? 10 : mittel ? 8 : rand, rand, klein ? 10 : mittel ? 8 : rand, rand);
  const zeile = (ziel, x, s, farbe, k) => { const q = ziel.addStack(); q.centerAlignContent(); schreib(q, x, s, farbe, k || 0.7); q.addSpacer(); };
  const dunkel = new Color("#000000", 0.35), tasten = (ziel, K, luecke) => REIHE.forEach((x, j) => { if (j) ziel.addSpacer(luecke); knopf(ziel, SYMBOL[x], ARTEN[x].name, "ansicht-" + x, K, false, x === art ? new Color("#FFFFFF", 0.36) : dunkel); });
  const folge = (filter + 1) % FILTER.length, zeiten = (ziel, K) => { if (sonnig) { knopf(ziel, "chevron.left", "Vorige Aufnahme", "filter-" + (filter + FILTER.length - 1) % FILTER.length, K, false, dunkel); ziel.addSpacer(6); knopf(ziel, "chevron.right", "Nächste Aufnahme", "filter-" + folge, K, false, dunkel); return; }
    if (art === "himmel") {   // Pfeile drehen den Kopf, die Uhrzeit hat eigene Tasten. Vorher verschoben die Pfeile die Zeit, und die Sterne liefen gefühlt falsch herum
      const wort = (x, name, id) => { const s = ziel.addStack(); s.size = new Size(K, K); s.cornerRadius = K / 2; s.centerAlignContent(); tippbar(s, name, id, dunkel); schreib(s, x, Font.boldSystemFont(11), WEISS, 0.7); };
      knopf(ziel, "chevron.left", "Nach links schauen", links, K, false, dunkel); ziel.addSpacer(6); knopf(ziel, "chevron.right", "Nach rechts schauen", rechts, K, false, dunkel); ziel.addSpacer(12); wort("−1 h", "Eine Stunde früher", "zeit-" + (st.schritt - 1)); ziel.addSpacer(6); wort("+1 h", "Eine Stunde später", "zeit-" + (st.schritt + 1)); return;
    }
    knopf(ziel, "chevron.left", "Eine Stufe zurück", "zeit-" + (st.schritt - 1), K, false, dunkel); ziel.addSpacer(6); knopf(ziel, "arrow.uturn.backward", "Jetzt", "zeit-0", K, st.schritt === 0, dunkel); ziel.addSpacer(6); knopf(ziel, "chevron.right", "Eine Stufe weiter", "zeit-" + (st.schritt + 1), K, false, dunkel); };
  const lang = art === "planeten" || art === "mond", zeit = sonnig ? FILTER[filter].name + ", " + aufnahme(bilder.bild[FILTER[filter].k], jetzt).replace("Aufnahme ", "") : (st.schritt || !lang ? TAGE[new Date(t).getDay()] + ", " : "") + datum(t) + (art === "planeten" && st.schritt ? " " + new Date(t).getFullYear() : "") + (lang ? "" : ", " + uhr(t) + " Uhr"), zfarbe = st.schritt ? GOLD : GRAU;

  if (klein) { // ein Tipp zeigt die nächste Ansicht
    const n = REIHE[(REIHE.indexOf(art) + 1) % REIHE.length], o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, H - 20); tippbar(o, ARTEN[n].name + " zeigen", "ansicht-" + n); o.addSpacer();
    zeile(o, i.titel.replace(/ sind zu sehen| ist uns am nächsten/, ""), Font.boldSystemFont(13), WEISS, 0.6); zeile(o, sonnig ? FILTER[filter].name : art === "himmel" ? "Himmel um " + uhr(t) : art === "mond" ? i.zeilen[0].split(" · ")[0] : art === "planeten" ? "am nächsten: " + i.zeilen[0].split(" entfernt")[0] : uhr(t) + " Uhr", Font.systemFont(11), GRAU, 0.7); return w;
  }
  if (mittel && art === "himmel") {
    const h = w.addStack(); h.size = new Size(innen, H - 16 - 34); for (const [name, id] of [["Nach links schauen", links], ["Nach rechts schauen", rechts]]) { const s = h.addStack(); s.size = new Size(innen / 2, H - 16 - 34); tippbar(s, name, id); s.addSpacer(); }
    w.addSpacer(4); const o = w.addStack(); o.size = new Size(innen, 30); o.centerAlignContent(); const l = o.addStack(); l.layoutVertically(); l.size = new Size(innen - 4 * 28 - 3 * 5 - 8, 30);
    zeile(l, i.titel, Font.semiboldSystemFont(12), WEISS, 0.6); zeile(l, "Blick nach " + himmelswort(az) + ", " + uhr(t) + " Uhr", Font.systemFont(10), GRAU, 0.7); o.addSpacer(); tasten(o, 28, 5); return w;
  }
  if (mittel) {
    const q0 = w.addStack(); if (sonnig) { const g = q0.addStack(); g.size = new Size(H - rand + 2, H - 16); tippbar(g, FILTER[folge].name + " zeigen", "filter-" + folge); g.addSpacer(); } else q0.addSpacer(H - rand + 2); const b = B - H - 2 - rand, o = q0.addStack(); o.layoutVertically(); o.size = new Size(b, H - 16); o.addSpacer(4);
    zeile(o, was.name, Font.mediumSystemFont(11), GOLD); { const s = schreib(o, i.titel, Font.boldSystemFont(15), WEISS, 0.7, 2); s.leftAlignText && s.leftAlignText(); } o.addSpacer(3);
    (sonnig ? [FILTER[filter].name, aufnahme(bilder.bild[FILTER[filter].k], jetzt), i.zeilen[1]] : i.zeilen.slice(0, 1).concat(art === "mond" ? i.zeilen[1].split(" · ") : [])).flatMap(x => x.split(/ · |, (?=das Licht|Mitternacht)/)).slice(0, H < 160 ? 3 : 4).forEach(x => zeile(o, x[0].toUpperCase() + x.slice(1), Font.systemFont(11), GRAU, 0.7));
    o.addSpacer(); const k = o.addStack(); k.size = new Size(b, 30); k.centerAlignContent(); tasten(k, 30, 8); k.addSpacer(); return w;
  }
  const k = w.addStack(); k.size = new Size(innen, 38); const kl = k.addStack(); kl.layoutVertically(); if (art === "himmel") { kl.size = new Size(innen - 4 * 32 - 24 - 8, 38); if (st.schritt) tippbar(kl, "Zurück auf jetzt", "zeit-0"); }
  zeile(kl, art === "himmel" ? "Blick nach " + himmelswort(az) : was.name, Font.boldSystemFont(hoch ? 20 : 18), WEISS, 0.6); zeile(kl, zeit + (art === "himmel" && st.schritt ? " ↺" : ""), Font.mediumSystemFont(12), zfarbe, 0.65); k.addSpacer(); zeiten(k, 32);
  w.addSpacer();
  const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, unten - rand - 14); o.addSpacer();
  zeile(o, i.titel, Font.boldSystemFont(16), WEISS, 0.7); o.addSpacer(2); i.zeilen.forEach(x => zeile(o, x, Font.systemFont(12), GRAU, 0.7));
  if (hoch) { o.addSpacer(8); zeile(o, i.listentitel, Font.semiboldSystemFont(12), GOLD); i.liste.forEach(([l, r]) => { o.addSpacer(2); const q = o.addStack(); q.size = new Size(innen, 17); q.centerAlignContent(); schreib(q, l, Font.mediumSystemFont(12), WEISS); q.addSpacer(); schreib(q, r, Font.systemFont(12), GRAU, 0.7); }); }
  o.addSpacer(8); const u = o.addStack(); u.size = new Size(innen, 36); u.centerAlignContent(); u.addSpacer(); tasten(u, 36, 22); u.addSpacer();
  return w;
}

/* ---------- ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  const ort = await meinOrt(), v = new WebView(), fest = { G, STUNDE, TAGMS, MONDL, MONDB, BAHN, STERNE, BILDER, LAND, STAEDTE, Z64, PFARBE, MEERE, ARTEN, MONATE, TAGE, SCHNUPPEN, FINSTER, FILTER }, pfeile = { sg, cg, rund, halb, tageSeit, jahrh, koerper, uhr, datum, zehner };
  const helfer = "const " + Object.entries(fest).map(([n, w]) => n + "=" + JSON.stringify(w)).concat(Object.entries(pfeile).map(([n, w]) => n + "=" + String(w))).join(",") + ";\n" + [schiefe, zuHimmel, sonne, mond, bahnort, planet, praezession, hoehe, durchgaenge, tagesanfang, aufUnter, nacht, sichtbar, mondphase, phasenname, naechstePhase, mondlage, sonnenort, mische, zahl64, himmelsliste, landliste, verlauf, weltraum, schatten, mondbild, malHimmel, malMond, malPlaneten, wannText, himmelswort, hochwort, liste, aufUnterText, ereignisse, ortszeit, infos, aufnahme, sonnentexte, malSonne].map(String).join("\n");
  const st = await holeSonne(0, true), paket = { st, b: FILTER.map(x => { const q = pfadZu("sonne-" + x.k + ".jpg"); return lager.fileExists(q) ? lager.read(q).toBase64String() : ""; }) };
  await v.loadHTML(SEITE().replace("__ORT__", () => JSON.stringify(ort)).replace("__TECHNIK__", () => JSON.stringify(technik().concat(schritte))).replace("__SONNE__", () => JSON.stringify(paket)).replace("__HELFER__", () => helfer)); await v.present(true);
}

function SEITE() { return String.raw`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}body{background:#060a17;color:#fff;font:15px/1.4 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none}
#b{position:relative;height:58vh;min-height:390px;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y}
#t{position:absolute;left:20px;top:calc(14px + env(safe-area-inset-top));pointer-events:none;text-shadow:0 1px 4px #0008}#t b{display:block;font-size:26px;line-height:1.15}#t span{color:#ffd98a;font-weight:600;font-variant-numeric:tabular-nums}
button{font:600 15px/1 -apple-system,Inter,sans-serif;color:#fff;background:#ffffff1c;border:0;border-radius:22px;height:44px;min-width:44px;padding:0 14px}button[aria-pressed=true]{background:#fff;color:#0a1022}
#a{display:grid;grid-template-columns:repeat(4,auto);gap:6px;margin-bottom:12px}#a button{padding:0 6px;font-size:14px}#r{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center}input{width:100%;height:44px;accent-color:#ffd98a}
main{padding:14px 20px calc(30px + env(safe-area-inset-bottom));max-width:640px;margin:auto}h1{font-size:22px;line-height:1.25;margin:16px 0 4px}#z p{color:#ffffffc4}h2{font-size:14px;color:#ffd98a;margin:18px 0 4px}#l div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #ffffff18}#l span{color:#ffffffc4;text-align:right}
footer{font-size:12px;color:#ffffffa0;margin-top:20px}footer p{margin:8px 0}summary{padding:8px 0;min-height:36px}
#f{display:none;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px}#f button{padding:0 2px;font-size:12px}.so #f{display:grid}.so #r{grid-template-columns:1fr}.so #s,.so #j{display:none}video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:none}</style></head><body><div id="b"><canvas id="c"></canvas><video id="v" playsinline muted loop controls></video><div id="t"><b></b><span></span></div></div>
<main><div id="a"></div><div id="f"></div><div id="r"><button id="pl">Abspielen</button><input id="s" type="range" min="-1" max="1" step="0.0005" value="0" aria-label="Zeit verschieben"><button id="j">Jetzt</button></div><h1 id="h"></h1><div id="z"></div><h2 id="lt"></h2><div id="l"></div><h2>Demnächst</h2><div id="e"></div>
<footer><p id="o"></p><p>Sonnenbilder: NASA/SDO und die Teams von AIA, EVE und HMI, Ersatz SOHO (ESA/NASA). Die Farben sind künstlich, das Licht ist bis auf die Oberfläche unsichtbar. Messwerte: NOAA. Alles andere rechnet das iPhone, dein Standort bleibt dort. Wolken und Berge kennt das Widget nicht. Sterne und Sternbilder: d3-celestial (Olaf Frohn, BSD-Lizenz), Landflächen: Natural Earth.</p><details><summary>Technik</summary><div id="te"></div></details></footer></main><script>
const SONNE=__SONNE__,ORT=__ORT__,TECHNIK=__TECHNIK__,$=i=>document.getElementById(i);
__HELFER__
const WEITE={sonne:1,himmel:12*STUNDE,mond:30*TAGMS,planeten:3*365*TAGMS,erde:24*STUNDE},TEMPO={sonne:0,himmel:1.2*STUNDE,mond:.8*TAGMS,planeten:32*TAGMS,erde:2*STUNDE},HINWEIS={sonne:'',himmel:'Zur Seite ziehen, um dich umzusehen',mond:'',planeten:'',erde:'Zur Seite ziehen, um die Erde zu drehen'};
let filter=0,film=false,art='sonne',weg=0,laeuft=false,az=180,lon=ORT.lon,W=0,H=0,vor=0,zuletzt=0;const c=$('c').getContext('2d',{alpha:false}),dpr=Math.min(2,devicePixelRatio||1);
const linie=q=>{c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))},al=a=>c.globalAlpha=Math.max(0,Math.min(1,a));
const p={eck(q,f,a){al(a);c.fillStyle=f;linie(q);c.fill()},kreis(x,y,rx,ry,f,a){al(a);c.fillStyle=f;c.beginPath();c.ellipse(x,y,Math.max(0,rx),Math.max(0,ry),0,0,7);c.fill()},kasten(x,y,b,h,f,a){al(a);c.fillStyle=f;c.fillRect(x,y,b,h)},strich(q,f,a,d){al(a);c.strokeStyle=f;c.lineWidth=d;linie(q);c.stroke()},bild(x,y,b,h){const q=sb[filter];if(q.naturalWidth){al(1);c.drawImage(q,x,y,b,h)}},schrift(t,x,y,g,f,a){al(a);c.fillStyle=f;c.font='600 '+(g+1.5)+'px -apple-system,Inter,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y)}};
const SDO='https://sdo.gsfc.nasa.gov/assets/img/latest/',sb=FILTER.map((f,i)=>{const b=new Image(),n=new Image();if(SONNE.b[i])b.src='data:image/jpeg;base64,'+SONNE.b[i];n.onload=()=>{sb[i]=n;SONNE.st.bild[f.k]=SONNE.st.bild[f.k]||{von:Date.now()}};n.src=SDO+'latest_1024_'+f.k+'.jpg?'+Date.now();return b});
function zeigeFilm(an){film=an;const v=$('v');v.style.display=an?'block':'none';if(an){v.src=SDO+'mpeg/latest_512_'+FILTER[filter].k+'.mp4';v.play().catch(()=>{})}else{v.pause();v.removeAttribute('src')}knoepfe()}
function mass(){W=$('b').clientWidth;H=$('b').clientHeight;$('c').width=W*dpr;$('c').height=H*dpr;c.setTransform(dpr,0,0,dpr,0,0)}
const zeilen=(ziel,l)=>ziel.replaceChildren(...l.map(([a,b])=>{const d=document.createElement('div'),x=document.createElement('b'),y=document.createElement('span');x.textContent=a;y.textContent=b;d.append(x,y);return d}));
function text(t){const i=art==='sonne'?sonnentexte(SONNE.st,filter,Date.now()):infos(art,t,ORT);$('h').textContent=i.titel;$('z').replaceChildren(...i.zeilen.concat(HINWEIS[art]||[]).map(x=>{const e=document.createElement('p');e.textContent=x;return e}));$('lt').textContent=i.listentitel;zeilen($('l'),i.liste);zeilen($('e'),ereignisse(t).slice(0,4).map(([z,n])=>[n,datum(z)+' '+new Date(z).getFullYear()]))}
function waehle(x){art=x;weg=0;laeuft=false;$('s').value=0;zeigeFilm(false);text(Date.now());zuletzt=0}
function knoepfe(){[...$('a').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.x===art));[...$('f').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===filter));document.body.classList.toggle('so',art==='sonne');$('pl').textContent=art==='sonne'?(film?'Film schließen':'Film der letzten 2 Tage (ca. '+FILTER[filter].mb+' MB)'):laeuft?'Anhalten':'Abspielen'}
$('f').append(...FILTER.map((f,i)=>{const b=document.createElement('button');b.textContent=f.name;b.onclick=()=>{filter=i;zeigeFilm(false);zuletzt=0};return b}));
$('a').append(...Object.entries({sonne:'Sonne',planeten:'Planeten',mond:'Mond',himmel:'Himmel'}).map(([x,n])=>{const b=document.createElement('button');b.textContent=n;b.dataset.x=x;b.onclick=()=>waehle(x);return b}));
$('pl').onclick=()=>{if(art==='sonne'){zeigeFilm(!film);return}laeuft=!laeuft;knoepfe()};$('j').onclick=()=>{weg=0;laeuft=false;$('s').value=0;az=180;lon=ORT.lon;knoepfe();zuletzt=0};$('s').oninput=()=>{const v=+$('s').value;weg=Math.sign(v)*Math.abs(v)**1.5*WEITE[art];laeuft=false;knoepfe()};
let zx=null;$('c').onpointerdown=e=>{zx=e.clientX;$('c').setPointerCapture(e.pointerId)};$('c').onpointermove=e=>{if(zx==null)return;const d=e.clientX-zx;zx=e.clientX;if(art==='himmel')az=rund(az-d/W*110);if(art==='erde')lon=halb(lon-d*.4)};$('c').onpointerup=$('c').onpointercancel=()=>{zx=null};
function bild(z){const dt=Math.min(.1,(z-vor)/1000);vor=z;if(laeuft){weg+=dt*TEMPO[art];if(weg>WEITE[art]){weg=WEITE[art];laeuft=false;knoepfe()}$('s').value=Math.sign(weg)*(Math.abs(weg)/WEITE[art])**(1/1.5)}
 const t=Date.now()+weg,m=H/2+18,r=Math.min(W/2,H/2-20);
 if(art==='sonne')malSonne(p,W,H,{f:filter,da:!!sb[filter].naturalWidth,x:W/2,y:H/2+18,r:Math.min(W*.4,H/2-60),oben:80});else if(art==='himmel')malHimmel(p,W,H,{t,ort:ORT,mx:W/2,y0:H-44,r:W/2/1.6,az,grenze:4,namen:true,bildnamen:70,s:10,mond:11});else if(art==='mond')malMond(p,W,H,{t,ort:ORT,x:W/2,y:m-14,r:Math.min(W*.37,H/2-80),woche:H-50});else if(art==='planeten')malPlaneten(p,W,H,{t,x:W/2,y:m,r:r-14,namen:true,obenFrei:70,s:10});else malErde(p,W,H,{t,ort:ORT,lat:ORT.lat*.5,lon,x:W/2,y:m,r:r-34});al(1);
 if(z-zuletzt>250){zuletzt=z;const d=new Date(t);$('t').firstChild.textContent=ARTEN[art].name;$('t').lastChild.textContent=art==='sonne'?aufnahme(SONNE.st.bild[FILTER[filter].k],Date.now()):TAGE[d.getDay()]+', '+datum(t)+' '+d.getFullYear()+(art==='planeten'?'':', '+uhr(t))+(art==='himmel'?' · '+himmelswort(az):'');text(t)}requestAnimationFrame(bild)}
$('o').textContent=ORT.ersatz?'Dein Standort fehlt, gerechnet wird mit der Mitte Deutschlands. Erlauben: iPhone-Einstellungen, Apps, Scriptable, Standort.':'';TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});addEventListener('resize',mass);mass();knoepfe();requestAnimationFrame(bild);
</script></body></html>`; }

await starte(baueWidget, zeigeApp);
