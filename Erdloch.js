// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: brown; icon-glyph: globe;

// ERDLOCH: Ein Loch quer durch die Erde. Unten siehst du den Ort, der dir genau gegenüber liegt, als aktuelles Satellitenbild. Ein Tipp aufs Loch zoomt hinein.
// Für die App Scriptable (iPhone, ab Version 1.8). Wichtig beim Widget: "When Interacting" auf "Run Script".
// Einmal in Scriptable öffnen und den Standort erlauben. Ohne Standort gilt die Mitte Deutschlands.
//
// Dein Standort bleibt auf dem iPhone. Abgerufen werden nur grobe Kartenkacheln der Gegenseite, jede rund 800 km breit (NASA GIBS).
// Soll ein Widget mit einer bestimmten Ansicht anfangen: beim Widget unter "Parameter" loch, nah, glas oder kugel eintragen.

/* ---------- AB HIER NICHTS ÄNDERN ---------- */

const VERSION = "2026-12-31 00:35";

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

/* ---------- GEGENÜBER ---------- */

// Inseln und Städte, vor allem dort, wo sonst nur Wasser ist: [Name, Breite, Länge]
const ORTE = [["Antipoden-Inseln", -49.7, 178.8], ["Bounty-Inseln", -47.8, 179], ["Chatham-Inseln", -44, -176.5], ["Campbell-Insel", -52.5, 169.2], ["Auckland-Inseln", -50.7, 166.1], ["Macquarie-Insel", -54.6, 158.9], ["Stewart-Insel", -47, 167.9], ["Dunedin", -45.9, 170.5], ["Christchurch", -43.5, 172.6], ["Wellington", -41.3, 174.8], ["Kermadec-Inseln", -29.3, -177.9], ["Norfolkinsel", -29, 168], ["Tonga", -21.1, -175.2], ["Fidschi", -17.8, 178], ["Rarotonga", -21.2, -159.8], ["Tahiti", -17.7, -149.4], ["Rapa", -27.6, -144.3], ["Pitcairn", -25.1, -130.1], ["Osterinsel", -27.1, -109.4], ["Hobart", -42.9, 147.3], ["Kerguelen", -49.4, 69.5], ["Heard-Insel", -53.1, 73.5], ["Amsterdam-Insel", -37.8, 77.6], ["Crozet-Inseln", -46.4, 51.8], ["Prinz-Edward-Inseln", -46.9, 37.7], ["Bouvetinsel", -54.4, 3.4], ["Tristan da Cunha", -37.1, -12.3], ["St. Helena", -16, -5.7], ["Falklandinseln", -51.7, -57.9], ["Südgeorgien", -54.3, -36.7], ["Punta Arenas", -53.2, -70.9], ["Scott-Insel", -67.4, -179.9], ["McMurdo-Station", -77.8, 166.7], ["Mauritius", -20.2, 57.5], ["Kokosinseln", -12.2, 96.8], ["Galápagos", -0.7, -90.5], ["Midway", 28.2, -177.4], ["Guam", 13.4, 144.8], ["Azoren", 37.7, -25.7], ["Bermuda", 32.3, -64.8], ["Reykjavík", 64.1, -21.9]];
function gegenpunkt(o) { return { lat: -o.lat, lon: halb(o.lon + 180) }; }
function weg(a, b) { const d = b.lon - a.lon, c = sg(a.lat) * sg(b.lat) + cg(a.lat) * cg(b.lat) * cg(d); return { km: Math.acos(Math.max(-1, Math.min(1, c))) * 6371, az: rund(Math.atan2(sg(d) * cg(b.lat), cg(a.lat) * sg(b.lat) - sg(a.lat) * cg(b.lat) * cg(d)) / G) }; }
function anLand(g) { return landliste().some(q => { let drin = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [a, b] = q[i], [c, d] = q[j]; if ((a > g.lat) !== (c > g.lat) && g.lon < (d - b) * (g.lat - a) / (c - a) + b) drin = !drin; } return drin; }); }
function meer(g) { const { lat, lon } = g; if (lat < -60) return "Südpolarmeer"; if (lat > 66) return "Nordpolarmeer"; if (lat < 0 ? lon >= 20 && lon < 147 : lon >= 40 && lon < 100) return "Indischer Ozean"; return (lat < 0 ? "Süd" : "Nord") + ((lat < 0 ? lon >= 147 || lon < -68 : lon >= 100 || lon < -98) ? "pazifik" : "atlantik"); }
// Durchmesser der Erde an dieser Stelle in km, sie ist an den Polen etwas flacher
function dicke(lat) { const a = 6378.137, b = 6356.752, u = a * cg(lat), v = b * sg(lat); return 2 * Math.sqrt(((a * u) ** 2 + (b * v) ** 2) / (u * u + v * v)); }
const punkte = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, "."), grob = km => punkte(km < 100 ? Math.round(km / 5) * 5 : Math.round(km / 10) * 10) + " km";
function grad(x, plus, minus) { return Math.abs(x).toFixed(1).replace(".", ",") + "° " + (x < 0 ? minus : plus); }
function richtung(az) { return ["nördlich", "nordöstlich", "östlich", "südöstlich", "südlich", "südwestlich", "westlich", "nordwestlich"][Math.round(rund(az) / 45) % 8]; }
function gegeninfos(t, ort) {
  const g = gegenpunkt(ort), nah = ORTE.concat(STAEDTE).map(([n, lat, lon]) => Object.assign({ n }, weg(g, { lat, lon }))).sort((a, b) => a.km - b.km), land = anLand(g), h = hoehe(sonne(t), t, g).h;
  const stunde = new Date(t + g.lon / 15 * STUNDE), z = String(stunde.getUTCHours()) + ":" + String(Math.floor(stunde.getUTCMinutes() / 10) * 10).padStart(2, "0"), jz = (Math.floor(rund(sonne(t).l) / 90) + (g.lat < 0 ? 2 : 0)) % 4;
  return { g, titel: land ? "Land bei " + nah[0].n : (nah[0].km > 500 ? "Mitten im " : "Im ") + meer(g).replace("Indischer", "Indischen"), kurz: land ? "Bei " + nah[0].n : meer(g), uhr: "etwa " + z + " Uhr, " + (h > -0.8 ? "Tag" : h > -6 ? "Dämmerung" : "Nacht"),
    zeilen: ["Dort ist es etwa " + z + " Uhr, " + (h > -0.8 ? "die Sonne steht " + Math.round(Math.max(0, h)) + "° hoch" : h > -6 ? "es dämmert" : "es ist Nacht"), (land ? "Nächster Ort: " : "Nächstes Land: ") + nah[0].n + ", " + grob(nah[0].km) + " " + richtung(nah[0].az)], listentitel: "Genau gegenüber von dir",
    liste: [["Koordinaten", grad(g.lat, "Nord", "Süd") + ", " + grad(g.lon, "Ost", "West")], ["Weg durch die Erde", punkte(dicke(ort.lat)) + " km"], ["Sturz durch das Loch", "ca. 38 Minuten"], ["Jahreszeit dort", ["Frühling", "Sommer", "Herbst", "Winter"][jz]], ["Danach am nächsten", nah[1].n + ", " + grob(nah[1].km)]] };
}

/* ---------- SATELLITENBILD ---------- */

