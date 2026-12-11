"use client";

import { useMemo, useRef, useState } from "react";
import type { Tablo } from "../lib/store";
import { formulluMu, sayiBicim, sayiyeCevir, sutunHarfi, tabloGosterim, tabloNormalle } from "../lib/tablo";
import { Btn, inp } from "./ui";

type Ed = { s: number; c: number };

const HUCRE_SINIF =
  "w-[120px] rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] outline-none transition hover:border-slate-200 focus:border-slate-900 focus:bg-white";

/**
 * Düzenleyici: satır/sütun ekleme-çıkarma, formül çubuğu ve Excel benzeri ızgara.
 * Hücreler hesaplanmış değeri gösterir; yazarken o hücrenin ham (formüllü) içeriği görünür.
 */
export function TabloEditor({
  tablo,
  degistir,
  sil
}: {
  tablo: Tablo;
  degistir: (t: Tablo) => void;
  sil?: () => void;
}) {
  const t = useMemo(() => tabloNormalle(tablo), [tablo]);
  const gosterim = useMemo(() => tabloGosterim(t), [t]);
  const [odak, setOdak] = useState<Ed | null>(null);
  const [yaziyor, setYaziyor] = useState<Ed | null>(null);
  const [formul, setFormul] = useState("");
  const kapRef = useRef<HTMLDivElement | null>(null);

  const ham = (s: number, c: number) => t.hucreler[s]?.[c] ?? "";

  const yaz = (s: number, c: number, metin: string) => {
    const hucreler = t.hucreler.map((satir, i) =>
      i === s ? satir.map((h, j) => (j === c ? metin : h)) : satir
    );
    degistir({ ...t, hucreler });
    if (odak && odak.s === s && odak.c === c) setFormul(metin);
  };

  const hucreyeGit = (s: number, c: number) => {
    const el = kapRef.current?.querySelector<HTMLInputElement>(`[data-hucre="${s}:${c}"]`);
    if (!el) return;
    el.focus();
    el.select();
  };

  const seciliSatir = odak?.s ?? -1;
  const seciliSutun = odak?.c ?? -1;

  const satirEkle = () => degistir({ ...t, hucreler: [...t.hucreler, Array(t.sutunlar.length).fill("")] });
  const sutunEkle = () =>
    degistir({
      ...t,
      sutunlar: [...t.sutunlar, ""],
      hucreler: t.hucreler.map((satir) => [...satir, ""])
    });
  const satirSil = () => {
    if (seciliSatir < 0 || t.hucreler.length <= 1) return;
    degistir({ ...t, hucreler: t.hucreler.filter((_, i) => i !== seciliSatir) });
    setOdak(null);
    setFormul("");
  };
  const sutunSil = () => {
    if (seciliSutun < 0 || t.sutunlar.length <= 1) return;
    degistir({
      ...t,
      sutunlar: t.sutunlar.filter((_, j) => j !== seciliSutun),
      hucreler: t.hucreler.map((satir) => satir.filter((_, j) => j !== seciliSutun))
    });
    setOdak(null);
    setFormul("");
  };

  const sayisalMi = (deger: string) => deger !== "" && sayiyeCevir(deger) !== null;

  return (
    <div ref={kapRef} className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Başlık çubuğu */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-2 py-2">
        <span className="text-xs font-semibold text-slate-600">📊 Tablo</span>
        <input
          className={`${inp} max-w-[220px] px-2 py-1 text-xs`}
          placeholder="Tablo adı (ör: Aylık Giderler)"
          value={t.ad || ""}
          onChange={(e) => degistir({ ...t, ad: e.target.value })}
        />
        <span className="ml-auto flex flex-wrap gap-1.5">
          <Btn kucuk ghost onClick={satirEkle}>+ Satır</Btn>
          <Btn kucuk ghost onClick={sutunEkle}>+ Sütun</Btn>
          <Btn kucuk ghost disabled={seciliSatir < 0 || t.hucreler.length <= 1} onClick={satirSil}>
            Satır sil
          </Btn>
          <Btn kucuk ghost disabled={seciliSutun < 0 || t.sutunlar.length <= 1} onClick={sutunSil}>
            Sütun sil
          </Btn>
          {sil && (
            <Btn kucuk tehlike onClick={sil}>
              🗑 Tabloyu kaldır
            </Btn>
          )}
        </span>
      </div>

      {/* Formül çubuğu */}
      <div className="flex items-center gap-2 border-b border-slate-100 px-2 py-1.5">
        <span className="w-14 shrink-0 rounded-md bg-slate-100 px-1.5 py-1 text-center text-[11px] font-semibold text-slate-500">
          {odak ? `${sutunHarfi(odak.c)}${odak.s + 1}` : "—"}
        </span>
        <input
          className={`${inp} py-1 font-mono text-xs`}
          placeholder="Hücreye değer veya formül yaz (ör: =TOPLA(A1:A3))"
          value={formul}
          disabled={!odak}
          onChange={(e) => {
            setFormul(e.target.value);
            if (odak) yaz(odak.s, odak.c, e.target.value);
          }}
        />
      </div>

      {/* Izgara */}
      <div className="overflow-x-auto p-2">
        <table className="border-collapse">
          <thead>
            <tr>
              <th className="w-9 border-b border-r border-slate-200 bg-slate-50" />
              {t.sutunlar.map((_, j) => (
                <th
                  key={j}
                  className="border-b border-r border-slate-200 bg-slate-50 px-2 py-1 text-center text-[11px] font-semibold text-slate-500 last:border-r-0"
                >
                  {sutunHarfi(j)}
                </th>
              ))}
            </tr>
            <tr>
              <th className="border-b border-r border-slate-200 bg-slate-50 text-center text-[11px] font-normal text-slate-400">
                #
              </th>
              {t.sutunlar.map((h, j) => (
                <th key={j} className="border-b border-r border-slate-200 bg-slate-50 p-1 last:border-r-0">
                  <input
                    className="w-[112px] rounded-md border border-transparent bg-transparent px-1.5 py-1 text-center text-[12px] font-semibold text-slate-700 outline-none transition hover:border-slate-200 focus:border-slate-900 focus:bg-white"
                    placeholder={`Sütun ${j + 1}`}
                    value={h}
                    onChange={(e) =>
                      degistir({ ...t, sutunlar: t.sutunlar.map((x, i) => (i === j ? e.target.value : x)) })
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.hucreler.map((satir, s) => (
              <tr key={s}>
                <td className="border-b border-r border-slate-200 bg-slate-50 text-center text-[11px] text-slate-400">
                  {s + 1}
                </td>
                {t.sutunlar.map((_, c) => {
                  const acik = yaziyor?.s === s && yaziyor?.c === c;
                  const deger = acik ? ham(s, c) : gosterim[s]?.[c] ?? "";
                  const hata = deger.startsWith("#");
                  return (
                    <td key={c} className="border-b border-r border-slate-200 p-0.5 last:border-r-0">
                      <input
                        data-hucre={`${s}:${c}`}
                        title={formulluMu(ham(s, c)) ? ham(s, c) : undefined}
                        value={deger}
                        onFocus={() => {
                          setOdak({ s, c });
                          setFormul(ham(s, c));
                          setYaziyor({ s, c });
                        }}
                        onBlur={() => setYaziyor(null)}
                        onChange={(e) => yaz(s, c, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const yon = e.shiftKey ? -1 : 1;
                            hucreyeGit(Math.min(Math.max(s + yon, 0), t.hucreler.length - 1), c);
                          }
                        }}
                        className={`${HUCRE_SINIF} ${
                          hata ? "text-red-600" : !acik && sayisalMi(deger) ? "text-right tabular-nums" : "text-left"
                        } ${formulluMu(ham(s, c)) && !acik ? "bg-sky-50/70 font-medium text-sky-800" : ""}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
        <b className="text-slate-600">Formüller:</b> <code className="rounded bg-slate-100 px-1">=TOPLA(A1:A5)</code> ·{" "}
        <code className="rounded bg-slate-100 px-1">=ORTALAMA(B1:B4)</code> ·{" "}
        <code className="rounded bg-slate-100 px-1">=B2*C2</code> ·{" "}
        <code className="rounded bg-slate-100 px-1">=EĞER(C2&gt;=100;&quot;uygun&quot;;&quot;pahalı&quot;)</code> ·{" "}
        <code className="rounded bg-slate-100 px-1">=MAKS(A1:A9)</code>
        <br />
        Fonksiyonlar: TOPLA, ORTALAMA, MIN, MAKS, SAY, YUVARLA, TAMSAYI, ABS, KAREKOK, EĞER, VE, VEYA — argümanları{" "}
        <b>noktalı virgülle</b> ayırın, ondalık için <b>virgül</b> kullanın (ör: 12,5). Enter ile aşağı, Shift+Enter ile
        yukarı geçilir.
      </div>
    </div>
  );
}

/** Notun içinde salt okunur tablo görünümü (hesaplanmış değerlerle). */
export function TabloGorunum({ tablo }: { tablo: Tablo }) {
  const t = useMemo(() => tabloNormalle(tablo), [tablo]);
  const gosterim = useMemo(() => tabloGosterim(t), [t]);

  /** Her sütunun sayısal toplamı (sayı olan hücreler) */
  const sutunToplamlari = useMemo(() => {
    return t.sutunlar.map((_, c) => {
      let toplam = 0;
      var varSayi = false;
      for (let s = 0; s < t.hucreler.length; s++) {
        const v = sayiyeCevir(gosterim[s]?.[c] ?? "");
        if (v !== null) { toplam += v; varSayi = true; }
      }
      return varSayi ? toplam : null;
    });
  }, [t, gosterim]);
  const baskaSayiVar = sutunToplamlari.some((x) => x !== null);

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
      {t.ad && (
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
          📊 {t.ad}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className="w-9 border-b border-r border-slate-200 bg-slate-50" />
              {t.sutunlar.map((h, j) => (
                <th
                  key={j}
                  className="border-b border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-left text-xs font-semibold text-slate-600 last:border-r-0"
                >
                  {h || sutunHarfi(j)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.hucreler.map((satir, s) => (
              <tr key={s}>
                <td className="border-b border-r border-slate-100 bg-slate-50 text-center text-[11px] text-slate-400">
                  {s + 1}
                </td>
                {t.sutunlar.map((_, c) => {
                  const ham = satir[c] ?? "";
                  const deger = gosterim[s]?.[c] ?? "";
                  const hata = deger.startsWith("#");
                  const sayisal = !formulluMu(ham) && sayiyeCevir(deger) !== null;
                  return (
                    <td
                      key={c}
                      title={formulluMu(ham) ? ham : undefined}
                      className={`border-b border-r border-slate-100 px-2 py-1.5 last:border-r-0 ${
                        hata ? "text-red-600" : sayisal ? "text-right tabular-nums" : "text-left"
                      } ${formulluMu(ham) ? "bg-sky-50/60 font-medium text-sky-800" : ""}`}
                    >
                      {deger}
                    </td>
                  );
                })}
              </tr>
            ))}
            {/* Altta sabit toplam satırı */}
            {baskaSayiVar && (
              <tr className="bg-slate-100 font-semibold border-t-2 border-slate-300">
                <td className="border-b border-r border-slate-100 px-2 py-1.5 text-right text-[11px] text-slate-600">Toplam</td>
                {t.sutunlar.map((_, c) => {
                  const toplam = sutunToplamlari[c];
                  return (
                    <td key={c} className={`border-b border-r border-slate-100 px-2 py-1.5 last:border-r-0 text-right tabular-nums text-[11px] text-slate-600`}>
                      {toplam !== null ? sayiBicim(toplam) : "—"}
                    </td>
                  );
                })}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
