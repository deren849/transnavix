# TransNavix ✈️🚢

**TransNavix** adalah aplikasi web pelacakan pesawat dan kapal laut secara *real-time* yang dibangun dalam satu monorepo dengan frontend **Vite** dan backend **FastAPI**.

[🇺🇸 Read in English](README.md)

## 📌 Tentang Proyek TransNavix

**TransNavix** dirancang sebagai dasbor pemantauan lalu lintas udara dan laut dalam satu antarmuka peta terpadu. Proyek ini menggabungkan pengambilan data posisi secara langsung, pemrosesan di sisi server (caching, deduplikasi, dan pembatasan laju permintaan), serta penyajian informasi pelengkap agar pengguna dapat melihat pergerakan objek beserta konteks detailnya.

Secara garis besar, proyek ini mencakup beberapa bagian utama:

1. **Aplikasi Frontend Peta Interaktif (`src/`)**
   - Menampilkan peta lalu lintas pesawat dan kapal laut berdasarkan area pandang (*bounding box*) maupun tampilan global pesawat.
   - Menghubungkan antarmuka pengguna dengan endpoint API backend melalui jalur `/api/*` (termasuk konfigurasi *rewrite* di `vercel.json` saat pengujian deployment).
   - Menampilkan informasi tambahan seperti jejak pergerakan, foto pesawat, rute penerbangan, serta detail kapal/penerbangan yang dipilih.

2. **Layanan Backend FastAPI (`server/main.py`)**
   - Menjadi perantara (*backend-for-frontend*) antara antarmuka web dan berbagai layanan data eksternal agar kredensial API tetap aman di sisi server dan beban permintaan ke penyedia data dapat dikontrol.
   - Menyediakan endpoint data pesawat (`/api/planes`, `/api/planes/global`, `/api/planes/{icao24}/track`, `/api/planes/{icao24}/photo`), rute penerbangan (`/api/routes/{callsign}`), serta data kapal (`/api/ships`, `/api/ships/{mmsi}`, `/api/ships/{mmsi}/track`).
   - Mengelola manajemen token OAuth2 OpenSky, *in-memory cache* dengan TTL, pencatatan riwayat posisi pesawat di memori, penggabungan permintaan serentak (*request coalescing*) untuk area kapal, kompresi GZip, dan konfigurasi CORS.

3. **Klien *Live Stream* AIS Berbasis WebSocket (`server/ais_stream.py`)**
   - Membuka koneksi WebSocket persisten ke layanan *streaming* AIS OpenWaters (`wss://ais.openwaters.io/v1/stream`) ketika diaktifkan (`ENABLE_AIS_STREAM=1`).
   - Memproses pesan posisi kapal (`PositionReport`, `StandardClassBPositionReport`, `ExtendedClassBPositionReport`, `LongRangeAisBroadcastMessage`) serta data statis kapal (`ShipStaticData`, `StaticDataReport`) ke dalam penyimpanan di memori untuk wilayah cakupan yang didukung.
   - Memiliki mekanisme *reconnect* otomatis dengan *exponential backoff* saat koneksi terputus.

4. **Integrasi Sumber Data Eksternal**
   - **OpenSky Network:** Sumber data posisi pesawat (*state vectors*) dan jalur lintasan (*tracks*).
   - **OpenWaters:** Sumber data kapal laut (REST API dan WebSocket AIS).
   - **Planespotters.net & Airport-Data.com:** Sumber foto pesawat berdasarkan kode hex `icao24` (dengan mekanisme *fallback* antar-sumber).
   - **ADSBdb:** Sumber informasi rute penerbangan (maskapai, bandara asal, dan bandara tujuan) berdasarkan *callsign*.

---

## ⚠️ Mengapa Proyek Ini Tidak Dipublikasikan Secara Online

Meskipun **TransNavix** berjalan normal di komputer lokal, proyek ini **sengaja disimpan sebagai portofolio lokal di GitHub** dan tidak di-deploy ke hosting publik karena alasan teknis berikut:

