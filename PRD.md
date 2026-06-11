# PRODUCT REQUIREMENT DOCUMENT (PRD) & SYSTEM DESIGN
**Project Name:** VisionScript AI (Automated Video Production Suite for Developers)  
**Author:** Technical Lead / Product Architect  
**Status:** Draft  

---

## 1. EXECUTIVE SUMMARY & VISION

### 1.1 Product Overview
VisionScript AI adalah platform otomasi produksi video *end-to-end* yang dirancang khusus untuk para pengembang perangkat lunak *(developers/engineers)* yang ingin mendokumentasikan eksperimen, proyek sampingan, atau hasil riset mereka ke dalam bentuk konten video berkualitas tinggi untuk YouTube tanpa harus melakukan penyuntingan video manual yang memakan waktu.

Platform ini mengubah paradigma pembuatan video dari pendekatan berbasis instruksi manual menjadi pendekatan berbasis **orkestrasi AI dan kode (Video-as-Code)**. Melalui antarmuka visual berbasis grid storyboard, sinkronisasi timeline dinamis, dan sistem revisi berbasis obrolan *(timeline-aware chat)*, platform ini memangkas waktu produksi video hingga 85%.

### 1.2 Core Value Proposition
* **Zero Video Editing Skills Required:** Mengotomatiskan pemotongan klip, penataan B-Roll, transisi, audio ducking, hingga rendering akhir.
* **Data-Driven Ideation:** Integrasi pencarian tren real-time untuk memastikan topik eksperimen relevan dengan algoritma penonton saat ini.
* **Developer-Centric Aesthetics:** Menyediakan template visual bawaan yang cocok dengan selera komunitas teknologi (e.g., retro pixel art, clean minimalist, cyberpunk).
* **Bring Your Own Key (BYOK) & Local-First Friendly:** Fleksibilitas penuh bagi pengguna untuk menggunakan API Key mereka sendiri untuk menghemat biaya operasional dan menjaga privasi data proyek.

---

## 2. SYSTEM ARCHITECTURE & THE "9ROUTER" SPECIFICATION

Untuk mempermudah integrasi dengan berbagai penyedia layanan pihak ketiga *(providers)* dan menjaga sistem tetap modular, arsitektur backend mengimplementasikan **9Router (Integration & Abstraction Gateway Layer)**. 9Router bertindak sebagai satu-satunya *interface* abstrak yang mengatur pertukaran data antara core engine VisionScript AI dengan 9 jenis provider eksternal.

```text
+-----------------------------------------------------------------+
|                       VisionScript AI Core                      |
+-----------------------------------------------------------------+
                                |
                                v
+-----------------------------------------------------------------+
|                            9ROUTER                              |
|   (Abstraction Layer, Failover Handling, BYOK Key Management)   |
+-----------------------------------------------------------------+
    |        |        |        |        |        |        |        |        |
    v        v        v        v        v        v        v        v        v
  [P1]     [P2]     [P3]     [P4]     [P5]     [P6]     [P7]     [P8]     [P9]

```

### 2.1 Definisi 9 Kluster Provider (9Router)

1. **P1: Trend Scraper Provider**
* *Fungsi:* Mengambil data tren teknologi terhangat dari platform eksternal (GitHub Trending, X/Twitter Tech, YouTube Search API).
* *Default Integration:* Firecrawl / Exa Engine.


2. **P2: LLM Orchestrator Provider**
* *Fungsi:* Menangani pembuatan skrip, pemecahan adegan *(storyboarding)*, analisis emosi audio, dan pemrosesan chat revisi.
* *Default Integration:* OpenAI (GPT-4o) / Anthropic (Claude 3.5 Sonnet).


3. **P3: Storyboard Sketch Provider**
* *Fungsi:* Menghasilkan gambar lo-fi / wireframe sketsa sebagai *placeholder* visual di setiap panel storyboard sebelum video asli diunggah.
* *Default Integration:* Stable Diffusion API / DALL-E 3.


4. **P4: B-Roll Video Generator Provider**
* *Fungsi:* Membuat potongan klip video berbasis AI berdasarkan deskripsi teks storyboard untuk mengisi adegan pendukung.
* *Default Integration:* Runway Gen-2 / Sora API / Luma Dream Machine.


