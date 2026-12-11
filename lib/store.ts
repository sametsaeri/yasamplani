import { useCallback, useEffect, useRef, useState } from "react";
import { cloudVeriAl, cloudVeriYaz } from "./api";

export type Ledger = {
  id: string;
  name: string;
  color: string;
  /** Defter notu (Base44: Açıklama) */
  aciklama?: string;
  /** Para birimi sembolü (Base44: Para Birimi) */
  paraBirimi?: string;
  /** Panelden gizli defter (veriler silinmez, sadece listeden saklanır) */
  gizli?: boolean;
};
export type AccountType = "current" | "savings" | "bank_card" | "credit_card";
export type Account = {
  id: string;
  ledger_id: string;
  name: string;
  type: AccountType;
  open: number;
  limit: number;
  ekstre: number;
  beklenen: number;
  vadeFark: number;
  /** Base44: cari hesapta vade / ödeme günü (ayın 1-31'i) */
  vadeGun?: number;
  /** bu hesap Genel Bakış panelinde gösterilmesin */
  paneldeGizle?: boolean;
  /** hesap tamamen gizlendi (Finans listesinde de görünmez; Ayarlar'dan geri gelir) */
  gizli?: boolean;
  /** Son bakiye kontrol tarihi — banka/kart ekranından bakılan gün */
  sonKontrolTarih?: string;
  /** Son kontrolde görünen bakiye (elle girilir, otomatik hesaplanmaz) */
  sonKontrolBakiye?: number;
  /** Son hesap mutabakat tarihi (banka ile karşılaştırılıp eşleştirilen gün) */
  mutabakatTarih?: string;
  /** Mutabakatta eşleşen bakiye */
  mutabakatBakiye?: number;
  /** Cari hesapta "vadeli alacak bulunur" → ticari faiz / bugünkü değer paneli açılır */
  vadeliAlacak?: boolean;
};
export type TxType = "income" | "expense" | "transfer";
export type DocType = "yok" | "cek" | "fatura";
export type Tx = {
  id: string;
  ledger_id: string;
  account_id: string;
  to_account_id: string;
  type: TxType;
  amount: number;
  date: string;
  description: string;
  category: string;
  doc: DocType;
  due: string;
  paid: boolean;
  /** Taksitli işlem grubu: sıra no / toplam taksit / grup kimliği */
  taksit?: { no: number; toplam: number; grup: string };
};
export type Budget = { id: string; ledger_id: string; month: string; category: string; limit: number };
export type Goal = { id: string; name: string; target: number; saved: number; date: string };
export type AltGorev = { id: string; text: string; done: boolean };
export type TaskTemplate = {
  id: string;
  text: string;
  prio: "dusuk" | "normal" | "yuksek";
  tarih?: string;
  baslangic?: string;
  bitis?: string;
  liste?: string;
  sureDakika?: number;
};
export type PlanTemplate = {
  id: string;
  ad: string;
  planlar: { text: string; saat: string; bitis?: string; sureDakika?: number }[];
};
export type Task = {
  id: string;
  text: string;
  prio: "dusuk" | "normal" | "yuksek";
  done: boolean;
  aciklama?: string;
  durum?: "bekliyor" | "devam" | "tamam";
  altlar?: AltGorev[];
  /** takvimde gösterilecek son/görev tarihi (YYYY-AA-GG) */
  tarih?: string;
  /** kullanıcı listesi (İşyeri / Ev / …); eski kayıtlarda yoksa "Genel" sayılır */
  liste?: string;
  /** Zaman aralığı başlangıcı (HH:MM) — planlama modülü için */
  baslangic?: string;
  /** Zaman aralığı bitişi (HH:MM) */
  bitis?: string;
  /** Aradaki geçen süre (dakika) — otomatik hesaplanır, elle de girilebilir */
  sureDakika?: number;
};
export type Plan = {
  id: string;
  date: string;
  text: string;
  /** başlangıç saati (SS:DD) */
  saat: string;
  /** bitiş saati (SS:DD) — saat aralığı */
  bitis?: string;
  /** aradaki geçen süre (dakika) */
  sureDakika?: number;
  /** plan tamamlandı mı (eski kayıtlarda yoksa tamamlanmamış sayılır) */
  done?: boolean;
};
/** Düzenli gelir/gider şablonu: her ay otomatik uygulanabilir tekrar kayıt */
export type Sablon = {
  id: string;
  ledger_id: string;
  type: TxType;
  amount: number;
  category: string;
  description: string;
  account_id: string;
  gun: number;
  aktif: boolean;
  sonUygulama: string;
};
export type Habit = { id: string; name: string };
export type HabitLog = { hid: string; date: string };
export type Weight = { id: string; date: string; kg: number };
export type Meal = { id: string; date: string; text: string };
export type Journal = {
  id: string;
  date: string;
  title: string;
  text: string;
  mod: string;
  enerji: number;
  /** kullanıcı etiketleri (#iş #aile gibi serbest metin) */
  etiketler?: string[];
  /** klasör/klassörleme (örn: İş, Aile, Sağlık) */
  klasor?: string;
};
/** Not içindeki Excel benzeri tablo: sütun başlıkları + hücreler (hücre "=…" ile formül tutabilir) */
export type Tablo = {
  ad?: string;
  sutunlar: string[];
  hucreler: string[][];
};

