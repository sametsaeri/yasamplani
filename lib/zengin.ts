// Zengin metin yardımcıları — Word/Excel'e gerek kalmadan kullanım için:
//  1) temizHtml: yapıştırılan/zengin HTML'i güvenli hale getirir (SSR-dostu, saf metin)
//  2) htmlMi / duzMetin / bosHtmlMi: HTML mi markdown mı ayrımı + arama için düz metin
//  3) Çıktı: Word (.doc), HTML, düz metin (.txt), PDF/Yazdır
//  4) gorselVeri: görselleri boyut sınırlı data-URL'e çevirir (localStorage dostu)
// Not: temizHtml saf string işlemidir; DOMParser kullanmaz → sunucu tarafında (SSR) da güvenlidir.

/** Düzenleyicinin ürettiği / yapıştırmaya izin verilen etiketler */
const IZINLI_ETIKET = new Set([
  "p", "div", "span", "br", "hr", "b", "strong", "i", "em", "u", "s", "strike", "del", "ins",
  "sub", "sup", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre",
  "code", "a", "img", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
  "center", "font", "mark", "small", "big", "abbr", "cite", "q", "kbd", "samp"
]);

/** İçeriğiyle birlikte tamamen silinecek etiketler (script vb.) */
const TAM_SIL = ["script", "style", "iframe", "object", "embed", "link", "meta", "base", "noscript",
  "svg", "math", "form", "input", "select", "textarea", "button", "video", "audio", "source",
  "applet", "frame", "frameset", "xml", "template"];

/** Etiketden bağımsız izinli nitelikler */
const GLOBAL_NITELIK = new Set([
  "style", "title", "dir", "lang", "align", "valign", "width", "height", "bgcolor",
  "color", "face", "size", "start", "type", "colspan", "rowspan", "scope", "alt"
]);

/** style="…" içinde izinli CSS özellikleri */
const GUVENLI_CSS = new Set([
  "color", "background", "background-color", "font-size", "font-family", "font-weight",
  "font-style", "font-variant", "text-decoration", "text-decoration-line", "text-align",
  "text-indent", "text-transform", "line-height", "letter-spacing", "margin", "margin-left",
  "margin-right", "margin-top", "margin-bottom", "padding", "padding-left", "padding-right",
  "padding-top", "padding-bottom", "border", "border-top", "border-right", "border-bottom",
  "border-left", "border-color", "border-style", "border-width", "border-radius", "width",
  "max-width", "min-width", "height", "max-height", "min-height", "display", "list-style-type",
  "vertical-align", "white-space", "word-break", "overflow", "opacity", "border-collapse"
]);

const TEHLIKELI_DEGER = /url\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|@import|behavior\s*:/i;
const GUVENLI_PROTO = /^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/|data:image\/(png|jpe?g|gif|webp);)/i;

function protoGecerli(deger: string): boolean {
  const d = deger.trim().replace(/[\u0000-\u001f]/g, "");
  return GUVENLI_PROTO.test(d);
}

/** style özelliğini güvenli CSS'e indirger */
function temizStil(ham: string): string {
  const parcalar = ham.split(";");
  const iyi: string[] = [];
  for (const p of parcalar) {
    const nokta = p.indexOf(":");
    if (nokta < 1) continue;
    const oz = p.slice(0, nokta).trim().toLowerCase();
    const deger = p.slice(nokta + 1).trim();
    if (!deger || TEHLIKELI_DEGER.test(deger)) continue;
    if (!GUVENLI_CSS.has(oz)) continue;
    iyi.push(`${oz}: ${deger}`);
  }
  return iyi.join("; ");
}

