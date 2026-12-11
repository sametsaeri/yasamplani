"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Db, Journal, Ledger, Account, Note, NotEki, Plan, Task, Tablo, Tx } from "../lib/store";
import { bugun, para, trh, uid } from "../lib/format";
import { kalanEtiket, yaklasanOdemeler } from "../lib/hatirlatici";
import { Alan, Baslik, Bos, Btn, Card, Cubuk, Modal, SilBtn, inp } from "./ui";
import { TabloEditor, TabloGorunum } from "./Tablo";
import { tabloGosterim } from "../lib/tablo";
import { ZenginEditor, EmojiSecici } from "./ZenginEditor";
import {
  boyutFmt, bosHtmlMi, duzMetin, gorselVeri, htmlIndir, htmlMi, pdfYazdir, temizHtml, txtIndir, wordIndir
} from "../lib/zengin";

type Props = { db: Db; setDb: (u: (d: Db) => Db) => void };
const AY_AD = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const GUN_AD = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];

/** Bir günün/ayın plan tamamlanma özeti */
function planOzet(liste: Plan[]) {
  const toplam = liste.length;
  const biten = liste.filter((p) => p.done).length;
  return { toplam, biten, yuzde: toplam ? Math.round((biten / toplam) * 100) : 0 };
}

/** Tek plan satırı: ✓ tamamla + sil + düzenle */
function PlanSatir({
  p, tikla, sil, duzenle, setDb, sinif = "border-b border-slate-100 py-2 text-sm"
}: { p: Plan; tikla: () => void; sil: () => void; duzenle: () => void; setDb: (u: (d: Db) => Db) => void; sinif?: string }) {
  const [edit, setEdit] = useState(false);
  const [yeni, setYeni] = useState(p.text);
  useEffect(() => { setYeni(p.text); }, [p.text]);
  if (!edit) {
    return (
      <div className={`flex items-center gap-2 ${sinif}`}>
        <button type="button" onClick={tikla} aria-pressed={!!p.done} aria-label={p.done ? "Tamamlandı işaretini kaldır" : "Tamamlandı olarak işaretle"} title={p.done ? "Tamamlandı — tıklayınca geri alınır" : "Tamamlandı olarak işaretle"} className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border text-[11px] leading-none transition ${p.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white text-transparent hover:border-slate-900"}`}>✓</button>
        <span className={`min-w-0 flex-1 ${p.done ? "text-slate-400 line-through" : ""}`}>
          {p.saat ? <b>{p.saat}{p.bitis ? ` — ${p.bitis}` : ""} </b> : null}
          {p.text}
          {p.bitis && p.sureDakika != null && <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">{sureMetin(p.sureDakika)}</span>}
        </span>
        <button className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Düzenle" onClick={duzenle}>✎</button>
        <SilBtn onClick={sil} />
      </div>
    );
  }
  return (
    <div className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 ${sinif}`}>
      <input type="text" value={yeni} onChange={(e) => setYeni(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { setEdit(false); setDb((d) => ({ ...d, plans: d.plans.map((x) => (x.id === p.id ? { ...x, text: yeni } : x)) })); } else if (e.key === "Escape") setEdit(false); }} className="flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm" />
      <Btn kucuk ghost onClick={() => { setEdit(false); setYeni(p.text); }}>✕</Btn>
      <Btn kucuk onClick={() => { setEdit(false); setDb((d) => ({ ...d, plans: d.plans.map((x) => (x.id === p.id ? { ...x, text: yeni } : x)) })); }}>✓</Btn>
    </div>
  );
}

/**
 * Not metnini kart/önizleme HTML'ine çevirir:
 *  - zengin HTML ise (yeni kayıtlar) güvenli biçimde temizler
 *  - eski markdown metni ise (geçmiş kayıtlar) biçimlendiriciye sokar
 */
export function notHtml(s: string): string {
  return htmlMi(s) ? temizHtml(s) : onizleHtml(s || "");
}

/** Tabloyu çıktı (Word/PDF/HTML/TXT) için gerçek HTML tabloya çevirir; formüller hesaplanmış değeriyle yazılır */
function tabloHtml(t: Tablo): string {
  const goz = (v: string) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const satirlar = tabloGosterim(t);
  const bas = t.sutunlar.map((s) => `<th>${goz(s)}</th>`).join("");
  const gov = satirlar.map((r) => `<tr>${r.map((h) => `<td>${goz(h)}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${bas}</tr></thead><tbody>${gov}</tbody></table>`;
}

/** Notun dışa aktarılacak tam HTML'i: metin + tablolar */
export function notCiktiHtml(n: Note): string {
  return notHtml(n.text) + (n.tablolar || []).map(tabloHtml).join("");
}

/** Hızlı konu önerileri — nota tek tıkla konu (liste) seçimi */
export const KONU_ONERILERI = ["Finans", "Ev işleri", "Sağlık", "İş", "Eğitim", "Kişisel", "Alışveriş", "Fikirler"];

/** Dosyayı data-URL'e çevirir (görsel olmayan ekler için) */
function dosyaDataUrl(f: File): Promise<string> {
  return new Promise((coz, hata) => {
    const r = new FileReader();
    r.onerror = () => hata(new Error("Dosya okunamadı."));
    r.onload = () => coz(String(r.result || ""));
    r.readAsDataURL(f);
  });
}

/** Markdown benzeri basit biçimlendirme önizlemesi (günlük + notlar) */
export function onizleHtml(s: string): string {
  return s
    .split("\n")
    .map((satir) => {
      let t = satir
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/_(.+?)_/g, "<u>$1</u>")
        .replace(/`(.+?)`/g, '<code class="rounded bg-slate-100 px-1">$1</code>');
      t = t.replace(/(^|[^*])\*([^*]+)\*/g, "$1<i>$2</i>");
      t = t.replace(/^### (.*)$/, '<b class="text-[15px]">$1</b>')
        .replace(/^## (.*)$/, '<b class="text-[17px]">$1</b>')
        .replace(/^# (.*)$/, '<b class="text-[19px]">$1</b>')
        .replace(/^- (.*)$/, "•&nbsp;&nbsp;$1");
      return `<div class="mb-1">${t || "&nbsp;"}</div>`;
    })
    .join("");
}

export const YAZI_TIPI: Record<string, string> = { sans: "font-sans", serif: "font-serif", mono: "font-mono" };

/** "3/5 tamamlandı · %60" + ilerleme çubuğu */
function PlanIlerleme({ ozet, sag = true }: { ozet: { toplam: number; biten: number; yuzde: number }; sag?: boolean }) {
  if (!ozet.toplam) return null;
  return (
    <div className="mb-2">
      {sag && (
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className={ozet.biten === ozet.toplam ? "font-medium text-emerald-600" : "text-slate-500"}>
            {ozet.biten}/{ozet.toplam} tamamlandı
          </span>
          <span className={ozet.yuzde === 100 ? "font-medium text-emerald-600" : "text-slate-400"}>%{ozet.yuzde}</span>
        </div>
      )}
      <Cubuk yuzde={ozet.yuzde} ton={ozet.yuzde === 100 ? "" : "uyari"} />
    </div>
  );
}

export function ZamanView({ db, setDb }: Props) {
  const simdi = new Date();
  const [yil, setYil] = useState(simdi.getFullYear());
  const [ay, setAy] = useState(simdi.getMonth());
  const [secili, setSecili] = useState(bugun());
  // F5/Yenile'de seçili sekme korunur
  const [mod, setMod] = useState<"gunluk" | "saatlik" | "haftalik" | "aylik" | "takvim">(() => {
    if (typeof window === "undefined") return "gunluk";
    let v: string | null = null;
    try { v = sessionStorage.getItem("hp-zaman-sekme"); } catch { /* yoksay */ }
    return v === "gunluk" || v === "saatlik" || v === "haftalik" || v === "aylik" || v === "takvim" ? v : "gunluk";
  });
  useEffect(() => {
    try { sessionStorage.setItem("hp-zaman-sekme", mod); } catch { /* yoksay */ }
  }, [mod]);
  const [metin, setMetin] = useState("");
  const [saat, setSaat] = useState("");
  /** Bitiş saati (saat aralığı) */
  const [bitisSaat, setBitisSaat] = useState("");
  const [planSablonAd, setPlanSablonAd] = useState("");
  const [planSablonSec, setPlanSablonSec] = useState("");

  const pad = (n: number) => String(n).padStart(2, "0");
  const isoYerel = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ilk = new Date(yil, ay, 1);
  const bas = (ilk.getDay() + 6) % 7;
  const gunSay = new Date(yil, ay + 1, 0).getDate();
  const planSay = (t: string) => db.plans.filter((p) => p.date === t).length;
  const gunPlan = db.plans.filter((p) => p.date === secili);
  const gunBoyu = gunPlan.filter((p) => !p.saat);

  const ekle = (tarih?: string, saatDeger?: string) => {
    if (!metin.trim()) return alert("Plan yaz.");
    const t = tarih || secili;
    const basSaat = saatDeger ?? saat;
    setDb((d) => ({
      ...d,
      plans: [...d.plans, {
        id: uid(), date: t, text: metin.trim(),
        saat: basSaat, bitis: bitisSaat || undefined,
        sureDakika: sureHesapla(basSaat, bitisSaat)
      }]
    }));
    setMetin("");
    setBitisSaat("");
  };

  const silPlan = (id: string) => setDb((d) => ({ ...d, plans: d.plans.filter((x) => x.id !== id) }));
  const planSablonKaydet = () => {
    const ad = planSablonAd.trim();
    if (!ad) return;
    const planlar = gunPlan.filter((p) => p.saat).map((p) => ({ text: p.text, saat: p.saat, bitis: p.bitis, sureDakika: p.sureDakika }));
    if (planlar.length === 0) return alert("Bu gün için plan yok.");
    setDb((d) => ({ ...d, planSablonlari: [...d.planSablonlari, { id: uid(), ad, planlar }] }));
    setPlanSablonAd("");
  };
  const planSablonUygula = (id: string, hedefTarih: string) => {
    const s = db.planSablonlari.find((x) => x.id === id);
    if (!s) return;
    setDb((d) => ({
      ...d,
      plans: [...d.plans, ...s.planlar.map((p) => ({ id: uid(), date: hedefTarih, text: p.text, saat: p.saat, bitis: p.bitis, sureDakika: p.sureDakika }))]
    }));
    setPlanSablonSec("");
  };
  const planSablonSil = (id: string) => {
    if (!confirm("Plan şablonu silinsin mi?")) return;
    setDb((d) => ({ ...d, planSablonlari: d.planSablonlari.filter((x) => x.id !== id) }));
  };
  /** Planı tamamlandı / tamamlanmadı yapar (tek tuş, geri alınabilir) */
  const planTikla = (id: string) =>
    setDb((d) => ({ ...d, plans: d.plans.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) }));
  const planBiten = (t: string) => db.plans.filter((p) => p.date === t && p.done).length;
  const gunOzet = planOzet(gunPlan);
  const ayOzet = planOzet(db.plans.filter((p) => p.date.startsWith(`${yil}-${pad(ay + 1)}-`)));

  const SAATLER = Array.from({ length: 18 }).map((_, i) => pad(i + 6));
  const saatlik: Record<string, typeof db.plans> = {};
  SAATLER.forEach((h) => { saatlik[h] = gunPlan.filter((p) => (p.saat || "").slice(0, 2) === h); });

  const haftaBas = new Date(secili + "T12:00:00");
  haftaBas.setDate(haftaBas.getDate() - ((haftaBas.getDay() + 6) % 7));
  const haft = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(haftaBas);
    d.setDate(haftaBas.getDate() + i);
    return isoYerel(d);
  });
  const gunlere: Record<string, typeof db.plans> = {};
  haft.forEach((t) => { gunlere[t] = db.plans.filter((p) => p.date === t); });
  const haftaKaydir = (n: number) => {
    const d = new Date(secili + "T12:00:00");
    d.setDate(d.getDate() + n);
    setSecili(isoYerel(d));
  };

  const ayListesi: [string, number][] = [];
  for (let g = 1; g <= new Date(yil, ay + 1, 0).getDate(); g++) {
    const t = `${yil}-${pad(ay + 1)}-${pad(g)}`;
    const n = planSay(t);
    if (n > 0) ayListesi.push([t, n]);
  }
  ayListesi.sort((a, c) => c[1] - a[1]);
  const ayTop = ayListesi.reduce((s, x) => s + x[1], 0);
  const enCok = ayListesi.length ? ayListesi[0][1] : 1;
  const ayIleri = () => { if (ay + 1 > 11) { setAy(0); setYil(yil + 1); } else setAy(ay + 1); };
  const ayGeri = () => { if (ay - 1 < 0) { setAy(11); setYil(yil - 1); } else setAy(ay - 1); };

  const hucreler: React.ReactNode[] = [];
  for (let i = 0; i < bas; i++) hucreler.push(<div key={`b${i}`} />);
  for (let g = 1; g <= gunSay; g++) {
    const t = `${yil}-${pad(ay + 1)}-${pad(g)}`;
    const s = planSay(t);
    hucreler.push(
      <button
        key={t}
        onClick={() => setSecili(t)}
        className={`min-h-[56px] rounded-lg border p-1 text-left text-xs transition ${
          t === bugun() ? "bg-slate-900 text-white" : secili === t ? "border-slate-900 outline outline-2 outline-slate-900" : "border-slate-200 bg-slate-50 hover:border-slate-900"
        }`}
      >
        <b>{g}</b>
        {s > 0 && (
          <div className="mt-1 flex gap-0.5">
            {Array.from({ length: Math.min(s, 4) }).map((_, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${t === bugun() ? "bg-white" : planBiten(t) >= s ? "bg-emerald-500" : "bg-blue-600"}`} />
            ))}
          </div>
        )}
      </button>
    );
  }

  // 🗓 Takvim modu: plan + görev + ödeme + kilo + günlük aynı ızgarada
  const ayTakvim = `${yil}-${pad(ay + 1)}`;
  const takvimOdemeler = yaklasanOdemeler(db, 200, 200).filter((o) => o.tarih.startsWith(ayTakvim));
  const takvimSay = (t: string) => ({
    plan: db.plans.filter((p) => p.date === t).length,
    planBiten: db.plans.filter((p) => p.date === t && p.done).length,
    gorev: db.tasks.filter((g) => g.tarih === t && !g.done).length,
    odeme: takvimOdemeler.filter((o) => o.tarih === t).length,
    kilo: db.weights.filter((w) => w.date === t).length,
    gunluk: db.journal.filter((j) => j.date === t).length
  });
  const takvimHucreleri: React.ReactNode[] = [];
  for (let i = 0; i < bas; i++) takvimHucreleri.push(<div key={`tb${i}`} />);
  for (let g = 1; g <= gunSay; g++) {
    const t = `${ayTakvim}-${pad(g)}`;
    const s = takvimSay(t);
    const toplam = s.plan + s.gorev + s.odeme + s.kilo + s.gunluk;
    const bugunMu = t === bugun();
    takvimHucreleri.push(
      <button
        key={t}
        onClick={() => setSecili(t)}
        className={`min-h-[74px] rounded-lg border p-1 text-left transition ${
          bugunMu
            ? "border-slate-900 bg-slate-900 text-white"
            : secili === t
              ? "border-slate-900 bg-white outline outline-2 outline-slate-900"
              : "border-slate-200 bg-slate-50 hover:border-slate-900"
        }`}
      >
        <div className="flex items-center justify-between">
          <b className="text-xs">{g}</b>
          {toplam > 0 && <span className={`text-[10px] ${bugunMu ? "text-slate-300" : "text-slate-400"}`}>{toplam}</span>}
        </div>
        <div className="mt-1 flex flex-wrap gap-0.5 text-[11px] leading-none">
          {s.plan > 0 && (
            <span
              title={s.planBiten ? `${s.planBiten}/${s.plan} plan tamamlandı` : `${s.plan} plan`}
              className={s.planBiten >= s.plan ? "font-medium text-emerald-600" : s.planBiten > 0 ? "text-emerald-700" : ""}
            >
              📅{s.planBiten > 0 ? ` ${s.planBiten}/${s.plan}` : ""}
            </span>
          )}
          {s.gorev > 0 && <span title={`${s.gorev} görev`}>✅</span>}
          {s.odeme > 0 && <span title={`${s.odeme} ödeme`}>💰</span>}
          {s.kilo > 0 && <span title={`${s.kilo} kilo kaydı`}>⚖️</span>}
          {s.gunluk > 0 && <span title={`${s.gunluk} günlük`}>📓</span>}
        </div>
      </button>
    );
  }
  const seciliSay = takvimSay(secili);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {(["gunluk", "saatlik", "haftalik", "aylik", "takvim"] as const).map((m) => (
          <Btn key={m} kucuk ghost={mod !== m} onClick={() => setMod(m)}>
            {m === "gunluk" ? "📅 Günlük" : m === "saatlik" ? "⏰ Saatlik" : m === "haftalik" ? "🗓 Haftalık" : m === "aylik" ? "📊 Aylık" : "🗓 Takvim"}
          </Btn>
        ))}
      </div>

      {mod === "gunluk" && (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <div className="mb-2 flex items-center justify-between">
          <Btn kucuk ghost onClick={() => { const a = ay - 1; if (a < 0) { setAy(11); setYil(yil - 1); } else setAy(a); }}>
            <ChevronLeft size={15} />
          </Btn>
          <b>{AY_AD[ay]} {yil}</b>
          <div className="flex gap-1">
            <Btn kucuk ghost onClick={() => { const n = new Date(); setYil(n.getFullYear()); setAy(n.getMonth()); setSecili(bugun()); }}>Bugün</Btn>
            <Btn kucuk ghost onClick={() => { const a = ay + 1; if (a > 11) { setAy(0); setYil(yil + 1); } else setAy(a); }}>
              <ChevronRight size={15} />
            </Btn>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {GUN_AD.map((g) => <div key={g} className="py-1 text-center text-[11px] text-slate-400">{g}</div>)}
          {hucreler}
        </div>
      </Card>
      <Card className="lg:col-span-2">
        <Baslik sag={gunOzet.toplam ? <span className="text-xs font-normal text-slate-500">{gunOzet.biten}/{gunOzet.toplam} ✓</span> : null}>
          {trh(secili)} Planları
        </Baslik>
        <PlanIlerleme ozet={gunOzet} />
        <div className="grid grid-cols-[110px_1fr_auto] gap-2">
          <input type="time" className={inp} value={saat} onChange={(e) => setSaat(e.target.value)} title="Başlangıç saati" />
          <input className={inp} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="örn: 10:00 Doktor"
            onKeyDown={(e) => { if (e.key === "Enter") ekle(); }} />
          <Btn onClick={() => ekle()}><Plus size={15} /></Btn>
        </div>
        {/* Saat aralığı: başlangıç → bitiş, süre otomatik */}
        <div className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-[110px_110px_1fr]">
          <Alan etiket="Başlangıç">
            <input type="time" className={inp} value={saat} onChange={(e) => setSaat(e.target.value)} />
          </Alan>
          <Alan etiket="Bitiş">
            <input type="time" className={inp} value={bitisSaat} onChange={(e) => setBitisSaat(e.target.value)} />
          </Alan>
          <div>
            <span className="mb-1 block text-xs text-slate-500">Süre</span>
            <div className="flex h-[38px] items-center gap-2">
              <span className="rounded-[9px] border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700">
                {sureMetin(sureHesapla(saat, bitisSaat)) || "—"}
              </span>
              <span className="flex flex-wrap gap-1">
                {[30, 60, 90, 120].map((dk) => (
                  <Btn key={dk} kucuk ghost onClick={() => setBitisSaat(bitisEkle(saat, dk))} title={`${saat || "09:00"} + ${dk} dk`}>
                    +{dk >= 60 ? dk / 60 + "s" : dk + "dk"}
                  </Btn>
                ))}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-2">
          {gunPlan.length === 0 ? <Bos yazi="Bu gün plan yok." /> : gunPlan.map((p) => (
            <PlanSatir key={p.id} p={p} tikla={() => planTikla(p.id)} sil={() => silPlan(p.id)} duzenle={() => { setMetin(p.text); setSaat(p.saat); setBitisSaat(p.bitis || ""); }} setDb={setDb} />
          ))}
        </div>
        {/* PLAN ŞABLONLARI */}
        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Plan Şablonları</span>
            <Btn kucuk ghost onClick={() => planSablonKaydet()}>Bu Günü Şablon Kaydet</Btn>
          </div>
          <input
            className="mb-2 w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none text-slate-900 placeholder:text-slate-400"
            placeholder="Şablon adı (örn: Günlük Rutin, Çalışma Günü...)"
            value={planSablonAd}
            onChange={(e) => setPlanSablonAd(e.target.value)}
          />
          {db.planSablonlari.length > 0 && (
            <div className="space-y-1">
              {db.planSablonlari.map((s) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-2 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 font-medium">{s.ad} <span className="text-xs text-slate-400">({s.planlar.length} plan)</span></span>
                  <div className="flex items-center gap-1">
                    <input type="date" className="w-[130px] rounded border border-slate-200 px-1 py-0.5 text-xs" ref={(el) => { if (el) el.value = bugun().slice(0, 10); }} onChange={(e) => { (e.target as HTMLInputElement).dataset.id = s.id; }} />
                    <Btn kucuk onClick={(e) => { const inp = (e.target as HTMLButtonElement).previousElementSibling as HTMLInputElement; if (inp?.value) planSablonUygula(inp.dataset.id || "", inp.value); }}>Ekle</Btn>
                  </div>
                  <button className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Sil" onClick={() => planSablonSil(s.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
      </div>
      )}

      {mod === "saatlik" && (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card>
          <Baslik>Saatlik Plan</Baslik>
          <Alan etiket="Gün"><input type="date" className={inp} value={secili} onChange={(e) => setSecili(e.target.value)} /></Alan>
          <div className="mt-2 grid grid-cols-[110px_1fr_auto] gap-2">
            <input type="time" className={inp} value={saat} onChange={(e) => setSaat(e.target.value)} />
            <input className={inp} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="Plan..."
              onKeyDown={(e) => { if (e.key === "Enter") ekle(); }} />
            <Btn onClick={() => ekle()}><Plus size={15} /></Btn>
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between">
              <b className="text-[13px]">Gün boyu</b>
              <span className="text-[11px] text-slate-500">{planOzet(gunBoyu).biten}/{planOzet(gunBoyu).toplam} ✓</span>
            </div>
            {gunBoyu.length === 0 ? <div className="text-xs text-slate-400">Yok.</div> : gunBoyu.map((p) => (
              <PlanSatir key={p.id} p={p} sinif="py-1.5 text-[13px]" tikla={() => planTikla(p.id)} sil={() => silPlan(p.id)} duzenle={() => { setMetin(p.text); setSaat(p.saat); setBitisSaat(p.bitis || ""); }} setDb={setDb} />
            ))}
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <Baslik sag={<span className="text-xs font-normal text-slate-500">{gunOzet.biten}/{gunOzet.toplam} ✓ · %{gunOzet.yuzde}</span>}>
            {trh(secili)} • Saat saat
          </Baslik>
          <PlanIlerleme ozet={gunOzet} sag={false} />
          {SAATLER.map((h) => (
            <div key={h} className="flex items-start gap-2 border-b border-slate-100 py-1.5 text-sm">
              <span className="w-12 shrink-0 pt-1 font-semibold text-slate-500">{h}:00</span>
              <div className="flex-1 space-y-1">
                {saatlik[h].length === 0 ? <span className="text-xs text-slate-300">—</span> : saatlik[h].map((p) => (
                  <PlanSatir key={p.id} p={p} sinif="rounded-lg bg-slate-50 px-2 py-1 text-[13px]" tikla={() => planTikla(p.id)} sil={() => silPlan(p.id)} duzenle={() => { setMetin(p.text); setSaat(p.saat); setBitisSaat(p.bitis || ""); }} setDb={setDb} />
                ))}
              </div>
              <button className="shrink-0 pt-1 text-xs text-blue-600 hover:underline" onClick={() => setSaat(h + ":00")}>+ Ekle</button>
            </div>
          ))}
        </Card>
      </div>
      )}

      {mod === "haftalik" && (
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <Btn kucuk ghost onClick={() => haftaKaydir(-7)}>←</Btn>
          <b>{trh(haft[0])} – {trh(haft[6])}</b>
          <Btn kucuk ghost onClick={() => haftaKaydir(7)}>→</Btn>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
          {haft.map((t, i) => (
            <div key={t} className={`rounded-xl border p-2 ${t === secili ? "border-slate-900 outline outline-1 outline-slate-900" : "border-slate-200"}`}>
              <button className="w-full text-left" onClick={() => setSecili(t)}>
                <div className="text-[11px] text-slate-400">{GUN_AD[i]}</div>
                <b className="text-sm">{t.slice(8)}.{t.slice(5, 7)}</b>
                {planOzet(gunlere[t] || []).toplam > 0 && (() => {
                  const o = planOzet(gunlere[t] || []);
                  return (
                    <div className={`text-[10px] ${o.biten === o.toplam ? "font-medium text-emerald-600" : "text-slate-400"}`}>
                      {o.biten}/{o.toplam} ✓
                    </div>
                  );
                })()}
              </button>
              <div className="mt-1 space-y-1">
                {(gunlere[t] || []).length === 0 ? <div className="text-[11px] text-slate-300">—</div> :
                  (gunlere[t] || []).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => planTikla(p.id)}
                      title={p.done ? "Tamamlandı — tıklayınca geri alınır" : "Tamamlandı olarak işaretle"}
                      className={`flex w-full items-start gap-1 rounded px-1.5 py-0.5 text-left text-[11px] transition ${
                        p.done ? "bg-emerald-50 text-slate-400 line-through" : "bg-slate-100 hover:bg-slate-200"
                      }`}
                    >
                      <span className={`shrink-0 ${p.done ? "text-emerald-600" : "text-slate-300"}`}>{p.done ? "☑" : "☐"}</span>
                      <span className="min-w-0 flex-1">{p.saat ? <b>{p.saat}{p.bitis ? ` — ${p.bitis}` : ""} </b> : null}{p.text}</span>
                    </button>
                  ))}
              </div>
              <button className="mt-1 text-[11px] text-blue-600 hover:underline" onClick={() => { setSecili(t); setMod("gunluk"); }}>Aç →</button>
            </div>
          ))}
        </div>
      </Card>
      )}

      {mod === "aylik" && (
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <Btn kucuk ghost onClick={ayGeri}>←</Btn>
          <b>{AY_AD[ay]} {yil} Özeti</b>
          <Btn kucuk ghost onClick={ayIleri}>→</Btn>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-bold">{ayTop}</div><div className="text-xs text-slate-500">Toplam plan</div></div>
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-xl font-bold">{ayListesi.length}</div><div className="text-xs text-slate-500">Planlı gün</div></div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className={`text-xl font-bold ${ayOzet.biten === ayOzet.toplam ? "text-emerald-600" : ""}`}>{ayOzet.biten}</div>
            <div className="text-xs text-slate-500">Tamamlanan · %{ayOzet.yuzde}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-base font-bold">{ayListesi.length ? trh(ayListesi[0][0]) : "—"}</div><div className="text-xs text-slate-500">En yoğun gün</div></div>
        </div>
        <div className="my-2">
          <PlanIlerleme ozet={ayOzet} />
        </div>
        <div>
          {ayListesi.length === 0 ? <Bos yazi="Bu ay plan yok." /> : ayListesi.map(([t, n]) => {
            const o = planOzet(db.plans.filter((p) => p.date === t));
            return (
            <div key={t} className="flex items-center gap-2 border-b border-slate-100 py-1.5 text-sm">
              <span className="w-24 shrink-0">{trh(t)}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-slate-100">
                <div className={`h-full transition-all ${o.biten === o.toplam ? "bg-emerald-500" : "bg-slate-900"}`} style={{ width: `${Math.round((n / enCok) * 100)}%` }} />
              </div>
              <b className={`w-12 shrink-0 text-right text-[13px] ${o.biten === o.toplam ? "text-emerald-600" : ""}`}>{o.biten}/{n}</b>
              <button className="shrink-0 text-xs text-blue-600 hover:underline" onClick={() => { setSecili(t); setMod("gunluk"); }}>Aç →</button>
            </div>
            );
          })}
        </div>
      </Card>
      )}

      {mod === "takvim" && (
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <Btn kucuk ghost onClick={ayGeri}>←</Btn>
          <b>{AY_AD[ay]} {yil} Takvimi</b>
          <div className="flex gap-1">
            <Btn kucuk ghost onClick={() => { const n = new Date(); setYil(n.getFullYear()); setAy(n.getMonth()); setSecili(bugun()); }}>Bugün</Btn>
            <Btn kucuk ghost onClick={ayIleri}>→</Btn>
          </div>
        </div>
        <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span>📅 Plan</span>
          <span>✅ Görev</span>
          <span>💰 Ödeme</span>
          <span>⚖️ Kilo</span>
          <span>📓 Günlük</span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {GUN_AD.map((g) => (
            <div key={g} className="pb-1 text-center text-[11px] font-medium text-slate-400">{g}</div>
          ))}
          {takvimHucreleri}
        </div>
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <b className="text-sm">🗓 {trh(secili)}</b>
            <Btn kucuk ghost onClick={() => setMod("gunluk")}>Gün detayı →</Btn>
          </div>
          {!seciliSay.plan && !seciliSay.gorev && !seciliSay.odeme && !seciliSay.kilo && !seciliSay.gunluk ? (
            <div className="text-sm text-slate-400">Bu gün için kayıt yok. Günlük sekmesinden plan ekleyebilirsin.</div>
          ) : (
            <div className="space-y-1 text-[13px]">
              {db.plans.filter((p) => p.date === secili).map((p) => (
                <button
                  key={`tp${p.id}`}
                  type="button"
                  onClick={() => planTikla(p.id)}
                  title={p.done ? "Tamamlandı — tıklayınca geri alınır" : "Tamamlandı olarak işaretle"}
                  className={`flex w-full items-start gap-1.5 text-left ${p.done ? "text-slate-400 line-through" : ""}`}
                >
                  <span className={`shrink-0 ${p.done ? "text-emerald-600" : "text-slate-400"}`}>{p.done ? "✅" : "⬜"}</span>
                  <span className="min-w-0 flex-1">{p.saat ? <b>{p.saat}{p.bitis ? ` — ${p.bitis}` : ""} </b> : null}{p.text}</span>
                </button>
              ))}
              {db.tasks.filter((g) => g.tarih === secili).map((g) => (
                <div key={`tg${g.id}`}>✅ {g.done ? <s className="text-slate-400">{g.text}</s> : g.text}</div>
              ))}
              {takvimOdemeler.filter((o) => o.tarih === secili).map((o) => (
                <div key={o.anahtar}>
                  💰 {o.baslik} — <b>{o.tutar ? para(o.tutar) : "—"}</b>{" "}
                  <span className={o.kalanGun <= 0 ? "font-semibold text-red-500" : "text-slate-400"}>
                    {kalanEtiket(o.kalanGun)}
                  </span>
                </div>
              ))}
              {db.weights.filter((w) => w.date === secili).map((w) => (<div key={w.id}>⚖️ {w.kg} kg</div>))}
              {db.journal.filter((j) => j.date === secili).map((j) => (
                <div key={j.id}>📓 {j.title || j.text.slice(0, 50)}</div>
              ))}
            </div>
          )}
        </div>
      </Card>
      )}
    </div>
  );
}

/** "09:30" → "11:00" arası geçen süreyi dakika olarak döndürür (gece yarısını aşan durumlar dahil). */
export function sureHesapla(bas?: string, bit?: string): number | undefined {
  if (!bas || !bit) return undefined;
  const dk = (s: string) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(s);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  const a = dk(bas);
  const b = dk(bit);
  if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
  return b >= a ? b - a : 24 * 60 - a + b;
}

/** Başlangıç saatine dakika ekleyip bitişi döndürür ("09:00" + 90dk → "10:30"). */
export function bitisEkle(bas?: string, dakika = 30): string {
  if (!bas) return "";
  const m = /^(\d{1,2}):(\d{2})$/.exec(bas);
  if (!m) return "";
  const toplam = (Number(m[1]) * 60 + Number(m[2]) + dakika) % (24 * 60);
  return `${String(Math.floor(toplam / 60)).padStart(2, "0")}:${String(toplam % 60).padStart(2, "0")}`;
}

/** 90 dakikayı "1s 30dk" biçiminde yazar. */
export function sureMetin(dakika?: number): string {
  if (dakika == null || !Number.isFinite(dakika)) return "";
  const sa = Math.floor(dakika / 60);
  const dk = Math.round(dakika % 60);
  if (sa && dk) return `${sa}s ${dk}dk`;
  if (sa) return `${sa} saat`;
  return `${dk} dk`;
}

export function GorevView({ db, setDb }: Props) {
  const [metin, setMetin] = useState("");
  const [oncelik, setOncelik] = useState<"dusuk" | "normal" | "yuksek">("normal");
  const [tarih, setTarih] = useState("");
  /** Zaman aralığı: başlangıç / bitiş saati; süre otomatik hesaplanır */
  const [baslangic, setBaslangic] = useState("");
  const [bitis, setBitis] = useState("");
  const [filtre, setFiltre] = useState<"tumu" | "acik" | "biten">("tumu");
  const [acik, setAcik] = useState<string | null>(null);
  const [altMetin, setAltMetin] = useState("");
  // Tasnif listeleri (İşyeri, Ev, …) — "Genel" her zaman vardır
  const VARSAYILAN_LISTE = "Genel";
  const [aktifListe, setAktifListe] = useState<string>(VARSAYILAN_LISTE);
  const [yeniListe, setYeniListe] = useState("");
  const [listeForm, setListeForm] = useState(false);
  const [sablonSec, setSablonSec] = useState("");
  const [sablonForm, setSablonForm] = useState(false);
  const [sablonAd, setSablonAd] = useState("");
  const [duzenId, setDuzenId] = useState<string | null>(null);
  const [duzenMetin, setDuzenMetin] = useState("");
  const [duzenBaslangic, setDuzenBaslangic] = useState("");
  const [duzenBitis, setDuzenBitis] = useState("");
  const [duzenSaat, setDuzenSaat] = useState("");

  const listeAd = (t: Task) => (t.liste || "").trim() || VARSAYILAN_LISTE;
  const listeler = useMemo(() => {
    const s = new Set<string>([VARSAYILAN_LISTE]);
    // Önce kayıtlı listeler (silinen görevlere rağmen kalır)
    (db.listeler || []).forEach((l) => {
      const a = l.trim();
      if (a) s.add(a);
    });
    // Eski kayıtlarda liste alanı yoksa görevlerden tamamla
    db.tasks.forEach((t) => s.add(listeAd(t)));
    return [...s];
  }, [db.tasks, db.listeler]);

  const guncelle = (id: string, yama: Partial<Task>) =>
    setDb((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? { ...x, ...yama } : x)) }));

  const ilerleme = (t: Task): number => {
    if (t.altlar && t.altlar.length > 0) {
      const biten = t.altlar.filter((a) => a.done).length;
      return Math.round((biten / t.altlar.length) * 100);
    }
    return t.done ? 100 : 0;
  };

  const listeEkle = () => {
    const ad = yeniListe.trim();
    if (!ad) return;
    if (listeler.some((l) => l.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) {
      setYeniListe("");
      setListeForm(false);
      return;
    }
    // Liste kalici kayda yazilir: son gorem silinse de liste durur.
    setDb((d) => ({ ...d, listeler: [...(d.listeler || []), ad] }));
    setAktifListe(ad);
    setYeniListe("");
    setListeForm(false);
  };

  /** Listeyi sil — görevler silinmez, "Genel"e taşınır. */
  const listeSil = (ad: string) => {
    if (ad === VARSAYILAN_LISTE) return;
    const hedef = db.tasks.filter((t) => listeAd(t) === ad).length;
    if (!confirm(`"${ad}" listesi silinsin mi?\n\nBu listedeki ${hedef} görev SİLİNMEZ, "Genel" listesine taşınır.`)) return;
    setDb((d) => ({
      ...d,
      listeler: (d.listeler || []).filter((x) => x !== ad),
      tasks: d.tasks.map((t) => (listeAd(t) === ad ? { ...t, liste: undefined } : t))
    }));
    if (aktifListe === ad) setAktifListe(VARSAYILAN_LISTE);
  };

  const ekle = () => {
    if (!metin.trim()) return;
    setDb((d) => ({
      ...d,
      tasks: [...d.tasks, {
        id: uid(), text: metin.trim(), prio: oncelik, done: false, aciklama: "",
        durum: "bekliyor", altlar: [], tarih: tarih || undefined,
        baslangic: baslangic || undefined, bitis: bitis || undefined,
        sureDakika: sureHesapla(baslangic, bitis),
        liste: aktifListe === VARSAYILAN_LISTE ? undefined : aktifListe
      }]
    }));
    setMetin("");
    setTarih("");
    setBaslangic("");
    setBitis("");
  };

  const sablonEkle = () => {
    const ad = sablonAd.trim();
    if (!ad) return;
    setDb((d) => ({ ...d, gorevSablonlari: [...d.gorevSablonlari, { id: uid(), text: ad, prio: oncelik, tarih: tarih || undefined, baslangic: baslangic || undefined, bitis: bitis || undefined, liste: aktifListe === VARSAYILAN_LISTE ? undefined : aktifListe }] }));
    setSablonAd("");
    setSablonForm(false);
  };

  const sablonKullan = (id: string, tarih?: string) => {
    const s = db.gorevSablonlari.find((x) => x.id === id);
    if (!s) return;
    // Görev olarak ekle
    setMetin(s.text);
    setOncelik(s.prio);
    if (s.tarih) setTarih(s.tarih);
    if (s.baslangic) setBaslangic(s.baslangic);
    if (s.bitis) setBitis(s.bitis);
    if (s.liste) setAktifListe(s.liste);
    // Planlama olarak ekle (tarih + saat + açıklama)
    if (s.baslangic) {
      const hedefTarih = tarih || bugun();
      setDb((d) => ({
        ...d,
        plans: [...d.plans, {
          id: uid(),
          date: hedefTarih,
          text: s.text,
          saat: s.baslangic || "09:00",
          bitis: s.bitis || undefined,
          sureDakika: s.sureDakika
        }]
      }));
    }
    setSablonSec("");
  };

  const sablonSil = (id: string) => {
    if (!confirm("Şablon silinsin mi?")) return;
    setDb((d) => ({ ...d, gorevSablonlari: d.gorevSablonlari.filter((x) => x.id !== id) }));
  };

  const sablonDuzenle = (id: string) => {
    const s = db.gorevSablonlari.find((x) => x.id === id);
    if (!s) return;
    setDuzenId(id);
    setDuzenMetin(s.text);
    setDuzenBaslangic(s.baslangic || "");
    setDuzenBitis(s.bitis || "");
    setDuzenSaat(s.sureDakika != null ? String(s.sureDakika) : "");
  };

  const sablonGuncelle = () => {
    if (!duzenId || !duzenMetin.trim()) return;
    setDb((d) => ({ ...d, gorevSablonlari: d.gorevSablonlari.map((x) => (x.id === duzenId ? { ...x, text: duzenMetin.trim(), baslangic: duzenBaslangic || undefined, bitis: duzenBitis || undefined, sureDakika: duzenSaat ? parseInt(duzenSaat, 10) || undefined : undefined } : x)) }));
    setDuzenId(null);
    setDuzenMetin("");
    setDuzenBaslangic("");
    setDuzenBitis("");
    setDuzenSaat("");
  };

  const gorevDuzenle = (t: Task) => {
    setMetin(t.text);
    setOncelik(t.prio);
    setTarih(t.tarih || "");
    setBaslangic(t.baslangic || "");
    setBitis(t.bitis || "");
    if (t.liste) setAktifListe(t.liste);
    setAcik(t.id);
  };

  const gorevGuncelle = () => {
    if (!acik || !metin.trim()) return;
    guncelle(acik, { text: metin.trim(), prio: oncelik, tarih: tarih || undefined, baslangic: baslangic || undefined, bitis: bitis || undefined, liste: aktifListe === VARSAYILAN_LISTE ? undefined : aktifListe });
    setMetin("");
    setTarih("");
    setBaslangic("");
    setBitis("");
    setAcik(null);
  };

  let liste = [...db.tasks]
    .filter((t) => listeAd(t) === aktifListe)
    .sort((a, c) => Number(a.done) - Number(c.done));
  if (filtre === "acik") liste = liste.filter((t) => !t.done);
  if (filtre === "biten") liste = liste.filter((t) => t.done);
  const bekleyen = db.tasks.filter((t) => !t.done).length;
  const detay = db.tasks.find((t) => t.id === acik) || null;
  const durumRengi: Record<string, string> = { bekliyor: "bg-slate-100 text-slate-600", devam: "bg-amber-100 text-amber-700", tamam: "bg-emerald-100 text-emerald-700" };

  const listeSay = (ad: string) => db.tasks.filter((t) => listeAd(t) === ad).length;
  const listeBiten = (ad: string) => db.tasks.filter((t) => listeAd(t) === ad && t.done).length;

  return (
    <Card>
      <Baslik sag={<span className="text-xs font-normal text-slate-400">{bekleyen} bekleyen</span>}>Görevler</Baslik>

      {/* LİSTELER (tasnif) */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {listeler.map((l) => {
          const o = listeSay(l);
          const b = listeBiten(l);
          const secili = l === aktifListe;
          return (
            <span key={l} className="relative inline-flex">
              <button
                onClick={() => setAktifListe(l)}
                className={`flex items-center gap-1.5 rounded-l-[10px] border py-1.5 pl-3 pr-2 text-xs font-semibold transition ${
                  secili
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                } ${l !== VARSAYILAN_LISTE ? "" : "rounded-r-[10px]"}`}
              >
                {l}
                <span className={`rounded-full px-1.5 py-px text-[10px] ${secili ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>
                  {b}/{o}
                </span>
              </button>
              {l !== VARSAYILAN_LISTE && (
                <button
                  onClick={() => listeSil(l)}
                  title={`${l} listesini sil (görevler Genel'e taşınır)`}
                  className={`rounded-r-[10px] border border-l-0 px-1.5 py-1.5 text-xs transition ${
                    secili
                      ? "border-slate-900 bg-slate-900 text-slate-300 hover:text-white"
                      : "border-slate-200 bg-white text-slate-300 hover:bg-red-50 hover:text-red-500"
                  }`}
                >
                  ✕
                </button>
              )}
            </span>
          );
        })}
        <Btn kucuk ghost onClick={() => setListeForm(!listeForm)}>
          <Plus size={13} className="mr-1 inline" /> Liste Ekle
        </Btn>
      </div>
      {listeForm && (
        <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="min-w-[180px] flex-1">
            <Alan etiket="Yeni liste adı">
              <input
                className={inp}
                value={yeniListe}
                autoFocus
                placeholder="örn: İşyeri, Ev, Sağlık…"
                onChange={(e) => setYeniListe(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") listeEkle(); }}
              />
            </Alan>
          </div>
          <Btn onClick={listeEkle}><Plus size={14} className="mr-1 inline" /> Ekle</Btn>
          <Btn ghost onClick={() => { setListeForm(false); setYeniListe(""); }}>Vazgeç</Btn>
          <p className="w-full text-[11px] text-slate-500">
            Liste adı yazdığın anda oluşur ve açılır. Yeni eklediğin görevler bu listeye gider.
            Listeyi silersen görevler kaybolmaz, “Genel”e taşınır.
          </p>
        </div>
      )}

      {aktifListe !== VARSAYILAN_LISTE && (
        <p className="mb-2 text-[11px] text-slate-500">
          📂 <b>{aktifListe}</b> listesine ait görevler — bitenler/bekleyenler sayacı her listenin başında.
        </p>
      )}
      {/* ŞABLONLAR */}
      <div className="mb-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Şablonlar</span>
          <Btn kucuk ghost onClick={() => setSablonForm(!sablonForm)}>+ Yeni Şablon</Btn>
        </div>
        <div className="space-y-1">
          {db.gorevSablonlari.map((s) => (
            <div key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-100 px-2 py-1.5 text-sm">
              <button className="min-w-0 flex-1 text-left" onClick={() => sablonKullan(s.id)}>
                <span className="font-medium">{s.text}</span>
                {s.baslangic && <span className="ml-2 text-xs text-slate-400">{s.baslangic}{s.bitis ? `—${s.bitis}` : ""}</span>}
                {s.sureDakika != null && <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">{sureMetin(s.sureDakika)}</span>}
              </button>
              <button className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Düzenle" onClick={() => sablonDuzenle(s.id)}>✎</button>
              <button className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Sil" onClick={() => sablonSil(s.id)}>✕</button>
            </div>
          ))}
        </div>
        {sablonForm && (
          <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input className={inp} value={sablonAd} onChange={(e) => setSablonAd(e.target.value)} placeholder="Şablon adı (örn: 04:00—04:10 UYANMA SAATİ)" />
            <div className="grid grid-cols-2 gap-2">
              <input type="time" className={inp} value={baslangic} onChange={(e) => setBaslangic(e.target.value)} />
              <input type="time" className={inp} value={bitis} onChange={(e) => setBitis(e.target.value)} />
            </div>
            <Btn kucuk onClick={sablonEkle}>Kaydet</Btn>
            <Btn kucuk ghost onClick={() => setSablonForm(false)}>İptal</Btn>
          </div>
        )}
        {duzenId && (
          <div className="mt-2 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
            <input className={inp} value={duzenMetin} onChange={(e) => setDuzenMetin(e.target.value)} placeholder="Şablon içeriği" />
            <div className="grid grid-cols-3 gap-2">
              <input type="time" className={inp} value={duzenBaslangic} onChange={(e) => setDuzenBaslangic(e.target.value)} />
              <input type="time" className={inp} value={duzenBitis} onChange={(e) => setDuzenBitis(e.target.value)} />
              <input className={inp} value={duzenSaat} onChange={(e) => setDuzenSaat(e.target.value)} placeholder="Süre (dk)" />
            </div>
            <Btn kucuk onClick={sablonGuncelle}>Güncelle</Btn>
            <Btn kucuk ghost onClick={() => { setDuzenId(null); setDuzenMetin(""); }}>İptal</Btn>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_150px_150px_auto]">
        <Alan etiket="Yeni görev">
          <div className="flex items-center gap-1.5">
            <input className={`${inp} min-w-0 flex-1`} value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="örn: Faturaları öde"
              onKeyDown={(e) => { if (e.key === "Enter") { if (acik) gorevGuncelle(); else ekle(); } }} />
            <EmojiSecici
              onSec={(e) => setMetin((m) => m + e)}
              baslik="Göreve emoji / sembol ekle"
            />
          </div>
        </Alan>
        <Alan etiket="Tarih (takvim)">
          <input type="date" className={inp} value={tarih} onChange={(e) => setTarih(e.target.value)} />
        </Alan>
        <Alan etiket="Öncelik">
          <select className={inp} value={oncelik} onChange={(e) => setOncelik(e.target.value as typeof oncelik)}>
            <option value="dusuk">🟢 Düşük</option><option value="normal">Normal</option><option value="yuksek">🔴 Yüksek</option>
          </select>
        </Alan>
        <div className="flex items-end"><Btn onClick={ekle}><Plus size={15} className="mr-1 inline" /> Ekle</Btn></div>
      </div>

      {/* Saat aralığı (başlangıç → bitiş; süre otomatik) */}
      <div className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4">
        <Alan etiket="Başlangıç saati">
          <input type="time" className={inp} value={baslangic} onChange={(e) => setBaslangic(e.target.value)} />
        </Alan>
        <Alan etiket="Bitiş saati">
          <input type="time" className={inp} value={bitis} onChange={(e) => setBitis(e.target.value)} />
        </Alan>
        <div>
          <span className="mb-1 block text-xs text-slate-500">Süre</span>
          <div className="flex h-[38px] items-center rounded-[9px] border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700">
            {sureMetin(sureHesapla(baslangic, bitis)) || "—"}
          </div>
        </div>
        <div className="flex items-end gap-1.5">
          {[15, 30, 45, 60, 90].map((dk) => (
            <Btn key={dk} kucuk ghost onClick={() => setBitis(bitisEkle(baslangic, dk))} title={`Başlangıca ${dk} dk ekle`}>
              +{dk}dk
            </Btn>
          ))}
        </div>
      </div>
      <div className="my-3 flex gap-2">
        {(["tumu", "acik", "biten"] as const).map((f) => (
          <Btn key={f} kucuk ghost={! (filtre === f)} onClick={() => setFiltre(f)}>
            {f === "tumu" ? "Tümü" : f === "acik" ? "Açık" : "Biten"}
          </Btn>
        ))}
      </div>
      {liste.length === 0 ? (
        <Bos yazi={`"${aktifListe}" listesinde görev yok. Yukarıdan yeni görev ekleyebilirsin.`} />
      ) : liste.map((t) => {
        const yz = ilerleme(t);
        return (
        <div key={t.id} className={`border-b border-slate-100 py-2.5 text-sm ${t.done ? "text-slate-400" : ""}`}>
          <div className="flex items-center gap-2.5">
            <input
              type="checkbox" className="h-[18px] w-[18px]" checked={t.done}
              onChange={() => guncelle(t.id, { done: !t.done, durum: !t.done ? "tamam" : "bekliyor" })}
            />
            <button className="min-w-0 flex-1 text-left" onClick={() => setAcik(acik === t.id ? null : t.id)}>
              <span className={`block truncate ${t.done ? "line-through" : ""}`}>
                {t.text}{t.prio === "yuksek" ? " 🔴" : t.prio === "dusuk" ? " 🟢" : ""}
              </span>
              {t.tarih && (
                <span className={`mt-0.5 block text-[11px] ${!t.done && t.tarih < bugun() ? "font-semibold text-red-500" : "text-slate-400"}`}>
                  📅 {trh(t.tarih)}{!t.done && t.tarih < bugun() ? " • gecikti" : ""}
                </span>
              )}
              {(t.baslangic || t.bitis) && (
                <span className="mt-0.5 block text-[11px] text-indigo-500">
                  🕐 {t.baslangic || "?"}{t.bitis ? ` — ${t.bitis}` : ""}
                  {t.sureDakika != null && ` · ${sureMetin(t.sureDakika)}`}
                </span>
              )}
              {yz > 0 && !t.done ? (
                <span className="mt-1 flex items-center gap-1.5">
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full rounded-full bg-blue-500 transition-all" style={{ width: `${yz}%` }} />
                  </span>
                  <span className="text-[10px] text-slate-400">%{yz}</span>
                </span>
              ) : null}
            </button>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${durumRengi[t.durum || "bekliyor"]}`}>
              {t.durum === "devam" ? "Devam" : t.durum === "tamam" ? "Tamam" : "Bekliyor"}
            </span>
            <button className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Düzenle" onClick={() => gorevDuzenle(t)}>✎</button>
            <SilBtn onClick={() => setDb((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }))} />
          </div>
          {acik === t.id ? (
            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="mb-1 block text-xs font-medium text-slate-500">Açıklama</span>
              <ZenginEditor
                deger={t.aciklama || ""}
                degistir={(v) => guncelle(t.id, { aciklama: v })}
                minH={110}
                yaziBoyu={14}
                placeholder="Görevle ilgili notlar… (biçimlendir, görsel ekle, emoji koy)"
                ipucu="Word'den yapıştırdığın metin otomatik temizlenir."
              />
              <span className="mb-1 mt-3 block text-xs font-medium text-slate-500">Tarih (takvim)</span>
              <input
                type="date" className={inp} value={t.tarih || ""}
                onChange={(e) => guncelle(t.id, { tarih: e.target.value || undefined })}
              />
              <span className="mb-1 mt-3 block text-xs font-medium text-slate-500">Liste (tasnif)</span>
              <select
                className={inp}
                value={listeAd(t)}
                onChange={(e) => guncelle(t.id, { liste: e.target.value === VARSAYILAN_LISTE ? undefined : e.target.value })}
              >
                {listeler.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <span className="mb-1 mt-3 block text-xs font-medium text-slate-500">Durum</span>
              <div className="flex gap-1.5">
                {(["bekliyor", "devam", "tamam"] as const).map((s) => (
                  <Btn key={s} kucuk ghost={t.durum !== s} onClick={() => guncelle(t.id, { durum: s, done: s === "tamam" ? true : t.done })}>
                    {s === "bekliyor" ? "⏳ Bekliyor" : s === "devam" ? "🏃 Devam" : "✅ Tamam"}
                  </Btn>
                ))}
              </div>
              <span className="mb-1 mt-3 block text-xs font-medium text-slate-500">
                Alt görevler {t.altlar && t.altlar.length > 0 ? `(${t.altlar.filter((a) => a.done).length}/${t.altlar.length} • %${yz})` : ""}
              </span>
              {(t.altlar || []).map((a) => (
                <label key={a.id} className="flex items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" className="h-4 w-4" checked={a.done}
                    onChange={() => guncelle(t.id, { altlar: (t.altlar || []).map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)) })} />
                  <span className={a.done ? "text-slate-400 line-through" : ""}>{a.text}</span>
                  <button className="ml-auto text-slate-300 hover:text-red-500" title="Alt görevi sil"
                    onClick={() => guncelle(t.id, { altlar: (t.altlar || []).filter((x) => x.id !== a.id) })}>✕</button>
                </label>
              ))}
              <div className="mt-2 flex gap-2">
                <input className={inp} value={altMetin} placeholder="Yeni alt görev…" 
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || !altMetin.trim()) return;
                    guncelle(t.id, { altlar: [...(t.altlar || []), { id: uid(), text: altMetin.trim(), done: false }] });
                    setAltMetin("");
                  }}
                  onChange={(e) => setAltMetin(e.target.value)} />
                <Btn kucuk onClick={() => {
                  if (!altMetin.trim()) return;
                  guncelle(t.id, { altlar: [...(t.altlar || []), { id: uid(), text: altMetin.trim(), done: false }] });
                  setAltMetin("");
                }}>Ekle</Btn>
              </div>
            </div>
          ) : null}
        </div>
        );
      })}
    </Card>
  );
}

export function KiloView({ db, setDb }: Props) {
  const [tarih, setTarih] = useState(bugun());
  const [kg, setKg] = useState("");
  const [ogun, setOgun] = useState("");

  const sirali = useMemo(() => [...db.weights].sort((a, c) => (a.date < c.date ? -1 : 1)), [db.weights]);

  const kaydet = () => {
    const n = Number(kg.replace(",", "."));
    if (!(n > 0)) return alert("Kilo gir.");
    setDb((d) => ({ ...d, weights: [...d.weights, { id: uid(), date: tarih || bugun(), kg: n }] }));
    setKg("");
  };

  const ogunEkle = () => {
    if (!ogun.trim()) return;
    setDb((d) => ({ ...d, meals: [...d.meals, { id: uid(), date: bugun(), text: ogun.trim() }] }));
    setOgun("");
  };

  const W = 560, H = 180, P = 30;
  let grafik: React.ReactNode = <Bos yazi="Grafik için en az 2 kayıt gerekli." />;
  if (sirali.length >= 2) {
    const v = sirali.map((k) => k.kg);
    const mn = Math.min(...v) - 1, mx = Math.max(...v) + 1;
    const X = (i: number) => P + (i * (W - 2 * P)) / Math.max(v.length - 1, 1);
    const Y = (x: number) => H - P - ((x - mn) * (H - 2 * P)) / Math.max(mx - mn, 0.01);
    const pts = v.map((x, i) => `${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join(" ");
    const fark = (v[v.length - 1] - v[0]).toFixed(1);
    grafik = (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
        <polygon points={`${P},${H - P} ${pts} ${W - P},${H - P}`} fill="#2563eb" opacity="0.08" />
        <polyline points={pts} fill="none" stroke="#2563eb" strokeWidth={2} className="cizgi-anim" />
        {v.map((x, i) => (
          <circle key={i} cx={X(i)} cy={Y(x)} r={4} fill="#2563eb">
            <title>{sirali[i].kg} kg • {trh(sirali[i].date)}</title>
          </circle>
        ))}
        <text x={P} y={14} fontSize={12} fill="#64748b">Değişim: {Number(fark) > 0 ? "+" : ""}{fark} kg</text>
      </svg>
    );
  }

  return (
    <div className="space-y-3">
      <Card><Baslik>Kilo Grafiği</Baslik>{grafik}</Card>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card>
          <Baslik>Kilo Takibi</Baslik>
          <div className="grid grid-cols-2 gap-2">
            <Alan etiket="Tarih"><input type="date" className={inp} value={tarih} onChange={(e) => setTarih(e.target.value)} /></Alan>
            <Alan etiket="Kilo (kg)"><input className={inp} value={kg} onChange={(e) => setKg(e.target.value)} placeholder="103,4" /></Alan>
          </div>
          <div className="mt-2"><Btn kucuk onClick={kaydet}>Kaydet</Btn></div>
          <div className="mt-2">
            {sirali.length === 0 ? <Bos yazi="Kayıt yok." /> : (
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-slate-500"><th className="p-2">Tarih</th><th className="p-2">Kilo</th><th className="p-2"></th></tr></thead>
                <tbody>
                  {[...sirali].reverse().slice(0, 20).map((k) => (
                    <tr key={k.id} className="border-t border-slate-100">
                      <td className="p-2">{trh(k.date)}</td><td className="p-2 font-bold">{k.kg} kg</td>
                      <td className="p-2"><SilBtn onClick={() => setDb((d) => ({ ...d, weights: d.weights.filter((x) => x.id !== k.id) }))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
        <Card>
          <Baslik>Günlük Not / Öğün</Baslik>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <input className={inp} value={ogun} onChange={(e) => setOgun(e.target.value)} placeholder="örn: Öğle 700 kcal"
              onKeyDown={(e) => { if (e.key === "Enter") ogunEkle(); }} />
            <Btn onClick={ogunEkle}>Ekle</Btn>
          </div>
          <div className="mt-2">
            {db.meals.length === 0 ? <Bos yazi="Öğün yok." /> : [...db.meals].reverse().slice(0, 10).map((m) => (
              <div key={m.id} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-[13px]">
                <span>{m.text} <span className="text-[11px] text-slate-400">{trh(m.date)}</span></span>
                <SilBtn onClick={() => setDb((d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))} />
              </div>
            ))}
          </div>
        </Card>
      </div>
      <p className="text-[11px] text-slate-400">Kalori girişleri senin tahminindir; tıbbi bilgi değildir. Sağlık verilerin bu cihazdan çıkmaz.</p>
    </div>
  );
}


export function GunlukView({ db, setDb }: Props) {
  const [sekme, setSekme] = useState<"yaz" | "liste">("yaz");
  const [tarih, setTarih] = useState(bugun());
  const [baslik, setBaslik] = useState("");
  const [metin, setMetin] = useState("");
  const [ruh, setRuh] = useState("");
  const [enerji, setEnerji] = useState(3);
  const [ara, setAra] = useState("");
  const [etiketler, setEtiketler] = useState<string[]>([]);
  const [yeniEtiket, setYeniEtiket] = useState("");
  const [klasor, setKlasor] = useState("");
  const [yaziTipi, setYaziTipi] = useState<string>("sans");
  const [yaziBoyu, setYaziBoyu] = useState(16);
  const [onizleme, setOnizleme] = useState(false);
  const [etiketFiltre, setEtiketFiltre] = useState("");
  const [klasorFiltre, setKlasorFiltre] = useState("");
  // Düzenleme modu
  const [duzenId, setDuzenId] = useState<string | null>(null);
  const [duzenBaslik, setDuzenBaslik] = useState("");
  const [duzenMetin, setDuzenMetin] = useState("");
  const [duzenTarih, setDuzenTarih] = useState("");
  const [duzenRuh, setDuzenRuh] = useState("");
  const [duzenEnerji, setDuzenEnerji] = useState(3);
  const [duzenEtiketler, setDuzenEtiketler] = useState<string[]>([]);
  const [duzenKlasor, setDuzenKlasor] = useState("");


  const etiketEkle = () => {
    const e = yeniEtiket.trim().replace(/^#+/, "").trim();
    if (!e) return;
    if (!etiketler.some((x) => x.toLocaleLowerCase("tr") === e.toLocaleLowerCase("tr"))) setEtiketler([...etiketler, e]);
    setYeniEtiket("");
  };

  const kaydet = () => {
    if (bosHtmlMi(metin)) return alert("Yazı gir.");
    if (duzenId) {
      // Düzenleme
      setDb((d) => ({
        ...d,
        journal: d.journal.map((j) =>
          j.id === duzenId
            ? {
                ...j,
                date: tarih || bugun(),
                title: baslik || "Günlük",
                text: metin.trim(),
                mod: ruh,
                enerji,
                etiketler: etiketler.length ? etiketler : undefined,
                klasor: klasor.trim() || undefined,
              }
            : j
        ),
      }));
    } else {
      setDb((d) => ({
        ...d,
        journal: [...d.journal, {
          id: uid(), date: tarih || bugun(), title: baslik || "Günlük",
          text: metin.trim(), mod: ruh, enerji, etiketler: etiketler.length ? etiketler : undefined,
          klasor: klasor.trim() || undefined,
        }]
      }));
    }
    setMetin(""); setBaslik(""); setRuh(""); setEnerji(3); setEtiketler([]); setYeniEtiket(""); setKlasor("");
    setDuzenId(null); setDuzenBaslik(""); setDuzenMetin(""); setDuzenTarih("");
    setDuzenRuh(""); setDuzenEnerji(3); setDuzenEtiketler([]); setDuzenKlasor("");
    setSekme("liste");
  };

  const duzenleAc = (j: Journal) => {
    setDuzenId(j.id);
    setDuzenBaslik(j.title);
    setDuzenMetin(j.text);
    setDuzenTarih(j.date);
    setDuzenRuh(j.mod);
    setDuzenEnerji(j.enerji);
    setDuzenEtiketler(j.etiketler || []);
    setDuzenKlasor(j.klasor || "");
    // yazım formuna doldur
    setBaslik(j.title); setMetin(j.text); setTarih(j.date); setRuh(j.mod);
    setEnerji(j.enerji); setEtiketler(j.etiketler || []); setKlasor(j.klasor || "");
    setSekme("yaz");
  };

  const duzenleIptal = () => {
    setDuzenId(null); setDuzenBaslik(""); setDuzenMetin(""); setDuzenTarih("");
    setDuzenRuh(""); setDuzenEnerji(3); setDuzenEtiketler([]); setDuzenKlasor("");
    setMetin(""); setBaslik(""); setRuh(""); setEnerji(3); setEtiketler([]); setKlasor("");
  };

  /** Kayıtlardaki tüm etiketler */
  const tumEtiketler = useMemo(() => {
    const s = new Set<string>();
    db.journal.forEach((j) => (j.etiketler || []).forEach((e) => s.add(e)));
    return [...s].sort((a, b) => a.localeCompare(b, "tr"));
  }, [db.journal]);

  /** Kayıtlardaki tüm klasörler */
  const tumKlasorler = useMemo(() => {
    const s = new Set<string>();
    db.journal.forEach((j) => { if (j.klasor) s.add(j.klasor); });
    return [...s].sort((a, b) => a.localeCompare(b, "tr"));
  }, [db.journal]);

  const a = ara.toLocaleLowerCase("tr");
  const liste = [...db.journal]
    .reverse()
    .filter((j) => (etiketFiltre ? (j.etiketler || []).includes(etiketFiltre) : true))
    .filter((j) => (klasorFiltre ? j.klasor === klasorFiltre : true))
    .filter((j) => !a || (j.title + " " + duzMetin(j.text) + " " + (j.etiketler || []).join(" ") + " " + (j.klasor || "")).toLocaleLowerCase("tr").includes(a));


  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Btn ghost={sekme !== "yaz"} onClick={() => setSekme("yaz")}>✍️ Yeni Günlük Yaz</Btn>
        <Btn ghost={sekme !== "liste"} onClick={() => setSekme("liste")}>📚 Günlüklerim ({db.journal.length})</Btn>
      </div>

      {sekme === "yaz" && (
        <Card>
          <Baslik sag={<span className="text-xs font-normal text-slate-400">yaz, biçimlendir, etiketle</span>}>Yeni Günlük</Baslik>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Alan etiket="Tarih"><input type="date" className={inp} value={tarih} onChange={(e) => setTarih(e.target.value)} /></Alan>
            <Alan etiket="Başlık"><input className={inp} value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder="örn: Bugünün akşamı" /></Alan>
          </div>

          <div className="mt-3">
            <span className="mb-1 block text-xs font-medium text-slate-500">Etiketler</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {etiketler.map((e) => (
                <span key={e} className="flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white">
                  #{e}
                  <button onClick={() => setEtiketler(etiketler.filter((x) => x !== e))} className="text-slate-400 hover:text-white">✕</button>
                </span>
              ))}
              <input
                className="min-w-[130px] flex-1 rounded-[9px] border border-slate-200 px-2.5 py-1 text-[12px] outline-none focus:border-slate-900"
                value={yeniEtiket}
                placeholder="etiket yaz + Enter"
                onChange={(e) => setYeniEtiket(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") { e.preventDefault(); etiketEkle(); }
                  if (e.key === "Backspace" && !yeniEtiket && etiketler.length) setEtiketler(etiketler.slice(0, -1));
                }}
              />
            </div>
            {tumEtiketler.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-400">Önceki:</span>
                {tumEtiketler.slice(0, 12).map((e) => (
                  <button key={e} onClick={() => !etiketler.includes(e) && setEtiketler([...etiketler, e])}
                    className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-50">#{e}</button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">Ruh hali</span>
              <div className="flex flex-wrap gap-1">
                {[["", "Yok"], ["😄", "Çok iyi"], ["🙂", "İyi"], ["😐", "Normal"], ["😟", "Kötü"], ["😢", "Çok kötü"]].map(([v, t]) => (
                  <button key={t} type="button" title={t} onClick={() => setRuh(v)}
                    className={`rounded-lg border px-2 py-1 text-lg transition ${ruh === v ? "border-slate-900 bg-slate-900" : "border-slate-200 bg-white hover:border-slate-400"}`}>
                    {v || "—"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">Enerji (1–5)</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setEnerji(n)}
                    className={`h-7 w-7 rounded-lg border text-xs font-bold transition ${enerji === n ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-500 hover:border-slate-400"}`}>
                    {n}
                  </button>
                ))}
                <span className="ml-2 text-xs text-slate-400">{["🛌", "😮‍💨", "😐", "🙂", "⚡"][enerji - 1]}</span>
              </div>
            </div>
            <div className="flex flex-col justify-end">
              <span className="mb-1 block text-xs font-medium text-slate-500">Klasör</span>
              <input className={inp} value={klasor} onChange={(e) => setKlasor(e.target.value)} placeholder="örn: İş, Aile, Sağlık" />
            </div>
            {tumKlasorler.length > 0 && (
              <div className="flex flex-wrap items-end gap-1 mt-2">
                <span className="text-[11px] text-slate-400">Önceki klasörler:</span>
                {tumKlasorler.map((k) => (
                  <button key={k} onClick={() => setKlasor(k)}
                    className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-50 hover:text-slate-900">
                    #{k}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Word benzeri zengin editör: biçimlendirme, görsel, emoji */}
          <div className="mt-3">
            <ZenginEditor
              deger={metin}
              degistir={setMetin}
              yaziTipi={yaziTipi}
              setYaziTipi={setYaziTipi}
              yaziBoyu={yaziBoyu}
              setYaziBoyu={setYaziBoyu}
              onizleme={onizleme}
              setOnizleme={setOnizleme}
              onizle={notHtml}
              minH={340}
              placeholder="Bugün neler oldu? Serbestçe yaz…"
              ipucu="Biçimlendir, görsel ekle, emoji koy — Word/Excel gerekmez. Ctrl+Enter ile kaydet."
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {duzenId ? (
              <>
                <Btn onClick={kaydet}>Güncelle</Btn>
                <Btn ghost onClick={duzenleIptal}>Düzenleme İptal</Btn>
              </>
            ) : (
              <>
                <Btn onClick={kaydet}>Kaydet</Btn>
                <Btn ghost onClick={() => { setMetin(""); setBaslik(""); setEtiketler([]); setKlasor(""); }}>Temizle</Btn>
              </>
            )}
          </div>
        </Card>
      )}

      {sekme === "liste" && (
        <Card>
          <Baslik sag={<span className="text-xs font-normal text-slate-400">{db.journal.length} kayıt</span>}>Günlüklerim</Baslik>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input className={`${inp} max-w-[240px]`} value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Günlükte ara..." />
            <div className="flex flex-wrap gap-1">
              <button onClick={() => { setEtiketFiltre(""); setKlasorFiltre(""); }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${!etiketFiltre && !klasorFiltre ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-500"}`}>
                Tümü
              </button>
              {tumEtiketler.map((e) => (
                <button key={e} onClick={() => setEtiketFiltre(etiketFiltre === e ? "" : e)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${etiketFiltre === e ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"}`}>
                  #{e}
                </button>
              ))}
              <button onClick={() => setKlasorFiltre("")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${!klasorFiltre ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-500"}`}>
                Klasör: Tümü
              </button>
              {tumKlasorler.map((k) => (
                <button key={k} onClick={() => setKlasorFiltre(klasorFiltre === k ? "" : k)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${klasorFiltre === k ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"}`}>
                📁 {k}
                </button>
              ))}
            </div>
          </div>

          {liste.length === 0 ? <Bos yazi="Kayıt yok." /> : liste.map((j) => (
            <div key={j.id} className="mb-2 rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <b>{j.mod ? j.mod + " " : ""}{j.title}</b>
                {j.klasor ? <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-700 font-medium">📁 {j.klasor}</span> : null}
                <span className="text-[11px] text-slate-400">{trh(j.date)}</span>
                {(j.etiketler || []).map((e) => (
                  <span key={e} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">#{e}</span>
                ))}
                <Btn kucuk ghost onClick={() => duzenleAc(j)}>Düzenle</Btn>
                <SilBtn onClick={() => { if (confirm("Silinsin mi?")) setDb((d) => ({ ...d, journal: d.journal.filter((x) => x.id !== j.id) })); }} />
              </div>
              <div
                className={`mt-1 text-[13px] leading-relaxed text-slate-700 zengin-ic ${htmlMi(j.text) ? "" : "whitespace-pre-wrap"}`}
                dangerouslySetInnerHTML={{ __html: notHtml(j.text) }}
              />
            </div>
          ))}
          <div className="text-xs text-slate-400">Not: silinen kayıt kalıcı silinir — emin olmadan silme.</div>
        </Card>
      )}
    </div>
  );
}

export function NotView({ db, setDb }: Props) {
  const VARSAYILAN = "Genel";
  const [aktifListe, setAktifListe] = useState<string>(VARSAYILAN);
  const [yeniListeAd, setYeniListeAd] = useState("");
  const [listeForm, setListeForm] = useState(false);

  // Yazma alanı
  const [baslik, setBaslik] = useState("");
  const [metin, setMetin] = useState("");
  const [yaziTipi, setYaziTipi] = useState<string>("sans");
  const [yaziBoyu, setYaziBoyu] = useState(16);
  const [onizleme, setOnizleme] = useState(false);
  /** Yeni nota eklenecek dosyalar (görsel/PDF…) */
  const [taslakEkler, setTaslakEkler] = useState<NotEki[]>([]);
  const taslakEkGiris = useRef<HTMLInputElement | null>(null);

  // Okuma / düzenleme
  const [acikNot, setAcikNot] = useState<string | null>(null);
  const [ara, setAra] = useState("");
  const [sadeceSabit, setSadeceSabit] = useState(false);
  // Google Keep tarzı üç nokta menüsü + AYRI EKRANDA (modal) düzenleme
  const [menuNot, setMenuNot] = useState<string | null>(null);
  const [duzenId, setDuzenId] = useState<string | null>(null);
  const [duzenBaslik, setDuzenBaslik] = useState("");
  const [duzenMetin, setDuzenMetin] = useState("");
  /** Modal içinde düzenlenecek notun tabloları */
  const [duzenTablolar, setDuzenTablolar] = useState<Tablo[]>([]);
  const [duzenListe, setDuzenListe] = useState<string>(VARSAYILAN);
  /** Düzenlenen notun ekleri */
  const [duzenEkler, setDuzenEkler] = useState<NotEki[]>([]);
  const duzenEkGiris = useRef<HTMLInputElement | null>(null);
  /** Yeni not için birikecek tablolar */
  const [taslakTablolar, setTaslakTablolar] = useState<Tablo[]>([]);
  const [modalOnizleme, setModalOnizleme] = useState(false);

  /** Yeni nota eklenecek boş tablo (3 sütun × 3 satır) */
  const bosTablo = (): Tablo => ({
    sutunlar: ["Kalem", "Tutar", "Not"],
    hucreler: [["", "", ""], ["", "", ""], ["", "", ""]]
  });
  /** Tabloları derin kopyala (dizi referansı kırılsın) */
  const tabloKopya = (t?: Tablo[]): Tablo[] => JSON.parse(JSON.stringify(t || []));

  /** Notu ayrı ekranda (modal) düzenlemede aç */
  const duzenleAc = (n: Note) => {
    setDuzenId(n.id);
    setDuzenBaslik(n.title);
    setDuzenMetin(n.text);
    setDuzenTablolar(tabloKopya(n.tablolar));
    setDuzenEkler([...(n.ekler || [])]);
    setDuzenListe(listeAd(n));
    setModalOnizleme(false);
    setMenuNot(null);
    setAcikNot(n.id);
  };
  const modalKapat = () => {
    setDuzenId(null);
    setAcikNot(null);
  };
  // Modal açıkken Esc ile kapat
  useEffect(() => {
    if (!duzenId) return;
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") modalKapat();
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duzenId]);
  const duzenleKaydet = () => {
    if (!duzenId) return;
    const bosMetin = bosHtmlMi(duzenMetin);
    if (bosMetin && !duzenBaslik.trim()) return;
    duzenle(duzenId, {
      title: duzenBaslik || duzMetin(duzenMetin).slice(0, 40) || "Not",
      text: bosMetin ? duzenBaslik : duzenMetin,
      liste: duzenListe === VARSAYILAN ? undefined : duzenListe,
      tablolar: duzenTablolar.length ? duzenTablolar : undefined,
      ekler: duzenEkler.length ? duzenEkler : undefined
    });
    modalKapat();
  };
  const notKopyala = (n: Note) => {
    setDb((d) => ({
      ...d,
      notes: [{ ...n, id: uid(), title: `${n.title} (kopya)`, pinned: false }, ...d.notes]
    }));
    setMenuNot(null);
  };

  /** Dosyayı ek olarak hazırla: görseller küçültülür, aşırsa kullanıcıya haber verilir */
  const ekOku = async (dosya: File | null | undefined): Promise<NotEki | null> => {
    if (!dosya) return null;
    try {
      const veri = dosya.type.startsWith("image/") ? await gorselVeri(dosya) : await dosyaDataUrl(dosya);
      if (veri.length > 1_500_000) {
        alert(`"${dosya.name}" çok büyük (${boyutFmt(dosya.size)}).\nYerel depolama sınırı nedeniyle ~1 MB'ı aşan dosyalar eklenemez.`);
        return null;
      }
      return { ad: dosya.name, tur: dosya.type || "dosya", boyut: dosya.size, veri };
    } catch (e) {
      alert((e as Error).message || "Dosya eklenemedi.");
      return null;
    }
  };

  /** Yeni nota dosya ekle (ek seçici tetiklenir) */
  const taslakEkEkle = async (dosya: File | null | undefined) => {
    const ek = await ekOku(dosya);
    if (ek) setTaslakEkler((eski) => [...eski, ek]);
  };

  /** Düzenleme ekranına dosya ekle */
  const duzenEkEkle = async (dosya: File | null | undefined) => {
    const ek = await ekOku(dosya);
    if (ek) setDuzenEkler((eski) => [...eski, ek]);
  };

  /** Notu dışa aktar: Word (.doc) / HTML / TXT / PDF */
  const notIndir = (n: Note, tur: "word" | "html" | "txt" | "pdf") => {
    const icerik = notCiktiHtml(n);
    if (tur === "word") wordIndir(n.title, icerik);
    else if (tur === "html") htmlIndir(n.title, icerik);
    else if (tur === "txt") txtIndir(n.title, icerik);
    else pdfYazdir(n.title, icerik);
    setMenuNot(null);
  };

  /** Modal ekrandaki GÜNCEL içeriği Note'a çevirir (kaydetmeden dışa aktarma) */
  const modalNot = (): Note => ({
    id: duzenId || "taslak",
    title: duzenBaslik || duzMetin(duzenMetin).slice(0, 40) || "Not",
    text: bosHtmlMi(duzenMetin) ? duzenBaslik : duzenMetin,
    liste: duzenListe,
    tablolar: duzenTablolar,
    ekler: duzenEkler
  });

  const listeAd = (n: Note) => (n.liste || "").trim() || VARSAYILAN;
  const listeler = useMemo(() => {
    const s = new Set<string>([VARSAYILAN]);
    db.notes.filter((n) => !n.silindi).forEach((n) => s.add(listeAd(n)));
    return [...s];
  }, [db.notes]);

  const listeSay = (l: string) => db.notes.filter((n) => !n.silindi && listeAd(n) === l).length;

  /** Seçilebilir konular: kullanıcı listeleri + hızlı konu önerileri */
  const konular = useMemo(() => {
    const s = new Set<string>([...listeler, ...KONU_ONERILERI]);
    return [...s];
  }, [listeler]);

  const listeEkle = () => {
    const ad = yeniListeAd.trim();
    if (!ad) return;
    if (!listeler.some((l) => l.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) {
      setAktifListe(ad);
      setYeniListeAd("");
      setListeForm(false);
    }
  };

  /** Listeyi sil — notlar silinmez, "Genel"e taşınır */
  const listeSil = (ad: string) => {
    if (ad === VARSAYILAN) return;
    const n = db.notes.filter((x) => listeAd(x) === ad).length;
    if (!confirm(`"${ad}" listesi silinsin mi?\n\nBu listedeki ${n} not SİLİNMEZ, "${VARSAYILAN}" listesine taşınır.`)) return;
    setDb((d) => ({ ...d, notes: d.notes.map((x) => (listeAd(x) === ad ? { ...x, liste: undefined } : x)) }));
    if (aktifListe === ad) setAktifListe(VARSAYILAN);
  };

  const kaydet = () => {
    const icerik = bosHtmlMi(metin) ? "" : metin;
    if (!icerik && !baslik.trim() && !taslakTablolar.length && !taslakEkler.length) return;
    setDb((d) => ({
      ...d,
      notes: [
        {
          id: uid(),
          title: baslik || duzMetin(icerik).slice(0, 40) || taslakEkler[0]?.ad || "Not",
          text: icerik || baslik,
          liste: aktifListe === VARSAYILAN ? undefined : aktifListe,
          tablolar: taslakTablolar.length ? taslakTablolar : undefined,
          ekler: taslakEkler.length ? taslakEkler : undefined
        },
        ...d.notes
      ]
    }));
    setMetin(""); setBaslik(""); setTaslakTablolar([]); setTaslakEkler([]);
  };

  const duzenle = (id: string, yama: Partial<Note>) =>
    setDb((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...yama } : n)) }));

  const a = ara.toLocaleLowerCase("tr");
  const canliNotlar = db.notes.filter((n) => !n.silindi);
  const copNotlar = db.notes.filter((n) => n.silindi);
  const liste = canliNotlar
    .filter((n) => listeAd(n) === aktifListe)
    .filter((n) => (sadeceSabit ? n.pinned : true))
    .filter((n) => !a || (n.title + " " + duzMetin(n.text) + " " + (n.etiketler || []).join(" ")).toLocaleLowerCase("tr").includes(a))
    .sort((x, y) => Number(!!y.pinned) - Number(!!x.pinned));

  /** Notu çöpe taşı (kaybolmaz) */
  const notaCop = (id: string) => {
    setDb((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, silindi: true, silindiTarih: bugun(), pinned: false } : n)) }));
    setMenuNot(null);
  };
  /** Çöpten geri al */
  const notuGeriAl = (id: string) => {
    setDb((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, silindi: false, silindiTarih: undefined } : n)) }));
  };
  /** Kalıcı sil */
  const kaliciSil = (id: string) => {
    const n = db.notes.find((x) => x.id === id);
    if (!n) return;
    if (!confirm(`"${n.title}" kalıcı olarak silinecek.\n\nBu işlem GERİ ALINAMAZ. Emin misin?`)) return;
    setDb((d) => ({ ...d, notes: d.notes.filter((x) => x.id !== id) }));
  };
  /** Çöpü boşalt */
  const copuBosalt = () => {
    if (!copNotlar.length) return;
    if (!confirm(`Çöpteki ${copNotlar.length} not kalıcı olarak silinecek.\n\nBu işlem GERİ ALINAMAZ. Emin misin?`)) return;
    setDb((d) => ({ ...d, notes: d.notes.filter((n) => !n.silindi) }));
  };

  return (
    <div className="space-y-3">
      {/* Menü dışına tıklayınca kapansın */}
      {menuNot && <div className="fixed inset-0 z-40" onClick={() => setMenuNot(null)} />}
      {/* LİSTELER */}
      <Card>
        <div className="flex flex-wrap items-center gap-1.5">
          {listeler.map((l) => {
            const o = listeSay(l);
            const secili = l === aktifListe;
            return (
              <span key={l} className="inline-flex">
                <button
                  onClick={() => setAktifListe(l)}
                  className={`flex items-center gap-1.5 rounded-l-[10px] border py-1.5 pl-3 pr-2 text-xs font-semibold transition ${
                    secili ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  } ${l === VARSAYILAN ? "rounded-r-[10px]" : ""}`}
                >
                  📁 {l}
                  <span className={`rounded-full px-1.5 py-px text-[10px] ${secili ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{o}</span>
                </button>
                {l !== VARSAYILAN && (
                  <button
                    onClick={() => listeSil(l)}
                    title={`${l} listesini sil (notlar Genel'e taşınır)`}
                    className={`rounded-r-[10px] border border-l-0 px-1.5 py-1.5 text-xs transition ${
                      secili ? "border-slate-900 bg-slate-900 text-slate-300 hover:text-white" : "border-slate-200 bg-white text-slate-300 hover:bg-red-50 hover:text-red-500"
                    }`}
                  >
                    ✕
                  </button>
                )}
              </span>
            );
          })}
          <Btn kucuk ghost onClick={() => setListeForm(!listeForm)}>
            <Plus size={13} className="mr-1 inline" /> Liste Ekle
          </Btn>
        </div>
        {listeForm && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="min-w-[200px] flex-1">
              <Alan etiket="Yeni liste adı">
                <input
                  className={inp}
                  value={yeniListeAd}
                  autoFocus
                  placeholder="örn: Şifrelerim, Fikirler, Alışveriş…"
                  onChange={(e) => setYeniListeAd(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") listeEkle(); }}
                />
              </Alan>
            </div>
            <Btn onClick={listeEkle}><Plus size={14} className="mr-1 inline" /> Oluştur</Btn>
            <Btn ghost onClick={() => { setListeForm(false); setYeniListeAd(""); }}>Vazgeç</Btn>
            <p className="w-full text-[11px] text-slate-500">
              Liste adı yazınca hemen oluşur ve açılır. Buradaki notlar bu listeye kaydedilir.
              Listeyi silersen notlar kaybolmaz, "{VARSAYILAN}"e taşınır.
            </p>
          </div>
        )}
      </Card>

      {/* NOT ALANI */}
      <Card>
        <Baslik sag={<span className="text-xs font-normal text-slate-400">📁 {aktifListe}</span>}>
          Not Al
        </Baslik>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_200px]">
          <Alan etiket="Başlık">
            <input className={inp} value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder="örn: E-posta şifrelerim" />
          </Alan>
          <Alan etiket="Liste">
            <select
              className={inp}
              value={aktifListe}
              onChange={(e) => {
                if (e.target.value === "__yeni__") { setListeForm(true); return; }
                setAktifListe(e.target.value);
              }}
            >
              {konular.map((l) => <option key={l} value={l}>{l}</option>)}
              <option value="__yeni__">+ Yeni liste oluştur…</option>
            </select>
          </Alan>
        </div>

        {/* Hızlı konu seçimi — not tek tıkla doğru konuya kaydedilir */}
        <div className="mt-3">
          <span className="mb-1 block text-xs font-medium text-slate-500">Konu</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {KONU_ONERILERI.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAktifListe(k)}
                className={`rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                  aktifListe === k
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
                }`}
              >
                {k}
              </button>
            ))}
            <span className="ml-1 text-[11px] text-slate-400">…veya Listeden seç / yeni konu oluştur</span>
          </div>
        </div>

        <div className="mt-3">
          <ZenginEditor
            deger={metin}
            degistir={setMetin}
            yaziTipi={yaziTipi}
            setYaziTipi={setYaziTipi}
            yaziBoyu={yaziBoyu}
            setYaziBoyu={setYaziBoyu}
            onizleme={onizleme}
            setOnizleme={setOnizleme}
            onizle={notHtml}
            minH={240}
            onCtrlEnter={kaydet}
            placeholder="Notunu yaz… biçimlendir, görsel ekle, tablo ekle"
            ipucu="Ctrl+Enter ile kaydet · Word/Excel'den yapıştırma otomatik temizlenir"
          />
        </div>

        {/* DOSYA EKLERİ */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <b className="text-[13px] text-slate-700">📎 Ekler {taslakEkler.length ? `(${taslakEkler.length})` : ""}</b>
            <Btn kucuk ghost onClick={() => taslakEkGiris.current?.click()}>
              <Plus size={13} className="mr-1 inline" /> Dosya ekle
            </Btn>
          </div>
          <input
            ref={taslakEkGiris}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const dosyalar = Array.from(e.target.files || []);
              void Promise.all(dosyalar.map(taslakEkEkle));
              e.target.value = "";
            }}
          />
          {taslakEkler.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Görsel, PDF vb. dosya ekleyebilirsin. Görseller otomatik küçültülür; ayrıca metnin içine 🖼 ile görsel de eklenebilir.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {taslakEkler.map((ek, i) => (
                <span key={i} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11.5px] text-slate-600">
                  {ek.tur.startsWith("image/") ? "🖼" : "📄"} {ek.ad}
                  <span className="text-slate-400">{boyutFmt(ek.boyut)}</span>
                  <button onClick={() => setTaslakEkler((eski) => eski.filter((_, j) => j !== i))}
                    className="text-slate-400 hover:text-red-500" title="Eki kaldır">✕</button>
                </span>
              ))}
            </div>
          )}
        </div>
        {/* TASIYICI TABLOLAR (yeni not) */}
        {taslakTablolar.map((t, i) => (
          <TabloEditor
            key={i}
            tablo={t}
            degistir={(yeni) => setTaslakTablolar((eski) => eski.map((x, j) => (j === i ? yeni : x)))}
            sil={() => setTaslakTablolar((eski) => eski.filter((_, j) => j !== i))}
          />
        ))}

        <div className="mt-2 flex flex-wrap gap-2">
          <Btn onClick={kaydet}>Kaydet</Btn>
          <Btn ghost onClick={() => setTaslakTablolar((eski) => [...eski, bosTablo()])}>
            📊 Tablo ekle
          </Btn>
          <Btn ghost onClick={() => { setMetin(""); setBaslik(""); setTaslakTablolar([]); setTaslakEkler([]); }}>Temizle</Btn>
          <span className="self-center text-[11px] text-slate-400">Ctrl+Enter ile hızlı kaydet</span>
        </div>
        {taslakTablolar.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-500">
            Tablolar notla birlikte kaydedilir; formüller (ör. <code className="rounded bg-slate-100 px-1">=TOPLA(A1:A3)</code>)
            hücrede anında hesaplanır.
          </p>
        )}
      </Card>

      {/* NOTLAR */}
      <Card>
        <Baslik sag={
          <span className="text-xs font-normal text-slate-400">
            📁 {aktifListe} · {liste.length} not
          </span>
        }>
          Notlarım
        </Baslik>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className={`${inp} max-w-[260px]`} value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Notlarda ara..." />
          <Btn kucuk ghost={!sadeceSabit} onClick={() => setSadeceSabit(!sadeceSabit)}>
            {sadeceSabit ? "★ Sabitlenenler" : "📌 Tümü"}
          </Btn>
        </div>

        {liste.length === 0 ? (
          <Bos yazi={`"${aktifListe}" listesinde not yok. Yukarıdaki Not Al bölümünden yazabilirsin.`} />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {liste.map((n) => (
              <div
                key={n.id}
                className={`group relative flex flex-col rounded-2xl border bg-white p-4 transition hover:shadow-md ${
                  n.pinned ? "border-amber-300 bg-amber-50/40" : "border-slate-200 hover:border-slate-400"
                }`}
              >
                {/* ⋮ Google Keep tarzı menü */}
                <button
                  onClick={() => setMenuNot(menuNot === n.id ? null : n.id)}
                  title="Not işlemleri"
                  className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <span className="-mt-1 text-base leading-none tracking-widest">⋮</span>
                </button>

                {menuNot === n.id && (
                  <div className="absolute right-2 top-9 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                    {[
                      { e: n.pinned ? "★ Sabitlemeyi kaldır" : "📌 Başa sabitle", f: () => { duzenle(n.id, { pinned: !n.pinned }); setMenuNot(null); } },
                      { e: "✏️ Düzenle (ayrı ekran)", f: () => duzenleAc(n) },
                      { e: "📋 Kopyala", f: () => notKopyala(n) },
                      { e: `📁 Listeyi değiştir (${listeAd(n)})`, f: () => duzenleAc(n) }
                    ].map((o) => (
                      <button key={o.e} onClick={o.f}
                        className="block w-full px-3 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50">
                        {o.e}
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-100" />
                    <span className="block px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Dışa aktar
                    </span>
                    {([
                      ["📄 Word (.doc) indir", "word"],
                      ["🖨 PDF / Yazdır", "pdf"],
                      ["🌐 HTML indir", "html"],
                      ["📝 Metin (.txt) indir", "txt"]
                    ] as const).map(([e, t]) => (
                      <button key={t} onClick={() => notIndir(n, t)}
                        className="block w-full px-3 py-1.5 text-left text-[13px] text-slate-700 transition hover:bg-slate-50">
                        {e}
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-100" />
                    <button onClick={() => notaCop(n.id)}
                      className="block w-full px-3 py-2 text-left text-[13px] font-medium text-red-600 transition hover:bg-red-50">
                      🗑 Sil (çöpe taşı)
                    </button>
                  </div>
                )}

                <>
                  <div className="mb-1.5 pr-7">
                    <b className="block break-words text-[14px] leading-snug">{n.title}</b>
                  </div>
                  <div
                    className={`min-h-[60px] flex-1 text-[13px] leading-relaxed text-slate-600 zengin-ic ${htmlMi(n.text) ? "" : "whitespace-pre-wrap"} ${YAZI_TIPI[yaziTipi]}`}
                    style={{ fontSize: Math.max(12, yaziBoyu - 2) }}
                    dangerouslySetInnerHTML={{ __html: notHtml(n.text) }}
                  />
                  {(n.tablolar || []).map((t, i) => (
                    <TabloGorunum key={i} tablo={t} />
                  ))}
                  {!!n.ekler?.length && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {n.ekler.map((ek, i) => (
                        <a
                          key={i}
                          href={ek.veri}
                          download={ek.ad}
                          title={`${ek.ad} · ${boyutFmt(ek.boyut)} — indir`}
                          className="flex max-w-[190px] items-center gap-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] text-slate-600 transition hover:border-slate-400 hover:bg-white"
                        >
                          {ek.tur.startsWith("image/") ? "🖼" : "📄"} {ek.ad}
                          <span className="shrink-0 text-slate-400">{boyutFmt(ek.boyut)}</span>
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">📁 {listeAd(n)}</span>
                    {(n.etiketler || []).map((e) => (
                      <span key={e} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">#{e}</span>
                    ))}
                    {!!n.tablolar?.length && (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700">
                        📊 {n.tablolar.length} tablo
                      </span>
                    )}
                  </div>
                  {/* Her kartta görünür düzenle / sil */}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Btn kucuk ghost onClick={() => duzenleAc(n)}>✏️ Düzenle</Btn>
                    <Btn kucuk tehlike onClick={() => notaCop(n.id)}>🗑 Sil</Btn>
                  </div>
                </>
              </div>
            ))}
          </div>
        )}

        {/* 🗑 SİLİNEN NOTLAR */}
        <Card>
          <Baslik sag={<span className="text-xs font-normal text-slate-400">{copNotlar.length} not</span>}>
            🗑 Silinen Notlar
          </Baslik>
          {copNotlar.length === 0 ? (
            <Bos yazi="Çöp boş. Silinen notlar burada tutulur, dilersen geri alabilirsin." />
          ) : (
            <>
              <p className="mb-3 text-xs text-slate-500">
                Silinen notlar <b>kaybolmaz</b>. Buradan geri alabilir veya kalıcı olarak silebilirsin.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {copNotlar.map((n) => (
                  <div key={n.id} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[13px] text-slate-500 line-through">{n.title}</b>
                      <span className="text-[11px] text-slate-400">
                        📁 {listeAd(n)}{n.silindiTarih ? ` · ${trh(n.silindiTarih)} tarihinde silindi` : ""}
                      </span>
                    </div>
                    <Btn kucuk ghost onClick={() => notuGeriAl(n.id)}>↩ Geri al</Btn>
                    <Btn kucuk tehlike onClick={() => kaliciSil(n.id)}>Kalıcı sil</Btn>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <Btn tehlike onClick={copuBosalt}>🗑 Çöpü boşalt ({copNotlar.length})</Btn>
              </div>
            </>
          )}
        </Card>

        <div className="text-xs text-slate-400">Not: "Sil" notu çöpe taşır (kaybolmaz). Kalıcı silme yalnızca çöp bölümünden yapılır.</div>
      </Card>

      {/* ✏️ AYRI EKRANDA (MODAL) DÜZENLEME */}
      <Modal
        acik={!!duzenId}
        kapat={modalKapat}
        baslik="✏️ Notu Düzenle"
        genis
        sag={
          <div className="flex gap-2">
            <Btn kucuk ghost onClick={modalKapat}>Vazgeç</Btn>
            <Btn kucuk onClick={duzenleKaydet}>Kaydet</Btn>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_220px]">
            <Alan etiket="Başlık">
              <input
                className={inp}
                value={duzenBaslik}
                autoFocus
                onChange={(e) => setDuzenBaslik(e.target.value)}
                placeholder="Not başlığı"
              />
            </Alan>
            <Alan etiket="Liste">
              <select className={inp} value={duzenListe} onChange={(e) => setDuzenListe(e.target.value)}>
                {listeler.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </Alan>
          </div>

          <ZenginEditor
            deger={duzenMetin}
            degistir={setDuzenMetin}
            yaziTipi={yaziTipi}
            setYaziTipi={setYaziTipi}
            yaziBoyu={yaziBoyu}
            setYaziBoyu={setYaziBoyu}
            onizleme={modalOnizleme}
            setOnizleme={setModalOnizleme}
            onizle={notHtml}
            minH={220}
            onCtrlEnter={duzenleKaydet}
            placeholder="Notu düzenle… biçimlendir, görsel ekle, emoji koy"
            ipucu="Ctrl+Enter ile kaydet · Esc ile vazgeç"
          />

          {/* EKLER (düzenleme) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <b className="text-[13px] text-slate-700">📎 Ekler {duzenEkler.length ? `(${duzenEkler.length})` : ""}</b>
              <Btn kucuk ghost onClick={() => duzenEkGiris.current?.click()}>
                <Plus size={13} className="mr-1 inline" /> Dosya ekle
              </Btn>
            </div>
            <input
              ref={duzenEkGiris}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const dosyalar = Array.from(e.target.files || []);
                void Promise.all(dosyalar.map(duzenEkEkle));
                e.target.value = "";
              }}
            />
            {duzenEkler.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Görsel, PDF vb. dosya ekleyebilirsin. Ekler notla birlikte saklanır ve kartta indirilebilir.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {duzenEkler.map((ek, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11.5px] text-slate-600">
                    {ek.tur.startsWith("image/") ? "🖼" : "📄"} {ek.ad}
                    <span className="text-slate-400">{boyutFmt(ek.boyut)}</span>
                    <button onClick={() => setDuzenEkler((eski) => eski.filter((_, j) => j !== i))}
                      className="text-slate-400 hover:text-red-500" title="Eki kaldır">✕</button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Tablolar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <b className="text-[13px] text-slate-700">📊 Tablolar</b>
              <Btn kucuk ghost onClick={() => setDuzenTablolar((eski) => [...eski, bosTablo()])}>
                <Plus size={13} className="mr-1 inline" /> Tablo ekle
              </Btn>
            </div>
            <p className="text-[11px] text-slate-500">
              Satır/sütun ekleyip formül yazabilirsin: <code className="rounded bg-white px-1">=TOPLA(A1:A5)</code>,{" "}
              <code className="rounded bg-white px-1">=B2*C2</code>,{" "}
              <code className="rounded bg-white px-1">=EĞER(C2&gt;=100;&quot;uygun&quot;;&quot;pahalı&quot;)</code>
            </p>
            {duzenTablolar.length === 0 && (
              <p className="mt-2 text-[11px] text-slate-400">Henüz tablo yok. "Tablo ekle" ile Excel benzeri bir ızgara oluştur.</p>
            )}
          </div>

          {duzenTablolar.map((t, i) => (
            <TabloEditor
              key={i}
              tablo={t}
              degistir={(yeni) => setDuzenTablolar((eski) => eski.map((x, j) => (j === i ? yeni : x)))}
              sil={() => setDuzenTablolar((eski) => eski.filter((_, j) => j !== i))}
            />
          ))}

          {/* DIŞA AKTARMA (kaydetmeden önce de çalışır) */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Dışa aktar</span>
            {([
              ["📄 Word (.doc)", "word"],
              ["🖨 PDF / Yazdır", "pdf"],
              ["🌐 HTML", "html"],
              ["📝 Metin (.txt)", "txt"]
            ] as const).map(([e, t]) => (
              <Btn key={t} kucuk ghost onClick={() => notIndir(modalNot(), t)}>{e}</Btn>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <Btn onClick={duzenleKaydet}>💾 Kaydet</Btn>
            <Btn ghost onClick={modalKapat}>Vazgeç</Btn>
            <Btn
              tehlike
              className="ml-auto"
              onClick={() => {
                const n = db.notes.find((x) => x.id === duzenId);
                if (!n) return;
                modalKapat();
                notaCop(n.id);
              }}
            >
              🗑 Notu sil
            </Btn>
            <span className="w-full text-[11px] text-slate-400">Ctrl+Enter ile kaydet · Esc ile vazgeç</span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
