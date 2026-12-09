// Web (tarayıcı) için: kullanıcının seçtiği PC klasörüne otomatik yedek.
// File System Access API (Chrome / Edge). Klasör izni IndexedDB'de saklanır;
// tarayıcı yeniden açıldığında izin bir kez tıkla tekrar onaylanır.
// Masaüstü (Electron) uygulaması zaten kendi yedekler klasörüne yazar.
//
// Dosyalar:
//   hesap-planim-son.json            → her değişiklikte (en fazla 2 dk'da bir) güncel hâl
//   hesap-planim-YYYY-MM-DD.json     → her gün 1 dosya (gün içinde güncellenir), silinmez

const DB_AD = "hp-pc-yedek";
const DEPO = "klasor";
const durumAnahtari = (k: string) => `hp-pc-yedek-son:${k}`;

export type PcYedekDurum = "desteklenmiyor" | "secilmedi" | "izin-gerekli" | "hazir";

export function pcYedekDestekli(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window && !(window as any).elektron;
}

function idb(): Promise<IDBDatabase> {
  return new Promise((coz, red) => {
    const r = indexedDB.open(DB_AD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(DEPO);
    r.onsuccess = () => coz(r.result);
    r.onerror = () => red(r.error);
  });
}
async function idbAl(anahtar: string): Promise<any> {
  const d = await idb();
  return new Promise((coz, red) => {
    const t = d.transaction(DEPO, "readonly").objectStore(DEPO).get(anahtar);
    t.onsuccess = () => coz(t.result);
    t.onerror = () => red(t.error);
  });
}
async function idbYaz(anahtar: string, deger: any): Promise<void> {
  const d = await idb();
  return new Promise((coz, red) => {
    const t = d.transaction(DEPO, "readwrite").objectStore(DEPO).put(deger, anahtar);
    t.onsuccess = () => coz();
    t.onerror = () => red(t.error);
  });
}

async function klasorAl(k: string): Promise<any | null> {
  try { return (await idbAl(k)) || null; } catch { return null; }
}

export async function pcYedekDurum(k: string): Promise<{ durum: PcYedekDurum; ad?: string; son?: string }> {
  if (!pcYedekDestekli()) return { durum: "desteklenmiyor" };
  const h = await klasorAl(k);
  if (!h) return { durum: "secilmedi" };
  const son = localStorage.getItem(durumAnahtari(k)) || undefined;
  try {
    const izin = await h.queryPermission({ mode: "readwrite" });
    return { durum: izin === "granted" ? "hazir" : "izin-gerekli", ad: h.name, son };
  } catch {
    return { durum: "izin-gerekli", ad: h.name, son };
  }
}

/** Kullanıcı tıklamasıyla çağrılmalı (klasör seçtirir). */
export async function pcKlasorSec(k: string): Promise<boolean> {
  try {
    const h = await (window as any).showDirectoryPicker({ id: "hesap-planim-yedek", mode: "readwrite" });
    await idbYaz(k, h);
    return true;
  } catch { return false; }
}

/** Kullanıcı tıklamasıyla çağrılmalı (tarayıcı yeniden açıldıktan sonra izni yeniler). */
export async function pcIzinYenile(k: string): Promise<boolean> {
  const h = await klasorAl(k);
  if (!h) return false;
  try { return (await h.requestPermission({ mode: "readwrite" })) === "granted"; } catch { return false; }
}

async function dosyaYaz(h: any, ad: string, metin: string) {
  const f = await h.getFileHandle(ad, { create: true });
  const w = await f.createWritable();
  await w.write(metin);
  await w.close();
}

/** Sessiz yedek: izin yoksa hiçbir şey sormadan atlar. */
export async function pcYedekYaz(k: string, metin: string, gun?: string): Promise<boolean> {
  if (!pcYedekDestekli() || !metin) return false;
  const h = await klasorAl(k);
  if (!h) return false;
  try {
    if ((await h.queryPermission({ mode: "readwrite" })) !== "granted") return false;
    await dosyaYaz(h, "hesap-planim-son.json", metin);
    if (gun && /^\d{4}-\d{2}-\d{2}$/.test(gun)) await dosyaYaz(h, `hesap-planim-${gun}.json`, metin);
    localStorage.setItem(durumAnahtari(k), new Date().toLocaleString("tr-TR"));
    return true;
  } catch { return false; }
}
