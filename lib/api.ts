// İstemci tarafı API köprüsü — tarayıcı ve masaüstü (Electron) aynı kodu kullanır.
// Token localStorage'da "hp-cloud-token" altında saklanır (masaüstü file:// için).
// Ağ hatası / env eksikliği durumunda yerel mod (lib/auth + localStorage) devreye girer.

const BASE = (process.env.NEXT_PUBLIC_API_BASE || "").replace(/\/$/, "");
const TOK = "hp-cloud-token";

export function apiTokenAl(): string | null {
  try { return localStorage.getItem(TOK); } catch { return null; }
}
export function apiTokenAyarla(t: string | null) {
  try { if (t) localStorage.setItem(TOK, t); else localStorage.removeItem(TOK); } catch { /* */ }
}

async function istek(yol: string, secenek?: RequestInit): Promise<any> {
  const t = apiTokenAl();
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(secenek?.headers as any) };
  if (t) headers.Authorization = "Bearer " + t;
  const r = await fetch(BASE + yol, { ...secenek, headers, credentials: "include" });
  let veri: any = null;
  try { veri = await r.json(); } catch { /* */ }
  if (!r.ok) throw new Error(veri?.hata || `HTTP ${r.status}`);
  // Sliding session: sunucu her yanırda taze token döner → sakla. ANCAK
  // yalnız oturum kurma uçlarında (login/register) VEYA zaten token varken;
  // yoksa çıkış sonrası yarışan bir cloudMe 200'ü oturumu geri getirebilir.
  if (veri?.token) {
    const kurulumUcu = yol.includes("/auth/login") || yol.includes("/auth/register");
    if (kurulumUcu || apiTokenAl()) apiTokenAyarla(veri.token);
  }
  return veri;
}

export async function cloudMe(): Promise<{ email: string; ad: string } | null> {
  try { const v = await istek("/api/auth/me"); return v.ok ? { email: v.email, ad: v.name } : null; }
  catch { return null; }
}
export async function cloudGiris(eposta: string, parola: string): Promise<string | null> {
  try {
    const v = await istek("/api/auth/login", { method: "POST", body: JSON.stringify({ eposta, parola }) });
    if (v.token) apiTokenAyarla(v.token);
    return null;
  } catch (e: any) { return e.message || "Giriş başarısız."; }
}
export async function cloudKayit(ad: string, eposta: string, parola: string, soru: string, cevap: string): Promise<string | null> {
  try {
    const v = await istek("/api/auth/register", { method: "POST", body: JSON.stringify({ ad, eposta, parola, soru, cevap }) });
    if (v.token) apiTokenAyarla(v.token);
    return null;
  } catch (e: any) { return e.message || "Kayıt başarısız."; }
}
export async function cloudCikis() {
  // ÖNCE token'ı düşür: çıkış iletisi gecikirse bile kimse eski token'la
  // veri çekemez ve /giris'in cloudMe'i oturumu geri getiremez.
  apiTokenAyarla(null);
  try { await istek("/api/auth/logout", { method: "POST" }); } catch { /* */ }
  // Sunucu çerezini de düşürmek için bir kez daha deniyoruz (credentials: include)
  try { await fetch(BASE + "/api/auth/logout", { method: "POST", credentials: "include" }); } catch { /* */ }
  apiTokenAyarla(null);
}

/** "Şifremi unuttum" 1. adım: e-postaya kayıtlı güvenlik sorusunu getirir. */
export async function cloudSoruyuGetir(eposta: string): Promise<string | null> {
  try {
    const v = await istek("/api/auth/reset-soru", { method: "POST", body: JSON.stringify({ eposta }) });
    return v?.soru || null;
  } catch { return null; }
}

/** "Şifremi unuttum" 2. adım: güvenlik cevabını doğrulayıp parolayı yeniler (veritabanı). */
export async function cloudSifirla(eposta: string, cevap: string, yeni: string): Promise<string | null> {
  try {
    await istek("/api/auth/reset", { method: "POST", body: JSON.stringify({ eposta, cevap, yeni }) });
    return null;
  } catch (e: any) { return e.message || "Sıfırlama başarısız."; }
}
export async function cloudDataGetir(): Promise<any | null> {
  try { const v = await istek("/api/data"); return v.ok ? v.data : null; }
  catch { return null; }
}
export async function cloudDataKaydet(data: any): Promise<boolean> {
  try { await istek("/api/data", { method: "PUT", body: JSON.stringify({ data }) }); return true; }
  catch { return false; }
}

