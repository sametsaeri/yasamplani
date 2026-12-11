import type { Tablo } from "./store";

/**
 * Not içindeki Excel benzeri tablolar için formül motoru.
 *
 * Desteklenenler:
 *  - Hücre referansları: A1, B12
 *  - Aralıklar: A1:A5, A1:B3
 *  - İşlemler: + - * / ^ %, parantez, karşılaştırma (= <> < > <= >=)
 *  - Fonksiyonlar: TOPLA, ORTALAMA, MIN, MAKS, SAY, YUVARLA, TAMSAYI, ABS,
 *    KAREKOK, EĞER, VE, VEYA (İngilizce kısayolları da kabul edilir)
 *  - Ondalık virgül: 12,5 → 12.5 (Excel TR gibi)
 *
 * Örnek: =TOPLA(A1:A5)   =B2*C2   =EĞER(D2>100;"pahalı";"uygun")
 */

export type Deger = number | string | boolean | Deger[];

export class TabloHata extends Error {
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "TabloHata";
  }
}

/** Sütun harfi: 0 → A, 25 → Z, 26 → AA */
export function sutunHarfi(i: number): string {
  let s = "";
  let n = i;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

/** "B3" → { satir: 2, sutun: 1 } (0 tabanlı); geçersizse null */
export function refCoz(metin: string): { satir: number; sutun: number } | null {
  const m = /^([A-Za-z]+)([0-9]+)$/.exec(metin.trim());
  if (!m) return null;
  let c = 0;
  for (const h of m[1].toUpperCase()) c = c * 26 + (h.charCodeAt(0) - 64);
  const satir = parseInt(m[2], 10) - 1;
  if (satir < 0 || c < 1) return null;
  return { satir, sutun: c - 1 };
}

/** "1.234,56" / "1234,56" / "1234.56" / "-3" gibi metinleri sayıya çevirir */
export function sayiyeCevir(metin: string): number | null {
  const t = metin.trim();
  if (!t) return null;
  if (/^-?[0-9]{1,3}(\.[0-9]{3})+(,[0-9]+)?$/.test(t)) return parseFloat(t.replace(/\./g, "").replace(",", "."));
  if (/^-?[0-9]+(,[0-9]+)?$/.test(t)) return parseFloat(t.replace(",", "."));
  if (/^-?[0-9]+\.[0-9]+$/.test(t)) return parseFloat(t);
  return null;
}

/** Sayıyı Türkçe biçimde yazar: 1234 → "1.234", 1234,5 → "1.234,50" (küsür , ile, binlik . ile) */
export function sayiBicim(n: number): string {
  if (!Number.isFinite(n)) return "#HATA";
  const neg = n < 0;
  const m = Math.abs(Math.round(n * 100) / 100);
  const tam = Math.floor(m);
  const kusan = Math.round((m - tam) * 100);
  const tamStr = tam.toLocaleString("tr-TR"); // 1.234
  const kusiStr = kusan > 0 ? "," + String(kusan).padStart(2, "0") : "";
  return (neg ? "-" : "") + tamStr + kusiStr;
}

/** Hesaplanmış değeri ekranda gösterecek metne çevirir */
export function goster(d: Deger): string {
  if (Array.isArray(d)) return d.map(goster).join("; ");
  if (typeof d === "number") return sayiBicim(d);
  if (typeof d === "boolean") return d ? "DOĞRU" : "YANLIŞ";
  return d;
}

/* ------------------------------------------------------------------ */
/* Sözdizimi (tokenizer + recursive descent parser)                    */
/* ------------------------------------------------------------------ */

type Token =
  | { t: "sayi"; v: number }
  | { t: "metin"; v: string }
  | { t: "ad"; v: string }
  | { t: "hucre"; s: number; c: number }
  | { t: "aralik"; s1: number; c1: number; s2: number; c2: number }
  | { t: "op"; v: string }
  | { t: "par"; v: "(" | ")" }
  | { t: "ayir" };

type Ast =
  | { k: "sayi"; v: number }
  | { k: "metin"; v: string }
  | { k: "hucre"; s: number; c: number }
  | { k: "aralik"; s1: number; c1: number; s2: number; c2: number }
  | { k: "op"; o: string; a: Ast; b?: Ast }
  | { k: "fonk"; ad: string; args: Ast[] };

const KARSILASTIRMA = ["=", "<>", "<=", ">=", "<", ">"];

function tokenize(ifade: string): Token[] {
  const cikti: Token[] = [];
  let i = 0;
  while (i < ifade.length) {
    const ch = ifade[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "(" || ch === ")") { cikti.push({ t: "par", v: ch }); i++; continue; }
    if (ch === ";" || ch === ",") { cikti.push({ t: "ayir" }); i++; continue; }
    if (ch === '"' || ch === "'") {
      const kapan = ch;
      let j = i + 1;
      let metin = "";
      while (j < ifade.length && ifade[j] !== kapan) { metin += ifade[j]; j++; }
      if (j >= ifade.length) throw new TabloHata("Tırnak kapatılmadı");
      cikti.push({ t: "metin", v: metin });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      // "1.234,56" (binlik) ile "12,5" / "12.5" (ondalık) ayrımı
      const binlik = /^[0-9]{1,3}(?:\.[0-9]{3})+(?:,[0-9]+)?/.exec(ifade.slice(i));
      const ondalik = /^[0-9]+(?:[.,][0-9]+)?/.exec(ifade.slice(i));
      const m = binlik || ondalik!;
      const deger = binlik
        ? parseFloat(m[0].replace(/\./g, "").replace(",", "."))
        : parseFloat(m[0].replace(",", "."));
      cikti.push({ t: "sayi", v: deger });
      i += m[0].length;
      continue;
    }
    if (/[\p{L}_]/u.test(ch)) {
      const m = /^[\p{L}_][\p{L}\d_]*/u.exec(ifade.slice(i))!;
      const kelime = m[0];
      const ref = refCoz(kelime);
      if (ref) {
        // A1:B5 gibi aralık olabilir mi?
        const sonraki = /^\s*:\s*([A-Za-z]+[0-9]+)/.exec(ifade.slice(i + kelime.length));
        const sag = sonraki ? refCoz(sonraki[1]) : null;
        if (sonraki && sag) {
          cikti.push({ t: "aralik", s1: ref.satir, c1: ref.sutun, s2: sag.satir, c2: sag.sutun });
          i += kelime.length + sonraki[0].length;
        } else {
          cikti.push({ t: "hucre", s: ref.satir, c: ref.sutun });
          i += kelime.length;
        }
      } else {
        cikti.push({ t: "ad", v: kelime.toUpperCase() });
        i += kelime.length;
      }
      continue;
    }
    const iki = ifade.slice(i, i + 2);
    if (iki === "<=" || iki === ">=" || iki === "<>") { cikti.push({ t: "op", v: iki }); i += 2; continue; }
    if ("+-*/^=<>%".includes(ch)) { cikti.push({ t: "op", v: ch }); i++; continue; }
    throw new TabloHata(`Anlaşılmayan karakter: "${ch}"`);
  }
  return cikti;
}

function parse(ifade: string): Ast {
  const t = tokenize(ifade);
  let p = 0;

  const su = () => t[p];
  const bekle = (tip: Token["t"], deger?: string) => {
    const x = t[p];
    if (!x || x.t !== tip || (deger !== undefined && (x as { v?: string }).v !== deger)) {
      throw new TabloHata("İfade eksik veya hatalı");
    }
    p++;
    return x;
  };

  const karsilastirAst = (): Ast => {
    let a = toplamaAst();
    for (;;) {
      const x = su();
      if (x && x.t === "op" && KARSILASTIRMA.includes(x.v)) {
        p++;
        a = { k: "op", o: x.v, a, b: toplamaAst() };
      } else return a;
    }
  };
  const toplamaAst = (): Ast => {
    let a = carpmAst();
    for (;;) {
      const x = su();
      if (x && x.t === "op" && (x.v === "+" || x.v === "-")) {
        p++;
        a = { k: "op", o: x.v, a, b: carpmAst() };
      } else return a;
    }
  };
  const carpmAst = (): Ast => {
    let a = usAst();
    for (;;) {
      const x = su();
      if (x && x.t === "op" && (x.v === "*" || x.v === "/")) {
        p++;
        a = { k: "op", o: x.v, a, b: usAst() };
      } else return a;
    }
  };
  const usAst = (): Ast => {
    const a = unaryAst();
    const x = su();
    if (x && x.t === "op" && x.v === "^") { p++; return { k: "op", o: "^", a, b: usAst() }; }
    return a;
  };
  const unaryAst = (): Ast => {
    const x = su();
    if (x && x.t === "op" && (x.v === "-" || x.v === "+")) {
      p++;
      const a = unaryAst();
      return x.v === "-" ? { k: "op", o: "−", a } : a;
    }
    return yuzdeAst();
  };
  const yuzdeAst = (): Ast => {
    let a = birincilAst();
    for (;;) {
      const x = su();
      if (x && x.t === "op" && x.v === "%") { p++; a = { k: "op", o: "%", a }; } else return a;
    }
  };
  const birincilAst = (): Ast => {
    const x = su();
    if (!x) throw new TabloHata("İfade yarım kaldı");
    if (x.t === "sayi") { p++; return { k: "sayi", v: x.v }; }
    if (x.t === "metin") { p++; return { k: "metin", v: x.v }; }
    if (x.t === "hucre") { p++; return { k: "hucre", s: x.s, c: x.c }; }
    if (x.t === "aralik") { p++; return { k: "aralik", s1: x.s1, c1: x.c1, s2: x.s2, c2: x.c2 }; }
    if (x.t === "par" && x.v === "(") {
      p++;
      const a = karsilastirAst();
      bekle("par", ")");
      return a;
    }
    if (x.t === "ad") {
      p++;
      const sonraki = su();
      if (!sonraki || sonraki.t !== "par" || sonraki.v !== "(") {
        throw new TabloHata(`"${x.v}" bir fonksiyon; parantezle kullanın: ${x.v}(…)`);
      }
      p++;
      const args: Ast[] = [];
      if (!(su()?.t === "par" && (su() as { v?: string }).v === ")")) {
        for (;;) {
          args.push(karsilastirAst());
          const y = su();
          if (y && y.t === "ayir") { p++; continue; }
          break;
        }
      }
      bekle("par", ")");
      return { k: "fonk", ad: x.v, args };
    }
    throw new TabloHata("Beklenmeyen ifade");
  };

  const kok = karsilastirAst();
  if (p < t.length) throw new TabloHata("İfadenin sonu hatalı");
  return kok;
}

/* ------------------------------------------------------------------ */
/* Hesaplama                                                           */
/* ------------------------------------------------------------------ */

type Baglam = { tablo: Tablo; bellek: Map<string, Deger>; kuyruk: Set<string> };

function hucreHam(c: Baglam, s: number, col: number): string {
  return (c.tablo.hucreler[s]?.[col] ?? "").trim();
}

function hucreDeger(c: Baglam, s: number, col: number): Deger {
  const anahtar = `${s}:${col}`;
  const olan = c.bellek.get(anahtar);
  if (olan !== undefined) return olan;
  if (c.kuyruk.has(anahtar)) return "#DÖNGÜ";

  const ham = hucreHam(c, s, col);
  let sonuc: Deger;
  if (!ham) sonuc = "";
  else if (ham.startsWith("=")) {
    c.kuyruk.add(anahtar);
    try {
      sonuc = degerlendir(c, parse(ham.slice(1)));
    } catch (e) {
      sonuc = e instanceof TabloHata ? `#HATA: ${e.message}` : "#HATA";
    } finally {
      c.kuyruk.delete(anahtar);
    }
  } else {
    const s1 = sayiyeCevir(ham);
    sonuc = s1 !== null ? s1 : ham;
  }
  if (!(typeof sonuc === "string" && sonuc.startsWith("#"))) c.bellek.set(anahtar, sonuc);
  return sonuc;
}

function aralikDeger(c: Baglam, s1: number, c1: number, s2: number, c2: number): Deger[] {
  const bs = Math.min(s1, s2), bc = Math.min(c1, c2);
  const es = Math.max(s1, s2), ec = Math.max(c1, c2);
  const d: Deger[] = [];
  for (let s = bs; s <= es; s++) for (let col = bc; col <= ec; col++) d.push(hucreDeger(c, s, col));
  return d;
}

function sayiya(d: Deger): number {
  if (Array.isArray(d)) throw new TabloHata("Tek bir sayı gerekiyor");
  if (typeof d === "number") return d;
  if (typeof d === "boolean") return d ? 1 : 0;
  const s = sayiyeCevir(d);
  if (s !== null) return s;
  if (d.trim() === "") return 0;
  throw new TabloHata(`Sayı bekleniyordu: "${d}"`);
}

function dogruMu(d: Deger): boolean {
  if (Array.isArray(d)) return d.length > 0;
  if (typeof d === "boolean") return d;
  if (typeof d === "number") return d !== 0;
  return d.trim() !== "";
}

function sayilar(args: Deger[]): number[] {
  const c: number[] = [];
  for (const a of args) {
    if (Array.isArray(a)) {
      for (const x of a) {
        if (typeof x === "number") c.push(x);
      }
    } else if (typeof a === "number") {
      c.push(a);
    }
  }
  return c;
}

function karsilastirmaDegeri(d: Deger): number | string {
  if (typeof d === "number") return d;
  if (typeof d === "boolean") return d ? 1 : 0;
  if (Array.isArray(d)) return goster(d);
  const s = sayiyeCevir(d);
  return s !== null ? s : d;
}

function karsilastir(o: string, a: Deger, b: Deger): boolean {
  const sa = karsilastirmaDegeri(a);
  const sb = karsilastirmaDegeri(b);
  let k = 0;
  if (typeof sa === "number" && typeof sb === "number") k = sa === sb ? 0 : sa < sb ? -1 : 1;
  else k = String(sa).localeCompare(String(sb), "tr");
  switch (o) {
    case "=": return k === 0;
    case "<>": return k !== 0;
    case "<": return k < 0;
    case ">": return k > 0;
    case "<=": return k <= 0;
    default: return k >= 0;
  }
}

function fonkUygula(ad: string, args: Deger[]): Deger {
  switch (ad) {
    case "TOPLA": case "SUM": return sayilar(args).reduce((x, y) => x + y, 0);
    case "ORTALAMA": case "AVG": case "MEAN": {
      const n = sayilar(args);
      if (!n.length) throw new TabloHata("Ortalama için sayı yok");
      return n.reduce((x, y) => x + y, 0) / n.length;
    }
    case "MIN": { const n = sayilar(args); return n.length ? Math.min(...n) : 0; }
    case "MAKS": case "MAX": { const n = sayilar(args); return n.length ? Math.max(...n) : 0; }
    case "SAY": case "COUNT": return sayilar(args).length;
    case "YUVARLA": case "ROUND": {
      const x = sayiya(args[0] ?? 0);
      const basamak = args.length > 1 ? Math.trunc(sayiya(args[1])) : 0;
      const k = Math.pow(10, basamak);
      return Math.round(x * k) / k;
    }
    case "TAMSAYI": case "INT": return Math.trunc(sayiya(args[0] ?? 0));
    case "ABS": return Math.abs(sayiya(args[0] ?? 0));
    case "KAREKOK": case "SQRT": {
      const x = sayiya(args[0] ?? 0);
      if (x < 0) throw new TabloHata("Kök negatif olamaz");
      return Math.sqrt(x);
    }
    case "EĞER": case "IF": return dogruMu(args[0] ?? false) ? (args[1] ?? "") : (args[2] ?? "");
    case "VE": case "AND": return args.every(dogruMu);
    case "VEYA": case "OR": return args.some(dogruMu);
    default: throw new TabloHata(`Bilinmeyen fonksiyon: ${ad}`);
  }
}

function degerlendir(c: Baglam, a: Ast): Deger {
  switch (a.k) {
    case "sayi": return a.v;
    case "metin": return a.v;
    case "hucre": return hucreDeger(c, a.s, a.c);
    case "aralik": return aralikDeger(c, a.s1, a.c1, a.s2, a.c2);
    case "fonk": return fonkUygula(a.ad, a.args.map((x) => degerlendir(c, x)));
    case "op": {
      if (KARSILASTIRMA.includes(a.o)) return karsilastir(a.o, degerlendir(c, a.a), degerlendir(c, a.b!));
      if (a.o === "%") return sayiya(degerlendir(c, a.a)) / 100;
      if (a.o === "−") return -sayiya(degerlendir(c, a.a));
      const x = sayiya(degerlendir(c, a.a));
      const y = sayiya(degerlendir(c, a.b!));
      switch (a.o) {
        case "+": return x + y;
        case "-": return x - y;
        case "*": return x * y;
        case "/": return y === 0 ? "#HATA: Sıfıra bölme" : x / y;
        default: return Math.pow(x, y);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Dışa açılan yardımcılar                                             */
/* ------------------------------------------------------------------ */

/** Tablonun tüm hücrelerinin ekranda görünecek değerlerini hesaplar. */
export function tabloGosterim(tablo: Tablo): string[][] {
  const c: Baglam = { tablo, bellek: new Map(), kuyruk: new Set() };
  return tablo.hucreler.map((satir, s) => satir.map((_, col) => goster(hucreDeger(c, s, col))));
}

/** Tek bir hücrenin hesaplanmış değerini döner (önizleme için). */
export function hucreGosterim(tablo: Tablo, s: number, col: number): string {
  const c: Baglam = { tablo, bellek: new Map(), kuyruk: new Set() };
  return goster(hucreDeger(c, s, col));
}

/** Formül içeriyor mu? (küçük mavi nokta gösterimi için) */
export function formulluMu(ham: string): boolean {
  return ham.trim().startsWith("=");
}

/** Hücre satır/sütun sınırlarını hizalar (eski kayıtlarda eksik olabilir). */
export function tabloNormalle(tablo: Tablo): Tablo {
  const sutun = Math.max(1, tablo.sutunlar.length);
  const hucreler: string[][] = [];
  for (let i = 0; i < Math.max(1, tablo.hucreler.length); i++) {
    const eski = tablo.hucreler[i] || [];
    hucreler.push(Array.from({ length: sutun }, (_, j) => eski[j] ?? ""));
  }
  return { ...tablo, sutunlar: Array.from({ length: sutun }, (_, j) => tablo.sutunlar[j] ?? ""), hucreler };
}
