# Arabic Quest — Garden Defense

Arabic Quest adalah aplikasi pembelajaran Bahasa Arab berbasis React, Vite, dan Supabase. Acuan visual seluruh halaman mengikuti dashboard Lingora yang diberikan: sidebar putih, latar biru muda, kartu membulat, bayangan lembut, tipografi bersih, dan ilustrasi tanaman/monster sebagai aksen.

## Status dan cara akses

- **Login wajib menggunakan Google.** Pengunjung yang belum login hanya melihat halaman masuk.
- Sesi non-Google ditolak oleh aplikasi. Database juga memeriksa provider Google melalui RLS dan fungsi RPC.
- Tidak ada akun contoh, nama pemain contoh, atau skor leaderboard statis. Peringkat diambil dari profil akun Google dan XP yang tersimpan di Supabase.
- Google OAuth belum bisa aktif hanya dengan mengunduh ZIP. Pemilik aplikasi harus membuat OAuth Client ID/Secret di Google Cloud dan memasukkannya ke Supabase. Tutorial lengkap ada di bawah.

## Fitur antarmuka

- Dashboard, materi, peta petualangan, detail dunia dan level.
- Ruang belajar dan mini-game Garden Defense.
- Tantangan, peringkat, koleksi tanaman, inventaris, progres, profil, pengaturan, dan area guru.
- XP dan koin hasil aktivitas disimpan melalui fungsi Supabase.

Mini-game Garden Defense adalah prototipe interaktif berbasis giliran: pemain memilih tanaman, menempatkannya pada petak, menjawab kuis, lalu menjalankan gelombang monster. Ini belum merupakan simulasi tower-defense real-time penuh.

## 1. Persiapan

Pastikan Node.js versi LTS sudah terpasang. Ekstrak ZIP, buka terminal pada folder `arabicquest`, lalu jalankan:

```bash
npm install
```

## 2. Buat project Supabase

