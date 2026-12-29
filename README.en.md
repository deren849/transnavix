# TransNavix ✈️🚢

**TransNavix** is a real-time aircraft and maritime vessel tracking web application built as a monorepo with a **Vite** frontend and a **FastAPI** backend.

[🇮🇩 Baca dalam Bahasa Indonesia](README.id.md)

---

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

---

## ⚠️ Why This Project Is Not Publicly Hosted

While **TransNavix** runs smoothly on a local machine, this project is **intentionally kept as a local portfolio repository** and is not publicly deployed on cloud hosting:

1. **OpenSky Network Cloud IP Blocking:**  
   During deployment testing across multiple cloud providers and regions—including **Vercel** (`iad1` and `sin1`) and **Railway** (`US East`)—DNS resolution for `auth.opensky-network.org` and `opensky-network.org` succeeded (`194.209.200.34`), but all outbound TCP connections on port `443` consistently resulted in `timed out`. OpenSky Network actively blocks/drops connections from major cloud/datacenter IP ranges.
2. **Stateful Real-Time Architecture:**  
   The maritime WebSocket stream (`ais_stream.py`), in-memory aircraft history, snapshot caching, and rate limiters are designed for a single, persistent **always-on** Python process rather than stateless serverless functions.

---

## ✨ Features

- **Live Aircraft Tracking:** Global and bounding-box aircraft snapshots powered by OpenSky Network OAuth2 API, with in-memory history tracking and track path fallback.
- **Live Maritime Vessel Tracking:** Real-time vessel data via OpenWaters REST API and WebSocket AIS streaming (`ais_stream.py`).
- **Enriched Flight Details:** Aircraft photos via Planespotters.net / Airport-Data.com and flight routes via ADSBdb.
- **Caching & Rate Limiting:** Built-in in-memory TTL cache, request coalescing for concurrent ship queries, and provider rate limiting.
- **GZip Compression & CORS:** Configured for fast JSON responses and clean frontend-backend communication.

---

## 🏗️ Project Structure

```text
transnavix/
├── server/
│   ├── main.py            # FastAPI backend, caching, and API proxy endpoints
│   ├── ais_stream.py      # OpenWaters WebSocket AIS live stream client
│   └── requirements.txt   # Python dependencies
├── src/                   # Frontend source code
├── vercel.json            # API rewrite configuration (used during deployment tests)
├── README.md              # English documentation
└── README.id.md           # Indonesian documentation
```

---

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

---

## 🔍 Debugging Highlight (Network Diagnostics)

Before concluding that cloud hosting was unsuitable for OpenSky, a temporary `/api/debug/opensky` endpoint was used to isolate the root cause from generic `503` errors:

- **DNS Resolution:** Succeeded (`194.209.200.34`) across all tested cloud regions.
- **TCP Handshake (Port 443):** Timed out (`errno=None timed out`) on both `auth.opensky-network.org` and `opensky-network.org`.
- **Execution Region Check:** Confirmed via `x-vercel-id` response headers (`sin1::sin1::...`) that region switching took effect, proving the block occurs at the cloud IP range level rather than application code.

---

## 🔒 Security Note

- Keep all API keys and OAuth2 secrets in local `.env` files (ensure `.env` is listed in `.gitignore`).
- Avoid putting personal email addresses in the `CONTACT` environment variable or default `User-Agent` header.