const KZ = 4, KR = 0.6;   // Ausschnitt: halbe Kante in Kacheln dieser Zoomstufe. Geladen wird eine Stufe feiner, das ist schärfer
function kachelort(g, z) { const n = 2 ** z, lat = Math.max(-82, Math.min(82, g.lat)); return [(g.lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * G)) / Math.PI) / 2 * n]; }
function kachelkm(g, z) { return 40075 / 2 ** z * cg(Math.max(-82, Math.min(82, g.lat))); }
// Wettersatelliten sehen nur ihre Seite der Erde. Überall sonst gilt das Tagesbild von gestern.
function satelliten(g, t) {
  const blick = lon => Math.acos(cg(g.lat) * cg(g.lon - lon)) / G, url = (ebene, zeit, stufe, art) => (z, x, y, wann) => "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/" + ebene + "/default/" + (wann || zeit) + "/GoogleMapsCompatible_Level" + stufe + "/" + z + "/" + y + "/" + ((x % 2 ** z) + 2 ** z) % 2 ** z + "." + art;
  return [[-137, "GOES-West"], [-75, "GOES-East"]].filter(s => blick(s[0]) < 68).sort((a, b) => blick(a[0]) - blick(b[0])).map(s => ({ name: s[1], url: url(s[1] + "_ABI_GeoColor", "default", 7, "png") })).concat({ name: "NOAA-20", tag: true, url: url("VIIRS_NOAA20_CorrectedReflectance_TrueColor", new Date(t - TAGMS).toISOString().slice(0, 10), 9, "jpg") });
}
function bildzeit(b, t) { return !b ? "Satellitenbild fehlt noch" : b.tag ? "Satellitenbild von " + (tagesanfang(t) - tagesanfang(b.von) < 1.5 * TAGMS ? "gestern" : datum(b.von)) : "Satellitenbild " + (tagesanfang(b.von) === tagesanfang(t) ? "" : datum(b.von) + ", ") + uhr(b.von) + " Uhr"; }

/* ---------- MALEN ---------- */

// Schichten: Tiefe von, bis (km), Name
const SCHICHTEN = [[0, 35, "Erdkruste"], [35, 2890, "Erdmantel"], [2890, 5150, "Äußerer Erdkern"], [5150, 7590, "Innerer Erdkern"], [7590, 9850, "Äußerer Erdkern"], [9850, 12705, "Erdmantel"], [12705, 12740, "Erdkruste"]];
// Gläserne Erde: Man schaut nach unten und sieht die Rückseite von innen, darum ist sie spiegelverkehrt. o: ort, x, y, r, namen, ruhig
function malGlas(p, B, H, o) {
  weltraum(p, B, H, 90, o.ruhig); const { x, y, r, ort } = o, kugel = (la, lo) => { const d = lo - ort.lon; return [cg(la) * sg(d), cg(ort.lat) * sg(la) - sg(ort.lat) * cg(la) * cg(d), sg(ort.lat) * sg(la) + cg(ort.lat) * cg(la) * cg(d)]; }, platz = v => [x + v[0] * r, y - v[1] * r, v[2]], auf = (la, lo) => platz(kugel(la, lo));
  for (let i = 6; i > 0; i--) p.kreis(x, y, r * (1 + i * 0.014), r * (1 + i * 0.014), "#7FD6FF", 0.06); p.kreis(x, y, r, r, "#0B2A45", 1); for (let i = 1; i < 8; i++) p.kreis(x, y, r * (1 - 0.11 * i), r * (1 - 0.11 * i), "#2F86B5", 0.09);
  const flaeche = (vorn, farbe, a) => { for (const l of landliste()) { const q = halbkugel(l.map(([u, v]) => kugel(u, v)), vorn ? 1 : -1); if (q.length) p.eck(q.map(platz), farbe, a); } };
  const linie = (punkte, a) => { let q = []; for (const v of punkte.concat([[0, 0, 1]])) { if (v[2] < 0) q.push(v); else { if (q.length > 1) p.strich(q, "#A9E4FF", a, 0.6); q = []; } } };
  for (let lo = 0; lo < 360; lo += 30) linie(Array.from({ length: 19 }, (_, i) => auf(-90 + i * 10, lo)), 0.22); for (let la = -60; la <= 60; la += 30) linie(Array.from({ length: 37 }, (_, i) => auf(la, i * 10)), la ? 0.22 : 0.45);
  flaeche(false, "#67C587", 0.92); flaeche(true, "#FFFFFF", 0.1);
  if (o.namen) { const felder = [[x, y]]; for (const [n, la, lo] of ORTE.filter(q => /Chatham|Osterinsel|Tahiti|Christchurch|Kerguelen|Falkland|Azoren|Reykjav|Guam/.test(q[0])).concat(STAEDTE.filter(q => /Sydney|Perth|Honolulu|Santiago|Tokio|Kapstadt|New York|Berlin|Delhi|Los Angeles|Lima|Nairobi/.test(q[0])))) { const v = auf(la, lo); if (v[2] > -0.2 || v[1] < (o.obenFrei || 0) || felder.some(f => Math.abs(f[0] - v[0]) < 64 && Math.abs(f[1] - v[1]) < 16)) continue; felder.push(v); p.kreis(v[0], v[1], 1.6, 1.6, "#FFE08A", 1); p.schrift(n, v[0], v[1] + 9, 9, "#FFFFFF", 0.95); } }
  p.kreis(x, y, 9, 9, "#FF6B5E", 0.28); p.kreis(x, y, 3.6, 3.6, "#FFFFFF", 1); p.kreis(x, y, 2.4, 2.4, "#FF5A4C", 1);
}

/* ---------- DAS LOCH ---------- */

