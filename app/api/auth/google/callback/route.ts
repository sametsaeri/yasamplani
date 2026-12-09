import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tokenUret, cookieAyarla } from "@/lib/auth-server";

// Google geri dönüşü: tarayıcı akışıdır → her zaman sayfaya yönlendir.
function git(req: NextRequest, hata?: string) {
  const yol = hata ? `/giris?hata=${encodeURIComponent(hata)}` : "/uygulama";
  return NextResponse.redirect(new URL(yol, req.url));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");

    if (!code) return git(req, "Google girişi tamamlanamadı (kod yok).");

    // Google token al, kullanıcı bilgilerini al
    const userInfo = await (await import("@/lib/auth-server")).googleTokenAl(code);

    if (!userInfo || !userInfo.email) {
      return git(req, "Google'dan kullanıcı bilgileri alınamadı.");
    }

    // Kullanıcıyı veritabanında bul veya oluştur
    let user = await prisma.user.findUnique({ where: { email: userInfo.email } });

    if (!user) {
      // Google ile gelen kullanıcı: şifre yok (Google oturumu ile girer),
      // güvenlik sorusu sonra tamamlanabilir.
      user = await prisma.user.create({
        data: {
          email: String(userInfo.email).trim().toLocaleLowerCase("tr"),
          name: userInfo.name || userInfo.email.split("@")[0],
          passwordHash: "",
        },
      });
      await prisma.userData.create({ data: { userId: user.id, data: {} } });
    }

    // JWT token oluştur + httpOnly cookie'ye yaz → /uygulama açılışında
    // /api/auth/me cookie'den oturumu devralır.
    const token = tokenUret({ userId: user.id, email: user.email });
    const res = git(req);
    res.cookies.set(cookieAyarla(token));
    return res;
  } catch (e: any) {
    console.error("GOOGLE CALLBACK ERROR:", e);
    return git(req, "Sunucu hatası: " + (e?.message || "bilinmiyor"));
  }
}
