"use client";

// Word benzeri zengin metin editörü — Notlar, Günlük ve Görev açıklamasında ortak kullanılır.
// Özellikler: biçimlendirme (K/I/U/S, alt/üst simge), yazı tipi/boyutu, renk & vurgu,
// başlıklar, hizalama, listeler, girinti, bağlantı, GÖRSEL ekleme, emoji, önizleme,
// panodan yapıştırmada otomatik temizleme (Word yapıştırmaları dâhil).

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Eraser, Eye, Highlighter, Image as ImageIcon,
  IndentDecrease, IndentIncrease, Italic, Link2, List, ListOrdered, Pencil, Redo2, Smile,
  Strikethrough, Subscript, Superscript, Underline, Undo2
} from "lucide-react";
import { gorselVeri, temizHtml } from "../lib/zengin";

/* ---------------- Emoji seçici (bağımsız da kullanılabilir) ---------------- */

const EMOJI_KATEGORILER: { ad: string; emojiler: string[] }[] = [
  {
    ad: "Yüzler",
    emojiler: ["😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😗","😚","😋","😛","🤪","🤗","🤔","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥","😌","😔","😪","😮","🥱","😴","🤮","🤧","😷","🤒","🥵","🥶","😵","🤯","🤠","🥳","😎","🤓","🧐","😕","😟","🙁","😮","😯","😳","🥺","😢","😭","😤","😠","😡","🤬","😈","👿","💀","💩","🤡","👻","👽","🤖"]
  },
  {
    ad: "İş & Nesne",
    emojiler: ["📌","📎","✂️","📏","📐","📄","📁","📂","🗂","📅","📆","📈","📉","📊","📋","🗒","🗓","⏰","⌚","💻","⌨","🖥","🖨","📱","☎","📞","🔋","🔌","💡","🔦","📖","📚","📝","✏","🖊","🖋","🖌","🖍","🗑","🔒","🔓","🔑","🧭","📦","🛒","🏷","🧾","💰","💵","💶","💷","💴","💳","🪙","🏦","💹","🏆","🥇","🥈","🥉","🎖","🏅","🎫","🎟","🎪","🎭","🎬","🎤","🎧","🎼","🎹","🥁","🎷","🎺","🎸","🎻","🎲","♟","🎯","🎳","⚽","🏀","🏈","⚾","🎾","🏐","🏉","🎱","🏓","🏸","⛳","🏹","🎣","🥊","🥋","⛸","🎿","🏂"]
  },
  {
    ad: "Semboller",
    emojiler: ["⭐","🌟","✨","⚡","🔥","💯","🎉","🎁","🎊","✅","❌","❓","❗","ℹ️","⚠️","♻️","🔔","🔕","🔒","🔓","🔑","❤","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣","💕","💞","💓","💗","💘","💝","☮","✝","☪","☸","✡","☯","🔺","🔻","🔸","🔹","🔶","🔷","◻","◼","⚪","⚫","🟥","🟧","🟨","🟩","🟦","🟪","🔄","⏩","⏪","⏭","⏮","⏏","⏸","⏹","⏺","©","®","™","〰","➰","➿","🔚","🔙","🔛","🔝","🔜","🆗","🆕","🆓","🆙","🆒","🆗","🔍","🔎","📝","📌","📍"]
  },
  {
    ad: "Yiyecek",
    emojiler: ["☕","🍵","🧃","🥤","🍺","🍻","🥂","🍷","🥃","🍸","🍹","🧋","🍩","🍪","🎂","🍰","🧁","🍫","🍬","🍭","🍿","🥨","🧀","🍕","🍔","🍟","🌭","🍳","🥞","🧇","🥓","🥩","🍗","🍖","🌮","🌯","🥗","🍜","🍝","🍣","🍱","🍤","🍚","🍘","🍥","🥠","🥮","🍢","🍡","🦪","🍲","🥗","🍎","🍐","🍊","🍋","🍌","🍉","🍇","🍓","🫐","🍈","🍒","🍑","🥭","🍍","🥥","🥝","🍅","🍆","🥑","🥦","🥬","🥒","🌶","🌽","🥕","🧄","🧅","🥔"]
  },
  {
    ad: "Doğa & Hayvan",
    emojiler: ["🌍","🌎","🌏","🌱","🌿","☘","🍀","🌵","🌴","🌳","🌲","🌸","🌻","🌹","🌷","🌺","🌾","🍁","🍂","🍃","🌊","🔥","❄","☃","⛄","🌈","⭐","✨","⚡","☀","🌤","⛅","🌥","🌦","☁","🌧","⛈","🌩","🌪","🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐽","🐸","🐵","🙈","🙉","🙊","🐒","🐔","🐧","🐦","🐤","🦆","🦅","🦉","🦇","🐺","🐗","🐴","🦄","🐝","🐛","🦋","🐌","🐞","🐜","🦂","🐢","🐍","🦎","🐙","🦑","🦐","🦀","🐡","🐠","🐟","🐬","🐳","🐋","🦈"]
  },
  {
    ad: "Bayrak",
    emojiler: ["🇹🇷","🇩🇪","🇺🇸","🇬🇧","🇫🇷","🇮🇹","🇪🇸","🇯🇵","🇨🇳","🇷🇺","🇸🇦","🇦🇪","🇳🇱","🇵🇱","🇸🇪","🇳🇴","🇩🇰","🇫🇮","🇨🇭","🇦🇹","🇧🇷","🇨🇦","🇦🇺","🇰🇷","🇮🇳","🇬🇷","🇵🇹","🇺🇦","🇮🇶","🇮🇷","🇸🇾","🇪🇬","🇲🇦","🇹🇳","🇩🇿"]
  }
];