// Farbe der Wand nach Tiefe (0 = Rand, 1 = andere Seite): Erde, Gestein, glühender Kern und wieder zurück
const WAND = [[0, "#5A3A20"], [0.05, "#7A5230"], [0.1, "#5B3C25"], [0.16, "#6B5B50"], [0.24, "#4A3A34"], [0.32, "#7A3018"], [0.42, "#D2551C"], [0.5, "#FFC04A"], [0.58, "#D2551C"], [0.68, "#7A3018"], [0.8, "#4A3A34"], [1, "#54483F"]];
function wandfarbe(t, cam) {
  let i = 1; while (i < WAND.length - 1 && t > WAND[i][0]) i++; const [a, x] = WAND[i - 1], [b, y] = WAND[i], glut = Math.exp(-(((t - 0.5) / 0.15) ** 2));
  return mische(mische(x, y, (t - a) / (b - a)), "#050303", (1 - Math.exp(-Math.max(0, t - cam) * 8)) * (1 - 0.34 * glut));
}
function ellipsenring(p, x, y, a, b, c, d, farbe, deckt) { const q = [], N = 48; for (let i = 0; i <= N; i++) q.push([x + a * cg(i * 360 / N), y + b * sg(i * 360 / N)]); for (let i = N; i >= 0; i--) q.push([x + c * cg(i * 360 / N), y + d * sg(i * 360 / N)]); p.eck(q, farbe, deckt); }
// o: fein (für die Bewegung in der App: mehr Schichten, auch die, an denen man gerade vorbeifliegt), x, y (Mitte), R (Rand), voll (halbe Kante des Bildes, wenn man ganz unten ist), cam (0 = oben, 1 = unten), da, g, km (halbe Kante des Bildes), tag und licht (0 bis 1: wie hell es hier und drüben ist), schild, namen
function malLoch(p, B, H, o) {
  const { x, y, R } = o, cam = o.cam || 0, Q = 0.4, e = Q / (1 - Q), mult = 1 + (o.voll / R - 1) * cam ** 5, rad = t => R * mult * e / Math.max(0.02, t - cam + e), vy = R * 0.13 * (1 - cam), nacht = (1 - o.tag) * 0.5, schein = o.licht * (0.25 + 0.75 * (1 - o.tag));   // schein: wie sehr das Licht der anderen Seite die Wände erhellt
  const teil = t => { const r = rad(t), k = Math.min(1, r / (R * mult)); return { r, fl: 1 - 0.17 * (1 - cam) * k, cy: y + vy * (1 - r / R) }; }, w = teil(1);
  const buckel = (a, t) => 1 + 0.085 * Math.max(0, 1 - t * 3) * (0.5 * sg(3 * a + 57 + 900 * t) + 0.34 * sg(5 * a + 131 - 1500 * t) + 0.3 * sg(11 * a + 40 + 700 * t)), rand = (a, t, k) => { const s = teil(t), r = s.r * buckel(a, t) * (k || 1); return [x + r * cg(a), s.cy + r * s.fl * sg(a)]; }, umriss = (t, k) => Array.from({ length: 60 }, (_, i) => rand(i * 6, t, k));
  let s = 23; const z = () => (s = s * 16807 % 2147483647) / 2147483647, dunkel = f => mische(f, "#0C1A33", nacht), oben = cam < e * 0.8, gr = rad(0) / R;
  const halm = (X, Y, l, f, d) => p.strich([[X, Y], [X + (z() - 0.5) * l * 0.9, Y - l * (0.7 + z() * 0.5)]], dunkel(f), 0.95, d);
  if (cam >= 0.999) p.kasten(0, 0, B, H, "#17506F", 1);
  else if (oben) {   // Wiese
    p.kasten(0, 0, B, H, dunkel("#5C8A36"), 1); const GRAS = ["#6FA040", "#4B7A2C", "#83B24C", "#3F6B27", "#97BF58"];
    for (let i = 0; i < 26; i++) { const X = x + (z() - 0.5) * 5 * R * gr, Y = y + (z() - 0.5) * 5 * R * gr, r = (8 + z() * 26) * gr; p.kreis(X, Y, r * 1.6, r, dunkel(GRAS[i % 5]), 0.16); }
    for (let i = 0; i < 230; i++) { const X = x + (z() - 0.5) * 4.6 * R * gr, Y = y + (z() - 0.5) * 5 * R * gr, l = (4 + z() * 5) * gr; if (X < -9 || X > B + 9 || Y < -9 || Y > H + 12) { z(); z(); continue; } halm(X, Y, l, GRAS[Math.floor(z() * 5)], 0.9 * gr); }
    for (let i = 0; i < 14; i++) { const X = x + (z() - 0.5) * 4 * R * gr, Y = y + (z() - 0.5) * 4 * R * gr; p.kreis(X, Y, 1.7 * gr, 1.5 * gr, dunkel(i % 3 ? "#FFFFFF" : "#FFD84A"), 0.95); }
    p.eck(umriss(0, 1.13), dunkel("#3E5A25"), 0.55); p.eck(umriss(0, 1.085), dunkel("#6E4A2A"), 1); p.eck(umriss(0, 1.04), dunkel("#8A6038"), 1);
    for (let i = 0; i < 22; i++) { const [X, Y] = rand(z() * 360, 0, 1.03 + z() * 0.12), r = (1.2 + z() * 2.6) * gr; p.kreis(X, Y + r * 0.4, r * 1.2, r * 0.8, "#1A120C", 0.45); p.kreis(X, Y, r * 1.15, r * 0.8, dunkel(["#9C8C7C", "#7E6A58", "#B4A696"][i % 3]), 1); }
  } else p.kasten(0, 0, B, H, wandfarbe(Math.max(0, cam - e * 0.7), cam), 1);
  if (cam < 0.999) {   // Wände von außen nach innen, links oben im Schatten
    const stufen = o.fein ? Array.from({ length: 50 }, (_, i) => i / 50) : [0, 0.012, 0.03, 0.055, 0.085, 0.12, 0.16, 0.21, 0.27, 0.34, 0.42, 0.5, 0.58, 0.66, 0.76, 0.88], d1 = o.fein ? 0.5 : 1, hell = (f, t) => mische(f, "#0C1A33", nacht * 0.6 * Math.max(0, 1 - t * 4)), lit = (f, u) => mische(f, "#BFE0FF", schein * 0.34 * u * u);
    for (const t of stufen) { if (t < cam - e * 0.7) continue; const u = Math.max(0, (t - cam) / (1 - cam)), f = lit(hell(wandfarbe(t, cam), t), u), q = umriss(t), v = rad(t) * 0.028 * d1, k = 1 - 0.015 * d1; p.eck(q, mische(f, "#050303", 0.5 * (0.5 + d1 / 2)), 1); p.eck(q.map(([X, Y]) => [x + (X - x) * k + v, teil(t).cy + (Y - teil(t).cy) * k + v * 0.8]), f, 1); }
    for (let i = 0; i < (o.fein ? 210 : 70); i++) {   // Schichten, Steine und Wurzeln, fest in der Wand, damit man die Bewegung sieht
      const a = z() * 360, t = i < 34 ? z() * 0.17 : z() * 0.95, lang = 8 + z() * 26, art = z(), d = 0.6 + z(); if (t < cam - e * 0.7 || t < 0.004) continue; const nah = Math.min(3, rad(t) / R), f = wandfarbe(t, cam), n = 6;
      if (art < 0.55) p.strich(Array.from({ length: n }, (_, j) => rand(a + lang * j / (n - 1), t)), mische(f, i % 2 ? "#000000" : "#FFE6C4", 0.3), 0.7, d * nah); else if (art < 0.8) { const [X, Y] = rand(a, t); p.kreis(X, Y, (1.4 + d) * nah, (1 + d * 0.7) * nah, mische(f, "#E8D8C4", 0.3), 0.9); } else if (t < 0.2) p.strich([rand(a, t), rand(a + 3, t + 0.02), rand(a - 2, t + 0.05)], mische(f, "#C9A878", 0.35), 0.8, d * nah * 0.8); else p.strich([rand(a, t), rand(a, t + 0.06)], mische(f, "#000000", 0.4), 0.5, d * nah);
    }
  }
  if (cam >= 0.999) { if (o.da) p.bild(x - w.r, y - w.r, 2 * w.r, 2 * w.r); }
  else {
    if (o.da) p.bild(x - w.r, w.cy - w.r, 2 * w.r, 2 * w.r); else p.kasten(x - w.r, w.cy - w.r, 2 * w.r, 2 * w.r, "#17506F", 1);
    const tBei = r => cam + e * (R * mult / r - 1); for (let j = 0; j < 8; j++) { const a = w.r * (1.5 - j / 16), b = w.r * (1.5 - (j + 1) / 16) - (j < 7 ? 0.6 : 0); ellipsenring(p, x, w.cy, a, a * w.fl, b, b * w.fl, wandfarbe(Math.max(cam, tBei((a + b) / 2)), cam), 1); }
    for (let j = 0; j < 7; j++) { const a = w.r * (1.04 + j * 0.07); ellipsenring(p, x, w.cy, a, a * w.fl, w.r, w.r * w.fl, "#CFE9FF", (0.03 + 0.055 * o.licht) * (1 - cam * 0.5)); }   // Licht von der anderen Seite
    ellipsenring(p, x, w.cy, w.r * 1.02, w.r * 1.02 * w.fl, w.r, w.r * w.fl, "#F2FAFF", 0.35 + 0.5 * o.licht);
  }
  if (oben) for (let i = 0; i < 74; i++) { const a = i * 360 / 74 + z() * 4, [X, Y] = rand(a, 0, 1.02 + z() * 0.05); halm(X, Y, (5 + z() * 7) * gr, ["#6FA040", "#4B7A2C", "#83B24C", "#3F6B27"][i % 4], 1.2 * gr); }
  if (oben && o.schild) { const X = x + R * 1.17 * gr, Y = y - R * 0.5 * gr, g = gr; p.kreis(X, Y + 30 * g, 9 * g, 2.6 * g, "#0A0F08", 0.35); p.kasten(X - 1.8 * g, Y, 3.6 * g, 30 * g, dunkel("#7A5230"), 1); p.eck([[X - 29 * g, Y - 9 * g], [X + 25 * g, Y - 10 * g], [X + 31 * g, Y - 1 * g], [X + 25 * g, Y + 8 * g], [X - 28 * g, Y + 8 * g]], dunkel("#B98A54"), 1); p.strich([[X - 27 * g, Y + 3 * g], [X + 24 * g, Y + 2 * g]], "#6E4A2A", 0.35, 0.7 * g); p.schrift(o.schild, X - 1 * g, Y - 0.8 * g, 9 * g, dunkel("#2A1808"), 1); }
  if (o.g && (o.namen || cam >= 0.999)) malOrte(p, B, H, x, cam >= 0.999 ? y : w.cy, w.r, o);
  malSchleier(p, B, H, o);
}
// Dunkle Verläufe hinter den Texten, immer auf ganzen Punkten und ohne Überlappung, sonst entstehen feine Streifen
function malSchleier(p, B, H, o) {
  if (o.unten) { const n = 18, h = o.hoehe || 48; const y0 = i => Math.round(o.unten - h * 0.8 + i * h / n); for (let i = 0; i < n; i++) p.kasten(0, y0(i), B, y0(i + 1) - y0(i), "#0B110C", (o.deckt || 1) * (i + 1) / n); p.kasten(0, y0(n), B, H, "#0B110C", o.deckt || 1); }
  if (o.rechts) { const x0 = Math.round(o.rechts) - 40; for (let i = 0; i < 18; i++) p.kasten(x0 + i * 3, 0, 3, H, "#0B110C", (i + 1) / 18); p.kasten(x0 + 54, 0, B, H, "#0B110C", 1); }
  if (o.oben) { const y0 = i => Math.round(i * o.oben / 14); for (let i = 0; i < 14; i++) p.kasten(0, y0(i), B, y0(i + 1) - y0(i), "#0B110C", 0.78 * (1 - i / 14)); }
}
// Ortsnamen und Fadenkreuz im Satellitenbild. r = halbe Kante des Bildes in Punkten
function malOrte(p, B, H, x, y, r, o) {
  const [gx, gy] = kachelort(o.g, 0), m = r / (o.km / kachelkm(o.g, 0)), felder = [[x, y]], ganz = (o.cam || 0) >= 0.999, s = ganz ? 10.5 : 9;
  if (o.namen) for (const [n, lat, lon] of ORTE.concat(STAEDTE)) { const [a, b] = kachelort({ lat, lon }, 0), X = x + (a - gx - Math.round(a - gx)) * m, Y = y + (b - gy) * m, br = n.length * s * 0.3; if (ganz ? X < br + 4 || X > B - br - 4 || Y < (o.oben || 0) || Y > (o.unten || H) - 16 : Math.hypot(Math.abs(X - x) + br * 0.7, Y - y) > r * 0.9) continue; if (felder.some(q => Math.abs(q[0] - X) < 74 && Math.abs(q[1] - Y) < 17)) continue; felder.push([X, Y]); p.kreis(X, Y, 2.8, 2.8, "#0A1520", 0.7); p.kreis(X, Y, 1.7, 1.7, "#FFE08A", 1); for (const [u, v] of [[0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) p.schrift(n, X + u, Y + s + v, s, "#0A1520", 0.55); p.schrift(n, X, Y + s, s, "#FFFFFF", 1); }
  const k = ganz ? 1.5 : 0.8; ellipsenring(p, x, y, 8.2 * k, 8.2 * k, 5.4 * k, 5.4 * k, "#0A1520", 0.4); ellipsenring(p, x, y, 7.6 * k, 7.6 * k, 6 * k, 6 * k, "#FF6B5E", 1); p.kreis(x, y, 1.6 * k, 1.6 * k, "#FF6B5E", 1);
}
function tageslicht(t, ort) { return Math.max(0, Math.min(1, (hoehe(sonne(t), t, ort).h + 7) / 13)); }

/* ---------- WIDGET ---------- */

const WEISS = new Color("#FFFFFF"), GRAU = new Color("#FFFFFF", 0.8), GOLD = new Color("#FFD98A");
const REIHE = ["live", "glas", "kugel"], NAME = { live: "Erdloch", nah: "Andere Seite", glas: "Gläserne Erde", kugel: "Tag und Nacht" }, SYMBOL = { live: "circle.inset.filled", glas: "globe.asia.australia.fill", kugel: "sun.horizon.fill" };

// Holt den Ausschnitt um den Gegenpunkt, höchstens alle zwei Stunden (rund 1,5 MB). Antippen nimmt den Speicher.
async function holeBlick(ort) {
  const g = gegenpunkt(ort), st = lies("erdloch-blick"), passt = st && weg(st.g, g).km < 60, datei = pfadZu("erdloch-blick.jpg"), da = passt && lager.fileExists(datei);
  if (da && (aktion() || jetzt - st.geholt < 115 * MIN)) return st;
  const Z = KZ + 1, K2 = 2 * KR, [fx, fy] = kachelort(g, Z), liste = []; for (let y = Math.floor(fy - K2); y <= Math.floor(fy + K2); y++) for (let x = Math.floor(fx - K2); x <= Math.floor(fx + K2); x++) if (y >= 0 && y < 2 ** Z) liste.push([x, y]);
  for (const s of satelliten(g, jetzt)) {
    if (s.tag && da && !st.tag && jetzt - st.von < 12 * STD) break;   // ein wenige Stunden altes Bild ist besser als das von gestern
    try {
      const hol = async ([x, y], wann) => { const { a, kopf } = await lade(s.url(Z, x, y, wann), "bild"), b = Image.fromData(a); if (!b) throw new Error("Kachel unlesbar"); return { b, wann: kopf["layer-time-actual"] }; };
      const erste = await hol(liste[0]), wann = s.tag ? undefined : erste.wann, bilder = [erste].concat(await Promise.all(liste.slice(1).map(q => hol(q, wann))));
      const c = new DrawContext(), k = 256, seite = 2 * K2 * k; c.size = new Size(Math.round(seite), Math.round(seite)); c.opaque = true; c.respectScreenScale = false;
      for (const u of [2, 0]) liste.forEach(([x, y], i) => c.drawImageInRect(bilder[i].b, new Rect(Math.round((x - fx + K2) * k) - u, Math.round((y - fy + K2) * k) - u, k + 1 + 2 * u, k + 1 + 2 * u))); /* erst etwas größer, damit keine Nähte bleiben */ lager.write(datei, Data.fromJPEG(c.getImage()));
      const neu = { g, geholt: jetzt, von: s.tag ? jetzt - TAG : Date.parse(wann) || jetzt - STD, tag: !!s.tag, name: s.name }; merke("erdloch-blick", neu); return neu;
    } catch (e) { schritte.push(s.name + ": " + e.message); }
  }
  return da ? st : null;
}
const TEIL = 0.93;   // so viel vom Satellitenbild zeigt "Andere Seite" in der langen Richtung. Mit 1 stünde das Bild unten im Loch über den Rand
// Wo das Loch sitzt. cx/cy = Mitte des Satellitenbilds am Grund (siehe teil(1) in malLoch), b/h = Ausschnitt daraus in der Form des Widgets
function lochlage(f, B, H, frei) {
  const x = f === "small" ? B / 2 : f === "medium" ? H / 2 + 2 : f === "hoch" ? B / 2 - 10 : B / 2 - 14, y = f === "small" ? frei / 2 + 2 : f === "medium" ? H / 2 + 2 : frei / 2 + (f === "hoch" ? 24 : 20), R = f === "small" ? 56 : f === "medium" ? H / 2 - 18 : f === "hoch" ? Math.min(134, B * 0.368) : frei / 2 - 26;
  const s = 0.8 * R * TEIL / Math.max(B, H); return { x, y, R, cx: x, cy: y + 0.078 * R, b: B * s, h: H * s };
}
// Nur das Satellitenbild, ohne Schrift und Verlauf. Genau dieses Bild liegt unten im Loch und füllt nach dem Tipp das Widget
function maleFoto(B, H, foto) {
  const c = new DrawContext(), m = Math.min(2, Math.sqrt(470000 / (B * H))), p = stift(c, m, foto), v = Math.max(B, H) / 2 / TEIL; c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  if (foto) p.bild(B / 2 - v, H / 2 - v, 2 * v, 2 * v); else p.kasten(0, 0, B, H, "#17506F", 1); return c.getImage();
}
// Durchsichtig darüber: Fadenkreuz, Ortsnamen und die dunklen Verläufe hinter den Texten
function maleBeschriftung(f, B, H, ort) {
  const c = new DrawContext(), m = Math.min(2, Math.sqrt(470000 / (B * H))), p = stift(c, m, null), g = gegenpunkt(ort), klein = f === "small", mittel = f === "medium"; c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = false; c.respectScreenScale = false;
  const o = { g, km: KR * kachelkm(g, KZ), cam: 1, namen: !klein, unten: klein ? H - 40 : mittel ? H - 44 : H - 96, hoehe: 40, deckt: 0.72, oben: klein || mittel ? 0 : 58 };
  malOrte(p, B, H, B / 2, H / 2, Math.max(B, H) / 2 / TEIL, o); malSchleier(p, B, H, o); return c.getImage();
}
// Liegt hinter dem großen Satellitenbild: der glühende Erdkern. Zu sehen ist er nur kurz, während das Bild wächst
function maleFlug(B, H, t, ort) {
  const c = new DrawContext(), p = stift(c, 1, null), g = gegenpunkt(ort); c.size = new Size(B, H); c.opaque = true; c.respectScreenScale = false;
  malLoch(p, B, H, { da: false, g, km: KR * kachelkm(g, KZ), tag: 1, licht: tageslicht(t, g), voll: Math.max(B, H) / 2, x: B / 2, y: H / 2, R: Math.min(B, H) * 0.36, cam: 0.56, schild: "" });
  for (const [x, y, b, h] of [[0, 0, B, 5], [0, H - 5, B, 5], [0, 0, 5, H], [B - 5, 0, 5, H]]) p.kasten(x, y, b, h, "#0B110C", 1); return c.getImage();
}
function maleAnsicht(art, f, B, H, unten, t, ort, foto) {
  const m = Math.min(2, Math.sqrt(470000 / (B * H))), c = new DrawContext(); c.size = new Size(Math.round(B * m), Math.round(H * m)); c.opaque = true; c.respectScreenScale = false;
  const p = stift(c, m, foto), klein = f === "small", mittel = f === "medium", hoch = f === "hoch", frei = H - unten, g = gegenpunkt(ort), x = mittel ? H / 2 + 4 : B / 2, ruhig = mittel ? [H, H] : [B, frei];
  const loch = { da: !!foto, g, km: KR * kachelkm(g, KZ), tag: tageslicht(t, ort), licht: tageslicht(t, g), voll: Math.max(B, H) / 2 };
  if (art === "live") malLoch(p, B, H, Object.assign(loch, lochlage(f, B, H, frei), { schild: klein || mittel ? "" : punkte(dicke(ort.lat)) + " km", unten: mittel ? 0 : frei + (klein ? 12 : 8), rechts: mittel ? H + 22 : 0, oben: klein || mittel ? 0 : 58 }));
  else { const y = klein ? frei / 2 + 4 : mittel ? H / 2 : hoch ? frei / 2 + 24 : frei / 2 + 12, r = klein ? frei / 2 - 7 : mittel ? H / 2 - 16 : hoch ? Math.min(B / 2 - 30, frei / 2 - 36) : frei / 2 - 24; if (art === "glas") malGlas(p, B, H, { obenFrei: 58, ort, x, y, r, ruhig, namen: !klein && !mittel }); else malErde(p, B, H, { t, ort: g, lat: g.lat * 0.7, lon: g.lon, x, y, r, ruhig }); }
  return c.getImage();
}
function textfuer(art, t, ort, blick) {
  const i = gegeninfos(t, ort); if (art === "live") return Object.assign(i, { bild: bildzeit(blick, t) }); if (art === "nah") return Object.assign(i, { bild: bildzeit(blick, t), titel: i.kurz + ", " + i.liste[0][1], zeilen: [i.zeilen[0], i.zeilen[1]] });
  if (art === "glas") return Object.assign(i, { titel: "Unter dir: " + i.kurz, zeilen: ["So liegen die Länder, wenn du nach unten schaust", "Spiegelverkehrt, weil du sie von innen siehst"] });
  const e = infos("erde", t, ort), drueben = i.uhr.split(", ")[1]; return Object.assign(i, { titel: "Drüben ist " + drueben + ", " + e.titel.split(",")[0].replace("Bei dir ist", "bei dir"), zeilen: [e.zeilen[0], e.zeilen[1]], listentitel: e.listentitel, liste: e.liste });
}

async function baueWidget(f) {
  const ort = await meinOrt(), wunsch = (/nah|glas|kugel/.exec(String(args.widgetParameter || "").toLowerCase()) || ["live"])[0], a = aktion() || "", z = zustand({ art: wunsch, seit: 0 }, 1e7), t = jetzt, w = new ListWidget(); w.refreshAfterDate = new Date(jetzt + 20 * MIN);
  if (a.startsWith("ansicht-") && NAME[a.slice(8)]) { z.wert.art = a.slice(8); z.wert.seit = jetzt; } if (z.wert.art === "nah" && wunsch !== "nah" && jetzt - z.wert.seit > 30 * MIN) z.wert.art = "live";   // nach einer halben Stunde ist wieder das Loch zu sehen
  if (!NAME[z.wert.art]) z.wert.art = wunsch; z.sichern(); const art = z.wert.art;
  if (f.startsWith("accessory")) {
    const i = gegeninfos(t, ort); if (f === "accessoryInline") { w.addText("Gegenüber: " + i.uhr); return w; }
    const teile = f === "accessoryCircular" ? [["drüben", Font.systemFont(9)], [i.uhr.split(" ")[1], Font.boldSystemFont(15)]] : [["Gegenüber: " + i.kurz, Font.boldSystemFont(14)], [i.uhr, Font.systemFont(12)], [i.zeilen[1].split(": ")[1], Font.systemFont(12)]];
    if (f === "accessoryCircular") w.addAccessoryWidgetBackground = true; teile.forEach(([x, s]) => { const q = w.addText(x); q.font = s; q.lineLimit = 1; q.minimumScaleFactor = 0.6; if (f === "accessoryCircular") q.centerAlignText(); }); return w;
  }
  const blick = await holeBlick(ort), foto = blick && (art === "live" || art === "nah") ? lager.readImage(pfadZu("erdloch-blick.jpg")) : null, i = textfuer(art, t, ort, blick);
  const [B, H] = masse(f), rand = 14, innen = B - 2 * rand, klein = f === "small", mittel = f === "medium", hoch = f === "hoch", nah = art === "nah", unten = klein ? 48 : mittel ? 0 : hoch && !nah ? 144 + i.liste.length * 19 : 122, gegen = { live: "nah", nah: "live", glas: "kugel", kugel: "glas" }[art], tipptext = { nah: "Ins Loch hineinzoomen", live: "Zurück zum Loch", glas: NAME.glas, kugel: NAME.kugel }[gegen];
  const loch = art === "live" || nah; w.backgroundImage = nah ? maleFlug(B, H, t, ort) : maleAnsicht(art, f, B, H, unten, t, ort, foto); if (loch) w.setPadding(0, 0, 0, 0); else w.setPadding(klein ? 10 : mittel ? 8 : rand, rand, klein ? 10 : mittel ? 8 : rand, rand);
  const zeile = (ziel, x, s, farbe, k) => { const q = ziel.addStack(); q.centerAlignContent(); schreib(q, x, s, farbe, k || 0.7); q.addSpacer(); };
  const tasten = (ziel, K, luecke) => REIHE.forEach((x, j) => { if (j) ziel.addSpacer(luecke); knopf(ziel, SYMBOL[x], NAME[x], "ansicht-" + x, K, false, x === (nah ? "live" : art) ? new Color("#FFFFFF", 0.36) : new Color("#000000", 0.4)); if (j === REIHE.length - 1 && loch) { // öffnet Scriptable, dort läuft der ganze Flug
    ziel.addSpacer(luecke); const s = ziel.addStack(), u = String(URLScheme.forRunningScript()); s.size = new Size(K, K); s.cornerRadius = K / 2; s.centerAlignContent(); s.backgroundColor = new Color("#C2571B", 0.9); s.url = u + (u.includes("?") ? "&" : "?") + "flug=1"; const b = s.addImage(SFSymbol.named("play.fill").image); b.imageSize = new Size(K * 0.4, K * 0.4); b.tintColor = WEISS; } });
  /* Das Satellitenbild ist in beiden Ansichten derselbe Stapel an derselben Stelle im Aufbau, mit demselben Bild und derselben Form. Nur die Größe ändert sich,
     darum lässt iOS es nach dem Tipp wachsen. Unten im Loch deckt es sich mit dem gemalten Bild darunter, man sieht keine Kante.
     Deshalb: Aufbau in beiden Fällen gleich halten, Tippflächen nur ganz innen, Schrift und Verläufe nie in dieses Bild malen. */
  const buehne = (b, h, kopf, fuss) => {
    const L = nah ? { cx: b / 2, cy: h / 2 } : lochlage(f, B, H, H - unten), fb = nah ? b - 0.2 : L.b, fh = nah ? h - 0.2 : L.h, q = w.addStack(); q.size = new Size(mittel ? B : b, h);
    const a = q.addStack(), feld = (ziel, u, v, inhalt) => { const s = ziel.addStack(); s.layoutVertically(); s.size = new Size(u, v); if (!nah) tippbar(s, tipptext, "ansicht-" + gegen); if (inhalt) inhalt(s); else s.addSpacer(); };
    a.layoutVertically(); a.size = new Size(b, h); const o = L.cy - fh / 2, l = L.cx - fb / 2; feld(a, b, o, kopf); const mitte = a.addStack(); mitte.size = new Size(b, fh); feld(mitte, l, fh);
    const fenster = mitte.addStack(); fenster.layoutVertically(); fenster.size = new Size(fb, fh); fenster.cornerRadius = nah ? 0 : Math.min(fb, fh) / 2; fenster.backgroundImage = maleFoto(B, H, foto); let innen = null; if (nah) { innen = fenster.addStack(); innen.layoutVertically(); innen.size = new Size(fb, fh); innen.backgroundImage = maleBeschriftung(f, B, H, ort); } else feld(fenster, fb, fh);
    feld(mitte, b - l - fb, fh); feld(a, b, h - o - fh, fuss); return { fenster: innen, q };
  };

  if (klein) { // ein Tipp zoomt hinein und wieder heraus
    const worte = o => { zeile(o, i.kurz, Font.boldSystemFont(13), WEISS, 0.6); zeile(o, i.uhr, Font.systemFont(11), GRAU, 0.7); };
    if (art === "live") { buehne(B, H, null, o => { o.setPadding(0, rand, 10, rand); o.addSpacer(); worte(o); }); return w; }
    if (nah) { const { fenster } = buehne(B, H), o = fenster.addStack(); o.layoutVertically(); o.size = new Size(B - 0.2, H - 0.2); o.setPadding(10, rand, 10, rand); tippbar(o, tipptext, "ansicht-" + gegen); o.addSpacer(); worte(o); return w; }
    const o = w.addStack(); o.layoutVertically(); o.size = new Size(innen, H - 20); tippbar(o, tipptext, "ansicht-" + gegen); o.addSpacer();
    zeile(o, art === "kugel" ? "Tag und Nacht" : i.kurz, Font.boldSystemFont(13), WEISS, 0.6); zeile(o, art === "glas" ? "genau unter dir" : i.uhr, Font.systemFont(11), GRAU, 0.7); return w;
  }
  const flaeche = (ziel, b, h) => { const g = ziel.addStack(); g.size = new Size(b, h); if (art === "live" || nah) tippbar(g, tipptext, "ansicht-" + gegen); g.addSpacer(); };
  if (mittel && nah) {
    const { fenster: g } = buehne(B, H); g.setPadding(8, rand, 8, rand); flaeche(g, innen - 1, H - 16 - 37); g.addSpacer(4); const o = g.addStack(); o.size = new Size(innen - 1, 32); o.centerAlignContent(); const l = o.addStack(); l.layoutVertically(); l.size = new Size(innen - 1 - 4 * 32 - 3 * 8 - 8, 32);
    zeile(l, i.titel, Font.semiboldSystemFont(12), WEISS, 0.6); zeile(l, i.bild, Font.systemFont(10), GRAU, 0.7); o.addSpacer(); tasten(o, 32, 8); return w;
  }
  if (mittel) {
    const b = B - H - 2 - rand; let o; if (loch) { const { q } = buehne(H + 2, H); o = q.addStack(); o.layoutVertically(); o.size = new Size(b, H); o.setPadding(8, 0, 8, 0); q.addSpacer(); } else { const q0 = w.addStack(); flaeche(q0, H - rand + 2, H - 16); o = q0.addStack(); o.layoutVertically(); o.size = new Size(b, H - 16); } o.addSpacer(4);
    zeile(o, NAME[art], Font.mediumSystemFont(11), GOLD); schreib(o, i.titel, Font.boldSystemFont(15), WEISS, 0.7, 2); o.addSpacer(3);
    (art === "live" ? ["Dort ist es " + i.uhr, i.zeilen[1].split(": ")[1], i.bild] : art === "glas" ? [i.liste[0][1], punkte(dicke(ort.lat)) + " km durch die Erde"] : i.zeilen[0].split(/, (?=Mitternacht)/)).forEach(x => zeile(o, x, Font.systemFont(11), GRAU, 0.65));
    o.addSpacer(); const k = o.addStack(); k.size = new Size(b, 32); k.centerAlignContent(); tasten(k, 32, 8); k.addSpacer(); return w;
  }
  const kopf = ziel => { const k = ziel.addStack(); k.size = new Size(innen - 1, 38); const kl = k.addStack(); kl.layoutVertically(); schreib(kl, NAME[art], Font.boldSystemFont(hoch ? 20 : 18), WEISS); schreib(kl, art === "live" || nah ? i.bild + (nah ? ", " + punkte(2 * KR * kachelkm(i.g, KZ) * TEIL * B / Math.max(B, H) / 10) + "0 km breit" : "") : TAGE[new Date(t).getDay()] + ", " + datum(t) + ", " + uhr(t) + " Uhr", Font.mediumSystemFont(12), GRAU, 0.7); k.addSpacer(); }, mitteH = H - 2 * rand - 38 - (unten - rand - 14); let ziel = w;
  if (art === "live") { buehne(B, H - unten + 14, s => { s.setPadding(rand, rand, 0, rand); kopf(s); s.addSpacer(); }); ziel = w.addStack(); ziel.layoutVertically(); ziel.size = new Size(B, unten - 14); ziel.setPadding(0, rand, rand, rand); }
  else { if (nah) { ziel = buehne(B, H).fenster; ziel.setPadding(rand, rand, rand, rand); } kopf(ziel); flaeche(ziel, innen - 1, mitteH - 1); }
  const o = ziel.addStack(); o.layoutVertically(); o.size = new Size(innen - 1, unten - rand - 14); o.addSpacer();
  zeile(o, i.titel, Font.boldSystemFont(16), WEISS, 0.7); o.addSpacer(2); i.zeilen.forEach(x => zeile(o, x, Font.systemFont(12), GRAU, 0.7));
  if (hoch && !nah) { o.addSpacer(8); zeile(o, i.listentitel, Font.semiboldSystemFont(12), GOLD); i.liste.forEach(([l, r]) => { o.addSpacer(2); const q = o.addStack(); q.size = new Size(innen, 17); q.centerAlignContent(); schreib(q, l, Font.mediumSystemFont(12), WEISS); q.addSpacer(); schreib(q, r, Font.systemFont(12), GRAU, 0.7); }); }
  o.addSpacer(8); const u = o.addStack(); u.size = new Size(innen - 1, 36); u.centerAlignContent(); u.addSpacer(); tasten(u, 36, loch ? 20 : 26); u.addSpacer();
  return w;
}

/* ---------- ANSICHT IN DER APP ---------- */

async function zeigeApp() {
  const flug = String((args.queryParameters || {}).flug || "") === "1", ort = await meinOrt(), blick = await holeBlick(ort), v = new WebView(), fest = { G, STUNDE, TAGMS, MONDL, MONDB, BAHN, LAND, STAEDTE, Z64, ARTEN, MONATE, TAGE, ORTE, SCHICHTEN, WAND, KZ, KR, NAME }, pfeile = { sg, cg, rund, halb, tageSeit, jahrh, koerper, uhr, datum, zehner, punkte, grob };
  const helfer = "const " + Object.entries(fest).map(([n, w]) => n + "=" + JSON.stringify(w)).concat(Object.entries(pfeile).map(([n, w]) => n + "=" + String(w))).join(",") + ";\n" + [schiefe, zuHimmel, sonne, mond, bahnort, planet, praezession, hoehe, durchgaenge, tagesanfang, sonnenort, mische, zahl64, landliste, weltraum, schatten, halbkugel, malErde, ortszeit, infos, gegenpunkt, weg, anLand, meer, dicke, grad, richtung, gegeninfos, kachelort, kachelkm, satelliten, bildzeit, wandfarbe, ellipsenring, malLoch, malOrte, malSchleier, tageslicht, malGlas, textfuer].map(String).join("\n");
  await v.loadHTML(SEITE().replace("__FLUG__", String(flug)).replace("__ORT__", () => JSON.stringify(ort)).replace("__BLICK__", () => JSON.stringify(blick)).replace("__BILD__", () => JSON.stringify(blick ? lager.read(pfadZu("erdloch-blick.jpg")).toBase64String() : "")).replace("__TECHNIK__", () => JSON.stringify(technik().concat(schritte))).replace("__HELFER__", () => helfer)); await v.present(true);
}

function SEITE() { return String.raw`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}body{background:#0b110c;color:#fff;font:15px/1.4 -apple-system,Inter,sans-serif;-webkit-user-select:none;user-select:none}
#b{position:relative;height:60vh;min-height:400px;overflow:hidden;transition:height .45s}.nah #b{height:82vh}canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#t{position:absolute;left:20px;right:20px;top:calc(14px + env(safe-area-inset-top));pointer-events:none;text-shadow:0 1px 5px #000c}#t b{display:block;font-size:26px;line-height:1.15}#t span{color:#ffd98a;font-weight:600;font-variant-numeric:tabular-nums}
button{font:600 15px/1 -apple-system,Inter,sans-serif;color:#fff;background:#ffffff1c;border:0;border-radius:22px;height:44px;min-width:44px;padding:0 14px}button[aria-pressed=true]{background:#fff;color:#1a100a}button:disabled{opacity:.35}
#a,#r{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}#a button{padding:0 4px;font-size:14px}#r{grid-template-columns:1fr auto auto auto}
main{padding:14px 20px calc(30px + env(safe-area-inset-bottom));max-width:640px;margin:auto}h1{font-size:22px;line-height:1.25;margin:16px 0 4px}#z p{color:#ffffffc4}h2{font-size:14px;color:#ffd98a;margin:18px 0 4px}#l div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #ffffff18}#l span{color:#ffffffc4;text-align:right}
footer{font-size:12px;color:#ffffffa0;margin-top:20px}footer p{margin:8px 0}summary{padding:8px 0;min-height:36px}
</style></head><body><div id="b"><canvas id="c"></canvas><div id="t"><b></b><span></span></div></div>
<main><div id="a"></div><div id="r"><button id="pl">Hineinzoomen</button><button id="mi" aria-label="Weiter weg">−</button><button id="pu" aria-label="Näher ran">+</button><button id="j">Zu mir</button></div><h1 id="h"></h1><div id="z"></div><h2 id="lt"></h2><div id="l"></div>
<footer><p id="o"></p><p>Satellitenbilder: NASA GIBS (GOES von NOAA, sonst NOAA-20 vom Vortag). Dein Standort bleibt auf dem iPhone, abgerufen werden nur grobe Kacheln der Gegenseite. Landflächen: Natural Earth. Temperaturen im Erdinneren sind Schätzungen.</p><details><summary>Technik</summary><div id="te"></div></details></footer></main><script>
const FLUG=__FLUG__,ORT=__ORT__,BLICK=__BLICK__,BILD=__BILD__,TECHNIK=__TECHNIK__,$=i=>document.getElementById(i);
__HELFER__
const D=12740,HITZE=[[0,10],[35,500],[660,1600],[2890,3700],[5150,5200],[6370,5500]];
let art='live',ort={...ORT},zoom=KZ,cam=0,ziel=0,W=0,H=0,vor=0,zuletzt=0,sat=0,frisch=0,alter=0;const c=$('c').getContext('2d',{alpha:false}),dpr=Math.min(2,devicePixelRatio||1),alt=new Image();if(BILD)alt.src='data:image/jpeg;base64,'+BILD;
const linie=q=>{c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))},al=a=>c.globalAlpha=Math.max(0,Math.min(1,a)),kacheln=new Map();
function kachel(s,z,x,y){const u=s.url(z,x,y);let k=kacheln.get(u);if(!k){if(kacheln.size>220)kacheln.clear();k=new Image();k.onerror=()=>{k.weg=1};k.src=u;kacheln.set(u,k)}return k}
const amOrt=()=>Math.abs(ort.lat-ORT.lat)+Math.abs(ort.lon-ORT.lon)<.01,sanft=x=>x*x*(3-2*x);
// Erst das gespeicherte Bild, darüber die frischen Kacheln, ganz unten im Loch noch eine Stufe feiner
function karte(x,y,b,h){const g=gegenpunkt(ort),S=satelliten(g,Date.now()),r=b/2,K=r/KR,mx=x+r,my=y+r,L=Math.max(0,x),P=Math.min(W,x+b),T=Math.max(0,y),U=Math.min(H,y+h);if(P<=L||U<=T)return;c.save();c.beginPath();c.rect(L,T,P-L,U-T);c.clip();al(1);c.fillStyle='#17506F';c.fillRect(L,T,P-L,U-T);
 alter=zoom===KZ&&amOrt()&&alt.naturalWidth;if(alter)c.drawImage(alt,x,y,b,h);let kaputt=0,n=0;frisch=0;for(const z of cam>=1&&K*dpr>700?[zoom+1,zoom+2]:[zoom+1]){const k=K/2**(z-zoom),[fx,fy]=kachelort(g,z);for(let j=Math.floor(fy-(my-T)/k);j<=Math.floor(fy+(U-my)/k);j++)for(let i=Math.floor(fx-(mx-L)/k);i<=Math.floor(fx+(P-mx)/k);i++){if(j<0||j>=2**z)continue;const q=kachel(S[Math.min(sat,S.length-1)],z,i,j);n++;if(q.weg)kaputt++;else if(q.naturalWidth){frisch++;c.drawImage(q,Math.floor(mx+(i-fx)*k),Math.floor(my+(j-fy)*k),Math.ceil(k)+1,Math.ceil(k)+1)}}}if(n&&kaputt===n&&sat<S.length-1)sat++;c.restore()}
const p={eck(q,f,a){al(a);c.fillStyle=f;linie(q);c.fill()},kreis(x,y,rx,ry,f,a){al(a);c.fillStyle=f;c.beginPath();c.ellipse(x,y,Math.max(0,rx),Math.max(0,ry),0,0,7);c.fill()},kasten(x,y,b,h,f,a){al(a);c.fillStyle=f;c.fillRect(x,y,b,h)},strich(q,f,a,d){al(a);c.strokeStyle=f;c.lineWidth=d;linie(q);c.stroke()},bild:karte,schrift(t,x,y,g,f,a){al(a);c.fillStyle=f;c.font='600 '+(g+1)+'px -apple-system,Inter,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y)}};
function mass(){W=$('b').clientWidth;H=$('b').clientHeight;$('c').width=W*dpr;$('c').height=H*dpr;c.setTransform(dpr,0,0,dpr,0,0)}
function text(){const i=textfuer(art,Date.now(),ort,null),tipp=art!=='live'?'Zieh an der Kugel, um einen anderen Ort auszuprobieren':ziel?'Zieh am Bild, um dich umzusehen. Ein Tipp bringt dich wieder nach oben':'Tipp aufs Loch, um hineinzuzoomen';$('h').textContent=i.titel;$('z').replaceChildren(...i.zeilen.concat(tipp).map(x=>{const e=document.createElement('p');e.textContent=x;return e}));$('lt').textContent=i.listentitel;$('l').replaceChildren(...i.liste.map(([a,b])=>{const d=document.createElement('div'),x=document.createElement('b'),y=document.createElement('span');x.textContent=a;y.textContent=b;d.append(x,y);return d}))}
function knoepfe(){[...$('a').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.x===art));$('pl').textContent=ziel?'Wieder hoch':'Hineinzoomen';$('mi').disabled=art!=='live'||zoom<=2;$('pu').disabled=art!=='live'||zoom>=5;document.body.classList.toggle('nah',art==='live'&&ziel===1&&cam>=1)}
function wechsle(){art='live';ziel=ziel?0:1;knoepfe();text()}
$('a').append(...Object.entries({live:'Erdloch',glas:'Glaskugel',kugel:'Tag & Nacht'}).map(([x,n])=>{const b=document.createElement('button');b.textContent=n;b.dataset.x=x;b.onclick=()=>{art=x;ziel=cam=0;knoepfe();text()};return b}));
$('pl').onclick=wechsle;$('mi').onclick=()=>{zoom--;knoepfe()};$('pu').onclick=()=>{zoom++;knoepfe()};$('j').onclick=()=>{ort={...ORT};zoom=KZ;sat=0;knoepfe();text()};
let z0=null,strecke=0;$('c').onpointerdown=e=>{z0=[e.clientX,e.clientY];strecke=0;$('c').setPointerCapture(e.pointerId)};
$('c').onpointermove=e=>{if(!z0)return;const dx=e.clientX-z0[0],dy=e.clientY-z0[1];strecke+=Math.abs(dx)+Math.abs(dy);if(strecke<8)return;z0=[e.clientX,e.clientY];if(art==='live'){if(cam<1)return;const g=gegenpunkt(ort),K=Math.hypot(W,H)/2/KR,n=2**zoom,[fx,fy]=kachelort(g,zoom),y=Math.max(.05*n,Math.min(.95*n,fy-dy/K));ort=gegenpunkt({lat:Math.atan(Math.sinh(Math.PI*(1-2*y/n)))/G,lon:halb((fx-dx/K)/n*360-180)})}else{ort.lon=halb(ort.lon+(art==='glas'?1:-1)*dx*.4);ort.lat=Math.max(-85,Math.min(85,ort.lat-dy*.4))}sat=0};
$('c').onpointerup=()=>{if(z0&&strecke<8&&art==='live')wechsle();else if(z0)text();z0=null};$('c').onpointercancel=()=>{z0=null};
function hitze(d){const x=d>6370?D-d:d;for(let i=1;i<HITZE.length;i++)if(x<=HITZE[i][0]){const[a,u]=HITZE[i-1],[b,v]=HITZE[i];return u+(v-u)*(x-a)/(b-a)}return 5500}
function bild(z){const dt=Math.min(.1,(z-vor)/1000);vor=z;if($('b').clientHeight!==H||$('b').clientWidth!==W)mass();if(cam!==ziel){cam=ziel?Math.min(1,cam+dt/5.5):Math.max(0,cam-dt/1.4);if(cam===ziel||!ziel)knoepfe()}
 const s=sanft(cam),tief=D*s,g=gegenpunkt(ort),jetzt=Date.now(),y=H/2+22*(1-s);
 if(art==='live')malLoch(p,W,H,{fein:true,x:W/2-14*(1-s),y,R:Math.min(W*.36,H*.33),voll:Math.hypot(W,H)/2,cam:s,da:true,g,km:KR*kachelkm(g,zoom),tag:tageslicht(jetzt,ort),licht:tageslicht(jetzt,g),schild:punkte(dicke(ort.lat))+' km',namen:cam>=1,oben:84});else if(art==='glas')malGlas(p,W,H,{obenFrei:84,ort,x:W/2,y:H/2+16,r:Math.min(W/2-22,H/2-58),namen:true});else malErde(p,W,H,{t:jetzt,ort:g,lat:g.lat*.8,lon:g.lon,x:W/2,y:H/2+16,r:Math.min(W/2-30,H/2-62)});al(1);
 if(z-zuletzt>150){zuletzt=z;const S=SCHICHTEN.find(q=>tief<=q[1])||SCHICHTEN[6],sa=satelliten(g,jetzt),q=sa[Math.min(sat,sa.length-1)],reist=cam>0&&cam<1;$('t').firstChild.textContent=art!=='live'?NAME[art]:reist?S[2]:cam?NAME.nah:NAME.live;$('t').lastChild.textContent=art!=='live'?uhr(jetzt)+' Uhr':reist?(tief>=5?punkte(Math.round(tief/10)*10)+' km tief, ca. '+punkte(Math.round(hitze(tief)/100)*100)+' Grad':'Los geht’s'):(frisch?q.tag?'Satellitenbild von gestern':'Satellitenbild, rund 1 Stunde alt':alter?bildzeit(BLICK,jetzt):'Satellitenbild lädt oder fehlt')+(cam?', '+punkte(Math.round(2*KR*kachelkm(g,zoom)*W/Math.hypot(W,H)/10)*10)+' km breit':'');if(z0)text()}requestAnimationFrame(bild)}
$('o').textContent=ORT.ersatz?'Dein Standort fehlt, gerechnet wird mit der Mitte Deutschlands. Erlauben: iPhone-Einstellungen, Apps, Scriptable, Standort.':'';TECHNIK.forEach(t=>{const e=document.createElement('p');e.textContent=t;$('te').append(e)});mass();knoepfe();text();requestAnimationFrame(bild);if(FLUG)setTimeout(()=>{if(!ziel)wechsle()},900);
</script></body></html>`; }

await starte(baueWidget, zeigeApp);
