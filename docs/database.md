# Database Schema & Security Design

Sistem database VisionScript AI menggunakan PostgreSQL yang berjalan di kontainer Docker lokal. Skema database di bawah dirancang untuk mendukung penyimpanan data proyek, timeline storyboard, enkripsi kunci API personal (BYOK), serta riwayat log untuk mekanisme pembelajaran sistem.

---

## 1. Skema Database (Prisma Schema Reference)

Skema PostgreSQL di bawah ini mendefinisikan relasi antar tabel untuk mendukung fitur workspace, scene card, timeline chat, dan konfigurasi API provider.

```prisma
// file: backend/prisma/schema.prisma

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// 1. Workspace (Mendukung multi-workspace pengembang)
model Workspace {
  id         String     @id @default(uuid())
  name       String
  projects   Project[]
  apiKeys    ApiKey[]
  createdAt  DateTime   @default(now()) @map("created_at")
  updatedAt  DateTime   @updatedAt @map("updated_at")

  @@map("workspaces")
}

// 2. ApiKey (Penyimpanan kunci API terenkripsi untuk BYOK)
model ApiKey {
  id             String    @id @default(uuid())
  workspaceId    String    @map("workspace_id")
  workspace      Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  providerName   String    @map("provider_name") // e.g., 'openai-compatible', 'elevenlabs', 'deepgram'
  encryptedKey   String    @map("encrypted_key") // Kunci API yang terenkripsi AES-256-GCM
  baseUrl        String?   @map("base_url")     // Base URL endpoint kustom (misal untuk 9Router)
  iv             String    // Initialization Vector untuk dekripsi
  authTag        String    @map("auth_tag")     // GCM Auth Tag untuk verifikasi integritas
  createdAt      DateTime  @default(now()) @map("created_at")
  updatedAt      DateTime  @updatedAt @map("updated_at")

  @@unique([workspaceId, providerName])
  @@map("api_keys")
}

// 3. Project (Setiap video eksperimen adalah satu project)
model Project {
  id             String             @id @default(uuid())
  workspaceId    String             @map("workspace_id")
  workspace      Workspace          @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  title          String
  description    String?
  targetDuration Int                @map("target_duration") // dalam detik
  aspectRatio    String             @default("16:9") @map("aspect_ratio")
  visualStyle    String             @default("minimalist") @map("visual_style")
  status         String             @default("ideation") // ideation, storyboarding, rendering, completed
  panels         StoryboardPanel[]
  chats          TimelineChat[]
  learningLogs   UserLearningLog[]
  createdAt      DateTime           @default(now()) @map("created_at")
  updatedAt      DateTime           @updatedAt @map("updated_at")

  @@map("projects")
}

// 4. StoryboardPanel (Scene Card dalam papan grid)
model StoryboardPanel {
  id                    String    @id @default(uuid())
  projectId             String    @map("project_id")
  project               Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  sequenceNumber        Int       @map("sequence_number")
  estimatedStartTime    Int       @map("estimated_start_time") // Detik relatif
  estimatedEndTime      Int       @map("estimated_end_time")   // Detik relatif
  actualStartTime       Int?      @map("actual_start_time")
  actualEndTime         Int?      @map("actual_end_time")
  promptInstruction     String    @map("prompt_instruction")
  
  // Fitur Code Snippet Visualizer
  codeSnippet           String?   @map("code_snippet")        // Kode mentah yang diinsert user
  codeLanguage          String?   @map("code_language")       // Bahasa kodingan (e.g. javascript, rust)
  
  sketchPlaceholderUrl  String?   @map("sketch_placeholder_url")
  userUploadedVideoUrl  String?   @map("user_uploaded_video_url")
  aiGeneratedVideoUrl   String?   @map("ai_generated_video_url")
  activeAssetType       String    @default("sketch") @map("active_asset_type") // sketch, user_video, ai_video, code_preview
  status                String    @default("gray") // gray, processing, ready
  createdAt             DateTime  @default(now()) @map("created_at")
  updatedAt             DateTime  @updatedAt @map("updated_at")

  @@unique([projectId, sequenceNumber])
  @@map("storyboard_panels")
}

// 5. TimelineChat (Riwayat revisi berbasis timestamp)
model TimelineChat {
  id               String   @id @default(uuid())
  projectId        String   @map("project_id")
  project          Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  sender           String   // 'user' atau 'ai'
  message          String
  pinnedStartTime  Int?     @map("pinned_start_time") // Detik relatif
  pinnedEndTime    Int?     @map("pinned_end_time")   // Detik relatif
  isExecuted       Boolean  @default(false) @map("is_executed")
  createdAt        DateTime @default(now()) @map("created_at")

  @@map("timeline_chats")
}

// 6. UserLearningLog (Data pembelajaran dari klip video yang di-submit)
model UserLearningLog {
  id             String   @id @default(uuid())
  projectId      String   @map("project_id")
  project        Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  metricsJSON    String   @map("metrics_json") // JSON untuk menyimpan analisis audio (WPM), teks, & visual
  createdAt      DateTime @default(now()) @map("created_at")

  @@map("user_learning_logs")
}
```

---

## 2. Model Keamanan BYOK (Bring Your Own Key)

Untuk mengamankan kunci API pengguna secara lokal:

1. **Algoritma Enkripsi:** Menggunakan **AES-256-GCM** (Galois/Counter Mode) yang menyediakan kerahasiaan (*confidentiality*) dan jaminan integritas (*authenticity*).
2. **Kunci Enkripsi Master:** Kunci master disimpan di tingkat sistem operasi host (dikelola oleh Tauri Keyring / Secure Storage bawaan Windows seperti *Credential Manager*) dan **tidak pernah** ditulis di database PostgreSQL.
3. **Runtime Decryption:** Kunci API didekripsi di dalam memori backend hanya ketika backend melakukan request ke kluster **9Router** eksternal, dan langsung dihapus dari memori setelah siklus request selesai.

---

## 3. Penyelarasan Timeline (Ripple/Shift logic)

Ketika durasi *A-Roll* asli yang diunggah pengguna untuk panel $N$ terdeteksi sebesar $D$ detik (berbeda dari estimasi awal):
1. Durasi aktual panel $N$ disetel menjadi $D$.
2. Selisih durasi $\Delta = D - (\text{EstimatedEndTime} - \text{EstimatedStartTime})$ dihitung.
3. Semua panel setelahnya ($N+1, N+2, \dots$) akan secara otomatis memperbarui nilai `actual_start_time` dan `actual_end_time` mereka dengan menggesernya sebanyak $+\Delta$ detik untuk menjaga kesinambungan timeline.
