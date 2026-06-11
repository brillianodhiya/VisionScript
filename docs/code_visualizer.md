# Code Snippet Visualizer: System Design

Fitur Code Snippet Visualizer dirancang khusus untuk mempermudah pengembang memamerkan baris kode mereka dalam format video yang indah secara otomatis tanpa perlu merekam layar secara manual. Pengguna cukup memasukkan kode mentah ke dalam *Scene Card*, kemudian sistem akan menganalisis dan merendernya dengan visualisasi yang menarik di pemutar video Remotion.

---

## 1. Alur Kerja Fitur

```text
+-----------------------+
|  User Input Code      |  (Melalui UI Storyboard Panel)
+-----------------------+
            |
            v
+-----------------------+
|  Code Analyzer (BE)   |  (Deteksi Bahasa Pemrograman & Format Kode)
+-----------------------+
            |
            v
+-----------------------+
|  Remotion Component   |  (Penerapan Tema, Animasi Ketik, Terminal Mockup, Highlight)
+-----------------------+
            |
            v
+-----------------------+
|  Rendered MP4 Clip    |  (Output video berkualitas tinggi)
+-----------------------+
```

---

## 2. Arsitektur Komponen Remotion (`CodeVisualizer`)

Di dalam project `remotion-render`, kita akan membuat komponen React khusus bernama `CodeVisualizer.tsx`. Komponen ini bertugas merender visual kode dengan fitur-fitur berikut:

### 2.1 Terminal Mockup Frame
* Kode dibungkus dalam mockup jendela terminal sistem operasi (macOS/Linux/Windows style) dengan tombol kontrol berwarna merah, kuning, dan hijau di pojok kiri atas.
* Latar belakang terminal menggunakan warna gradasi modern (e.g., *cyberpunk neon*, *minimalist dark*, atau *retro-pixel matrix*) disesuaikan dengan preferensi tema proyek.

### 2.2 Animasi Mengetik (Typing Animation)
* Kecepatan mengetik dihitung berdasarkan panjang kode dan durasi target adegan.
* Komponen menggunakan animasi *dynamic frame-by-frame text reveal* untuk meniru proses penulisan kode baris per baris secara alami.
* Terdapat kursor ketik berkedip *(blinking cursor)* di akhir karakter yang baru saja dirender.

### 2.3 Sorotan Baris Kode (Line Highlighting)
* Untuk memperjelas penjelasan narasi, pengguna dapat menyematkan instruksi sorotan (misalnya: *"fokus pada baris 5-7"*).
* Remotion akan memberikan efek visual redup (*opacity 0.3*) pada baris lain, dan menyorot baris target dengan latar belakang bersinar (*neon glow/highlight overlay*) untuk menarik perhatian pemirsa.

### 2.4 Pustaka Syntax Highlighting
* Untuk proses rendering offline yang cepat di Remotion tanpa memerlukan API eksternal, komponen ini menggunakan **PrismJS** atau **Shiki (ESM)** di sisi klien/React untuk mewarnai token kode secara presisi sesuai dengan sintaks bahasa pemrograman yang terdeteksi.

---

## 3. Skema Data Manifes Integrasi

Ketika frontend meminta manifes render video, panel dengan jenis kode akan menyertakan skema data seperti ini:

```json
{
  "sequence": 3,
  "type": "code_preview",
  "duration_seconds": 12.0,
  "data": {
    "code_snippet": "const agent = new VisionScriptAgent();\nawait agent.analyzeTrend();\nawait agent.generateVideo();",
    "language": "typescript",
    "theme": "cyberpunk",
    "animations": {
      "typing": true,
      "typing_speed_wpm": 120,
      "line_highlights": [
        { "start_frame": 60, "end_frame": 180, "lines": [2] }
      ]
    }
  }
}
```

* Keterangan: Pada `line_highlights`, baris ke-2 dari kode (`await agent.analyzeTrend();`) akan disorot mulai dari frame ke-60 (detik ke-2 pada 30 FPS) hingga frame ke-180 (detik ke-6).
