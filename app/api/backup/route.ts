import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { oturumdanKullanici } from "@/lib/auth-server";
import { jsonC, optionsCevap } from "@/lib/cors";

const TUT = 30;

function gunNorm(v: unknown): string | null {
  const s = String(v || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

// Sunucunun kendi aldigi anlik yedekler: "s:2026-12-10T14" / "k:2026-12-10T14:05:09"
function anlikNorm(v: unknown): string | null {
  const s = String(v || "").trim();
  return /^[sk]:\d{4}-\d{2}-\d{2}T[\d:.]{2,12}$/.test(s) ? s : null;
}

function anlamli(data: unknown): boolean {
  const d = data as any;
  if (!d || typeof d !== "object") return false;
  const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  const skor = n(d.transactions) + n(d.plans) + n(d.notes) + n(d.journal) + n(d.goals) + n(d.tasks) + n(d.budgets) + n(d.sablonlar) + n(d.habits) + n(d.habitLogs) + n(d.weights) + n(d.meals) + Math.max(0, n(d.accounts) - 2) + Math.max(0, n(d.ledgers) - 3);
  return skor > 0;
}

export async function OPTIONS(req: NextRequest) {
  return optionsCevap(req);
}

export async function GET(req: NextRequest) {
  const oturum = await oturumdanKullanici();
  if (!oturum) return jsonC(req, { hata: "Oturum yok." }, 401);
  const gun = gunNorm(req.nextUrl.searchParams.get("gun")) || anlikNorm(req.nextUrl.searchParams.get("gun"));
  if (gun) {
    const row = await (prisma as any).userBackup.findUnique({ where: { userId_gun: { userId: oturum.userId, gun } } });
    if (!row) return jsonC(req, { hata: "Yedek bulunamadi." }, 404);
    let data: unknown = row.data;
    if (typeof data === "string") { try { data = JSON.parse(data as string); } catch { /* */ } }
    return jsonC(req, { ok: true, gun: row.gun, data, updatedAt: row.updatedAt });
  }
  const liste = await (prisma as any).userBackup.findMany({
    where: { userId: oturum.userId },
    orderBy: { gun: "desc" },
    take: 200,
    select: { gun: true, updatedAt: true, boyut: true },
  });
  return jsonC(req, { ok: true, liste: liste.map((r: any) => ({ gun: r.gun, tarih: r.updatedAt, boyut: r.boyut })) });
}

export async function POST(req: NextRequest) {
  const oturum = await oturumdanKullanici();
  if (!oturum) return jsonC(req, { hata: "Oturum yok." }, 401);
  try {
    const body = await req.json();
    const gun = gunNorm(body?.gun);
    if (!gun) return jsonC(req, { hata: "Gun gecersiz (YYYY-MM-DD)." }, 400);
    const ham = body?.data;
    const data = typeof ham === "string" ? JSON.parse(ham) : ham;
    if (!data || typeof data !== "object") return jsonC(req, { hata: "Veri gecersiz." }, 400);
    if (!anlamli(data)) return jsonC(req, { ok: true, atlandi: true, neden: "bos" });

    const boyut = JSON.stringify(data).length;
    await (prisma as any).userBackup.upsert({
      where: { userId_gun: { userId: oturum.userId, gun } },
      create: { userId: oturum.userId, gun, data, boyut },
      update: { data, boyut },
    });

    // Rolling 30 gun: en eskileri sil
    const eski = await (prisma as any).userBackup.findMany({
      // yalniz gunluk kayitlar (s:/k: onekli sunucu goruntuleri ayri yonetilir)
      where: { userId: oturum.userId, NOT: [{ gun: { startsWith: "s:" } }, { gun: { startsWith: "k:" } }] },
      orderBy: { gun: "desc" },
      skip: TUT,
      select: { id: true },
    });
    if (eski.length > 0) {
      await (prisma as any).userBackup.deleteMany({ where: { id: { in: eski.map((x: any) => x.id) } } });
    }
    return jsonC(req, { ok: true, gun });
  } catch {
    return jsonC(req, { hata: "Yedek kaydi basarisiz." }, 500);
  }
}