5. **P5: Voiceover / TTS Provider**
* *Fungsi:* Mengubah teks narasi opsional atau narator AI menjadi suara manusia yang natural jika pengguna tidak ingin merekam suaranya sendiri.
* *Default Integration:* ElevenLabs API.


6. **P6: Audio & Music Asset Provider**
* *Fungsi:* Menyediakan katalog musik latar belakang *(soundtrack)* yang bebas hak cipta berdasarkan kategori *mood* yang disarankan.
* *Default Integration:* Epidemic Sound API / YouTube Audio Library Metadata.


7. **P7: Speech-to-Text & Subtitle Provider**
* *Fungsi:* Mentranskripsi rekaman suara asli pengguna (A-Roll) untuk penyelarasan timeline dinamis dan pembuatan *auto-captioning*.
* *Default Integration:* Deepgram API / OpenAI Whisper.


8. **P8: Code-Based Video Rendering Engine**
* *Fungsi:* Menjahit semua komponen (video, transisi, gambar, audio, efek) menjadi file video utuh berbasis skrip program.
* *Default Integration:* Remotion Core Engine (React-based) dijalankan via Node.js di AWS Lambda atau Docker container lokal.


9. **P9: Platform Publishing Provider**
* *Fungsi:* Mengunggah produk video akhir langsung ke platform distribusi video beserta rekomendasi judul, deskripsi, dan tag metadata.
* *Default Integration:* YouTube Data API v3.



---

## 3. FUNCTIONAL REQUIREMENTS (PRODUCT SPECIFICATIONS)

### 3.1 Workspace & Trend Discovery Module

* **FR-1.1:** Sistem wajib menyediakan *dashboard* riset yang menampilkan 5 tren topik teknologi teratas harian berdasarkan hasil *scraping* menggunakan **P1 (Firecrawl)**.
* **FR-1.2:** Pengguna dapat memilih salah satu topik rekomendasi atau mengetikkan ide eksperimen mereka sendiri ke dalam kolom input *Custom Prompt*.
* **FR-1.3:** Sistem menggunakan **P2 (LLM)** untuk menyusun kerangka cerita *(story outline)* berdurasi minimal tertentu yang dikonfigurasi oleh pengguna (e.g., 5 menit, 8 menit).

### 3.2 Grid-Based Visual Storyboard Module

* **FR-2.1:** Sistem harus memetakan skrip cerita ke dalam bentuk antarmuka grid berupa **Scene Cards** (Panel Kotak-Kotak).
* **FR-2.2:** Setiap Scene Card secara otomatis memuat:
* Nomor Urut & Estimasi Durasi (Start Time - End Time).
* **AI Sketch Placeholder:** Gambar sketsa komposisi adegan yang dihasilkan oleh **P3 (Storyboard Sketch Provider)**.
* Deskripsi teks panduan mengenai apa yang harus dilakukan atau direkam pada adegan tersebut.


* **FR-2.3:** Setiap Scene Card mendukung fungsionalitas *Drag-and-Drop* file video asli pengembang (*A-Roll* seperti rekaman muka atau rekaman layar koding).
* **FR-2.4:** Jika pengguna menjatuhkan file video asli ke Scene Card, sistem akan otomatis mengganti gambar sketsa menjadi pratinjau *thumbnail* video asli tersebut dan memperbarui status indikator menjadi `Ready`.
* **FR-2.5:** Pengguna dapat mengeklik tombol *"Generate AI B-Roll"* pada adegan pendukung untuk memerintahkan **P4 (Video Generator)** memproses video ilustrasi secara otomatis yang menggantikan sketsa dasar.

### 3.3 Dynamic Timeline Fitting Module (Anchor & Stretch)

* **FR-3.1:** Durasi asli video rekaman yang diunggah oleh pengguna tidak harus presisi sama dengan durasi estimasi storyboard awal.
* **FR-3.2:** Sistem harus menjadikan video rekaman asli pengguna sebagai **Jangkar Utama (Anchor)** yang durasinya tidak boleh dipercepat/diperlambat (agar audio vokal tetap natural).
* **FR-3.3:** Komponen sekunder seperti durasi tampilan klip video AI B-Roll, gambar statis, atau durasi transisi efek visual harus menyesuaikan secara dinamis (*Stretch/Shrink*) agar panjang keseluruhan klip pendukung pas dengan panjang durasi bicara pada video jangkar utama.
* **FR-3.4:** Sistem wajib melakukan pemotongan otomatis terhadap bagian hening panjang (*dead air*) pada rekaman audio asli menggunakan analisis gelombang suara via **P7 (Deepgram/Whisper)**.

