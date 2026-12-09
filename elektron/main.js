// Hesap Planım - Masaüstü (Electron) ana işlemi.
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

// Windows 10+ masaüstü bildirimleri için uygulama kimliği (ödeme hatırlatıcıları)
app.setAppUserModelId("com.hesapplanim.app");

// DİKKAT: Sayfa file:// ile açılır. Değiştirme!
// Chromium localStorage'i origin'e göre ayırır; app:// gibi özel bir
// şemaya geçmek kullanıcı listesini (hp-users) ve verileri yeni bir depoya
// taşır, kullanıcı "e-posta kayıtlı değil" hatasıyla karşılaşır.
// Mutlak yol sorunu next.config.mjs içindeki `assetPrefix: "./"` ile çözülür.

let pencere = null;
// Disk yedeği geçmişi: son 24 yedek saklanır; eskiler otomatik silinir.
// "z-kapanis-son.json" adıyla en son kapanış yedeği ayrıca korunur (z ile
// alfabetik olarak en sonda kalır, temizlik döngüsünde ilk o silinmez).
// "z-kapanis-son-*.json" kapanis yedegi ayrica tutulur.
// Gunluk yedekler (yedek-YYYY-MM-DD.json) 30 gunluk rolling pencere icin saklanir.
const AZAMI_DOSYA = 60;

function yedekKlasor() {
  const k = path.join(app.getPath("userData"), "yedekler");
  fs.mkdirSync(k, { recursive: true });
  return k;
}

ipcMain.handle("yedek-yaz", (_olay, ad, icerik) => {
  const temiz = path.basename(String(ad || "yedek.json"));
  fs.writeFileSync(path.join(yedekKlasor(), temiz), String(icerik || ""), "utf8");
  const dosyalar = fs.readdirSync(yedekKlasor()).filter((f) => f.endsWith(".json")).sort();
  // kapanis yedeklerini koru, gunluk (yedek-YYYY-MM-DD.json) + digerlerini sinirla
  const gunluk = dosyalar.filter((f) => /^yedek-\d{4}-\d{2}-\d{2}\.json$/.test(f));
  const kapanis = dosyalar.filter((f) => f.startsWith("z-kapanis-son"));
  const diger = dosyalar.filter((f) => !gunluk.includes(f) && !kapanis.includes(f));
  // gunluk: son 30'u tut
  while (gunluk.length > 30) {
    const sil = gunluk.shift();
    try { fs.unlinkSync(path.join(yedekKlasor(), sil)); } catch {}
  }
  // diger (anlik/saatlik) dosyalar: son 30'u tut
  while (diger.length > 30) {
    const sil = diger.shift();
    try { fs.unlinkSync(path.join(yedekKlasor(), sil)); } catch {}
  }
  // genel sinir (kapanis dosyalari haric)
  const kalan = fs.readdirSync(yedekKlasor()).filter((f) => f.endsWith(".json") && !f.startsWith("z-kapanis-son")).sort();
  while (kalan.length > AZAMI_DOSYA) {
    const sil = kalan.shift();
    try { fs.unlinkSync(path.join(yedekKlasor(), sil)); } catch {}
  }
  return true;
});

ipcMain.handle("yedek-listele", () => {
  return fs
    .readdirSync(yedekKlasor())
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse()
    .map((f) => {
      const st = fs.statSync(path.join(yedekKlasor(), f));
      return { ad: f, tarih: st.mtimeMs, boyut: st.size };
    });
});

ipcMain.handle("yedek-oku", (_olay, ad) => {
  return fs.readFileSync(path.join(yedekKlasor(), path.basename(String(ad))), "utf8");
});

// --- Dosya veritabanı (D2): veri her zaman diske yazılır ---
// Kullanıcı izolasyonu: her hesap KENDİ dosyasında tutulur (defterler/*).
// Eski tek dosyada (hesap-planim-veri.json) verisi olan kullanıcı, İLK açılışında
// dosyayı "sahiplenir" (calindi.json'a işlenir); sonrası gelen başka hesaplar
// asla o veriye erişemez — boş defterle başlar.
function veriDosyasi(slug?: string) {
  if (!slug) return path.join(app.getPath("userData"), "hesap-planim-veri.json");
  return path.join(app.getPath("userData"), "defterler", String(slug).replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) + ".json");
}

function veriCalmaDosyasi() {
  return path.join(app.getPath("userData"), "calindi.json");
}