/** Nota eklenen dosya (görsel vb.) — data-URL olarak saklanır, boyutu gösterilir */
export type NotEki = {
  ad: string;
  /** MIME türü (image/png, application/pdf…) */
  tur: string;
  /** Bayt cinsinden özgün boyut */
  boyut: number;
  /** data-URL içeriği */
  veri: string;
};

export type Note = {
  id: string;
  title: string;
  text: string;
  /** kullanıcı listesi (Şifrelerim / Fikirler…); eski kayıtlarda "Genel" */
  liste?: string;
  /** serbest etiketler */
  etiketler?: string[];
  /** notun içindeki tablolar (opsiyonel; eski kayıtlarda yoktur) */
  tablolar?: Tablo[];
  /** nota eklenen dosyalar (görsel/PDF…) */
  ekler?: NotEki[];
  pinned?: boolean;
  /** çöp kutusu: silinen not kaybolmaz, "Silinen Notlar" bölümünde durur */
  silindi?: boolean;
  silindiTarih?: string;
};

export type Db = {
  ledgers: Ledger[];
  aktif: string;
  accounts: Account[];
  transactions: Tx[];
  budgets: Budget[];
  goals: Goal[];
  tasks: Task[];
  gorevSablonlari: TaskTemplate[];
  planSablonlari: PlanTemplate[];
  /** Kullanıcının eklediği özel kategoriler (sabit liste KATEGORILER'e eklenir) */
  kategoriler: string[];
  plans: Plan[];
  sablonlar: Sablon[];
  habits: Habit[];
  habitLogs: HabitLog[];
  weights: Weight[];
  meals: Meal[];
  journal: Journal[];
  notes: Note[];
  /** Bulut senkronu zaman damgası: bu veri son olarak ne zaman yazıldı (ISO).
   *  PC (masaüstü) ↔ Web senkronunda hangi tarafın güncel olduğunu anlamaya yarar. */
  sonKayit?: string;
  /** Kullanıcının oluşturduğu görev listeleri. Liste, görevlerden TÜRETİLMEZ;
   *  aksi halde son görev silinince liste de kayboluyordu. Eski kayıtlarda yoksa
   *  görevlerden türetilerek doldurulur. */
  listeler?: string[];
  /** Finans ekranında defter başına açık paneller (widget).
   *  Ana sayfada yalnızca hesaplar listesi durur; diğer bloklar defterin ⋮
   *  menüsünden gösterilip gizlenir. Anahtar: defter id, değer: widget kodları.
   *  Eski kayıtlarda yoksa tümü açık gelir (kullanıcı kendi düzenine göre kapatır). */
  widgetler?: Record<string, string[]>;
  /** Hesap detayında açık paneller. Anahtar: hesap id. Hesap ⋮ menüsünden yönetilir. */
  widgetlerHesap?: Record<string, string[]>;
  kiloHedef: { hedef: number; boy: number; tarih: string };
  ayarlar: Ayarlar;
};

export type Ayarlar = {
  tema: string;
  vurgu: string;
  moduller: Record<string, boolean>;
  varsayilanDefter: string;
  kilitDakika: number;
  yedekDakika: number;
  ollamaModel: string;
  ollamaVision: string;
  asistanAd: string;
  /** masaüstü ödeme bildirimleri açık mı */
  bildirim: boolean;
  /** ödeme anahtarı → en son bildirildiği gün (aynı uyarı iki kez çınlamaz) */
  sonBildirim: Record<string, string>;
};