### 3.4 Timeline-Aware Chat Revision Module

* **FR-4.1:** Sistem wajib menyediakan panel interaksi obrolan *(chatbox)* di samping pemutar video draf pratinjau.
* **FR-4.2:** Pengguna dapat memberikan instruksi revisi spesifik dengan menyematkan tanda waktu *(Pin Timestamp)* tertentu (e.g., `"Pin 01:23 - 01:35, ganti klip AI-nya menjadi gaya retro minimalis"`).
* **FR-4.3:** **P2 (LLM Engine)** yang menerima pesan wajib membaca metadata konfigurasi timeline JSON video tersebut pada rentang waktu yang dimaksud, lalu mengeksekusi perintah perubahan tersebut (seperti melakukan trigger ulang ke API Generator Gambar/Video atau memperbarui properti durasi pada file manifes render).

---

## 4. SYSTEM DESIGN & TECHNICAL DATA SPECIFICATIONS

### 4.1 Database Schema (PostgreSQL)

Berikut adalah rancangan relasi tabel database untuk mendukung fitur Workspace, Visual Grid Storyboard, dan sinkronisasi revisi berbasis detik.

```sql
-- 1. Table Workspaces (Mendukung multi-workspace pengembang)
CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Table Projects (Setiap video eksperimen adalah satu project)
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    target_duration INT, -- dalam satuan detik
    aspect_ratio VARCHAR(20) DEFAULT '16:9', -- '16:9' atau '9:16'
    visual_style VARCHAR(50) DEFAULT 'minimalist', -- 'minimalist', 'cyberpunk', 'retro-pixel'
    status VARCHAR(50) DEFAULT 'ideation', -- 'ideation', 'storyboarding', 'rendering', 'completed'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Table Storyboard_Panels (Kotak-kotak grid scene card)
CREATE TABLE storyboard_panels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    sequence_number INT NOT NULL,
    estimated_start_time INTERVAL NOT NULL,
    estimated_end_time INTERVAL NOT NULL,
    actual_start_time INTERVAL,
    actual_end_time INTERVAL,
    prompt_instruction TEXT NOT NULL,
    sketch_placeholder_url TEXT, -- URL sketsa gambar lo-fi awal dari P3
    user_uploaded_video_url TEXT, -- URL file A-Roll video asli jika diupload
    ai_generated_video_url TEXT, -- URL file B-Roll dari P4 jika digenerate
    active_asset_type VARCHAR(20) DEFAULT 'sketch', -- 'sketch', 'user_video', 'ai_video'
    status VARCHAR(30) DEFAULT 'gray', -- 'gray', 'processing', 'ready'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, sequence_number)
);

-- 4. Table Timeline_Chats (Riwayat chat revisi berbasis timestamp)
CREATE TABLE timeline_chats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    sender VARCHAR(20) CHECK (sender IN ('user', 'ai')),
    message TEXT NOT NULL,
    pinned_start_time INTERVAL, -- Menunjukkan detik awal penandaan revisi
    pinned_end_time INTERVAL, -- Menunjukkan detik akhir penandaan revisi
    is_executed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

```

### 4.2 Core API Contract (JSON Specifications)

#### 4.2.1 GET `/api/v1/projects/:id/timeline` (Mengambil Manifes Data untuk Video-as-Code Engine)

API ini dipanggil oleh Frontend (Remotion Player) atau Video-as-Code Engine saat hendak merender urutan klip video berdasarkan struktur papan grid terbaru.

