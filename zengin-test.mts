// Zengin metin yardımcıları testleri — çalıştır: node zengin-test.mts
import {
  bosHtmlMi, boyutFmt, dosyaAdi, duzMetin, htmlMi, metneCevir, temizHtml
} from "./lib/zengin.ts";

let hata = 0;
const bekle = (ad: string, gelen: string, istenen: string) => {
  const ok = gelen === istenen;
  if (!ok) hata++;
  console.log(`${ok ? "OK  " : "HATA"} ${ad}: "${gelen}"${ok ? "" : ` (beklenen "${istenen}")`}`);
};
const dogru = (ad: string, kosul: boolean, ayrinti = "") => {
  if (!kosul) hata++;
  console.log(`${kosul ? "OK  " : "HATA"} ${ad}${kosul || !ayrinti ? "" : ` — ${ayrinti}`}`);
};

/* ---------------- temizHtml: güvenlik ---------------- */

bekle("script içeriğiyle birlikte silinir",
  temizHtml("<script>alert(1)</script>Merhaba"), "Merhaba");
bekle("iframe tamamen silinir",
  temizHtml('<iframe src="https://evil.com"></iframe>selam'), "selam");
bekle("yorumlar silinir",
  temizHtml("<!-- gizli -->selam"), "selam");
bekle("onclick niteliği düşer, içerik kalır",
  temizHtml('<p onclick="evil()">tikla</p>'), "<p>tikla</p>");
bekle("javascript: bağlantı adresi düşer",
  temizHtml('<a href="javascript:alert(1)">x</a>'), "<a>x</a>");
bekle("javascript: img src düşer",
  temizHtml('<img src="javascript:alert(1)">'), "<img>");
bekle("izinli olmayan etiket düşer, içerik kalır (unwrap)",
  temizHtml("<article>giriş</article>"), "giriş");
bekle("style: izinli özellik kalır, tehlikeli olan düşer",
  temizHtml('<div style="color:red;background:url(javascript:1);font-weight:bold">x</div>'),
  '<div style="color: red; font-weight: bold">x</div>');
bekle("style: position gibi CSS-sız nitelik düşer",
  temizHtml('<p style="position:fixed;top:0">x</p>'), "<p>x</p>");
bekle("izinli etiketler korunur",
  temizHtml("<div><b>kalın</b> ve <i>italik</i></div>"),
  "<div><b>kalın</b> ve <i>italik</i></div>");
bekle("tablolar korunur",
  temizHtml("<table><tr><td>1</td></tr></table>"),
  "<table><tr><td>1</td></tr></table>");
bekle("bağlantı hedefi güvenli hale getirilir",
  temizHtml('<a href="https://ornek.com" target="_blank">git</a>'),
  '<a href="https://ornek.com" target="_blank" rel="noopener noreferrer">git</a>');
bekle("data: görsel kaynağına izin verilir",
  temizHtml('<img src="data:image/png;base64,iVBOR" alt="resim">'),
  '<img src="data:image/png;base64,iVBOR" alt="resim">');
bekle("bilinmeyen etiket içeriğiyle birlikte düşer",
  temizHtml("<o:p>x</o:p>"), "x");

/* ---------------- htmlMi / duzMetin ---------------- */

dogru("htmlMi: etiket varsa true", htmlMi("<p>x</p>"));
dogru("htmlMi: düz metinde false", !htmlMi("**k**"));
dogru("htmlMi: boşta false", !htmlMi(""));
dogru("htmlMi: sayı karşılaştırması etiket sayılmaz", !htmlMi("3 < 5 && x > 2"));

bekle("duzMetin: düz metin olduğu gibi", duzMetin("ham metin"), "ham metin");
bekle("duzMetin: HTML etiketleri ayıklanır", duzMetin("<p>Merhaba <b>dünya</b></p>"), "Merhaba dünya");
bekle("duzMetin: boşluklar toplanır", duzMetin("<div>a</div>   <div>b</div>"), "a b");
bekle("duzMetin: HTML varlıkları çözülür", duzMetin("<p>A&nbsp;B &amp; C</p>"), "A B & C");

/* ---------------- bosHtmlMi ---------------- */

dogru("bosHtmlMi: boş metin boş", bosHtmlMi(""));
dogru("bosHtmlMi: yalnız boşluk boş", bosHtmlMi("   "));
dogru("bosHtmlMi: yalnız <br> boş", bosHtmlMi("<br>"));
dogru("bosHtmlMi: görsel varsa dolu", !bosHtmlMi('<img src="data:image/png;base64,x">'));
dogru("bosHtmlMi: yazı varsa dolu", !bosHtmlMi("merhaba"));
dogru("bosHtmlMi: markdown varsa dolu", !bosHtmlMi("**k**"));

/* ---------------- metneCevir (.txt çıktısı) ---------------- */

bekle("metneCevir: paragraf ve liste",
  metneCevir("<p>Merhaba</p><ul><li>Bir</li><li>İki</li></ul>"),
  "Merhaba\n- Bir\n- İki");
bekle("metneCevir: satır sonu ve biçimler",
  metneCevir("<b>kalın</b> &amp; <i>italik</i><br>yeni satır"),
  "kalın & italik\nyeni satır");
bekle("metneCevir: tırnak varlığı",
  metneCevir('<p>a &quot;b&quot; &lt;c&gt;</p>'), 'a "b" <c>');
bekle("metneCevir: başlık satırı",
  metneCevir("<h1>Başlık</h1><p>Gövde</p>"), "Başlık\nGövde");

/* ---------------- dosyaAdi / boyutFmt ---------------- */

bekle("dosyaAdi: yasaklı karakterler temizlenir",
  dosyaAdi('a/b\\c:d*e?f"g<h>i|j'), "a-b-c-d-e-f-g-h-i-j");
bekle("dosyaAdi: boş değer varsayılana döner", dosyaAdi(""), "belge");
bekle("dosyaAdi: yalnız boşluk varsayılana döner", dosyaAdi("   "), "belge");
bekle("boyutFmt: bayt", boyutFmt(512), "512 B");
bekle("boyutFmt: kilobayt", boyutFmt(1536), "1.5 KB");
bekle("boyutFmt: megabayt", boyutFmt(2_000_000), "1.9 MB");

console.log(hata === 0 ? "\nTüm testler geçti." : `\n${hata} test BAŞARISIZ.`);
if (hata > 0) process.exitCode = 1;
