# Feedback & Learning Mechanism: System Design

Mekanisme pembelajaran (*Learning Mechanism*) dirancang untuk membuat asisten AI dalam VisionScript AI semakin pintar menyesuaikan diri dengan preferensi dan karakteristik pengembang setelah beberapa klip video diserahkan. Model pembelajaran ini berfokus pada tiga aspek utama: Kecepatan Bicara (Pacing), Karakteristik Teks/Narasi (Writing Style), dan Estetika Visual (Aesthetic).

---

## 1. Arsitektur Siklus Pembelajaran (Feedback Loop)

Setiap kali pengguna mengunggah video asli (A-Roll) atau mempublikasikan video akhir, backend akan memicu proses pembelajaran asinkronus:

```text
+-----------------------+
|  User Submits Video   |
+-----------------------+
            |
            v
+-----------------------+
|  Feature Extractor    |  (WPM, Tone Analysis, Aesthetic Metrics)
+-----------------------+
            |
            v
+-----------------------+
|   Database Logger     |  (Simpan di table user_learning_logs)
+-----------------------+
            |
            v
+-----------------------+
|    Profile Updater    |  (Update User Style Profile Embedding/JSON)
+-----------------------+
            |
            v
+-----------------------+
|  Next Storyboard Gen  |  (LLM P2 menyesuaikan estimasi & gaya skrip)
+-----------------------+
```

---

## 2. Metrik Detail yang Dipelajari

### 2.1 Kecepatan Bicara (Acoustic Pacing & WPM)
* **Cara Kerja:** Menggunakan hasil transkrip **P7 (Deepgram/Whisper)** yang menyertakan penanda waktu per kata.
* **Rumus:** 
  $$\text{WPM (Words Per Minute)} = \frac{\text{Jumlah Kata}}{\text{Durasi Bicara Aktual (Detik)}} \times 60$$
* **Penerapan:** Jika WPM pengguna rata-rata adalah 130 kata per menit (berbicara santai), maka saat **P2 (LLM)** menghasilkan naskah storyboard berikutnya sepanjang 260 kata, sistem akan mengestimasikan durasi adegan tersebut secara presisi selama 120 detik (2 menit), bukan durasi default global.

### 2.2 Gaya Narasi & Penulisan (Writing & Language Style)
* **Cara Kerja:** Menganalisis naskah transkrip suara pengguna menggunakan **P2 (LLM)** untuk mengekstrak atribut linguistik:
  * *Tone of Voice:* Apakah formal, santai, penuh candaan, atau teknis mendalam?
  * *Greeting Patterns:* Bagaimana pengguna membuka dan menutup videonya (misal: *"Halo teman-teman pengembang..."* atau *"What's up guys..."*)?
  * *Vocabulary Preferences:* Istilah teknologi tertentu yang sering digunakan.
* **Penerapan:** Prompt sistem untuk pembuatan skrip berikutnya akan menyertakan profil linguistik ini sebagai panduan gaya penulisan agar skrip otomatis terdengar natural seperti ditulis oleh pengguna sendiri.

### 2.3 Estetika & Pencahayaan Visual (Aesthetic Matching)
* **Cara Kerja:** Mengambil beberapa *frame* dari video A-Roll pengguna dan menganalisis histogram warna dan kecerahan.
* **Penerapan:** Mengidentifikasi dominasi warna (misal: tema ruangan gelap dengan LED ungu cyberpunk). Informasi ini disimpan dan digunakan saat memicu generator B-Roll AI (**P4**) atau sketsa (**P3**) agar visual tambahan yang di-generate memiliki palet warna yang serasi dengan video asli pengguna.

---

## 3. Implementasi Skema JSON Data Pembelajaran

Data metrik ini disimpan dalam tabel `user_learning_logs` pada kolom `metrics_json`:

```json
{
  "user_profile": {
    "average_wpm": 135.5,
    "linguistic_style": {
      "tone": "casual-tech-enthusiast",
      "preferred_greeting": "Halo kembali lagi di channel saya, hari ini kita...",
      "technical_depth": "high"
    },
    "visual_aesthetic": {
      "average_brightness": "dark-mode-friendly",
      "dominant_color_palette": ["#0d1117", "#ff007f", "#00f0ff"]
    }
  }
}
```
* **Penggunaan Prompt LLM berikutnya:**
  *"Generate a script for the next video. The user talks at 135 WPM. Write in a casual-tech-enthusiast tone. Start the video with: 'Halo kembali lagi di channel saya, hari ini kita...'. The estimated duration of the script must match their speaking pace."*