ipcMain.handle("veri-yaz", (_olay, icerik, slug) => {
  try {
    const temiz = String(slug || "").trim();
    const hedef = veriDosyasi(temiz || undefined);
    if (temiz) fs.mkdirSync(path.dirname(hedef), { recursive: true });
    const gecici = hedef + ".tmp";
    fs.writeFileSync(gecici, String(icerik || ""), "utf8");
    fs.renameSync(gecici, hedef); // atomik: yarı yazılmış dosya kalmaz
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle("veri-oku", (_olay, slug) => {
  try {
    const temizSlug = String(slug || "").trim();
    const hedef = veriDosyasi(temizSlug || undefined);
    if (fs.existsSync(hedef)) return fs.readFileSync(hedef, "utf8");
    if (!temizSlug) return null; // paylaşılan dosya yoksayılırsa boş
    // Tek seferlik devir: eski tek dosyadaki veri, onu İLK sahiplenen
    // kullanıcıya verilir; sonradan açılan diğer hesaplar asla göremez.
    const paylasilan = veriDosyasi();
    if (!fs.existsSync(paylasilan)) return null;
    const eski = fs.readFileSync(paylasilan, "utf8");
    let dolu = false;
    try { const d = JSON.parse(eski); dolu = !!(d && Array.isArray(d.ledgers) && d.ledgers.length > 0); } catch { /* bozuk */ }
    if (!dolu) return null;
    let calinma = null;
    try { calinma = JSON.parse(fs.readFileSync(veriCalmaDosyasi(), "utf8")); } catch { /* ux */ }
    if (calinma && calinma.slug && calinma.slug !== temizSlug) return null; // başkası devralmış
    try { fs.writeFileSync(veriCalmaDosyasi(), JSON.stringify({ slug: temizSlug, tarih: new Date().toISOString() }), "utf8"); } catch { /* ux */ }
    return eski;
  } catch {
    /* bozuk dosya → null */
  }
  return null;
});

// --- Hesap kayıtları (D3) ---
// Kullanıcı listesi (e-posta + şifre özeti + güvenlik sorusu) yalnızca
// localStorage'da tutuluyordu. localStorage origin'e bağlı olduğu için şema
// (file:// -> app://) değişince hesap kaydı "kayıtlı değil" diyerek kayboluyordu.
// Artık kalıcı dosyada da tutulur; iki depo birlikte okunur.
function kullanicilarDosyasi() {
  return path.join(app.getPath("userData"), "hesap-planim-kullanicilar.json");
}

ipcMain.handle("kullanicilar-oku", () => {
  try {
    const hedef = kullanicilarDosyasi();
    if (fs.existsSync(hedef)) return fs.readFileSync(hedef, "utf8");
  } catch {
    /* bozuk dosya → null */
  }
  return null;
});

ipcMain.handle("kullanicilar-yaz", (_olay, icerik) => {
  try {
    const hedef = kullanicilarDosyasi();
    const gecici = hedef + ".tmp";
    fs.writeFileSync(gecici, String(icerik || "[]"), "utf8");
    fs.renameSync(gecici, hedef); // atomik
    return true;
  } catch {
    return false;
  }
});

// --- PDF dökümü ---
// Chromium'un kendi PDF motoru kullanılır: Türkçe karakterler (ğüşıöçĞÜŞİÖÇ)
// sorunsuz gömülür. Gizli pencerede döküm açılır, PDF üretilip kaydedilir.
ipcMain.handle("pdf-kaydet", async (_olay, html, varsayilanAd) => {
  if (!pencere) return { ok: false, hata: "Pencere yok" };
  const { dialog } = require("electron");
  try {
    const sonuc = await dialog.showSaveDialog(pencere, {
      title: "PDF kaydet",
      defaultPath: path.join(app.getPath("documents"), String(varsayilanAd || "dokum.pdf")),
      filters: [{ name: "PDF", extensions: ["pdf"] }]
    });
    if (sonuc.canceled || !sonuc.filePath) return { ok: false, iptal: true };
    const veri = await pencere.webContents.printToPDF({
      printBackground: true,
      pageSize: "A4",
      margins: { marginType: "custom", top: 0.55, bottom: 0.55, left: 0.47, right: 0.47 },
      preferCSSPageSize: true
    });
    fs.writeFileSync(sonuc.filePath, veri);
    return { ok: true, yol: sonuc.filePath };
  } catch (e) {
    return { ok: false, hata: String(e && e.message ? e.message : e) };
  }
});

function ac() {
  pencere = new BrowserWindow({
    width: 1360,
    height: 860,
    autoHideMenuBar: true,
    backgroundColor: "#f1f5f9",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true
    }
  });
  if (process.env.ELECTRON_DEV) {
    pencere.loadURL("http://localhost:3000/uygulama");
  } else {
    // file:// — orijinal origin, localStorage ve kullanıcı listesi korunur.
    // Uygulama hızlıca çalışsın: panele (uygulama.html) git; bulunamazsa landing'e düş.
    const panel = path.join(__dirname, "..", "out", "uygulama.html");
    if (fs.existsSync(panel)) pencere.loadFile(panel);
    else pencere.loadFile(path.join(__dirname, "..", "out", "index.html"));
  }
}

app.whenReady().then(ac);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
app.on("activate", () => {
  if (!pencere) ac();
});