export const KATEGORILER = ["Diğer", "Market", "Fatura", "Kira", "Maaş", "Ulaşım", "Yemek", "Sağlık", "Eğitim", "Eğlence", "Alışveriş", "Yatırım", "Abonelik", "Transfer"];

/** Sabit kategorilere, kullanıcının eklediklerini birleştirir.
 *  Bütçe / işlem / şablon formlarında hep bu kullanılır; Transfer dışlanması
 *  ilgili formun işidir. */
export function kategorilerListesi(db?: Db | null): string[] {
  const ozel = Array.isArray(db?.kategoriler) ? db!.kategoriler.map((k) => String(k).trim()).filter(Boolean) : [];
  return [...new Set([...KATEGORILER, ...ozel])];
}
export const VARSAYILAN_AYAR: Ayarlar = {
  tema: "acik",
  vurgu: "lacivert",
  moduller: {},
  varsayilanDefter: "",
  kilitDakika: 0,
  yedekDakika: 2,
  ollamaModel: "",
  ollamaVision: "",
  asistanAd: "Asistan",
  bildirim: true,
  sonBildirim: {}
};

export const HESAP_TIP_AD: Record<AccountType, string> = {
  current: "Cari / Nakit",
  savings: "Birikim",
  bank_card: "Banka",
  credit_card: "Kredi Kartı"
};

const KEY = "hp-next-v1";

function seed(): Db {
  return {
    ledgers: [
      { id: "d1", name: "Kişisel Bütçe", color: "#3b82f6" },
      { id: "d2", name: "Aylık Bütçe Dağılımı", color: "#f59e0b" },
      { id: "d3", name: "Alacak Takip Defteri", color: "#ef4444" }
    ],
    aktif: "d1",
    ayarlar: {
      tema: "acik",
      vurgu: "lacivert",
      moduller: {},
      varsayilanDefter: "",
      kilitDakika: 0,
      yedekDakika: 2,
      ollamaModel: "",
      ollamaVision: "",
      asistanAd: "Asistan",
      bildirim: true,
      sonBildirim: {}
    },
    accounts: [
      { id: "h1", ledger_id: "d1", name: "Nakit", type: "current", open: 0, limit: 0, ekstre: 0, beklenen: 0, vadeFark: 0 },
      { id: "h2", ledger_id: "d1", name: "Banka", type: "savings", open: 0, limit: 0, ekstre: 0, beklenen: 0, vadeFark: 0 }
    ],
    gorevSablonlari: [
      { id: "s1", text: "🏃 Sabah Koşusu", prio: "normal", baslangic: "07:00", bitis: "07:30" },
      { id: "s2", text: "☕ Kahvaltı", prio: "normal" },
      { id: "s3", text: "📚 Kitap Oku (30 sayfa)", prio: "dusuk" },
      { id: "s4", text: "🧘 Meditasyon (10 dk)", prio: "dusuk" },
      { id: "s5", text: "💊 Vitamin al", prio: "yuksek" },
      { id: "s6", text: "📧 E-postaları yanıtla", prio: "normal" },
    ],
    planSablonlari: [],
    kategoriler: [],
    transactions: [],
    budgets: [],
    goals: [],
    tasks: [],
    sablonlar: [],
    plans: [],
    habits: [],
    habitLogs: [],
    weights: [],
    meals: [],
    journal: [],
    notes: [],
    kiloHedef: { hedef: 0, boy: 0, tarih: "" }
  };
}

function legacyVeri(): Db | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && (Array.isArray(d.ledgers) || Array.isArray(d.transactions))) {
      const t = Array.isArray(d.transactions) ? d.transactions.length : 0;
      const l = Array.isArray(d.ledgers) ? d.ledgers.length : 0;
      if (l > 0 || t > 0) return d;
    }
  } catch {
    /* yok say */
  }
  return null;
}

function snapshotOku(anahtar: string): { veri: Db; tarih: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(`hp-otoyedek:${anahtar}`) || "[]");
    if (Array.isArray(v) && v.length > 0 && v[0].veri && Array.isArray(v[0].veri.ledgers) && v[0].veri.ledgers.length > 0)
      return { veri: v[0].veri, tarih: v[0].tarih || "" };
  } catch {
    /* yok say */
  }
  return null;
}

function tazele(d: Db): Db {
  const base = seed();
  return { ...base, ...d, ayarlar: { ...base.ayarlar, ...(d.ayarlar || {}) } };
}