* **Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "project_id": "8f4b238e-0129-4d6b-9c78-cf12a456abc1",
    "title": "Eksperimen AI Agent Berbincang 24 Jam",
    "aspect_ratio": "16:9",
    "global_style": "retro-pixel",
    "audio_track": {
      "bgm_url": "[https://storage.visionscript.ai/assets/music/chill_lofi.mp3](https://storage.visionscript.ai/assets/music/chill_lofi.mp3)",
      "global_volume": 0.15
    },
    "timeline_sequences": [
      {
        "sequence": 1,
        "type": "user_video",
        "source_url": "[https://storage.visionscript.ai/uploads/raw_scene_1.mp4](https://storage.visionscript.ai/uploads/raw_scene_1.mp4)",
        "duration_seconds": 15.4,
        "subtitles": [
          { "start": "00:01", "end": "00:05", "text": "Halo semuanya, hari ini saya mau mencoba eksperimen gila." }
        ]
      },
      {
        "sequence": 2,
        "type": "ai_video",
        "source_url": "[https://storage.visionscript.ai/generated/broll_scene_2.mp4](https://storage.visionscript.ai/generated/broll_scene_2.mp4)",
        "duration_seconds": 8.0,
        "subtitles": []
      }
    ]
  }
}

```

#### 4.2.2 POST `/api/v1/projects/:id/revision` (Mengirim Perintah Revisi Berbasis Detik ke 9Router)

* **Request Body:**

```json
{
  "pinned_start_time": "00:15.000",
  "pinned_end_time": "00:23.000",
  "message": "Ubah style klip AI di bagian ini biar warnanya tidak terlalu kontras, tolong dominan palet warna hijau lofi."
}

```

* **Response (202 Accepted):**

```json
{
  "success": true,
  "message": "Instruksi revisi diterima oleh AI Engine. Memulai regenerasi aset pada segmen target.",
  "task_id": "task_abc123789_xyz",
  "status": "processing"
}

```

---

## 5. NON-FUNCTIONAL REQUIREMENTS & ENGINEERING STANDARDS

### 5.1 Performance & Rendering Optimization

* **NFR-1.1:** Proses kompilasi awal dari grid JSON storyboard menjadi manifes skrip proyek Remotion tidak boleh melebihi 2 detik.
* **NFR-1.2:** Sistem kompilasi video akhir (Video Rendering) wajib menggunakan pendekatan *Parallel Chunk Rendering* jika dideploy di arsitektur *cloud* (memecah video per adegan panel storyboard, merender adegan secara paralel di AWS Lambda menggunakan FFmpeg, lalu menjahitnya kembali di akhir proses) untuk menghemat waktu tunggu render video panjang.

### 5.2 Privacy, Security, & BYOK Model

* **NFR-2.1:** Platform harus mengizinkan model penyimpanan lokal atau enkripsi aman pada database untuk kunci API personal pengguna *(Bring Your Own Key)*. Kunci API enkripsi harus didekripsi hanya di level memori runtime saat memicu request ke kluster **9Router**.
* **NFR-2.2:** Semua file video mentah yang diunggah oleh pengembang harus disimpan dalam *bucket Object Storage* yang memiliki kebijakan masa berlaku terbatas *(presigned URL with expiration)* untuk menjamin keamanan privasi kode atau wajah sebelum video dipublikasikan secara resmi.

---

## 6. PROJECT IMPLEMENTATION ROADMAP (PHASED APPROACH)

* **Fase 1: Minimum Viable Product (MVP) - Fondasi Inti (Minggu 1-4)**
* Pengembangan modul **9Router** dasar khusus untuk kluster P1 (Scraper), P2 (LLM), dan P3 (Sketcher).
* Pembangunan UI Dashboard berbasis grid kotak-kotak penampung Scene Card.
* Mekanisme upload manual video rekaman langsung ke dalam slot kotak tertentu.


* **Fase 2: Otomasi Engine & Integrasi Video-as-Code (Minggu 5-8)**
* Integrasi kluster P7 (Speech-to-text) untuk membaca durasi asli suara vokal sebagai penentu jangkar garis waktu.
* Implementasi core engine **Remotion / FFmpeg Handler** untuk membaca skema JSON koordinat waktu dan menjahit video secara otomatis tanpa editor manual.
* Penyelarasan visual *Style Matching* agar klip B-Roll yang dihasilkan P4 seragam estetika warnanya.


* **Fase 3: Dialog Interaktif & Skala Publikasi (Minggu 9-12)**
* Peluncuran fitur panel obrolan revisi real-time berbasis pin detik *(Timeline-Aware Chat)*.
* Otomasi integrasi P9 untuk modul *One-Click Upload to YouTube Studio*.


Aplikasi akan mempelajari setiap clip video yang di submit pengguna dan menyesuaikan di story board berikutnya