1. **Pemblokiran IP Cloud oleh OpenSky Network:**
   Saat pengujian deployment di berbagai penyedia *cloud* dan *region*—termasuk **Vercel** (`iad1` dan `sin1`) serta **Railway** (`US East`)—resolusi DNS ke `auth.opensky-network.org` dan `opensky-network.org` berhasil (`194.209.200.34`), tetapi semua koneksi TCP ke port `443` selalu berakhir `timed out`. OpenSky Network memang memblokir/menjatuhkan koneksi dari rentang IP *datacenter*/*cloud*.

2. **Arsitektur *Stateful* & *Real-Time*:**
   Koneksi WebSocket kapal (`ais_stream.py`), riwayat jejak pesawat di memori, *cache snapshot*, dan pembatas laju (*rate limiter*) dirancang untuk berjalan pada satu proses Python yang terus menyala (*always-on*), bukan fungsi *serverless* yang sering *cold start* atau tidur otomatis.

---

## ✨ Fitur Utama

- **Pelacakan Pesawat *Real-Time*:** Data posisi pesawat global dan area tertentu (*bounding box*) dari OpenSky Network OAuth2 API, dilengkapi penyimpanan riwayat jejak sementara di memori.
- **Pelacakan Kapal *Real-Time*:** Data kapal laut dari OpenWaters REST API dan *streaming* WebSocket AIS (`ais_stream.py`).
- **Detail Penerbangan Tambahan:** Foto pesawat dari Planespotters.net / Airport-Data.com serta informasi rute penerbangan dari ADSBdb.
- **Caching & Pembatasan Permintaan:** *In-memory TTL cache*, penggabungan permintaan kapal yang serentak (*request coalescing*), dan pembatas laju ke penyedia API.
- **Kompresi GZip & CORS:** Optimasi ukuran respons JSON dan konfigurasi keamanan akses antara frontend dan backend.

---

## 🏗️ Struktur Proyek

```text
transnavix/
├── server/
│   ├── main.py            # Backend FastAPI, caching, dan endpoint API
│   ├── ais_stream.py      # Klien WebSocket AIS live stream (OpenWaters)
│   └── requirements.txt   # Daftar dependensi Python
├── src/                   # Kode sumber frontend
├── vercel.json            # Konfigurasi rewrite API (saat pengujian deploy)
├── README.md              # Dokumentasi Bahasa Inggris
└── README.id.md           # Dokumentasi Bahasa Indonesia
```

---

## 🚀 Cara Menjalankan di Lokal

### 1. Prasyarat
- **Python 3.10+**
- **Node.js 18+**
- Akun **OpenSky Network** (kredensial OAuth2 `client_credentials`: `client_id` & `client_secret`)
- Token **OpenWaters** *(opsional, memperluas cakupan WebSocket AIS)*

### 2. Setup Backend (`server/`)
```bash
cd server
python -m venv venv

# Aktifkan virtual environment
# Windows (Git Bash): source venv/Scripts/activate
# macOS/Linux: source venv/bin/activate

pip install -r requirements.txt
```

Buat file `.env` di dalam folder `server/` (jangan pernah di-commit ke GitHub):
```env
OPENSKY_CLIENT_ID=client_id_kamu
OPENSKY_CLIENT_SECRET=client_secret_kamu
OPENWATERS_TOKEN=token_openwaters_kamu
FRONTEND_ORIGIN=http://localhost:5173
CONTACT=transnavix-app
ENABLE_AIS_STREAM=1
```

Jalankan server FastAPI:
```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Setup Frontend
Buka terminal baru di root folder proyek:
```bash
npm install
npm run dev
```
Buka `http://localhost:5173` di browser.

---

## 🔍 Catatan Teknis & Proses Debugging

Sebelum memutuskan untuk menjadikan proyek ini portofolio lokal, pengujian dilakukan menggunakan endpoint diagnosa sementara `/api/debug/opensky` untuk memastikan akar masalah dari error `503`:

- **Resolusi DNS:** Berhasil (`194.209.200.34`) di semua *region* cloud yang diuji.
- **Koneksi TCP (Port 443):** Selalu `errno=None timed out` baik ke `auth.opensky-network.org` maupun `opensky-network.org`.
- **Verifikasi Region:** Header `x-vercel-id` (`sin1::sin1::...`) membuktikan perpindahan *region* sudah aktif, sehingga dipastikan masalahnya berasal dari blokir rentang IP cloud, bukan dari kode aplikasi.

---

## 🔒 Catatan Keamanan

- Simpan semua *API key* dan kredensial OAuth2 di file `.env` lokal (pastikan `.env` terdaftar di `.gitignore`).
- Hindari menaruh alamat email pribadi di variabel `CONTACT` maupun nilai default header `User-Agent`.