/** Anahtar → güvenli dosya adı. ":" @ vb. karakterler Windows'ta yasak olduğundan
 *  harfsayı-._ dışındaki karakterler "-" olur; çakışmayı önlemek için anahtar
 *  içeriğinden türetilmiş kısa öz eklenir. ("hp-next-v1:a@b.com" → benzersiz ad) */
function kisaAd(anahtar: string): string {
  let oz = 0;
  for (let i = 0; i < anahtar.length; i++) oz = (oz * 31 + anahtar.charCodeAt(i)) >>> 0;
  return anahtar.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 48) + "-" + oz.toString(36);
}

function load(anahtar: string): { db: Db; not: string | null } {
  const taze = (d: Db) => tazele(d);
  let bozukMu = false;
  try {
    const raw = localStorage.getItem(anahtar);
    if (raw) {
      try {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.ledgers) && d.ledgers.length > 0) return { db: taze(d), not: null };
        bozukMu = !!raw.trim();
      } catch {
        bozukMu = true; // geçersiz JSON
      }
      // B4: bozuk ham metni asla atma — kurtarma için ayrı anahtara sakla
      if (bozukMu) {
        try {
          localStorage.setItem(`hp-bozuk:${anahtar}`, raw);
          localStorage.setItem(`hp-bozuk-zaman:${anahtar}`, new Date().toLocaleString("tr-TR"));
        } catch { /* alan dolu olabilir */ }
      }
    }
  } catch {
    bozukMu = true;
  }
  const yedek = snapshotOku(anahtar);
  if (yedek) return { db: taze(yedek.veri), not: `Veri okunamadı → otomatik yedekten geri yüklendi (${yedek.tarih}). Bozuk kopya "hp-bozuk" anahtarında saklandı, hiçbir şey yapman gerekmedi.` };
  if (anahtar !== KEY) {
    // Geçmiş göçü YALNIZCA aynı oturumda açan kullanıcıya: anahtar
    // "hp-next-v1:<eposta>" şeklindedir ve eski tek-anahtar verisi (hp-next-v1)
    // sadece e-posta birebir eşleşiyorsa devralınır. Böylece yeni bir kullanıcı
    // asla başkasının (eski tek kullanıcının) defterini göremez.
    const eposta = anahtar.replace(/^hp-next-v1:/, "");
    let oturumE = "";
    try { oturumE = (localStorage.getItem("hp-session") || "").trim().toLowerCase(); } catch { /* yok say */ }
    if (eposta && oturumE === eposta.trim().toLowerCase()) {
      const eski = legacyVeri();
      if (eski) {
        const base = seed();
        return { db: { ...base, ...eski, ayarlar: { ...base.ayarlar } }, not: null };
      }
    }
  }
  if (bozukMu) return { db: seed(), not: "Veri okunamadı ve yedek bulunamadı → boş başlandı. Bozuk kopya tarayıcıda saklandı (Rapor → Kurtarma bölümünden indirebilirsin)." };
  return { db: seed(), not: null };
}

export type SenkronDurum = "beklemede" | "gonderiliyor" | "tamam" | "buluttan-alindi" | "kapatildi" | "baglanti-yok" | "cakisma" | "kayip-engellendi";

export type SenkronBilgi = {
  durum: SenkronDurum;
  /** Durumun oluştuğu saat ("14:32") */
  zaman: string;
  /** Elle yeniden senkronlama (KullanıcıPaneli → "Şimdi senkronla") */
  guncelle: () => void;
};