/** Emoji seçici buton + açılır ızgara. `onSec` her seçimde çağrılır (popup açık kalır). */
export function EmojiSecici({ onSec, kucuk = false, baslik = "Emoji ekle" }: {
  onSec: (e: string) => void;
  kucuk?: boolean;
  baslik?: string;
}) {
  const [acik, setAcik] = useState(false);
  const [kat, setKat] = useState(0);
  const kutu = useRef<HTMLDivElement | null>(null);

  // Dışarı tıklayınca kapansın
  useEffect(() => {
    if (!acik) return;
    const disari = (e: MouseEvent) => {
      if (kutu.current && !kutu.current.contains(e.target as Node)) setAcik(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAcik(false); };
    document.addEventListener("mousedown", disari);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", disari);
      document.removeEventListener("keydown", esc);
    };
  }, [acik]);

  return (
    <div ref={kutu} className="relative inline-block">
      <button
        type="button"
        title={baslik}
        onClick={() => setAcik((v) => !v)}
        className={`grid place-items-center rounded-md border transition hover:bg-white ${
          kucuk ? "h-6 w-7 text-[13px]" : "h-7 w-8 text-sm"
        } ${acik ? "border-slate-900 bg-white" : "border-slate-300 bg-slate-50 text-slate-600"}`}
      >
        <Smile size={kucuk ? 13 : 15} />
      </button>
      {acik && (
        <div className="absolute left-0 top-8 z-50 w-[300px] rounded-xl border border-slate-200 bg-white p-2 shadow-2xl">
          <div className="mb-1.5 flex flex-wrap gap-1">
            {EMOJI_KATEGORILER.map((k, i) => (
              <button
                key={k.ad}
                type="button"
                onClick={() => setKat(i)}
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium transition ${
                  kat === i ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {k.ad}
              </button>
            ))}
          </div>
          <div className="grid max-h-[210px] grid-cols-8 gap-0.5 overflow-y-auto pr-1 sm:grid-cols-10">
            {EMOJI_KATEGORILER[kat].emojiler.map((e, i) => (
              <button
                key={e + i}
                type="button"
                title={e}
                onClick={() => onSec(e)}
                className="grid h-7 w-7 place-items-center rounded text-lg transition hover:bg-slate-100"
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Editör ---------------- */

type Props = {
  /** İçerik (HTML ya da eski markdown metni) */
  deger: string;
  degistir: (v: string) => void;
  minH?: number;
  /** Yazı ailesi (sans/serif/mono ya da seçilen font adı) — ana bileşenle senkron tutulur */
  yaziTipi?: string;
  setYaziTipi?: (v: string) => void;
  yaziBoyu?: number;
  setYaziBoyu?: (v: number) => void;
  /** Önizleme modu (opsiyonel; verilmezse düğme gizlenir) */
  onizleme?: boolean;
  setOnizleme?: (v: boolean) => void;
  /** Önizleme/çıktı için HTML üretici (markdown → HTML dönüşümü dâhil) */
  onizle?: (s: string) => string;
  onCtrlEnter?: () => void;
  placeholder?: string;
  /** Klavye kısayolu bilgisi (alt ipucu) */
  ipucu?: string;
};

const YAZI_AILELERI = [
  ["", "Yazı tipi"], ["sans", "Sans"], ["serif", "Serif"], ["mono", "Mono"],
  ["Arial", "Arial"], ["Calibri", "Calibri"], ["Georgia", "Georgia"],
  ["Times New Roman", "Times"], ["Verdana", "Verdana"], ["Courier New", "Courier"]
];
const YAZI_BOYUTLARI = [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
const BASLIKLAR = [["p", "Normal"], ["h1", "Başlık 1"], ["h2", "Başlık 2"], ["h3", "Başlık 3"]];

export function ZenginEditor({
  deger, degistir, minH = 220, yaziTipi = "sans", setYaziTipi, yaziBoyu = 16, setYaziBoyu,
  onizleme, setOnizleme, onizle, onCtrlEnter, placeholder, ipucu
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const gorselGiris = useRef<HTMLInputElement | null>(null);
  /** Son yayımlanan HTML — dışsal değişimleri (Temizle gibi) ayırt etmek için */
  const son = useRef<string>("");
  /** Düzenleyicideki son seçim — araç çubuğu tuşlarına basınca geri yüklenir */
  const kayitliAralik = useRef<Range | null>(null);
  const [aktif, setAktif] = useState<Record<string, boolean>>({});
  const [gorselYukleniyor, setGorselYukleniyor] = useState(false);

  /** Editöre odaklan; odak dışarıdaysa son seçimi geri yükle (seçim kaybolmasın) */
  const odakla = () => {
    const el = ref.current;
    if (!el) return;
    const sec = window.getSelection();
    const disarida = !sec || !sec.rangeCount || !el.contains(sec.getRangeAt(0).commonAncestorContainer);
    el.focus();
    if (disarida && kayitliAralik.current && sec) {
      try { sec.removeAllRanges(); sec.addRange(kayitliAralik.current); } catch { /* yoksay */ }
    }
  };

  // Dışarıdan gelen değer değişimini editöre uygula (odak yokken ya da sıfırlamada)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (deger !== son.current) {
      el.innerHTML = deger;
      son.current = deger;
    }
  }, [deger]);

  // Seçim durumunu izle (K/I/U düğmeleri aktif yansın + seçim kaydedilsin)
  useEffect(() => {
    const guncelle = () => {
      const el = ref.current;
      if (!el || document.activeElement !== el) return;
      const sec = document.getSelection();
      if (sec && sec.rangeCount && el.contains(sec.getRangeAt(0).commonAncestorContainer)) {
        kayitliAralik.current = sec.getRangeAt(0).cloneRange();
      }
      const oku = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
      setAktif({
        kalin: oku("bold"), italik: oku("italic"), cizili: oku("underline"),
        ustCizili: oku("strikeThrough"), sub: oku("subscript"), sup: oku("superscript"),
        sol: oku("justifyLeft"), orta: oku("justifyCenter"), sag: oku("justifyRight"),
        iki: oku("justifyFull"), madde: oku("insertUnorderedList"), numara: oku("insertOrderedList")
      });
    };
    document.addEventListener("selectionchange", guncelle);
    return () => document.removeEventListener("selectionchange", guncelle);
  }, []);

  const yayimla = () => {
    const el = ref.current;
    if (!el) return;
    son.current = el.innerHTML;
    degistir(el.innerHTML);
  };

  const komut = (cmd: string, deger2?: string) => {
    const el = ref.current;
    if (!el) return;
    odakla();
    try { document.execCommand("styleWithCSS", false, "true"); } catch { /* yoksay */ }
    try { document.execCommand(cmd, false, deger2); } catch { /* yoksay */ }
    yayimla();
  };

  /** Yazı boyutu: execCommand'ın 1-7 aralığı yerine piksel değer yazar */
  const boyutUygula = (px: number) => {
    const el = ref.current;
    if (!el) return;
    odakla();
    try { document.execCommand("styleWithCSS", false, "false"); } catch { /* yoksay */ }
    try { document.execCommand("fontSize", false, "7"); } catch { /* yoksay */ }
    el.querySelectorAll('font[size="7"]').forEach((f) => {
      const s = document.createElement("span");
      s.style.fontSize = `${px}px`;
      while (f.firstChild) s.appendChild(f.firstChild);
      f.replaceWith(s);
    });
    // styleWithCSS modunda üretilen büyük/küçük etiketleri de piksele çevir
    el.querySelectorAll("span").forEach((s) => {
      const eski = s.style.fontSize;
      if (eski && ["xx-small", "x-small", "small", "medium", "large", "x-large", "xx-large"].includes(eski)) {
        const harita: Record<string, number> = { "xx-small": 9, "x-small": 10, small: 12, medium: 14, large: 18, "x-large": 24, "xx-large": 32 };
        s.style.fontSize = `${px || harita[eski]}px`;
      }
    });
    yayimla();
  };

  const baslikUygula = (tag: string) => {
    const el = ref.current;
    if (!el) return;
    odakla();
    const sarmala = (t: string) => {
      try { document.execCommand("styleWithCSS", false, "false"); } catch { /* yoksay */ }
      try { document.execCommand("formatBlock", false, t); return true; } catch { return false; }
    };
    if (!sarmala(`<${tag}>`)) sarmala(tag);
    yayimla();
  };

  const baglantiEkle = () => {
    const el = ref.current;
    if (!el) return;
    const secim = window.getSelection();
    let seciliMetin = secim ? secim.toString().trim() : "";
    if (!seciliMetin && kayitliAralik.current) {
      try { seciliMetin = kayitliAralik.current.toString().trim(); } catch { /* yoksay */ }
    }
    const url = prompt("Bağlantı adresi (https://…):", "https://");
    if (!url) return;
    const guvenli = /^(https?:|mailto:|tel:|#)/i.test(url.trim()) ? url.trim() : "https://" + url.trim();
    odakla();
    if (seciliMetin) {
      komut("createLink", guvenli);
    } else {
      try {
        document.execCommand("insertHTML", false, `<a href="${guvenli.replace(/"/g, "&quot;")}">${guvenli}</a>`);
      } catch { /* yoksay */ }
      yayimla();
    }
  };

  const gorselEkle = async (dosya: File | null | undefined) => {
    if (!dosya) return;
    const el = ref.current;
    if (!el) return;
    setGorselYukleniyor(true);
    try {
      const veri = await gorselVeri(dosya);
      odakla();
      try {
        document.execCommand("insertHTML", false,
          `<img src="${veri}" alt="${dosya.name.replace(/"/g, "")}" style="max-width:100%;border-radius:8px;margin:4px 0" />`);
      } catch { el.insertAdjacentHTML("beforeend", `<img src="${veri}" style="max-width:100%" />`); }
      yayimla();
    } catch (e) {
      alert((e as Error).message || "Görsel eklenemedi.");
    } finally {
      setGorselYukleniyor(false);
      if (gorselGiris.current) gorselGiris.current.value = "";
    }
  };

  const emojiSec = (e: string) => {
    const el = ref.current;
    if (!el) return;
    odakla();
    try { document.execCommand("insertText", false, e); } catch { /* yoksay */ }
    yayimla();
  };

  /** Word/not defteri yapıştırmalarını temiz tut: HTML varsa temizle, yoksa düz metin */
  const yapistir = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData("text/html");
    const metin = e.clipboardData.getData("text/plain");
    e.preventDefault();
    const el = ref.current;
    if (!el) return;
    if (html) {
      try { document.execCommand("insertHTML", false, temizHtml(html)); }
      catch { document.execCommand("insertText", false, metin); }
    } else {
      document.execCommand("insertText", false, metin);
    }
    yayimla();
  };

  const tus = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && onCtrlEnter) {
      e.preventDefault();
      onCtrlEnter();
    }
  };

  const sinif = `zengin-ic rounded-[9px] border border-slate-200 bg-white px-4 py-3 leading-relaxed outline-none focus:border-slate-400 ${
    yaziTipi === "serif" ? "font-serif" : yaziTipi === "mono" ? "font-mono" : "font-sans"
  }`;

  /* Önizleme modu */
  if (onizleme && setOnizleme && onizle) {
    const bos = () => { /* önizlemede komut yok */ };
    return (
      <div className="space-y-2">
        <AracCubugu
          onizleme onizlemeDegistir={() => setOnizleme(false)}
          yaziTipi={yaziTipi} yaziBoyu={yaziBoyu}
          onKomut={bos} onBoyut={bos} onBaslik={bos} onBaglanti={bos}
          onGorsel={bos} onEmoji={bos}
        />
        <div
          className={sinif}
          style={{ fontSize: yaziBoyu, minHeight: minH }}
          dangerouslySetInnerHTML={{ __html: onizle(deger) || '<span style="color:#cbd5e1">Önizle için yazı gir…</span>' }}
        />
        {ipucu && <p className="text-[11px] text-slate-400">{ipucu}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <AracCubugu
        yaziTipi={yaziTipi} setYaziTipi={setYaziTipi} yaziBoyu={yaziBoyu} setYaziBoyu={setYaziBoyu}
        onizleme={!!onizleme} onizlemeDegistir={setOnizleme ? () => setOnizleme(true) : undefined}
        aktif={aktif}
        onKomut={komut}
        onBoyut={boyutUygula}
        onBaslik={baslikUygula}
        onBaglanti={baglantiEkle}
        onGorsel={() => gorselGiris.current?.click()}
        onEmoji={emojiSec}
        gorselYukleniyor={gorselYukleniyor}
      />
      <input
        ref={gorselGiris}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void gorselEkle(e.target.files?.[0])}
      />
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-ph={placeholder || "Yaz…"}
        onInput={yayimla}
        onPaste={yapistir}
        onKeyDown={tus}
        className={`${sinif} zengin-yazi [&:empty:before]:pointer-events-none [&:empty:before]:content-[attr(data-ph)] [&:empty:before]:text-slate-400`}
        style={{ fontSize: yaziBoyu, minHeight: minH }}
      />
      {ipucu && <p className="text-[11px] text-slate-400">{ipucu}</p>}
    </div>
  );
}

/* ---------------- Şerit araç çubuğu ---------------- */

function AracCubugu({
  yaziTipi, setYaziTipi, yaziBoyu, setYaziBoyu, onizleme, onizlemeDegistir, aktif, onKomut, onBoyut, onBaslik,
  onBaglanti, onGorsel, onEmoji, gorselYukleniyor
}: {
  yaziTipi: string;
  setYaziTipi?: (v: string) => void;
  yaziBoyu: number;
  setYaziBoyu?: (v: number) => void;
  onizleme?: boolean;
  onizlemeDegistir?: () => void;
  aktif?: Record<string, boolean>;
  onKomut: (c: string, v?: string) => void;
  onBoyut: (px: number) => void;
  onBaslik: (tag: string) => void;
  onBaglanti: () => void;
  onGorsel: () => void;
  onEmoji: (e: string) => void;
  gorselYukleniyor?: boolean;
}) {
  const [renk, setRenk] = useState("#111827");
  const [vurgu, setVurgu] = useState("#fde047");

  const D = ({ on, baslik, children, tıkla }: { on?: boolean; baslik: string; children: React.ReactNode; tıkla: () => void }) => (
    <button
      type="button"
      title={baslik}
      // Seçimin kaybolmaması için fare basısını engelle
      onMouseDown={(e) => e.preventDefault()}
      onClick={tıkla}
      className={`grid h-7 min-w-[28px] place-items-center rounded-md border px-1 text-[12.5px] transition ${
        on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-white"
      }`}
    >
      {children}
    </button>
  );

  const ayir = <span className="mx-1 h-5 w-px bg-slate-200" />;

  return (
    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
      {/* Yazı ailesi + boyut */}
      <select
        title="Yazı tipi"
        value={YAZI_AILELERI.some(([v]) => v === yaziTipi) ? yaziTipi : ""}
        onChange={(e) => {
          if (!e.target.value) return;
          onKomut("fontName", e.target.value);
          setYaziTipi?.(e.target.value);
        }}
        className="h-7 rounded-md border border-slate-300 bg-white px-1 text-[11.5px] text-slate-700 outline-none"
      >
        {YAZI_AILELERI.map(([v, t]) => <option key={t} value={v}>{t}</option>)}
      </select>
      <select
        title="Yazı boyutu"
        value={yaziBoyu}
        onChange={(e) => {
          const px = Number(e.target.value);
          onBoyut(px);
          setYaziBoyu?.(px);
        }}
        className="h-7 rounded-md border border-slate-300 bg-white px-1 text-[11.5px] text-slate-700 outline-none"
      >
        {YAZI_BOYUTLARI.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      {ayir}
      {/* Temel biçimler */}
      <D on={aktif?.kalin} baslik="Kalın (Ctrl+B)" tıkla={() => onKomut("bold")}><b>K</b></D>
      <D on={aktif?.italik} baslik="İtalik (Ctrl+I)" tıkla={() => onKomut("italic")}><i>I</i></D>
      <D on={aktif?.cizili} baslik="Altı çizili (Ctrl+U)" tıkla={() => onKomut("underline")}><u>U</u></D>
      <D on={aktif?.ustCizili} baslik="Üstü çizili" tıkla={() => onKomut("strikeThrough")}><s>S</s></D>
      <D on={aktif?.sub} baslik="Alt simge" tıkla={() => onKomut("subscript")}>x₂</D>
      <D on={aktif?.sup} baslik="Üst simge" tıkla={() => onKomut("superscript")}>x²</D>
      {ayir}
      {/* Renk + vurgu */}
      <label title="Metin rengi" className="grid h-7 cursor-pointer place-items-center rounded-md border border-slate-300 bg-white px-1">
        <span className="flex items-center gap-0.5 text-[12.5px] text-slate-700">
          A <span className="inline-block h-2.5 w-4 rounded-sm border border-slate-300" style={{ background: renk }} />
        </span>
        <input
          type="color"
          value={renk}
          className="absolute h-0 w-0 opacity-0"
          onChange={(e) => { setRenk(e.target.value); onKomut("foreColor", e.target.value); }}
        />
      </label>
      <label title="Vurgu rengi" className="grid h-7 cursor-pointer place-items-center rounded-md border border-slate-300 bg-white px-1">
        <Highlighter size={14} style={{ color: vurgu }} className="text-slate-700" />
        <input
          type="color"
          value={vurgu}
          className="absolute h-0 w-0 opacity-0"
          onChange={(e) => {
            setVurgu(e.target.value);
            try { document.execCommand("styleWithCSS", false, "true"); } catch { /* yoksay */ }
            let oldu = false;
            try { oldu = document.execCommand("hiliteColor", false, e.target.value); } catch { /* yoksay */ }
            if (!oldu) { try { document.execCommand("backColor", false, e.target.value); } catch { /* yoksay */ } }
          }}
        />
      </label>
      {ayir}
      {/* Başlık */}
      <select
        title="Başlık düzeyi"
        defaultValue="p"
        onChange={(e) => onBaslik(e.target.value)}
        className="h-7 rounded-md border border-slate-300 bg-white px-1 text-[11.5px] text-slate-700 outline-none"
      >
        {BASLIKLAR.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {ayir}
      {/* Hizalama */}
      <D on={aktif?.sol} baslik="Sola hizala" tıkla={() => onKomut("justifyLeft")}><AlignLeft size={14} /></D>
      <D on={aktif?.orta} baslik="Ortala" tıkla={() => onKomut("justifyCenter")}><AlignCenter size={14} /></D>
      <D on={aktif?.sag} baslik="Sağa hizala" tıkla={() => onKomut("justifyRight")}><AlignRight size={14} /></D>
      <D on={aktif?.iki} baslik="İki yana yasla" tıkla={() => onKomut("justifyFull")}><AlignJustify size={14} /></D>
      {ayir}
      {/* Liste + girinti */}
      <D on={aktif?.madde} baslik="Madde işaretli liste" tıkla={() => onKomut("insertUnorderedList")}><List size={14} /></D>
      <D on={aktif?.numara} baslik="Numaralı liste" tıkla={() => onKomut("insertOrderedList")}><ListOrdered size={14} /></D>
      <D baslik="Girintiyi artır" tıkla={() => onKomut("indent")}><IndentIncrease size={14} /></D>
      <D baslik="Girintiyi azalt" tıkla={() => onKomut("outdent")}><IndentDecrease size={14} /></D>
      {ayir}
      {/* Ekleme */}
      <D baslik={gorselYukleniyor ? "Görsel yükleniyor…" : "Görsel ekle"} tıkla={onGorsel}>
        <ImageIcon size={14} className={gorselYukleniyor ? "animate-pulse" : ""} />
      </D>
      <EmojiSecici onSec={onEmoji} kucuk />
      <D baslik="Bağlantı" tıkla={onBaglanti}><Link2 size={14} /></D>
      {ayir}
      {/* Geri al / temizle */}
      <D baslik="Geri al (Ctrl+Z)" tıkla={() => onKomut("undo")}><Undo2 size={14} /></D>
      <D baslik="İleri al (Ctrl+Y)" tıkla={() => onKomut("redo")}><Redo2 size={14} /></D>
      <D baslik="Biçimlendirmeyi temizle" tıkla={() => onKomut("removeFormat")}><Eraser size={14} /></D>
      {onizlemeDegistir && (
        <>
          {ayir}
          <D baslik="Önizle" tıkla={onizlemeDegistir}>{onizleme ? <Pencil size={14} /> : <Eye size={14} />}</D>
        </>
      )}
    </div>
  );
}
