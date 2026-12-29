# TransNavix ✈️🚢

[🇮🇩 Bahasa Indonesia](#bahasa-indonesia) | [🇺🇸 English](#english)

---

<a id="bahasa-indonesia"></a>

# 🇮🇩 Bahasa Indonesia

**TransNavix** adalah aplikasi web pelacakan pesawat dan kapal laut secara *real-time* yang dibangun dalam satu monorepo dengan frontend **Vite** dan backend **FastAPI**.

[⬆️ Kembali ke atas](#transnavix-) | [🇺🇸 Switch to English](#english)

## 📌 Tentang Proyek TransNavix

**TransNavix** dirancang sebagai dasbor pemantauan lalu lintas udara dan laut dalam satu antarmuka peta terpadu. Proyek ini menggabungkan pengambilan data posisi secara langsung, pemrosesan di sisi server (*caching*, *request coalescing*, dan *rate limiting*), serta penyajian informasi pelengkap agar pengguna dapat melihat pergerakan objek beserta konteks detailnya.

Secara garis besar, proyek ini mencakup empat bagian utama:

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

## ⚠️ Mengapa Proyek Ini Tidak Dipublikasikan Secara Online

Meskipun **TransNavix** berjalan normal di komputer lokal, proyek ini **sengaja disimpan sebagai portofolio lokal di GitHub** dan tidak di-deploy ke hosting publik karena alasan teknis berikut:

1. **Pemblokiran IP Cloud oleh OpenSky Network:**  
   Saat pengujian deployment di berbagai penyedia *cloud* dan *region*—termasuk **Vercel** (`iad1` dan `sin1`) serta **Railway** (`US East`)—resolusi DNS ke `auth.opensky-network.org` dan `opensky-network.org` berhasil (`194.209.200.34`), tetapi semua koneksi TCP ke port `443` selalu berakhir `timed out`. OpenSky Network memang memblokir/menjatuhkan koneksi dari rentang IP *datacenter*/*cloud*.
2. **Arsitektur *Stateful* & *Real-Time*:**  
   Koneksi WebSocket kapal (`ais_stream.py`), riwayat jejak pesawat di memori, *cache snapshot*, dan pembatas laju (*rate limiter*) dirancang untuk berjalan pada satu proses Python yang terus menyala (*always-on*), bukan fungsi *serverless* yang sering *cold start* atau tidur otomatis.

## ✨ Fitur Utama

- **Pelacakan Pesawat *Real-Time*:** Data posisi pesawat global dan area tertentu (*bounding box*) dari OpenSky Network OAuth2 API, dilengkapi penyimpanan riwayat jejak sementara di memori.
- **Pelacakan Kapal *Real-Time*:** Data kapal laut dari OpenWaters REST API dan *streaming* WebSocket AIS (`ais_stream.py`).
- **Detail Penerbangan Tambahan:** Foto pesawat dari Planespotters.net / Airport-Data.com serta informasi rute penerbangan dari ADSBdb.
- **Caching & Pembatasan Permintaan:** *In-memory TTL cache*, penggabungan permintaan kapal yang serentak (*request coalescing*), dan pembatas laju ke penyedia API.
- **Kompresi GZip & CORS:** Optimasi ukuran respons JSON dan konfigurasi keamanan akses antara frontend dan backend.

## 🏗️ Struktur Proyek

```text
transnavix/
├── server/
│   ├── main.py            # Backend FastAPI, caching, dan endpoint API
│   ├── ais_stream.py      # Klien WebSocket AIS live stream (OpenWaters)
│   └── requirements.txt   # Daftar dependensi Python
├── src/                   # Kode sumber frontend
├── vercel.json            # Konfigurasi rewrite API (saat pengujian deploy)
└── README.md              # Dokumentasi dwibahasa (ID & EN)
```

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

## 🔍 Catatan Teknis & Proses Debugging

Sebelum memutuskan untuk menjadikan proyek ini portofolio lokal, pengujian dilakukan menggunakan endpoint diagnosa sementara `/api/debug/opensky` untuk memastikan akar masalah dari error `503`:

- **Resolusi DNS:** Berhasil (`194.209.200.34`) di semua *region* cloud yang diuji.
- **Koneksi TCP (Port 443):** Selalu `errno=None timed out` baik ke `auth.opensky-network.org` maupun `opensky-network.org`.
- **Verifikasi Region:** Header `x-vercel-id` (`sin1::sin1::...`) membuktikan perpindahan *region* sudah aktif, sehingga dipastikan masalahnya berasal dari blokir rentang IP cloud, bukan dari kode aplikasi.

## 🔒 Catatan Keamanan

- Simpan semua *API key* dan kredensial OAuth2 di file `.env` lokal (pastikan `.env` terdaftar di `.gitignore`).
- Hindari menaruh alamat email pribadi di variabel `CONTACT` maupun nilai default header `User-Agent`.

---

<a id="english"></a>

# 🇺🇸 English

**TransNavix** is a real-time aircraft and maritime vessel tracking web application built as a monorepo with a **Vite** frontend and a **FastAPI** backend.

[⬆️ Back to top](#transnavix-) | [🇮🇩 Ganti ke Bahasa Indonesia](#bahasa-indonesia)

## 📌 About the TransNavix Project

**TransNavix** is designed as a unified map dashboard for monitoring air and maritime traffic in real time. The project brings together live positional data, server-side processing (caching, request coalescing, and rate limiting), and supplementary flight/vessel details so users can observe movement alongside rich contextual information.

At a high level, the project consists of four core parts:

1. **Interactive Map Frontend (`src/`)**
   - Displays aircraft and maritime vessel traffic on a map across bounding-box viewports as well as global aircraft snapshots.
   - Connects the user interface to backend API routes under `/api/*` (including `vercel.json` rewrite routing used during deployment experiments).
   - Presents supplementary details such as movement trails, aircraft photos, flight routes, and selected vessel/flight information.

2. **FastAPI Backend Service (`server/main.py`)**
   - Acts as a backend-for-frontend layer between the web interface and external data providers so API credentials stay protected on the server and outbound request volume remains controlled.
   - Exposes aircraft endpoints (`/api/planes`, `/api/planes/global`, `/api/planes/{icao24}/track`, `/api/planes/{icao24}/photo`), route lookup (`/api/routes/{callsign}`), and vessel endpoints (`/api/ships`, `/api/ships/{mmsi}`, `/api/ships/{mmsi}/track`).
   - Handles OpenSky OAuth2 token management, in-memory TTL caching, in-memory aircraft position history, concurrent ship request coalescing, GZip compression, and CORS configuration.

3. **WebSocket AIS Live Stream Client (`server/ais_stream.py`)**
   - Opens a persistent WebSocket connection to the OpenWaters AIS stream (`wss://ais.openwaters.io/v1/stream`) when enabled (`ENABLE_AIS_STREAM=1`).
   - Processes vessel position reports (`PositionReport`, `StandardClassBPositionReport`, `ExtendedClassBPositionReport`, `LongRangeAisBroadcastMessage`) and static vessel data (`ShipStaticData`, `StaticDataReport`) into an in-memory store for supported coverage areas.
   - Includes automatic reconnection with exponential backoff when the connection drops.

4. **External Data Provider Integrations**
   - **OpenSky Network:** Aircraft state vectors and flight track paths.
   - **OpenWaters:** Maritime vessel positions, details, tracks, and live AIS WebSocket streaming.
   - **Planespotters.net & Airport-Data.com:** Aircraft photos by `icao24` hex code (with fallback between sources).
   - **ADSBdb:** Flight route information (airline, origin airport, and destination airport) by callsign.

## ⚠️ Why This Project Is Not Publicly Hosted

While **TransNavix** runs smoothly on a local machine, this project is **intentionally kept as a local portfolio repository** and is not publicly deployed on cloud hosting:

1. **OpenSky Network Cloud IP Blocking:**  
   During deployment testing across multiple cloud providers and regions—including **Vercel** (`iad1` and `sin1`) and **Railway** (`US East`)—DNS resolution for `auth.opensky-network.org` and `opensky-network.org` succeeded (`194.209.200.34`), but all outbound TCP connections on port `443` consistently resulted in `timed out`. OpenSky Network actively blocks/drops connections from major cloud/datacenter IP ranges.
2. **Stateful Real-Time Architecture:**  
   The maritime WebSocket stream (`ais_stream.py`), in-memory aircraft history, snapshot caching, and rate limiters are designed for a single, persistent **always-on** Python process rather than stateless serverless functions.

## ✨ Features

- **Live Aircraft Tracking:** Global and bounding-box aircraft snapshots powered by OpenSky Network OAuth2 API, with in-memory history tracking and track path fallback.
- **Live Maritime Vessel Tracking:** Real-time vessel data via OpenWaters REST API and WebSocket AIS streaming (`ais_stream.py`).
- **Enriched Flight Details:** Aircraft photos via Planespotters.net / Airport-Data.com and flight routes via ADSBdb.
- **Caching & Rate Limiting:** Built-in in-memory TTL cache, request coalescing for concurrent ship queries, and provider rate limiting.
- **GZip Compression & CORS:** Configured for fast JSON responses and clean frontend-backend communication.

## 🏗️ Project Structure

```text
transnavix/
├── server/
│   ├── main.py            # FastAPI backend, caching, and API proxy endpoints
│   ├── ais_stream.py      # OpenWaters WebSocket AIS live stream client
│   └── requirements.txt   # Python dependencies
├── src/                   # Frontend source code
├── vercel.json            # API rewrite configuration (used during deployment tests)
└── README.md              # Bilingual documentation (ID & EN)
```

## 🚀 Running Locally

### 1. Prerequisites
- **Python 3.10+**
- **Node.js 18+**
- **OpenSky Network** account (OAuth2 `client_credentials`: `client_id` & `client_secret`)
- **OpenWaters** API token *(optional, expands AIS WebSocket coverage)*

### 2. Backend Setup (`server/`)
```bash
cd server
python -m venv venv

# Activate virtual environment
# Windows (Git Bash): source venv/Scripts/activate
# macOS/Linux: source venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file inside `server/` (never commit this file):
```env
OPENSKY_CLIENT_ID=your_client_id
OPENSKY_CLIENT_SECRET=your_client_secret
OPENWATERS_TOKEN=your_openwaters_token
FRONTEND_ORIGIN=http://localhost:5173
CONTACT=transnavix-app
ENABLE_AIS_STREAM=1
```

Start the FastAPI server:
```bash
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup
Open a new terminal in the repository root:
```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## 🔍 Debugging Highlight (Network Diagnostics)

Before concluding that cloud hosting was unsuitable for OpenSky, a temporary `/api/debug/opensky` endpoint was used to isolate the root cause from generic `503` errors:

- **DNS Resolution:** Succeeded (`194.209.200.34`) across all tested cloud regions.
- **TCP Handshake (Port 443):** Timed out (`errno=None timed out`) on both `auth.opensky-network.org` and `opensky-network.org`.
- **Execution Region Check:** Confirmed via `x-vercel-id` response headers (`sin1::sin1::...`) that region switching took effect, proving the block occurs at the cloud IP range level rather than application code.

---

## 🔒 Security Note

- Keep all API keys and OAuth2 secrets in local `.env` files (ensure `.env` is listed in `.gitignore`).
- Avoid putting personal email addresses in the `CONTACT` environment variable or default `User-Agent` header.