/** senkron durumu sarmalayıcısı — setDb yeniden çizim yapmadan güncellenir. */
function saatDamgasi(): string {
  return new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

/** localStorage'daki anahtarın verisini Db olarak okur (geçerliyse). */
function yerelDbOku(anahtar: string): Db | null {
  try {
    const raw = localStorage.getItem(anahtar);
    const d = raw ? JSON.parse(raw) : null;
    if (d && Array.isArray(d.ledgers) && d.ledgers.length > 0) return d as Db;
  } catch { /* yoksay */ }
  return null;
}

// --- Surum takipli senkron durumu (localStorage) -------------------------------
// surum: bu cihazin en son esitledigi sunucu surumu. kirli: buluta gonderilmemis
// yerel degisiklik var. Cakismada yerel kopya ayrica saklanir (veri kaybolmaz).
const SURUM = (k: string) => `${k}:bulut-surum`;
const KIRLI = (k: string) => `${k}:bulut-kirli`;
export const CAKISMA = (k: string) => `hp-cakisma:${k}`;
function surumOku(k: string): number | null {
  const v = localStorage.getItem(SURUM(k));
  return v !== null && /^\d+$/.test(v) ? Number(v) : null;
}
function surumYaz(k: string, v: number) { try { localStorage.setItem(SURUM(k), String(v)); } catch { /* */ } }
function kirliMi(k: string): boolean { return localStorage.getItem(KIRLI(k)) === "1"; }
function kirliYaz(k: string, v: boolean) { try { if (v) localStorage.setItem(KIRLI(k), "1"); else localStorage.removeItem(KIRLI(k)); } catch { /* */ } }
// Taban: bu cihazin bulutla en son esitledigi veri. Cakismada 3 yollu
// birlestirme icin kullanilir (taban ↔ yerel ↔ sunucu).
const TABAN = (k: string) => `${k}:bulut-taban`;
function tabanYaz(k: string, veri: unknown) { try { localStorage.setItem(TABAN(k), JSON.stringify(veri)); } catch { /* */ } }
function tabanOku(k: string): any | null { try { return JSON.parse(localStorage.getItem(TABAN(k)) || "null"); } catch { return null; } }

/**
 * 3 yollu birlestirme: sunucu esas alinir; yerelde tabana gore yapilan
 * degisiklikler (yeni / duzenlenen / silinen kayit) sunucunun da ayni kaydi
 * degistirmedigi yerlerde uygulanir. Kimlikli (id) dizi alanlari kayit
 * bazinda, diger alanlar alan bazinda birlestirilir. Iki taraf ayni kaydi
 * degistirdiyse sunucu kazanir (yerel hal cakisma yedeginde durur).
 */
export function ucYolluBirlestir(taban: any, yerel: any, sunucu: any): any {
  const es = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const sonuc: any = { ...sunucu };
  const alanlar = new Set([...Object.keys(yerel || {}), ...Object.keys(sunucu || {})]);
  alanlar.forEach((alan) => {
    if (alan === "sonKayit") return;
    const t = taban?.[alan], y = yerel?.[alan], s = sunucu?.[alan];
    if (es(y, t)) return; // yerelde degismemis → sunucu
    if (es(s, t)) { sonuc[alan] = y; return; } // yalniz yerelde degismis → yerel
    const kimlikli = (v: unknown) => Array.isArray(v) && v.every((x) => x && typeof x === "object" && "id" in x);
    if (kimlikli(y) && kimlikli(s) && (t === undefined || kimlikli(t))) {
      const harita = (v: any[] | undefined) => new Map((v || []).map((x: any) => [x.id, x]));
      const T = harita(t), Y = harita(y), S = harita(s);
      const cikti: any[] = [];
      (s as any[]).forEach((sx) => {
        const yx = Y.get(sx.id), tx = T.get(sx.id);
        if (!yx) { if (tx && es(sx, tx)) return; cikti.push(sx); return; } // yerelde silinmis (sunucu degistirmediyse sil)
        if (tx && es(sx, tx) && !es(yx, tx)) { cikti.push(yx); return; } // yalniz yerelde duzenlenmis
        cikti.push(sx);
      });
      (y as any[]).forEach((yx) => { if (!S.has(yx.id) && !T.has(yx.id)) cikti.push(yx); }); // yerelde yeni
      sonuc[alan] = cikti;
    }
    // ikisi de degismis, kimliksiz alan → sunucu kalir
  });
  return sonuc;
}

/** Cakismada ezilecek yerel veriyi sakla: son 10 kopya + masaustunde diske dosya. */
function cakismaYedekle(k: string, veri: Db) {
  try {
    const liste = JSON.parse(localStorage.getItem(CAKISMA(k)) || "[]");
    const l = Array.isArray(liste) ? liste : [];
    l.unshift({ id: new Date().toISOString(), tarih: new Date().toLocaleString("tr-TR"), veri });
    localStorage.setItem(CAKISMA(k), JSON.stringify(l.slice(0, 10)));
  } catch { /* depolama dolu */ }
  try {
    const ad = `z-cakisma-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    (window as any).elektron?.yedekYaz(ad, JSON.stringify(veri)).catch(() => {});
  } catch { /* */ }
}

export function useDb(anahtar: string = KEY) {
  const [ilk] = useState(() => {
    if (typeof window === "undefined") return { db: seed(), not: null as string | null };
    return load(anahtar);
  });
  const [db, setDbState] = useState<Db>(ilk.db);
  const [senkron, setSenkron] = useState<{ durum: SenkronDurum; zaman: string }>(() => ({
    durum: "beklemede",
    zaman: ""
  }));
  // Son yerel yazma zamanı (ms) — bulut çakışma çözümünde kullanılır
  const sonYerelYazimRef = useRef(0);
  const yaziyorRef = useRef(false);

  // D2: localStorage boş/bozuksa dosya veritabanından otomatik geri yükleme
  useEffect(() => {
    if (typeof window === "undefined") return;
    let gecerli = false;
    try {
      const raw = localStorage.getItem(anahtar);
      const d = raw ? JSON.parse(raw) : null;
      gecerli = !!(d && Array.isArray(d.ledgers) && d.ledgers.length > 0);
    } catch {
      gecerli = false;
    }
    if (gecerli) return;
    // 1) Masaüstü (Electron) dosya veritabanı — kullanıcı bazlı dosyada tavsiye edilir.
    if (window.elektron) {
      window.elektron
        .veriOku(anahtar)
        .then((s) => {
          if (!s) return;
          try {
            const d = JSON.parse(s);
            if (d && Array.isArray(d.ledgers) && d.ledgers.length > 0) setDbState(tazele(d));
          } catch { /* bozuk → boş başla */ }
        })
        .catch(() => {});
      return;
    }
    // 2) Web: BOŞ hesaba başka kimsenin verisi ASLA otomatik yüklenmez.
    //    (Eskiden /masaustu-veri.json her yeni hesaba ilk kullanıcının defterlerini
    //    dolduruyordu — veri izolasyonu hatası. Kaldırıldı; veriler yalnız bulut
    //    senkronu ile kendi hesaplarına gelir.)
  }, [anahtar]);

  const anlamli = (veri: unknown): boolean => {
    const d = veri as Db | null | undefined;
    if (!d || typeof d !== "object") return false;
    const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
    const skor =
      n(d.transactions) + n(d.plans) + n(d.notes) + n(d.journal) + n(d.goals) +
      n(d.tasks) + n(d.budgets) + n(d.sablonlar) + n(d.habits) + n(d.habitLogs) +
      n(d.weights) + n(d.meals) +
      Math.max(0, n(d.accounts) - 2) +
      Math.max(0, n(d.ledgers) - 3);
    return skor > 0;
  };
  const sunucuDok = (veri: unknown): veri is Db => {
    const d = veri as Db;
    return !!(d && Array.isArray(d.ledgers) && d.ledgers.length > 0);
  };

  // Bulut (Neon) senkronizasyonu — SURUM KONTROLLU (veri kaybi olmaz):
  //  - Sunucu her kayitta surum numarasini 1 artirir; bu cihaz en son gordugu
  //    surumu saklar. Kayit yalniz o surum hala gecerliyse kabul edilir.
  //  - Sunucu surumu degismis + yerelde gonderilmemis degisiklik yok → bulut uygulanir.
  //  - Sunucu surumu degismis + yerelde gonderilmemis degisiklik VAR → cakisma:
  //    bulut uygulanir, yerel kopya "cakisma yedegi" olarak saklanir.
  //  - Sunucu surumu ayni + yerel kirli → yerel buluta gonderilir.
  //  - 2 dakikada bir ve sekmeye donuldugunde kontrol edilir.
  const iptalRef = useRef(false);

  const bulutuUygula = (veri: Db, surum: number) => {
    surumRef.current = surum;
    surumYaz(anahtar, surum);
    kirliYaz(anahtar, false);
    tabanYaz(anahtar, veri);
    kullaniciDegistirdiRef.current = false;
    setDbState(tazele(veri));
  };

  // Yereldeki EN GUNCEL veriyi buluta gonderir (sirayla; ayni anda tek istek).
  const buluttaItele = useCallback((): Promise<void> => {
    const is = itmeZinciriRef.current.then(async () => {
      if (iptalRef.current) return;
      const yerel = yerelDbOku(anahtar);
      if (!yerel || !kirliMi(anahtar) || surumRef.current === null) return;
      let r = await cloudVeriYaz(yerel, surumRef.current);
      if (!r.ok && r.neden === "buyuk-kayip") {
        const onay = typeof window !== "undefined" && window.confirm(
          "Bu kayıt buluttaki verilerin yarısından fazlasını silecek.\n\nBilerek mi sildin? (Tamam = buluta kaydet, İptal = bulutu koru)"
        );
        if (!onay) {
          setSenkron({ durum: "kayip-engellendi", zaman: saatDamgasi() });
          return;
        }
        r = await cloudVeriYaz(yerel, surumRef.current, true);
      }
      if (r.ok) {
        surumRef.current = r.version;
        surumYaz(anahtar, r.version);
        tabanYaz(anahtar, yerel);
        // gonderim sirasinda yeni degisiklik olduysa kirli kalsin
        if (JSON.stringify(yerelDbOku(anahtar)) === JSON.stringify(yerel)) kirliYaz(anahtar, false);
        setSenkron({ durum: "tamam", zaman: saatDamgasi() });
        return;
      }
      if (r.neden === "surum") {
        // baska cihaz daha yeni veri yazmis → tam senkron (cakisma yedegiyle)
        surumRef.current = null;
        void senkronYapRef.current();
        return;
      }
      setSenkron({ durum: "baglanti-yok", zaman: saatDamgasi() });
    }).catch(() => {});
    itmeZinciriRef.current = is;
    return is;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar]);

  const senkronYap = useCallback(async (): Promise<void> => {
    if (typeof window === "undefined") return;
    try {
      setSenkron((s) => (s.durum === "beklemede" || s.durum === "baglanti-yok" ? { ...s, durum: "gonderiliyor" } : s));
      const b = await cloudVeriAl();
      if (iptalRef.current) return;
      if (!b) { setSenkron({ durum: "baglanti-yok", zaman: saatDamgasi() }); return; }
      const sunucu = b.data;
      const yerel = yerelDbOku(anahtar);
      const kirli = kirliMi(anahtar);
      const sonSurum = surumOku(anahtar);

      // Sunucu bos → anlamli yereli gonder
      if (!sunucuDok(sunucu)) {
        surumRef.current = b.version;
        if (yerel && anlamli(yerel)) { kirliYaz(anahtar, true); await buluttaItele(); }
        else setSenkron({ durum: "beklemede", zaman: saatDamgasi() });
        return;
      }
      // KORUMA: bos/seed bulut, dolu yerelin ustune ASLA yazilmaz
      if (yerel && anlamli(yerel) && !anlamli(sunucu)) {
        surumRef.current = b.version;
        kirliYaz(anahtar, true);
        await buluttaItele();
        return;
      }
      if (sonSurum !== null && b.version === sonSurum) {
        surumRef.current = b.version;
        if (kirli) { await buluttaItele(); return; }
        setSenkron({ durum: "tamam", zaman: saatDamgasi() });
        return;
      }
      // Sunucu baska yerden guncellenmis (ya da bu cihaz ilk kez surumlu senkronda)
      const farkli = !!yerel && JSON.stringify({ ...yerel, sonKayit: "" }) !== JSON.stringify({ ...sunucu, sonKayit: "" });
      const cakisma = farkli && (kirli || sonSurum === null) && anlamli(yerel);
      if (cakisma && yerel) cakismaYedekle(anahtar, yerel);
      const taban = tabanOku(anahtar);
      if (cakisma && kirli && yerel && taban) {
        // Iki tarafin degisikliklerini birlestir, bulutu uygula, birlesmis hali gonder
        const birlesik = ucYolluBirlestir(taban, yerel, sunucu) as Db;
        bulutuUygula(sunucu, b.version);
        kullaniciDegistirdiRef.current = true; // birlesik hal buluta gidecek
        setDbState(tazele(birlesik));
        setSenkron({ durum: "cakisma", zaman: saatDamgasi() });
        return;
      }
      bulutuUygula(sunucu, b.version);
      setSenkron({ durum: cakisma && kirli ? "cakisma" : "buluttan-alindi", zaman: saatDamgasi() });
    } catch {
      setSenkron({ durum: "baglanti-yok", zaman: saatDamgasi() });
    }
  }, [anahtar, buluttaItele]);
  const senkronYapRef = useRef(senkronYap);
  senkronYapRef.current = senkronYap;

  useEffect(() => {
    if (typeof window === "undefined") return;
    iptalRef.current = false;
    void senkronYap();
    // Diğer cihazda yapılan değişiklikleri periyodik çek (2 dakikada bir)
    const id = window.setInterval(() => {
      if (yaziyorRef.current) return;
      void senkronYap();
    }, 120_000);
    // Sekmeye/pencereye donuldugunde hemen kontrol et (baska cihazdaki degisiklik gelsin)
    const gorunur = () => { if (document.visibilityState === "visible" && !yaziyorRef.current) void senkronYap(); };
    document.addEventListener("visibilitychange", gorunur);
    return () => { iptalRef.current = true; window.clearInterval(id); document.removeEventListener("visibilitychange", gorunur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Not: kayıt gecikmeli. Önceden her tuş vuruşunda iki kez JSON.stringify +
    // senkron localStorage yazması arayüzü donduruyordu. Hem depoya hem dosyaya
    // tek metinle, her tuş vuruşunda değil ~400 ms boşlukta yazılır.
    const yaz = () => {
      yaziyorRef.current = true;
      // Son yazma zamanı damgası — bulutla eşleşmede "kim daha yeni" buradan bilinir
      const damga = new Date().toISOString();
      sonYerelYazimRef.current = Date.parse(damga);
      const s = JSON.stringify({ ...db, sonKayit: damga });
      try {
        localStorage.setItem(anahtar, s);
      } catch {
        /* depolama dolu olabilir */
      }
      // Bulut (Neon): YALNIZ kullanicinin yaptigi degisiklik gonderilir (surum
      // kontrollu). Buluttan gelen / ilk yuklenen veri geri gonderilmez → eski
      // veri tasiyan bir cihaz yeni verinin ustune yazamaz.
      if (kullaniciDegistirdiRef.current) {
        kullaniciDegistirdiRef.current = false;
        kirliYaz(anahtar, true);
        void buluttaItele();
      }
      // D2: masaüstünde veri diske de yazılır (tarayıcı deposu silinse bile kaybolmaz).
      // Kullanıcı bazlı dosyaya yazılır → masaüstünde hesaplar birbirinin
      // defterini göremez (aynı andaki tek dosya paylaşımı hatası giderildi).
      window.elektron?.veriYaz(s, anahtar).catch(() => {});
      // yazma kilidini hemen sonra aç (periyodik bulut kontrolünü engellememek için)
      window.setTimeout(() => { yaziyorRef.current = false; }, 1200);
      return s;
    };
    const id = window.setTimeout(yaz, 400);
    // Uygulama kapanıyorsa bekleyen yazmayı ilet + altına "kapanış yedeği" bırak:
    // kullanıcı uygulamadan çıkmadan çift taraflı güvenli olur (son veri + yedek).
    const aninda = () => {
      window.clearTimeout(id);
      const s = yaz();
      try {
        // kapanış yedeği kullanıcı bazlı ad taşır (farklı hesaplar üstüne yazmaz)
        window.elektron?.yedekYaz(`z-kapanis-son-${kisaAd(anahtar)}.json`, s).catch(() => {});
      } catch {
        /* masaüstü değilse yoksay */
      }
    };
    window.addEventListener("beforeunload", aninda);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("beforeunload", aninda);
      yaziyorRef.current = false;
    };
  }, [db, anahtar]);

  // true → bir sonraki db degisikligi KULLANICIDAN geldi (buluta gonderilir).
  // Buluttan uygulanan / ilk yuklenen veri buluta geri gonderilmez.
  const kullaniciDegistirdiRef = useRef(false);
  const surumRef = useRef<number | null>(null);
  const itmeZinciriRef = useRef<Promise<void>>(Promise.resolve());

  const setDb = (updater: (d: Db) => Db) => {
    kullaniciDegistirdiRef.current = true;
    // Not: structuredClone burada her tuş vuruşunda tüm veritabanını klonlayıp,
    // değişmeyen alanların referansını da bozarak tüm useMemo'ları geçersiz
    // kılıyordu → arayüz veri büyüdükçe donuyordu. Güncelleyiciler zaten
    // değişmez(stil) yazıldığı için sığ kopya yeterli: değişmeyen alanlar
    // aynı referansta kalır, memo önbellekleri çalışır.
    setDbState((prev) => ({ ...prev, ...updater(prev) }));
  };

  const replaceAll = (next: Db) => { kullaniciDegistirdiRef.current = true; setDbState(tazele(next)); };

  const senkronBilgi: SenkronBilgi = {
    durum: senkron.durum,
    zaman: senkron.zaman,
    guncelle: () => { void senkronYap(); }
  };

  return { db, setDb, replaceAll, kurtarma: ilk.not, senkron: senkronBilgi };
}