// --- Surum kontrollu bulut senkronu ---------------------------------------------
export type BulutVeri = { data: any; version: number };
export type KaydetSonuc =
  | { ok: true; version: number }
  | { ok: false; neden: "surum" | "buyuk-kayip" | "ag"; version?: number };

/** Sunucudaki veri + surum numarasi (ag hatasinda null). */
export async function cloudVeriAl(): Promise<BulutVeri | null> {
  try {
    const v = await istek("/api/data");
    return v.ok ? { data: v.data, version: Number(v.version) || 0 } : null;
  } catch { return null; }
}

/** Surum kontrollu kayit: sunucu baska cihazdan guncellendiyse 409 → {ok:false, neden:"surum"}. */
export async function cloudVeriYaz(data: any, version: number | null, zorla = false): Promise<KaydetSonuc> {
  try {
    const t = apiTokenAl();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (t) headers.Authorization = "Bearer " + t;
    const govde: any = { data, zorla };
    if (version !== null) govde.version = version;
    const body = JSON.stringify(govde);
    // keepalive: sekme kapanirken de istek tamamlansin (tarayici siniri ~64 KB)
    const r = await fetch(BASE + "/api/data", { method: "PUT", headers, credentials: "include", body, keepalive: body.length < 60000 });
    let v: any = null;
    try { v = await r.json(); } catch { /* */ }
    if (r.ok && v?.ok) return { ok: true, version: Number(v.version) || 0 };
    if (r.status === 409) return { ok: false, neden: v?.neden === "buyuk-kayip" ? "buyuk-kayip" : "surum", version: v?.version };
    return { ok: false, neden: "ag" };
  } catch { return { ok: false, neden: "ag" }; }
}

export async function cloudGunlukYedekKaydet(gun: string, data: any): Promise<boolean> {
  try { await istek("/api/backup", { method: "POST", body: JSON.stringify({ gun, data }) }); return true; }
  catch { return false; }
}

export async function cloudGunlukYedekListe(): Promise<{ gun: string; tarih: string; boyut: number }[]> {
  try { const v = await istek("/api/backup"); return v.ok && Array.isArray(v.liste) ? v.liste : []; }
  catch { return []; }
}

export async function cloudGunlukYedekOku(gun: string): Promise<any | null> {
  try { const v = await istek(`/api/backup?gun=${encodeURIComponent(gun)}`); return v.ok ? v.data : null; }
  catch { return null; }
}

// --- Giriş / kilit hata önceliği -------------------------------------------------
// Bulut + yerel sıralı giriş denemesinden sonra gösterilecek hata metni.
// ÖNCEKİ HATA: yerel "Bu e-posta kayıtlı değil" mesajı, bulutun "Parola hatalı" /
// hız sınırı cevabını ezmesin diye cloud kullanıcısı "kayıtlı değil" görüyordu.
// Kurallar:
//  1) İstek sunucuya ulaşamadı (ağ hatası) → yerel sonuç öne çıkar; o da hesabı
//     bilmiyorsa dürüst bir bağlantı mesajı döner ("kayıtlı değil" YALAN olur).
//  2) Bulut "e-posta kayıtlı değil" (404) dedi → hesap yalnız yerelde olabilir
//     → yerel sonuç esastır (parola hatalı veya gerçekten kayıtlı değil).
//  3) Bulut kesin bir cevap verdi (401/429/5xx...) → onun mesajı esastır.
function agHatasiMi(m: string): boolean {
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|econnrefused|enotfound|etimedout|econnreset|socket hang up/i.test(m);
}
export function girisHatasiSec(bulutHata: string, yerelHata: string): string {
  if (agHatasiMi(bulutHata)) {
    return yerelHata.includes("kayıtlı değil")
      ? "Bağlantı kurulamadı; şifreni doğrulamak için internete bağlan."
      : yerelHata;
  }
  if (bulutHata.includes("Bu e-posta kayıtlı değil")) return yerelHata;
  return bulutHata;
}
