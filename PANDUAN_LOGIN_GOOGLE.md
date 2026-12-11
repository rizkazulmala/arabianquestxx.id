# Panduan Mengaktifkan Login Google Arabic Quest

> Lakukan sekali untuk project Google Cloud, Supabase, dan Vercel milikmu. Jangan kirim Client Secret atau `service_role` key kepada siapa pun.

## A. Buat OAuth Client di Google

1. Masuk ke https://console.cloud.google.com/.
2. Pilih atau buat project bernama **Arabic Quest**.
3. Buka **Google Auth Platform → Branding**. Isi nama aplikasi dan email dukungan.
4. Buka **Audience**. Pilih **External** untuk menerima pengguna dengan akun Google umum. Selama uji coba, tambahkan alamat Gmail yang akan dipakai pada **Test users**.
5. Buka **Clients → Create client**.
6. Pilih **Web application**. Beri nama `Arabic Quest Web`.
7. Pada **Authorized JavaScript origins**, masukkan domain website saja (tanpa path), contohnya:
   - `https://NAMA-PROJECT.vercel.app`
   - `http://localhost:5173` untuk uji coba lokal.
8. Pada **Authorized redirect URIs**, masukkan callback yang disalin dari Supabase Google provider. Bentuknya biasanya `https://PROJECT_REF.supabase.co/auth/v1/callback`.
9. Klik **Create**. Salin **Client ID** dan **Client Secret**. Simpan Client Secret secara rahasia.

## B. Aktifkan Google provider di Supabase

1. Masuk ke https://supabase.com/dashboard/ lalu buka project Arabic Quest.
2. Buka **Authentication → Sign In / Providers** (atau **Authentication → Providers**).
3. Pilih **Google**, aktifkan, lalu tempel Client ID dan Client Secret dari Google Cloud.
4. Simpan.
5. Buka **Authentication → URL Configuration**.
6. Isi **Site URL** dengan domain produksi, contohnya `https://NAMA-PROJECT.vercel.app/`.
7. Pada **Redirect URLs**, tambahkan:
   - `https://NAMA-PROJECT.vercel.app/`
   - `http://localhost:5173/`
8. Simpan. Tambahkan URL preview Vercel jika akan digunakan.
9. Karena aplikasi ini khusus Google, nonaktifkan metode login lain yang tidak dipakai (Email/Password, Phone, Anonymous, dan provider lain). Biarkan Google aktif.

## C. Jalankan database SQL

Di Supabase buka **SQL Editor**. Jalankan file SQL dari ZIP secara berurutan:

1. `supabase/migrations/001_initial.sql`
2. `supabase/migrations/002_google_login_and_leaderboard.sql`
3. `supabase/migrations/003_google_only_security.sql`

Jika 001 dan 002 sudah pernah berhasil dijalankan, cukup jalankan 003. Jangan jalankan ulang migration lama yang sudah berhasil.

## D. Sambungkan project ke Vercel

1. Buka **Project Settings → API** di Supabase. Salin **Project URL** dan **anon/public key** atau **publishable key**.
2. Di Vercel buka project Arabic Quest → **Settings → Environment Variables**.
3. Tambahkan:
   - `VITE_SUPABASE_URL` = Project URL Supabase.
   - `VITE_SUPABASE_ANON_KEY` = anon/public atau publishable key Supabase.
4. Simpan, lalu pilih **Redeploy**.
5. Pastikan domain Vercel yang aktif sama dengan domain yang sudah dimasukkan di Google Cloud dan Supabase URL Configuration.

Untuk menjalankan lokal, buat `.env.local` di folder project dengan dua variabel yang sama, kemudian jalankan `npm install` dan `npm run dev`.

## E. Uji login

1. Buka website lewat jendela Incognito/Private. Harus tampil halaman login, bukan dashboard.
2. Klik **Masuk dengan Google** dan pilih akun Google.
3. Jika aplikasi Google masih dalam mode Testing, Gmail tersebut harus ada di daftar Test users.
4. Setelah kembali ke Arabic Quest, dashboard terbuka.
5. Keluar melalui halaman Profil. Dashboard harus terkunci lagi sampai login.
6. Untuk menguji leaderboard, login dengan akun Google kedua dan selesaikan materi/game pada kedua akun.

## Jika gagal

- `redirect_uri_mismatch`: callback URI di Google Cloud harus sama persis dengan callback Supabase.
- `redirect URL is not allowed`: URL website belum ditambahkan ke Redirect URLs Supabase.
- Akun tidak bisa login saat Testing: tambahkan Gmail ke Test users Google Auth Platform.
- Tombol login menyatakan Supabase belum dikonfigurasi: periksa Environment Variables Vercel dan lakukan redeploy.
- Leaderboard error: pastikan tiga migration sudah dijalankan pada project Supabase yang URL-nya digunakan Vercel.

## Rujukan resmi

- Supabase Google OAuth: https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- Supabase Redirect URLs: https://supabase.com/docs/guides/auth/redirect-urls
- Google OAuth Client ID: https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid
