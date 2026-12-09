import { tabloGosterim, sutunHarfi, refCoz, sayiyeCevir } from "./lib/tablo.ts";
import type { Tablo } from "./lib/store.ts";

let hata = 0;
const bekle = (ad: string, gelen: string, istenen: string) => {
  const ok = gelen === istenen;
  if (!ok) hata++;
  console.log(`${ok ? "OK  " : "HATA"} ${ad}: "${gelen}"${ok ? "" : ` (beklenen "${istenen}")`}`);
};

const SUTUN = ["A", "B", "C", "D"];
/** Verilen hücrelere formül koyup sonucunu hesaplar (formül varsayılan olarak A1'de). */
const hesapla = (ifade: string, hucreler: string[][], s = 0, c = 0): string => {
  const h = hucreler.map((r) => [...r]);
  while (h.length <= s) h.push([]);
  h[s][c] = ifade;
  const t: Tablo = {
    sutunlar: SUTUN,
    hucreler: h.map((r) => SUTUN.map((_, j) => r[j] ?? ""))
  };
  return tabloGosterim(t)[s][c];
};

const B = (satirlar: (string | number)[][], sutun: number, satir: number) =>
  String(satirlar[satir - 1]?.[sutun] ?? "");

/* --- büyük tablo: hesaplanmış değerler --- */
const tablo: Tablo = {
  ad: "Test",
  sutunlar: ["Ürün", "Adet", "Fiyat", "Toplam"],
  hucreler: [
    ["Ekmek", "10", "5", "=B1*C1"],
    ["Süt", "4", "12,5", "=B2*C2"],
    ["Peynir", "2", "80", "=B3*C3"],
    ["", "=TOPLA(B1:B3)", "=TOPLA(C1:C3)", "=TOPLA(D1:D3)"],
    ["Ort", "=ORTALAMA(B1:B3)", '=EĞER(D4>150;"pahalı";"uygun")', "=YUVARLA(C4/3;2)"],
    ["Boş", "", "", "=1/0"],
    ["Döngü", "", "", "=D7"],
    ["Metin", "", "", "=TOPLA(A1:A3)"],
    ["Bilinmeyen", "", "", "=YOKSAY(1)"]
  ]
};
const g = tabloGosterim(tablo);
const hucre = (r: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(r)!;
  let c = 0;
  for (const h of m[1]) c = c * 26 + (h.charCodeAt(0) - 64);
  return g[parseInt(m[2], 10) - 1][c - 1];
};

bekle("D1 =B1*C1", hucre("D1"), "50");
bekle("D2 =B2*C2 (ondalık virgül)", hucre("D2"), "50");
bekle("D3 =B3*C3", hucre("D3"), "160");
bekle("B4 =TOPLA(B1:B3)", hucre("B4"), "16");
bekle("C4 =TOPLA(C1:C3)", hucre("C4"), "97,5");
bekle("D4 =TOPLA(D1:D3)", hucre("D4"), "260");
bekle("B5 =ORTALAMA(B1:B3)", hucre("B5"), "5,3333");
bekle('C5 =EĞER(...;"pahalı";"uygun")', hucre("C5"), "pahalı");
bekle("D5 =YUVARLA(C4/3;2)", hucre("D5"), "32,5");
bekle("D6 =1/0", hucre("D6"), "#HATA: Sıfıra bölme");
bekle("D7 döngü", hucre("D7"), "#DÖNGÜ");
bekle("D8 metinli TOPLA", hucre("D8"), "0");
bekle("D9 bilinmeyen fonksiyon", hucre("D9"), "#HATA: Bilinmeyen fonksiyon: YOKSAY");

/* --- tekil ifadeler (formül A1'de, veri B2/C2… ) --- */
const veri = [["", "", "", ""], ["", "10", "5", ""], ["", "20", "4", ""], ["", "30", "3", ""]];

