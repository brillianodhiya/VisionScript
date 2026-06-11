# System & Design Overview: VisionScript AI

Dokumen ini merupakan panduan utama untuk desain sistem dan arsitektur teknis VisionScript AI. VisionScript AI dirancang sebagai aplikasi desktop lokal (*local-first desktop app*) yang mengintegrasikan model bahasa besar (LLM), generator visual AI, engine analisis suara (STT), dan mesin render berbasis React (Remotion).

---

## 1. High-Level System Architecture

VisionScript AI menggunakan pola monorepo yang memisahkan aplikasi desktop (frontend), server API lokal (backend), dan aset rendering video.

```text
       +--------------------------------------------------+
       |                  Tauri App Frame                 |
       |  +---------------------+  +-------------------+  |
       |  |  React UI (Vite)    |  |  Tauri Rust Core  |  |
       |  +---------+-----------+  +---------+---------+  |
       +------------|------------------------|------------+
                    |                        | (Local OS Access)
                    | (HTTP/WebSockets)      v
                    v               +------------------+
       +---------------------+      |  Local Filesystem|
       |   Node.js Backend   |<---->|  & OS API        |
       |    (Fastify API)    |      +------------------+
       +---------+-----------+
                 |
                 | (Prisma ORM)
                 v
       +---------------------+      +------------------+
       | PostgreSQL (Docker) |      | Remotion Render  |
       |                     |      | Engine (Node/FF) |
       +---------------------+      +--------+---------+
                 ^                           ^
                 |                           |
                 +---------- 9Router --------+
                             |
         +-------------------+-------------------+
         |                   |                   |
         v                   v                   v
     [P1 - P3]           [P4 - P6]           [P7 - P9]
    Scraper, LLM,      B-Roll, TTS,        STT, Remotion,
    Sketch (API)        Audio (API)        Youtube (API)
```

---

## 2. Subsistem Utama & Tanggung Jawab

### 2.1 Frontend: Tauri + Vite React Desktop App (`/frontend`)
* **Tanggung Jawab:** Menyediakan antarmuka visual (GUI) yang responsif untuk pengguna desktop.
* **Fitur Utama:**
  * Dashboard riset tren teknologi harian.
  * **Interactive Ideation Chat:** Halaman diskusi konsep video dengan asisten AI sebelum pembuatan storyboard.
  * Grid-board Scene Card editor dengan dukungan drag-and-drop untuk video A-Roll.
  * Panel obrolan revisi timeline-aware.
  * Pengaturan API Key personal terenkripsi.
* **Integrasi Tauri:** Tauri bertindak sebagai pembungkus desktop (*desktop wrapper*) yang mengamankan kunci enkripsi master menggunakan keychain lokal OS (Windows Credential Manager) dan memicu operasi file lokal.

### 2.2 Backend: Node.js (TypeScript) + Fastify (`/backend`)
* **Tanggung Jawab:** Menangani logika bisnis, mengelola basis data via Prisma ORM, enkripsi/dekripsi kunci API, dan mengorkestrasi 9Router.
* **Fitur Utama:**
  * REST API endpoints untuk Workspace, Projects (termasuk sub-sistem ideasi & obrolan), Storyboard, dan Chat.
  * **9Router Gateway:** Abstraksi modular untuk integrasi dengan pihak ketiga (OpenAI compatible, Deepgram, ElevenLabs, dll.) mendukung pencarian web, fetch, chat completions, dan image generations.
  * **Video Analyzer Service:** Mengidentifikasi metrik *speaking pace* (WPM), transkripsi kata per kata, dan visual/aesthetic log.

### 2.3 Rendering: Remotion Video Core (`/remotion-render`)
* **Tanggung Jawab:** Mengubah manifes JSON timeline yang dikirim oleh backend menjadi klip video MP4 utuh.
* **Fitur Utama:**
  * Rendering frame demi frame menggunakan Puppeteer headless browser.
  * **Code Snippet Visualizer component:** Merender kodingan mentah menjadi cuplikan video terminal kustom yang interaktif dengan efek pengetikan animasi dan penyorotan baris.
  * Audio Mixer: Melakukan *ducking* otomatis musik latar saat audio vokal aktif.

---

## 3. Alur Kerja Deteksi & Penyelarasan Waktu (Dynamic Timeline)

Ketika video A-Roll diunggah ke Scene Card ke-N:
1. **Analisis Audio:** Backend memanggil P7 (Deepgram/Whisper) untuk transkripsi kata per kata beserta penanda waktu awal/akhir kata.
2. **Dead Air Clipping:** Sistem menghitung durasi hening (*silence gaps*) > 1.5 detik. Backend menyusun perintah FFmpeg untuk memotong segmen hening tersebut dari video mentah untuk menghasilkan A-Roll yang padat.
3. **Anchor Fitting:** Durasi baru hasil pemotongan $D_{\text{baru}}$ ditetapkan sebagai durasi *Anchor* panel N.
4. **Timeline Ripple (Pergeseran Waktu):**
   * Selisih waktu ditentukan sebagai: $\Delta = D_{\text{baru}} - D_{\text{estimasi\_lama}}$.
   * Semua panel setelah panel N ($N+1, N+2, \dots$) akan digeser waktu mulainya sebanyak $+\Delta$ detik secara otomatis di basis data.

---

## 4. Keamanan BYOK (Bring Your Own Key) & Penanganan Kegagalan

* **Enkripsi Kunci API:** Kunci API disimpan terenkripsi di PostgreSQL menggunakan algoritma AES-256-GCM. Kunci utama (master key) untuk enkripsi diperoleh dari OS Keychain via Tauri dan tidak pernah disimpan dalam database PostgreSQL.
* **Penanganan Kegagalan (Failover Policy):** Sesuai keputusan desain, sistem **tidak menyediakan fallback otomatis** ke kunci default milik platform demi transparansi biaya. Jika kunci API pengguna tidak valid atau kuota habis:
  1. API 9Router menangkap error dari penyedia layanan (e.g. status code `401 Unauthorized` atau `429 Too Many Requests`).
  2. Layanan 9Router segera membatalkan transaksi dan mengirim pesan kesalahan yang jelas ke frontend.
  3. UI menampilkan pesan pop-up error spesifik ke pengguna (contoh: *"Kunci API OpenAI Anda tidak valid atau kuota habis. Silakan periksa pengaturan kunci API Anda"*).