1. Buka [Supabase](https://supabase.com/) dan buat project baru.
2. Setelah project siap, buka **Project Settings → API** (atau **API Keys**, tergantung tampilan dashboard).
3. Salin **Project URL** dan **anon/public key** atau **publishable key**.
4. Jangan gunakan `service_role` / secret key di aplikasi browser.

Buat file `.env.local` di folder `arabicquest` dengan isi:

```env
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Ganti kedua nilai contoh dengan nilai dari project Supabase milikmu. Jangan upload `.env.local` ke GitHub.

## 3. Siapkan database (wajib, urut)

1. Di Supabase buka **SQL Editor → New query**.
2. Buka file `supabase/migrations/001_initial.sql`, salin seluruh isinya, lalu jalankan.
3. Buat query baru. Buka `supabase/migrations/002_google_login_and_leaderboard.sql`, salin seluruh isinya, lalu jalankan.
4. Buat query baru lagi. Buka `supabase/migrations/003_google_only_security.sql`, salin seluruh isinya, lalu jalankan.
5. Pastikan ketiganya selesai tanpa error.

**Jika migration 001 dan 002 sudah pernah berhasil dijalankan pada project yang sama, jangan jalankan ulang 001/002. Jalankan migration 003 saja.** Jangan menjalankan migration yang sama berulang kali kecuali memang dirancang idempotent.

Migration ini membuat profil pemain otomatis, statistik XP/koin, riwayat XP, dan fungsi leaderboard. Akses tabel dan fungsi dibatasi untuk akun Google yang login.

## 4. Buat kredensial Google OAuth

1. Buka [Google Cloud Console](https://console.cloud.google.com/).
2. Pilih atau buat project Google Cloud khusus untuk Arabic Quest.
3. Buka **Google Auth Platform → Branding**. Isi nama aplikasi (misalnya `Arabic Quest`), email dukungan, dan informasi kontak yang diminta. Simpan.
4. Buka **Google Auth Platform → Audience**. Pilih **External** jika pengguna berasal dari akun Google umum. Saat aplikasi masih diuji, tambahkan alamat Gmail penguji pada bagian **Test users**.
5. Buka **Google Auth Platform → Clients → Create client**.
6. Pilih jenis aplikasi **Web application** dan beri nama, misalnya `Arabic Quest Web`.
7. Pada **Authorized JavaScript origins**, tambahkan alamat domain website tanpa path, misalnya:
   - `https://NAMA-PROJECT.vercel.app`
   - `http://localhost:5173` (untuk pengujian lokal)
8. Pada **Authorized redirect URIs**, tambahkan callback Supabase. Ambil alamat yang ditampilkan di Supabase pada halaman Google provider. Bentuknya biasanya:
   - `https://PROJECT_REF.supabase.co/auth/v1/callback`
   - Salin persis dari dashboard Supabase; jangan menggantinya dengan alamat Vercel.
9. Klik **Create**. Simpan **Client ID** dan **Client Secret**. Client Secret adalah rahasia, jangan kirim ke orang lain atau memasukkannya ke source code.

## 5. Hubungkan Google ke Supabase

1. Kembali ke Supabase project Arabic Quest.
2. Buka **Authentication → Sign In / Providers** (di sebagian tampilan bernama **Authentication → Providers**).
3. Pilih **Google**, aktifkan provider Google.
4. Tempel **Client ID** dan **Client Secret** dari Google Cloud ke kolom yang sesuai.
5. Simpan perubahan.
6. Buka **Authentication → URL Configuration**.
7. Isi **Site URL** dengan alamat website produksi, misalnya `https://NAMA-PROJECT.vercel.app/`.
8. Pada **Redirect URLs**, tambahkan alamat lengkap website produksi dan alamat lokal:
   - `https://NAMA-PROJECT.vercel.app/`
   - `http://localhost:5173/`
   - Tambahkan URL preview Vercel secara terpisah jika memang akan digunakan untuk uji coba.
9. Simpan.
10. Jika Arabic Quest memang hanya boleh menerima Google, nonaktifkan provider login lain yang tidak digunakan (misalnya Email/Password, Phone, Anonymous, dan provider sosial lain). Biarkan Google aktif.

## 6. Jalankan di komputer (opsional untuk tes lokal)

```bash
npm run dev
```

Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173/`. Pastikan alamat lokal tersebut sudah dimasukkan ke Authorized JavaScript origins Google dan Redirect URLs Supabase.

Untuk menguji build:

```bash
npm run build
npm run preview
```

## 7. Upload ke GitHub dan deploy ke Vercel

1. Buat repository baru di GitHub.
2. Upload **isi folder `arabicquest`** ke root repository. Pastikan `package.json`, `index.html`, dan `vercel.json` berada langsung di root repository.
3. Jangan upload `.env.local`, Client Secret, atau Supabase `service_role` key.
4. Di Vercel pilih **Add New → Project**, lalu import repository GitHub tersebut.
5. Framework Preset: **Vite**. Build Command: `npm run build`. Output Directory: `dist`.
6. Pada **Project Settings → Environment Variables**, tambahkan:
   - `VITE_SUPABASE_URL` = Project URL Supabase.
   - `VITE_SUPABASE_ANON_KEY` = anon/public atau publishable key Supabase.
7. Simpan Environment Variables, lalu lakukan **Redeploy** agar variabel baru terbaca.
8. Salin domain produksi Vercel. Pastikan domain tersebut sudah tercantum pada Authorized JavaScript origins Google dan Site URL/Redirect URLs Supabase.

File `vercel.json` sudah disertakan untuk mengarahkan rute aplikasi kembali ke `index.html`.

## 8. Jadikan akun pemilik sebagai admin (opsional)

Setelah pemilik berhasil login dengan Google setidaknya satu kali, jalankan SQL berikut di Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where email = 'EMAIL_GOOGLE_PEMILIK';
```

Ganti `EMAIL_GOOGLE_PEMILIK` dengan alamat Gmail pemilik. Jangan menaruh alamat email atau kata sandi ke source code.

## 9. Cara menguji login Google

1. Buka website menggunakan jendela Incognito/Private. Sebelum login, yang boleh terlihat hanya halaman masuk.
2. Klik **Masuk dengan Google**.
3. Pilih akun Google. Jika aplikasi masih dalam mode Testing, akun tersebut harus sudah ditambahkan ke daftar Test users Google.
4. Setujui izin dasar yang diminta Google.
5. Setelah kembali ke website, dashboard akan terbuka dan profil pemain dibuat otomatis.
6. Selesaikan satu materi atau satu permainan. XP/koin akan dicatat ke Supabase.
7. Untuk menguji leaderboard, login menggunakan akun Google kedua dan selesaikan aktivitas pada akun tersebut. Peringkat akan menampilkan akun yang sudah terdaftar, tanpa nama atau skor dummy.
8. Klik **Keluar** pada halaman Profil. Setelah keluar, dashboard tidak boleh bisa dibuka sampai login lagi.

## 10. Jika login gagal

- **`redirect_uri_mismatch` dari Google:** Authorized redirect URI di Google Cloud tidak sama persis dengan callback URL yang diberikan Supabase. Salin ulang callback dari halaman Google provider Supabase.
- **`redirect URL is not allowed` dari Supabase:** alamat website yang dipakai belum dimasukkan ke Authentication → URL Configuration → Redirect URLs.
- **Tombol login tidak aktif / muncul pesan konfigurasi:** `VITE_SUPABASE_URL` atau `VITE_SUPABASE_ANON_KEY` belum dipasang di `.env.local` atau Vercel. Setelah mengubah Environment Variables Vercel, lakukan redeploy.
- **Akun Google tidak diizinkan:** jika aplikasi Google masih Testing, tambahkan Gmail tersebut ke daftar Test users di Google Auth Platform → Audience.
- **Leaderboard tidak bisa dimuat:** pastikan ketiga migration database sudah berhasil dijalankan pada project Supabase yang sama dengan URL yang dipakai website.

## Batasan versi ini

- Kumpulan materi dan soal masih berupa materi contoh/draf dan perlu diperiksa guru sebelum digunakan sebagai bahan ajar resmi.
- Audio rekaman manusia dan bank soal lengkap belum tersedia.
- Garden Defense masih berupa prototipe front-end berbasis giliran, bukan tower-defense real-time penuh.
- XP/koin disimpan melalui RPC Supabase dengan batas nilai per aktivitas. Ini belum merupakan sistem anti-cheat kompetitif penuh.

## Dokumentasi resmi

- [Supabase — Sign in with Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Supabase — Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Google — Create an OAuth client ID](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
