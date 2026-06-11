# System Architecture: VisionScript AI

VisionScript AI dirancang sebagai platform **Video-as-Code** berbasis desktop yang berjalan secara lokal (*local-first*) menggunakan arsitektur monorepo. Dokumen ini menjelaskan struktur proyek, alur kerja pemrosesan video di Node.js, dan interaksi antar komponen.

---

## 1. Monorepo Directory Structure

Proyek ini menggunakan struktur monorepo untuk menyatukan frontend desktop, backend API, dan mesin render video Remotion.

```text
/VisionScript
├── docs/                      # Dokumentasi Sistem & API
├── backend/                   # Node.js (TypeScript) + Fastify & Prisma
│   ├── src/
│   │   ├── controllers/       # HTTP Request Handlers
│   │   ├── services/          # Business Logic & 9Router Gateways
│   │   ├── routes/            # API Route Definitions
│   │   ├── utils/             # Helper Functions (e.g., Encryption)
│   │   └── index.ts           # Entry point backend
│   ├── prisma/                # Prisma Schema & Migrations
│   └── package.json
├── frontend/                  # Vite + React (Tauri Desktop App wrapper)
│   ├── src/
│   │   ├── components/        # UI Components (Vanilla CSS)
│   │   ├── pages/             # App Pages (Dashboard, Editor, Settings)
│   │   └── main.tsx
│   ├── src-tauri/             # Tauri Rust Desktop Wrapper
│   └── package.json
├── remotion-render/           # Remotion Video Composition & Templates
│   ├── src/                   # React Video Components (Code Visualizer, etc.)
│   └── package.json
├── docker-compose.yml         # Konfigurasi PostgreSQL Lokal
└── package.json               # Root monorepo configuration (Workspaces)
```

---

## 2. Pemrosesan Video di Node.js (Video Processing & Understanding)

Menjawab kekhawatiran mengenai kemampuan Node.js dalam memproses dan memahami video: **Ya, Node.js sangat mumpuni untuk kebutuhan ini.** Node.js tidak melakukan pemrosesan tingkat rendah (*low-level*) secara langsung di JavaScript thread, melainkan bertindak sebagai **orkestrator** dengan cara:

### 2.1 Memahami & Menganalisis Video (Video Understanding)
Untuk mengekstrak makna, estetika, atau objek dari video yang diunggah pengguna:
1. **Multimodal API Integration:** Node.js mengirimkan file video atau *extracted frames* ke model AI multimodal (seperti Gemini 2.5 Flash / GPT-4o) menggunakan SDK resmi (`@google/genai` atau `openai`). Model AI ini yang akan memahami isi video dan mengembalikan analisis terstruktur (JSON).
2. **Audio Analysis:** Node.js menggunakan **P7 (Deepgram/Whisper)** untuk transkripsi dan mendapatkan *word-level timestamps*.

### 2.2 Manipulasi Media (Cutting, Splicing, Audio Extraction)
1. **FFmpeg Wrapper (fluent-ffmpeg):** Node.js memanggil *binary* FFmpeg lokal yang sangat cepat untuk memotong *dead air* (bagian hening), mengekstrak audio track, atau melakukan kompresi video sebelum diunggah ke storage.
2. **Node-Canvas & Sharp:** Digunakan untuk memanipulasi gambar atau *thumbnail* dengan performa tinggi.

### 2.3 Video Rendering (Remotion Core)
* **Remotion** menggunakan browser Chrome tanpa kepala (*headless Puppeteer*) untuk merender setiap *frame* React menjadi gambar PNG, lalu menjahitnya dengan trek audio menggunakan FFmpeg menjadi file MP4 utuh. Proses ini diorkestrasi sepenuhnya via Node.js di backend/local machine.

---

## 3. Alur Komunikasi Sistem

```mermaid
sequenceDiagram
    participant User as Developer (Tauri UI)
    participant BE as Backend Server (Node.js)
    participant DB as PostgreSQL (Docker)
    participant NineRouter as 9Router (LLM & API Gateway)
    participant Remotion as Remotion Rendering Engine

    %% Tahap 1: Ideasi & Diskusi
    Note over User, NineRouter: Tahap 1: Ideasi & Diskusi Interaktif
    User->>BE: 1. Mulai Proyek & Kirim Prompt Ide Awal
    BE->>DB: 2. Simpan Proyek dengan status='ideation'
    loop Diskusi Konsep Video
        User->>BE: 3. Kirim Masukan / Pertanyaan Konsep
        BE->>NineRouter: 4. Konsultasi Context-Aware Chat (P2)
        NineRouter-->>BE: 5. Respon Rekomendasi/Pertanyaan
        BE->>DB: 6. Simpan Histori ke TimelineChat
        BE-->>User: 7. Tampilkan Balasan Obrolan AI
    end

    %% Tahap 2: Penyusunan Storyboard & Sketsa
    Note over User, NineRouter: Tahap 2: Penyusunan Storyboard & Gambar Sketsa
    User->>BE: 8. Selesai Diskusi & Klik "Buat Storyboard"
    BE->>DB: 9. Tarik Transkrip TimelineChat
    BE->>NineRouter: 10. Susun Outline Storyboard JSON (P2)
    NineRouter-->>BE: 11. Manifes Panels Storyboard (Outline)
    BE->>NineRouter: 12. Generate Gambar Sketsa per Adegan (P3)
    NineRouter-->>BE: 13. URL Aset Gambar Sketsa
    BE->>DB: 14. Simpan Panels Storyboard & Gambar Sketsa
    BE->>DB: 15. Ubah Status Proyek menjadi status='storyboarding'
    BE-->>User: 16. Muat Halaman Storyboard Grid Editor

    %% Tahap 3: Edit & Render
    Note over User, Remotion: Tahap 3: Produksi & Rendering Video
    User->>BE: 17. Upload Video A-Roll / Tulis Snippet Kode
    BE->>NineRouter: 18. Transkripsi & Deteksi Hening A-Roll (P7)
    NineRouter-->>BE: 19. Word Timestamps & Transkrip Teks
    BE->>DB: 20. Geser Timeline Adegan (Ripple/Shift Timeline)
    User->>BE: 21. Klik "Render Video"
    BE->>Remotion: 22. Kirim Manifes JSON Timeline Utama
    Remotion->>Remotion: 23. Render Video & Animasi Kode (Code Visualizer)
    Remotion-->>User: 24. Ekspor File Video MP4 Akhir
```
