import type { Db } from "./store";

export type OtoBilgi = { id: string; tarih: string; boyut: number };

const ANA = (k: string) => `hp-otoyedek:${k}`;
const GUN_ANA = (k: string) => `hp-gunluk-yedek:${k}`;
const ZAMAN = (k: string) => `hp-otoyedek-zaman:${k}`;
const GUN_ZAMAN = (k: string) => `hp-gunluk-yedek-zaman:${k}`;
// Rolling gunluk yedek: son 30 gun tutulur.
export const GUNLUK_AZAMI = 30;
const SURE = 120000;
const BOYUT = 8000000;

type Kayit = { id: string; tarih: string; veri: Db };

export function gunAnahtari(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const g = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${g}`;
}

function oku(anahtar: string): Kayit[] {
  try {
    const v = JSON.parse(localStorage.getItem(anahtar) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function otoListele(kullanici: string): OtoBilgi[] {
  try {
    return oku(ANA(kullanici)).map((o) => ({ id: o.id, tarih: o.tarih, boyut: JSON.stringify(o.veri).length }));
  } catch {
    return [];
  }
}

export function gunlukListele(kullanici: string): OtoBilgi[] {
  try {
    return oku(GUN_ANA(kullanici)).map((o) => ({ id: o.id, tarih: o.tarih, boyut: JSON.stringify(o.veri).length }));
  } catch {
    return [];
  }
}

function anlamliDb(db: Db): boolean {
  const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  const skor =
    n(db.transactions) + n(db.plans) + n(db.notes) + n(db.journal) + n(db.goals) +
    n(db.tasks) + n(db.budgets) + n(db.sablonlar) + n(db.habits) + n(db.habitLogs) +
    n(db.weights) + n(db.meals) + Math.max(0, n(db.accounts) - 2) + Math.max(0, n(db.ledgers) - 3);
  return skor > 0;
}

/**
 * Her veri degisikliginde cagrilir: 2 dk'dan sik yazmaz, son 1 anlik goruntu
 * tutar (hizli kurtarma). Ayrica gunde 1 kez 30 gunluk rolling yedek alir.
 */
export function otoYedekle(db: Db, kullanici: string): { yazildi: boolean; metin: string; gunlukYazildi: boolean; gunlukMetin: string; gunlukId: string } {
  const bos = { yazildi: false, metin: "", gunlukYazildi: false, gunlukMetin: "", gunlukId: "" };
  try {
    const simdi = Date.now();
    const son = Number(localStorage.getItem(ZAMAN(kullanici)) || 0);
    const metin = JSON.stringify(db);
    if (metin.length > BOYUT) return bos;

    let yazildi = false;
    if (simdi - son >= SURE) {
      const liste = oku(ANA(kullanici));
      const id = new Date(simdi).toISOString().replace(/[:.]/g, "-");
      liste.unshift({ id, tarih: new Date(simdi).toLocaleString("tr-TR"), veri: db });
      localStorage.setItem(ANA(kullanici), JSON.stringify(liste.slice(0, 1)));
      localStorage.setItem(ZAMAN(kullanici), String(simdi));
      yazildi = true;
    }

    // Gunluk rolling 30 (sadece anlamli veri)
    let gunlukYazildi = false;
    let gunlukMetin = "";
    let gunlukId = "";
    if (anlamliDb(db)) {
      const bugun = gunAnahtari(new Date(simdi));
      const sonGun = localStorage.getItem(GUN_ZAMAN(kullanici)) || "";
      const gunlukListe = oku(GUN_ANA(kullanici));
      const bugunVar = gunlukListe.some((x) => x.id === bugun);
      // her zaman bugunun kaydini localStorage'da taze tut
      const filtre = gunlukListe.filter((x) => x.id !== bugun);
      filtre.unshift({ id: bugun, tarih: new Date(simdi).toLocaleString("tr-TR"), veri: db });
      localStorage.setItem(GUN_ANA(kullanici), JSON.stringify(filtre.slice(0, GUNLUK_AZAMI)));
      // diske/neona: gun degistiginde hemen; ayni gun icinde en az 30 dk arayla guncelle (gun sonu durumu yakalansın)
      const sonGunlukMs = Number(localStorage.getItem(GUN_ZAMAN(kullanici) + ":ms") || 0);
      if (sonGun !== bugun || !bugunVar || (simdi - sonGunlukMs) >= 30 * 60 * 1000) {
        localStorage.setItem(GUN_ZAMAN(kullanici), bugun);
        localStorage.setItem(GUN_ZAMAN(kullanici) + ":ms", String(simdi));
        gunlukYazildi = true;
      }
      gunlukMetin = metin;
      gunlukId = bugun;
    }

    return { yazildi, metin: yazildi ? metin : "", gunlukYazildi, gunlukMetin, gunlukId };
  } catch {
    return { yazildi: false, metin: "", gunlukYazildi: false, gunlukMetin: "", gunlukId: "" };
  }
}

export function otoOku(kullanici: string, id: string): Db | null {
  try {
    const o = oku(ANA(kullanici)).find((x) => x.id === id);
    if (o) return o.veri as Db;
    const g = oku(GUN_ANA(kullanici)).find((x) => x.id === id);
    return g ? (g.veri as Db) : null;
  } catch {
    return null;
  }
}

export function gunlukOku(kullanici: string, id: string): Db | null {
  try {
    const o = oku(GUN_ANA(kullanici)).find((x) => x.id === id);
    return o ? (o.veri as Db) : null;
  } catch {
    return null;
  }
}