/** Tek bir etiketi (ad + nitelikler) güvenli biçime çevirir; izin yoksa boş döner (içerik korunur, etiket düşer) */
function etiketGuvencele(ad: string, nitelikHam: string): string {
  const kucuk = ad.toLowerCase();
  if (!IZINLI_ETIKET.has(kucuk)) return ""; // etiketi düşür, içeriği koru (unwrap)
  const cikti: string[] = [];
  const nitelikRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)|([a-zA-Z_:][-a-zA-Z0-9_:.]*)/g;
  let m: RegExpExecArray | null;
  while ((m = nitelikRe.exec(nitelikHam)) !== null) {
    if (m[3]) { continue; } // değersiz nitelik (boolean) → atla
    const ad2 = m[1].toLowerCase();
    let deger = m[2].replace(/^["']|["']$/g, "");
    const izinli = GLOBAL_NITELIK.has(ad2)
      || (kucuk === "a" && (ad2 === "href" || ad2 === "target" || ad2 === "rel"))
      || (kucuk === "img" && (ad2 === "src" || ad2 === "loading" || ad2 === "decoding"));
    if (!izinli) continue;
    if (ad2 === "style") {
      const s = temizStil(deger);
      if (s) cikti.push(`style="${s}"`);
      continue;
    }
    if ((ad2 === "href" || ad2 === "src")) {
      if (!protoGecerli(deger)) continue; // javascript: vb. → nitelik tamamen düşer
      cikti.push(`${ad2}="${deger.replace(/"/g, "&quot;")}"`);
      continue;
    }
    if (ad2 === "target") { cikti.push('target="_blank"'); continue; }
    if (ad2 === "rel") { continue; } // rel'i aşağıda zorunlu yazarız
    cikti.push(`${ad2}="${deger.replace(/"/g, "&quot;")}"`);
  }
  if (kucuk === "a" && cikti.some((x) => x.startsWith('target="_blank"'))) {
    cikti.push('rel="noopener noreferrer"');
  }
  // "img" ise zararlı protokol kontrolünü src için ayrıca yap (yukarıda yapıldı)
  return `<${kucuk}${cikti.length ? " " + cikti.join(" ") : ""}>`;
}

/** Zengin HTML'i güvenli HTML'e çevirir: script/iframe/on* temizliği + etiket beyaz listesi */
export function temizHtml(html: string): string {
  if (!html) return "";
  let s = String(html);
  // Yorumlar ve DOCTYPE
  s = s.replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  // İçeriğiyle tehlikeli etiketler
  for (const t of TAM_SIL) {
    s = s.replace(new RegExp(`<${t}\\b[^>]*>[\\s\\S]*?<\\/${t}\\s*>`, "gi"), "");
    s = s.replace(new RegExp(`<\\/?${t}\\b[^>]*>`, "gi"), ""); // kalan tekil/kapanmamışlar
  }
  // Kalan tüm etiketleri tara: izinli → güvenli, izinli değil → düşür (içerik kalır)
  s = s.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g, (_tam, ad: string, nitelik: string) => {
    const kapanis = _tam.startsWith("</");
    const guvenli = etiketGuvencele(ad, nitelik);
    if (!guvenli) return "";
    return kapanis ? `</${ad.toLowerCase()}>` : guvenli;
  });
  // Kaçak kalmış olası tehlikeli kalıplar
  s = s.replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/(href|src)\s*=\s*("|')?\s*(javascript|vbscript|data:text\/html)[^"']*/gi, "$1=\"#\"");
  return s;
}

/** Metin HTML mi? (markdown notlar kaçışlı olduğu için gerçek etiket taşımaz) */
export function htmlMi(s: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(s || "");
}

/** Arama/liste/özet için düz metne indirger (etiket yok, boşluklar toplanır) */
export function duzMetin(s: string): string {
  if (!s) return "";
  if (!htmlMi(s)) return s;
  return temizHtml(s)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Görsel içermiyorsa içerik boş sayılır (yalnız görselli not "boş" değildir) */
export function bosHtmlMi(s: string): boolean {
  if (!s) return true;
  if (/<img\b/i.test(s)) return false;
  return duzMetin(s).trim().length === 0;
}

/* ------------------------------------------------------------------ */
/* ÇIKTI: Word / HTML / TXT / PDF                                      */
/* ------------------------------------------------------------------ */

/** Güvenli dosya adı (Windows yasaklı karakterleri temizler) */
export function dosyaAdi(s: string): string {
  return (s || "belge").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || "belge";
}

function tarayiciIndir(ad: string, icerik: string, mime: string) {
  const blob = new Blob([icerik], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = ad;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Ortak gövde sarmalayıcı: Word/PDF/HTML çıktısında tutarlı görünüm */
function govde(html: string): string {
  return `<div style="font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:11.5pt;line-height:1.55;color:#111827">${html}</div>`;
}

const CIKTI_CSS = `
body{font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:11.5pt;line-height:1.55;color:#111827;margin:28px auto;max-width:820px}
img{max-width:100%;height:auto;border-radius:8px}
table{border-collapse:collapse;width:100%;margin:8px 0}
th,td{border:1px solid #cbd5e1;padding:5px 9px;font-size:10.5pt}
th{background:#f1f5f9;text-align:left}
h1{font-size:22pt}h2{font-size:16pt}h3{font-size:13pt}
blockquote{border-left:3px solid #cbd5e1;margin:8px 0;padding-left:12px;color:#475569}
code{background:#f1f5f9;padding:1px 5px;border-radius:4px;font-family:Consolas,monospace}
a{color:#4f46e5}
ul,ol{padding-left:22px}
`;

/** Word (.doc) indir — Microsoft Word doğrudan açar */
export function wordIndir(baslik: string, html: string) {
  const k = dosyaAdi(baslik);
  const belge = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${k}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page{size:A4;margin:2cm}body{font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:11.5pt;line-height:1.55}
img{max-width:100%;height:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:4px 8px}
h1{font-size:22pt}h2{font-size:16pt}h3{font-size:13pt}</style>
</head><body>${govde(html)}</body></html>`;
  tarayiciIndir(`${k}.doc`, "\ufeff" + belge, "application/msword;charset=utf-8");
}

/** Bağımsız HTML sayfası indir */
export function htmlIndir(baslik: string, html: string) {
  const k = dosyaAdi(baslik);
  const belge = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${k}</title><style>${CIKTI_CSS}</style></head><body>${govde(html)}</body></html>`;
  tarayiciIndir(`${k}.html`, belge, "text/html;charset=utf-8");
}

/** HTML'i düz metne çevirir (.txt çıktısının gövdesi) */
export function metneCevir(html: string): string {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Düz metin (.txt) indir */
export function txtIndir(baslik: string, html: string) {
  const k = dosyaAdi(baslik);
  tarayiciIndir(`${k}.txt`, metneCevir(html), "text/plain;charset=utf-8");
}

/** PDF / Yazdır penceresi açar (tarayıcının "PDF olarak kaydet" özelliğiyle çıktı alınır) */
export function pdfYazdir(baslik: string, html: string) {
  const k = dosyaAdi(baslik);
  const w = window.open("", "_blank");
  if (!w) { alert("Yeni pencere engellendi. Tarayıcı pop-up engelleyiciyi kontrol et."); return; }
  w.document.open();
  w.document.write(`<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>${k}</title>
<style>${CIKTI_CSS}@media print{body{margin:1.5cm}}</style></head><body>${govde(html)}</body></html>`);
  w.document.close();
  // Görseller (data-URL) yüklendikten sonra yazdırma penceresi açılır
  let deneme = 0;
  const bekle = () => {
    deneme++;
    const imgs = w.document.images;
    let hazir = true;
    for (let i = 0; i < imgs.length; i++) if (!imgs[i].complete) { hazir = false; break; }
    if (hazir || deneme > 40) {
      try { w.focus(); w.print(); } catch { /* yoksay */ }
      return;
    }
    setTimeout(bekle, 100);
  };
  setTimeout(bekle, 350);
}

/* ------------------------------------------------------------------ */
/* GÖRSEL: sınırlı boyutlu data-URL                                    */
/* ------------------------------------------------------------------ */

/**
 * Görseli en fazla `maxBoyut` kenara küçültüp data-URL'e çevirir.
 * - 300 KB altı ve sınırsız içindeki görseller olduğu gibi korunur (şeffaflık/gif korunur)
 * - Daha büyükler JPEG'e sıkıştırılır (kalite varsayılan 0.8)
 * Hata durumunda Promise reddolur; çağırıcı kullanıcıya mesaj gösterir.
 */
export function gorselVeri(dosya: File, maxBoyut = 1400, kalite = 0.8): Promise<string> {
  return new Promise((coz, hata) => {
    if (!dosya || !dosya.type.startsWith("image/")) {
      hata(new Error("Bu dosya görsel değil."));
      return;
    }
    const okuyucu = new FileReader();
    okuyucu.onerror = () => hata(new Error("Dosya okunamadı."));
    okuyucu.onload = () => {
      const ham = String(okuyucu.result || "");
      const img = new Image();
      img.onerror = () => hata(new Error("Görsel açılamadı — tarayıcın desteklemiyor olabilir (örn. HEIC)."));
      img.onload = () => {
        const enBuyuk = Math.max(img.width, img.height);
        // Küçük dosyalar olduğu gibi kalsın (şeffaflık, hareket korunur)
        if (dosya.size <= 300_000 && enBuyuk <= maxBoyut) { coz(ham); return; }
        const oran = Math.min(1, maxBoyut / (enBuyuk || 1));
        const w = Math.max(1, Math.round(img.width * oran));
        const h = Math.max(1, Math.round(img.height * oran));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) { coz(ham); return; }
        // Şeffaflık kaybı olmasın diye png küçükse png, büyükse jpeg
        const pngKucuk = dosya.type === "image/png" && dosya.size <= 400_000;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let cikti: string;
        try {
          cikti = pngKucuk ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", kalite);
        } catch {
          coz(ham); return;
        }
        // Sıkıştırma işe yaramadıysa hamı koru
        coz(cikti.length < ham.length ? cikti : ham);
      };
      img.src = ham;
    };
    okuyucu.readAsDataURL(dosya);
  });
}

/** İnsan okunur boyut: 512 B · 1,2 KB · 3,4 MB */
export function boyutFmt(bayt: number): string {
  if (!bayt && bayt !== 0) return "";
  if (bayt < 1024) return `${bayt} B`;
  if (bayt < 1024 * 1024) return `${(bayt / 1024).toFixed(bayt < 10240 ? 1 : 0)} KB`;
  return `${(bayt / (1024 * 1024)).toFixed(1)} MB`;
}