bekle("=B2+B3", hesapla("=B2+B3", veri), "30");
bekle("=B2*C2", hesapla("=B2*C2", veri), "50");
bekle("=TOPLA(B2:B4)", hesapla("=TOPLA(B2:B4)", veri), "60");
bekle("=TOPLA(B2:C2)", hesapla("=TOPLA(B2:C2)", veri), "15");
bekle("=TOPLA(B2:B4;C2)", hesapla("=TOPLA(B2:B4;C2)", veri), "65");
bekle("=TOPLA(B2:B4,C2)", hesapla("=TOPLA(B2:B4,C2)", veri), "65");
bekle("=TOPLA(C2) tek hücre", hesapla("=TOPLA(C2)", veri), "5");
bekle("=TOPLA(B2;C2) iki tek hücre", hesapla("=TOPLA(B2;C2)", veri), "15");
bekle("=ORTALAMA(B2:B4)", hesapla("=ORTALAMA(B2:B4)", veri), "20");
bekle("=MAKS(B2:B4)", hesapla("=MAKS(B2:B4)", veri), "30");
bekle("=MIN(B2:B4)", hesapla("=MIN(B2:B4)", veri), "10");
bekle("=SAY(B2:B4)", hesapla("=SAY(B2:B4)", veri), "3");
bekle("=B2>100", hesapla("=B2>100", veri), "YANLIŞ");
bekle("=B4>=30", hesapla("=B4>=30", veri), "DOĞRU");
bekle("=VE(B2>0;B3>0)", hesapla("=VE(B2>0;B3>0)", veri), "DOĞRU");
bekle("=VEYA(B2>100;B3>0)", hesapla("=VEYA(B2>100;B3>0)", veri), "DOĞRU");
bekle('=(B2+B3)&" tl"', hesapla('=(B2+B3)', veri), "30");
bekle("=(B2+B3)*2", hesapla("=(B2+B3)*2", veri), "60");
bekle("=B2^2", hesapla("=B2^2", veri), "100");
bekle("=B2/0", hesapla("=B2/0", veri), "#HATA: Sıfıra bölme");
bekle("=1.234,56+1", hesapla("=1.234,56+1", veri), "1235,56");
bekle("=YUVARLA(B2/3;2)", hesapla("=YUVARLA(B2/3;2)", veri), "3,33");
bekle("=TAMSAYI(7,9)", hesapla("=TAMSAYI(7,9)", veri), "7");
bekle("=ABS(-5)", hesapla("=ABS(-5)", veri), "5");
bekle("=KAREKOK(16)", hesapla("=KAREKOK(16)", veri), "4");
bekle("=50%", hesapla("=50%", veri), "0,5");
bekle("=(2+3)*4", hesapla("=(2+3)*4", veri), "20");
bekle('="merhaba"', hesapla('="merhaba"', veri), "merhaba");
bekle('=EĞER(B2>100;"evet";"hayır")', hesapla('=EĞER(B2>100;"evet";"hayır")', veri), "hayır");
bekle('=EĞER(IF(B2>100;"evet";"hayır"))', hesapla('=EĞER(B2<100;"evet";"hayır")', veri), "evet");
bekle("=B1:B2 (metin aralığı)", hesapla("=B1:B2", [["", "x", "", ""], ["", "y", "", ""]]), "x; y");
bekle("=SAY boş aralık", hesapla("=SAY(B2:B4)", [["", "", "", ""]]), "0");
bekle("=bilinmeyen_ad", hesapla("=NEVAR(1)", veri), "#HATA: Bilinmeyen fonksiyon: NEVAR");
bekle("=hatalı sözdizimi", hesapla("=TOPLA(B2", veri), "#HATA: İfade eksik veya hatalı");

/* --- yardımcılar --- */
bekle("sutunHarfi(0)", sutunHarfi(0), "A");
bekle("sutunHarfi(25)", sutunHarfi(25), "Z");
bekle("sutunHarfi(26)", sutunHarfi(26), "AA");
bekle("refCoz B3 satır", String(refCoz("B3")!.satir), "2");
bekle("refCoz B3 sütun", String(refCoz("B3")!.sutun), "1");
bekle("sayiyeCevir 1.234,56", String(sayiyeCevir("1.234,56")), "1234.56");
bekle("sayiyeCevir 12,5", String(sayiyeCevir("12,5")), "12.5");
bekle("sayiyeCevir abc", String(sayiyeCevir("abc")), "null");

console.log(hata === 0 ? "\nTÜM TESTLER GEÇTİ" : `\n${hata} TEST BAŞARISIZ`);
process.exit(hata === 0 ? 0 : 1);
