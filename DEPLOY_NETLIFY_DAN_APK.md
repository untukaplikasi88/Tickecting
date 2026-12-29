# Panduan Deploy Netlify & Build APK Android (Capacitor) — IT Ops Log

## 1. Migrasi Database Supabase (Wajib Berurutan)
Buka **Supabase Dashboard → SQL Editor → New Query**, lalu jalankan secara berurutan (semuanya juga bisa disalin langsung dari menu **Pengaturan & SQL** di dalam aplikasi):

1. `supabase/migrations/001_init_it_ops_log.sql` — Tabel utama (`roles`, `role_permissions`, `profiles`, `tickets`, `ticket_history`, `ticket_attachments`), RLS ketat, dan bucket private `ticket-attachments`.
2. `supabase/migrations/002_assets_module.sql` — Modul aset (`assets`, `asset_history`), relasi `tickets.asset_id`, permission `assets`/`scan_asset`, dan bucket private `asset-photos`.
3. `supabase/migrations/003_realtime_and_hardening.sql` — Pencabutan eksplisit akses `anon`, audit trail history, serta pengaktifan **Supabase Realtime** pada `tickets`, `ticket_history`, `ticket_attachments`, dan `assets`.

### Deploy Edge Function Pembuatan Akun Admin (Opsional / Direkomendasikan)
Template server-side tersedia di `supabase/functions/admin-create-user/index.ts`.
```bash
supabase login
supabase link --project-ref kquuqxzfccxqwocogwrt
supabase functions deploy admin-create-user
```
`SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di runtime server Edge Function dan **tidak pernah** dimasukkan ke kode frontend.

---

## 2. Deploy Web & PWA ke Netlify
File `netlify.toml` sudah dikonfigurasi dengan:
- Build command: `npm run build`
- Publish directory: `dist`
- SPA Redirect: `/* -> /index.html` (`status = 200`)
- Header keamanan (`Permissions-Policy: camera=(self)` agar fitur Scan QR & Kamera HP tetap bekerja)
- Cache rules untuk bundle hash, `sw.js`, dan `manifest.webmanifest`.

### Environment Variables di Netlify
Di **Netlify → Site configuration → Environment variables**, tambahkan:
```env
VITE_SUPABASE_URL=https://kquuqxzfccxqwocogwrt.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_X2dN83sCu5V54hPsvKo1WA_KiJt4tWg
```
*(Jangan pernah menaruh database password atau `service_role` key di variabel `VITE_*`!)*

---

## 3. Build APK Android via Capacitor
Konfigurasi `capacitor.config.ts` (`appId: com.itopslog.app`, `appName: IT Ops Log`, `webDir: dist`) dan abstraksi plugin native `src/lib/nativeBridge.ts` sudah siap dipakai.

Jalankan langkah berikut di komputer lokal (dengan Node.js 20+ dan Android Studio terinstal):

```bash
# 1. Instal dependensi proyek & build web produksi
npm install
npm run build

# 2. Instal Capacitor & plugin native
npm install @capacitor/core @capacitor/cli @capacitor/android
npm install @capacitor/camera @capacitor/network @capacitor/status-bar @capacitor/splash-screen @capacitor/app

# 3. Tambahkan platform Android & sinkronkan hasil build dist/
npx cap add android
npx cap sync android
```

### Izin Kamera & Galeri di Android
Pastikan di `android/app/src/main/AndroidManifest.xml` terdapat izin berikut:
```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.INTERNET" />
```

### Compile APK di Android Studio
```bash
npx cap open android
```
Di Android Studio:
1. Tunggu Gradle sync selesai.
2. Pilih **Build → Build Bundle(s) / APK(s) → Build APK(s)** untuk APK uji coba (atau **Generate Signed Bundle / APK** untuk distribusi internal/Play Store).
3. Setiap kali ada perubahan kode web, cukup jalankan `npm run build && npx cap sync android` lalu build ulang di Android Studio.

---

## 4. Ringkasan File Baru / Penting
- `netlify.toml` — Konfigurasi build, SPA redirect, header keamanan, & cache PWA.
- `capacitor.config.ts` — Konfigurasi pembungkus APK Android.
- `supabase/migrations/003_realtime_and_hardening.sql` — Realtime & penguatan RLS 8 tabel + 2 bucket.
- `supabase/functions/admin-create-user/index.ts` — Template Edge Function pembuatan akun oleh Admin IT.
- `src/components/ReportsView.tsx` — Menu Laporan per periode, perbandingan KPI, thumbnail toggle, Cetak/PDF, CSV/JSON, & Salin Rekap WA.
- `src/lib/nativeBridge.ts` — Abstraksi Capacitor (Camera, Gallery, Network, StatusBar, SplashScreen, tombol Back Android).
- `src/lib/offlineQueue.ts` — Antrean sinkronisasi offline otomatis untuk perubahan tiket & kondisi aset.
