# MediCore Ops — Backend Pembayaran (Midtrans)

Backend ini menangani 3 hal yang TIDAK AMAN dilakukan di frontend (browser):

1. Membuat transaksi Midtrans Snap dengan harga yang **diverifikasi ulang dari server**
   (bukan dari data yang dikirim browser — supaya tidak bisa dimanipulasi).
2. Menerima & memverifikasi notifikasi webhook dari Midtrans (cek signature + cek ulang
   status langsung ke Midtrans) sebelum menandai pesanan sebagai lunas.
3. Mengirim file hanya lewat link token sekali-pakai-terbatas yang kedaluwarsa dalam
   7 hari, dan hanya dibuat **setelah** pembayaran benar-benar terkonfirmasi.

## 1. Setup lokal (untuk testing dulu sebelum deploy)

```bash
cd backend
npm install
cp .env.example .env
```

Isi `.env`:
- `MIDTRANS_SERVER_KEY` & `MIDTRANS_CLIENT_KEY` — ambil dari
  https://dashboard.midtrans.com (mode **Sandbox** dulu, di pojok kiri atas dashboard).
- `FRONTEND_ORIGIN` — origin tempat `medicore-ops.html` Anda diakses (misal GitHub Pages
  Anda, atau domain sendiri).

Jalankan:
```bash
npm start
```
Backend aktif di `http://localhost:3000`.

## 2. Deploy ke Railway (gratis untuk skala kecil)

1. Buat akun di https://railway.app, buat **New Project** → **Deploy from GitHub repo**
   (push folder `backend/` ini ke repo GitHub terlebih dulu), atau pakai Railway CLI
   (`railway up`) langsung dari folder ini.
2. Di tab **Variables**, masukkan semua isi `.env` Anda (MIDTRANS_SERVER_KEY, dst).
   Railway otomatis menyediakan `PORT`, jadi tidak perlu diisi manual.
3. **PENTING — data akan hilang tiap deploy tanpa ini:** buka tab **Volumes**, tambahkan
   volume baru, mount ke path `/app/data` (untuk database pesanan) dan satu lagi ke
   `/app/files` (untuk file produk asli yang Anda unggah). Tanpa volume, database SQLite
   dan file yang Anda taruh di `files/` akan **terhapus setiap kali redeploy**.
4. Setelah deploy sukses, Railway memberi Anda URL publik seperti
   `https://nama-project.up.railway.app`. Catat URL ini.

## 3. Deploy ke Render (alternatif)

1. Buat akun di https://render.com → **New** → **Web Service** → hubungkan repo GitHub.
2. Build Command: `npm install` — Start Command: `npm start`.
3. Tambahkan Environment Variables yang sama seperti di atas.
4. **PENTING:** tambahkan **Persistent Disk** (menu Disks di service Anda), mount ke
   `/opt/render/project/src/data` dan satu lagi untuk `/opt/render/project/src/files`
   (sesuaikan path persis dengan lokasi folder `data/` dan `files/` di repo Anda). Tanpa
   disk, data akan hilang setiap kali service di-restart/redeploy (free tier Render juga
   otomatis "sleep" saat tidak ada traffic — permintaan pertama setelah sleep akan terasa
   lambat, ini normal).
5. Render juga memberi URL publik seperti `https://nama-service.onrender.com`.

## 4. Hubungkan ke Midtrans

Di dashboard Midtrans (mode Sandbox dulu): **Settings → Configuration**, isi:
- **Payment Notification URL**: `https://<url-backend-anda>/api/webhook/midtrans`

Ini wajib — tanpa ini, backend tidak pernah tahu bahwa pembayaran sudah masuk, dan file
tidak akan pernah terkirim walau pembeli sudah bayar.

## 5. Hubungkan ke frontend (`medicore-ops.html`)

Buka `medicore-ops.html`, cari baris di awal `<script>`:

```js
const API_BASE = 'https://ganti-dengan-url-backend-anda.up.railway.app';
```

Ganti dengan URL backend Anda dari langkah 2/3. Client Key Midtrans **tidak perlu**
ditulis manual di frontend — frontend otomatis mengambilnya dari endpoint
`/api/config` di backend ini.

## 6. Mengganti file placeholder dengan file produk asli

Saat pertama kali dijalankan, backend otomatis membuat file `.txt` placeholder di
`backend/files/` untuk tiap produk (supaya sistem langsung bisa dites ujung ke ujung).
Untuk mengganti dengan file asli:

1. Siapkan file produk asli Anda (xlsx/docx/pdf/zip).
2. Taruh di folder `backend/files/`.
3. Buka `backend/products.js`, ubah `fileKey` produk terkait agar **sama persis** dengan
   nama file yang Anda unggah (termasuk ekstensinya), misal `'prod-1.xlsx'`.
4. Jika sudah deploy dengan Volume/Disk (langkah 2–3), Anda bisa unggah file langsung ke
   volume tersebut tanpa redeploy. Kalau belum pakai volume, commit file ke repo lalu
   redeploy.

## 7. Uji coba pembayaran (mode Sandbox)

Gunakan nomor kartu/VA uji dari dokumentasi Midtrans Sandbox:
https://docs.midtrans.com/docs/testing-payment-on-sandbox — tidak ada uang sungguhan
yang terpotong selama `MIDTRANS_IS_PRODUCTION=false`.

## 8. Pindah ke mode Production (uang sungguhan)

1. Di dashboard Midtrans, ganti ke mode **Production**, ambil Server Key & Client Key
   yang baru (berbeda dari Sandbox).
2. Update `.env` di backend: isi key production, set `MIDTRANS_IS_PRODUCTION=true`.
3. Ulangi langkah 4 (set notification URL) untuk akun Production Midtrans Anda.

## Keterbatasan yang perlu Anda ketahui

- **Sinkronisasi harga manual**: harga produk & kupon di `medicore-ops.html` (untuk
  tampilan) dan di `backend/products.js` / `backend/coupons.js` (yang benar-benar
  ditagih) adalah **dua tempat terpisah**. Selalu update keduanya bersamaan, atau
  pembeli bisa melihat total berbeda saat popup Midtrans muncul dibanding di
  halaman keranjang.
- Panel admin di `medicore-ops.html` (toggle fitur, visibilitas kategori, dll.) masih
  murni tersimpan di `localStorage` browser admin — tidak terhubung ke backend ini.
  Mengubah harga/produk lewat panel admin frontend **tidak** mengubah apa yang
  sungguhan ditagih; itu harus diubah di `backend/products.js`.
- Link download berlaku 7 hari dan maksimal 5 kali unduh per produk per pesanan —
  ubah angka ini di `markOrderPaid()` dalam `server.js` jika perlu.
