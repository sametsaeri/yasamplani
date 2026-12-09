import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { oturumdanKullanici, tokenUret, cookieAyarla } from "@/lib/auth-server";
import { jsonC, optionsCevap } from "@/lib/cors";

export async function OPTIONS(req: NextRequest) {
  return optionsCevap(req);
}

// Kullanıcının tüm verisini getir (Db JSON)
export async function GET(req: NextRequest) {
  const oturum = await oturumdanKullanici();
  if (!oturum) return jsonC(req, { hata: "Oturum yok." }, 401);
  // Sliding session: her kullanımda oturum 7 günliğe yenilenir.
  const token = tokenUret({ userId: oturum.userId, email: oturum.email });
  const ud = await prisma.userData.findUnique({ where: { userId: oturum.userId } });
  // Eski istemciler data'yı string olarak kaydetmiş olabilir → objeye çevir
  let data: unknown = ud?.data ?? null;
  if (typeof data === "string") {
    try { const c = JSON.parse(data); if (c && typeof c === "object") data = c; } catch { /* bozuk string → null döner */ }
  }
  const res = jsonC(req, { ok: true, token, data, version: ud?.version ?? 0 });
  res.cookies.set(cookieAyarla(token));
  return res;
}

// --- Veri kaybi korumasi -------------------------------------------------------
// Her kayittan ONCE sunucudaki mevcut veri UserBackup'a anlik goruntu olarak
// yazilir (gun alani "s:YYYY-MM-DDTHH" → saatte 1, son SAATLIK_TUT adet).
// Ayrica kayit miktari belirgin dusuyorsa o anki hali ayri ("k:" onekli)
// kayip-oncesi yedegi olarak saklanir. Gunluk yedekler (YYYY-MM-DD) bundan
// bagimsizdir ve /api/backup tarafindan yonetilir.
const SAATLIK_TUT = 72;
const KAYIP_TUT = 30;

function sayim(d: any): number {
  if (!d || typeof d !== "object") return 0;
  const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return n(d.accounts) + n(d.transactions) + n(d.plans) + n(d.notes) + n(d.journal) + n(d.goals) +
    n(d.tasks) + n(d.budgets) + n(d.sablonlar) + n(d.habits) + n(d.habitLogs) + n(d.weights) + n(d.meals) + n(d.ledgers);
}

async function goruntuAl(userId: string, onek: "s:" | "k:", data: unknown, tut: number) {
  const iso = new Date().toISOString();
    // s: saatin ILK hali korunur (o saat icindeki bozulmalara karsi), k: milisaniye hassas
  const gun = onek === "s:" ? onek + iso.slice(0, 13) : onek + iso.slice(0, 23);
  const boyut = JSON.stringify(data).length;
  const db = prisma as any;
  await db.userBackup.upsert({
    where: { userId_gun: { userId, gun } },
    create: { userId, gun, data, boyut },
    update: onek === "s:" ? {} : { data, boyut },
  });
  const fazla = await db.userBackup.findMany({
    where: { userId, gun: { startsWith: onek } },
    orderBy: { gun: "desc" },
    skip: tut,
    select: { id: true },
  });
  if (fazla.length) await db.userBackup.deleteMany({ where: { id: { in: fazla.map((x: any) => x.id) } } });
}

// Kullanıcının verisini kaydet.
// Govde: { data, version?, zorla? }
//  - version verilirse ve sunucudaki surumle uyusmazsa 409 doner (baska cihaz
//    daha yeni veri yazmis; istemci once guncel veriyi almali). Eski istemciler
//    version gondermez → geriye uyumluluk icin kabul edilir.
//  - Kayit sayisi yariya dustuyse (ve en az 10 kayit varsa) zorla:true olmadan
//    reddedilir (409, neden:"buyuk-kayip").
export async function PUT(req: NextRequest) {
  const oturum = await oturumdanKullanici();
  if (!oturum) return jsonC(req, { hata: "Oturum yok." }, 401);
  try {
    const govde = await req.json();
    const { data } = govde;
    // İstemci bazı yollarda veriyi string olarak gönderir; her iki biçimi de kabul et
    const kayit = typeof data === "string" ? JSON.parse(data) : data;
    if (!kayit || typeof kayit !== "object") {
      return jsonC(req, { hata: "Veri biçimi geçersiz." }, 400);
    }
    const userId = oturum.userId;
    const mevcut = await prisma.userData.findUnique({ where: { userId } });
    if (mevcut) {
      let eski: any = mevcut.data;
      if (typeof eski === "string") { try { eski = JSON.parse(eski); } catch { /* */ } }
      const istemciSurum = Number.isInteger(govde?.version) ? Number(govde.version) : null;
      if (istemciSurum !== null && istemciSurum !== mevcut.version) {
        return jsonC(req, { hata: "Sürüm çakışması.", neden: "surum", version: mevcut.version }, 409);
      }
      const eskiN = sayim(eski), yeniN = sayim(kayit);
      if (eskiN >= 10 && yeniN < eskiN * 0.5 && govde?.zorla !== true) {
        try { await goruntuAl(userId, "k:", eski, KAYIP_TUT); } catch { /* */ }
        return jsonC(req, { hata: "Büyük veri kaybı engellendi.", neden: "buyuk-kayip", version: mevcut.version }, 409);
      }
      // Kayittan once mevcut hali yedekle (yedek hatasi kaydi durdurmaz)
      try {
        await goruntuAl(userId, "s:", eski, SAATLIK_TUT);
        if (yeniN < eskiN) await goruntuAl(userId, "k:", eski, KAYIP_TUT);
      } catch { /* */ }
      // Iyimser kilit: surum degismediyse yaz (es zamanli iki istek ezmesin)
      const sonuc = await prisma.userData.updateMany({
        where: { userId, version: mevcut.version },
        data: { data: kayit, version: { increment: 1 } },
      });
      if (sonuc.count === 0) {
        const guncel = await prisma.userData.findUnique({ where: { userId }, select: { version: true } });
        return jsonC(req, { hata: "Sürüm çakışması.", neden: "surum", version: guncel?.version ?? 0 }, 409);
      }
      return jsonC(req, { ok: true, version: mevcut.version + 1 });
    }
    const yeni = await prisma.userData.create({ data: { userId, data: kayit, version: 1 } });
    return jsonC(req, { ok: true, version: yeni.version });
  } catch (e) {
    return jsonC(req, { hata: "Kayıt hatası." }, 500);
  }
}
