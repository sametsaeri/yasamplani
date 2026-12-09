import { NextResponse } from "next/server";

// Google OAuth başlatma: kullanıcıyı Google onay ekranına yönlendirir.
// Callback: /api/auth/google/callback (cookie'yi ayarlayıp /uygulama'ya yollar).
export async function GET(req: Request) {
  // Env yoksa hata sayfasına düş (Vercel'de GOOGLE_CLIENT_ID/SECRET/GOOGLE_CALLBACK_URL tanımlı olmalı)
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_CALLBACK_URL) {
    return NextResponse.redirect(
      new URL("/giris?hata=" + encodeURIComponent("Google girişi sunucuda tanımlı değil (env değişkenleri eksik)."), req.url)
    );
  }
  const { googleAuthUrl } = await import("@/lib/auth-server");
  return NextResponse.redirect(googleAuthUrl());
}
