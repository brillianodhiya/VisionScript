import { PrismaClient } from "@prisma/client";
import { TrendTopic, StoryboardOutline, SketchOutput, MultiPartStoryboardOutline } from "./types";

const prisma = new PrismaClient();

const trendsCache = new Map<string, { trends: TrendTopic[]; timestamp: number }>();
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days cache

export class NineRouterService {
  /**
   * Helper to verify if an API key is set for a provider in the workspace.
   */
  private static async getApiKey(workspaceId: string, providerName: string): Promise<string | null> {
    try {
      const apiKeyRecord = await prisma.apiKey.findUnique({
        where: {
          workspaceId_providerName: {
            workspaceId,
            providerName,
          },
        },
      });

      if (!apiKeyRecord) return null;

      // In real implementation, decrypt here:
      // decrypt(apiKeyRecord.encryptedKey, apiKeyRecord.iv, apiKeyRecord.authTag)
      return apiKeyRecord.encryptedKey;
    } catch {
      return null;
    }
  }

  /**
   * P1: Trend Scraper Provider (Mock & Live fallback)
   */
  static async getTopTrends(workspaceId: string, forceRefresh = false): Promise<TrendTopic[]> {
    if (!forceRefresh) {
      const cached = trendsCache.get(workspaceId);
      if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        console.log(`[P1 Scraper] Returning cached trends for workspace ${workspaceId}`);
        return cached.trends;
      }
    }

    const mockFallback = () => [
      {
        id: "trend-1",
        title: "AI Agent Swarms in Production",
        source: "GitHub Trending",
        description: "Frameworks orkestrasi multi-agent (seperti Autogen dan CrewAI) mendominasi repositori terpopuler minggu ini.",
        score: 98,
      },
      {
        id: "trend-2",
        title: "Tauri v2 vs Electron: Performa & Ukuran Bundle",
        source: "Reddit Tech",
        description: "Komunitas teknologi membahas perbandingan efisiensi Tauri v2 (berbasis Rust) dengan Electron dalam hal konsumsi RAM.",
        score: 92,
      },
      {
        id: "trend-3",
        title: "Remotion: Membuat Video Dengan Kode React",
        source: "YouTube Tech Trends",
        description: "Peningkatan minat pengembang pada otomasi produksi video berbasis skrip pemrograman daripada editor manual.",
        score: 87,
      },
      {
        id: "trend-4",
        title: "Local-First Architecture Dengan SQLite & Drizzle",
        source: "X (Twitter) Tech",
        description: "Tren memindahkan komputasi dan database ke sisi client/lokal pengguna untuk privasi dan kecepatan akses offline.",
        score: 85,
      },
      {
        id: "trend-5",
        title: "Fastify + Prisma: Backend Server Modern",
        source: "Tech News",
        description: "Pembahasan mengenai kombinasi performa tinggi Fastify dengan keamanan tipe data yang kuat dari Prisma ORM.",
        score: 81,
      },
    ];

    const scraperConf = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "firecrawl",
        },
      },
    });

    const openaiConf = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "openai",
        },
      },
    });

    // Tentukan kunci API, base URL, dan model scraper yang digunakan
    let key: string | null = null;
    let baseUrl = "https://api.openai.com/v1";
    let scraperModel = "tavily";
    let scraperMode = "search";
    let fetchUrl = "https://github.com/trending";
    let llmModel = "gpt-4o";
    let llmBaseUrl = "https://api.openai.com/v1";
    let llmKey: string | null = null;

    if (scraperConf && scraperConf.encryptedKey) {
      key = scraperConf.encryptedKey;
      baseUrl = scraperConf.baseUrl || "http://localhost:20128/v1";
      const rawModel = scraperConf.selectedModel || "tavily";
      if (rawModel.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(rawModel);
          scraperModel = parsed.model || "tavily";
          scraperMode = parsed.mode || "search";
          fetchUrl = parsed.url || "https://github.com/trending";
        } catch {
          scraperModel = rawModel;
        }
      } else {
        scraperModel = rawModel;
        // Auto-detect based on model keywords if it's a raw string
        if (
          scraperModel.toLowerCase().includes("firecrawl") ||
          scraperModel.toLowerCase().includes("jina") ||
          scraperModel.toLowerCase().includes("fetch") ||
          scraperModel.toLowerCase().includes("reader")
        ) {
          scraperMode = "fetch";
        }
      }
    } else if (openaiConf && openaiConf.encryptedKey && openaiConf.baseUrl?.includes("localhost")) {
      key = openaiConf.encryptedKey;
      baseUrl = openaiConf.baseUrl;
      scraperModel = "tavily";
    }

    if (openaiConf && openaiConf.encryptedKey) {
      llmKey = openaiConf.encryptedKey;
      llmBaseUrl = openaiConf.baseUrl || "https://api.openai.com/v1";
      llmModel = openaiConf.selectedModel || "gpt-4o";
    }

    if (!key || !llmKey) {
      return mockFallback();
    }

    // Clean up base URLs
    let cleanBaseUrl = baseUrl.replace(/\/$/, "");
    if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
      cleanBaseUrl += "/v1";
    }

    let cleanLlmBaseUrl = llmBaseUrl.replace(/\/$/, "");
    if (!cleanLlmBaseUrl.endsWith("/v1") && cleanLlmBaseUrl.includes("20128")) {
      cleanLlmBaseUrl += "/v1";
    }

    try {
      let searchDataText = "";

      if (scraperMode === "fetch") {
        const fetchEndpoint = `${cleanBaseUrl}/web/fetch`;
        console.log(`[P1 Scraper] Menghubungi endpoint fetch 9Router: ${fetchEndpoint} menggunakan model ${scraperModel} untuk URL ${fetchUrl}`);

        const fetchRes = await fetch(fetchEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
          },
          body: JSON.stringify({
            model: scraperModel,
            url: fetchUrl,
            format: "markdown",
            max_characters: 0
          })
        });

        if (!fetchRes.ok) {
          throw new Error(`Endpoint fetch 9Router mengembalikan status ${fetchRes.status}`);
        }

        searchDataText = await fetchRes.text();
      } else {
        // 1. Panggil endpoint pencarian 9Router (/search atau /web/search)
        const searchEndpoint = `${cleanBaseUrl}/search`;
        console.log(`[P1 Scraper] Menghubungi endpoint pencarian 9Router: ${searchEndpoint} menggunakan model ${scraperModel}`);

        const searchRes = await fetch(searchEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`
          },
          body: JSON.stringify({
            model: scraperModel,
            query: "hottest coding tools libraries AI frameworks github reddit hacker news today",
            search_type: "web",
            max_results: 5
          })
        });

        if (!searchRes.ok) {
          throw new Error(`Endpoint pencarian 9Router mengembalikan status ${searchRes.status}`);
        }

        searchDataText = await searchRes.text();
      }

      // 2. Gunakan LLM 9Router untuk mengekstrak 5 tren terhangat dari data hasil pencarian
      console.log(`[P1 Scraper] Mengekstrak tren menggunakan LLM model ${llmModel} di ${cleanLlmBaseUrl}...`);
      const completionRes = await fetch(`${cleanLlmBaseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${llmKey}`
        },
        body: JSON.stringify({
          model: llmModel,
          messages: [
            {
              role: "system",
              content: `You are a trend analyzer. Given the search engine results, analyze the text and extract the top 5 trending tech/programming/coding topics today.
You MUST return a JSON object containing a 'trends' array, where each item in the array has:
1. 'id': a unique string identifier (e.g. 'trend-1')
2. 'title': a short, catchy title of the trend (e.g. 'Tauri v2 Release')
3. 'source': the source platform (e.g. 'Reddit', 'GitHub', 'Hacker News')
4. 'description': a concise one-sentence description explaining why it is trending.
5. 'score': a score from 50 to 100 indicating the strength of the trend.
Return ONLY raw JSON, with no markdown formatting or backticks.`
            },
            {
              role: "user",
              content: `Berikut data pencarian mentah:\n${searchDataText}`
            }
          ],
          response_format: { type: "json_object" },
          stream: false
        })
      });

      if (!completionRes.ok) {
        throw new Error(`Gagal menghubungi Chat Completions untuk parsing tren: ${completionRes.status}`);
      }

      const resJson: any = await completionRes.json();
      const content = resJson.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("Pesan kosong dikembalikan oleh LLM");
      }

      const cleanJsonStr = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      const parsed = JSON.parse(cleanJsonStr);
      if (parsed && Array.isArray(parsed.trends)) {
        const result = parsed.trends as TrendTopic[];
        trendsCache.set(workspaceId, { trends: result, timestamp: Date.now() });
        return result;
      }

      throw new Error("Format output LLM trends tidak valid");
    } catch (error: any) {
      console.warn("Gagal mengambil tren langsung via 9Router, menggunakan mock fallback:", error.message);
      return mockFallback();
    }
  }

  /**
   * P2: LLM Orchestrator Provider (Mock & Live fallback)
   */
  static async generateStoryboard(
    workspaceId: string,
    prompt: string,
    durationSeconds: number
  ): Promise<StoryboardOutline> {
    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "openai",
        },
      },
    });

    const mockFallback = () => {
      const perSceneDuration = Math.round(durationSeconds / 4);
      return {
        title: `Eksperimen: ${prompt}`,
        description: `Visualisasi dan analisis mengenai ${prompt}`,
        visualStyle: "minimalist",
        panels: [
          {
            sequenceNumber: 1,
            estimatedDurationSeconds: perSceneDuration,
            promptInstruction: `Tampilkan animasi ketik judul eksperimen: "${prompt}" dengan mockup terminal bertema hitam gelap.`,
          },
          {
            sequenceNumber: 2,
            estimatedDurationSeconds: perSceneDuration,
            promptInstruction: "Tampilkan cuplikan editor kode dengan visualisasi setup server backend sederhana.",
          },
          {
            sequenceNumber: 3,
            estimatedDurationSeconds: perSceneDuration,
            promptInstruction: "Visualisasikan log output server yang menunjukkan koneksi basis data berhasil.",
          },
          {
            sequenceNumber: 4,
            estimatedDurationSeconds: durationSeconds - perSceneDuration * 3, // leftover
            promptInstruction: "Tampilkan ringkasan akhir visualisasi tren dan logo penutup channel teknologi.",
          },
        ],
      };
    };

    if (!apiKeyRecord || !apiKeyRecord.encryptedKey) {
      return mockFallback();
    }

    const key = apiKeyRecord.encryptedKey;
    const baseUrl = apiKeyRecord.baseUrl || "https://api.openai.com/v1";
    const model = apiKeyRecord.selectedModel || "gpt-4o";

    try {
      let cleanBaseUrl = baseUrl.replace(/\/$/, "");
      if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
        cleanBaseUrl += "/v1";
      }
      const endpoint = `${cleanBaseUrl}/chat/completions`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: model,
          messages: [
            {
              role: "system",
              content: `You are a storyboard creator. Analyze the user's prompt instruction and create a complete storyboard outline.
You MUST return a JSON object containing:
1. 'title': a creative title for this project.
2. 'description': a short description summarizing the video concept.
3. 'visualStyle': one of: 'minimalist', 'cyberpunk', 'retro-pixel'.
4. 'panels': an array of panels/scenes where each panel has:
   - 'sequenceNumber': (integer starting at 1)
   - 'estimatedDurationSeconds': (integer representing how long this scene lasts)
   - 'promptInstruction': (detailed description of the visual scene, code prompt, or visual action to render)
The sum of all panels' estimatedDurationSeconds MUST EXACTLY equal the target duration of ${durationSeconds} seconds.
Return ONLY raw JSON, with no markdown formatting or backticks.`
            },
            {
              role: "user",
              content: `Topic: ${prompt}\nTarget Duration: ${durationSeconds} seconds`
            }
          ],
          response_format: { type: "json_object" },
          stream: false
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`LLM API returned error: ${response.status} - ${errorText}. Falling back to mock.`);
        return mockFallback();
      }

      const resJson: any = await response.json();
      const content = resJson.choices?.[0]?.message?.content;
      if (!content) {
        console.warn("No content returned from LLM. Falling back to mock.");
        return mockFallback();
      }

      const cleanJsonStr = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      const outline = JSON.parse(cleanJsonStr) as StoryboardOutline;
      
      // Basic validation
      if (!outline.title || !Array.isArray(outline.panels)) {
        throw new Error("Invalid structure returned from LLM");
      }

      return outline;
    } catch (e: any) {
      console.error("Failed to generate live storyboard, falling back to mock:", e);
      return mockFallback();
    }
  }

  /**
   * P3: Storyboard Sketch Provider (Mock & Live fallback)
   */
  static async generateSketch(workspaceId: string, promptInstruction: string): Promise<SketchOutput> {
    const keyRecord = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "stability",
        },
      },
    });

    const mockFallback = () => {
      const lowerPrompt = promptInstruction.toLowerCase();
      let theme = "code";
      if (lowerPrompt.includes("terminal") || lowerPrompt.includes("ketik")) {
        theme = "terminal";
      } else if (lowerPrompt.includes("basis data") || lowerPrompt.includes("db") || lowerPrompt.includes("server")) {
        theme = "server";
      } else if (lowerPrompt.includes("penutup") || lowerPrompt.includes("ringkasan")) {
        theme = "outro";
      }

      const imageUrls: Record<string, string> = {
        terminal: "https://images.unsplash.com/photo-1618401471353-b98aedd07871?w=400&q=80", // cyberpunk terminal art
        server: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400&q=80",   // server rack light
        outro: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=400&q=80",    // futuristic shield/chip
        code: "https://images.unsplash.com/photo-1542831371-29b0f74f9713?w=400&q=80",     // general code/html
      };

      return {
        imageUrl: imageUrls[theme] || imageUrls.code,
      };
    };

    if (!keyRecord || !keyRecord.encryptedKey) {
      return mockFallback();
    }

    const key = keyRecord.encryptedKey;
    const baseUrl = keyRecord.baseUrl || "https://api.openai.com/v1";
    const model = keyRecord.selectedModel || "nb/nanobanana-flash";

    try {
      let cleanBaseUrl = baseUrl.replace(/\/$/, "");
      if (cleanBaseUrl.endsWith("/images/generations")) {
        cleanBaseUrl = cleanBaseUrl.replace(/\/images\/generations$/, "");
      }
      if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
        cleanBaseUrl += "/v1";
      }
      const endpoint = `${cleanBaseUrl}/images/generations`;
      console.log(`[P3 Sketcher] Menghubungi endpoint gambar 9Router: ${endpoint} menggunakan model ${model}`);
      
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`
        },
        body: JSON.stringify({
          model: model,
          prompt: promptInstruction,
          n: 1,
          size: "auto",
          quality: "auto",
          background: "auto",
          image_detail: "high",
          output_format: "png"
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`[P3 Sketcher] API gambar mengembalikan status ${response.status} - ${errorText}. Falling back to mock.`);
        return mockFallback();
      }

      const resJson: any = await response.json();
      const imageUrl = resJson.data?.[0]?.url;
      if (!imageUrl) {
        throw new Error("Tidak ada URL gambar yang dikembalikan oleh 9Router");
      }

      return { imageUrl };
    } catch (e: any) {
      console.error("[P3 Sketcher] Gagal men-generate gambar secara live, menggunakan mock:", e);
      return mockFallback();
    }
  }

  /**
   * Helper to perform a web search using the Firecrawl/9Router scraper config
   */
  static async performSearch(workspaceId: string, query: string): Promise<string> {
    const scraperConf = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "firecrawl",
        },
      },
    });

    const mockSearchFallback = (q: string) => {
      console.log(`[Search Tool] Returning mock search results for: "${q}"`);
      return `Hasil pencarian tiruan untuk kueri: "${q}"
- Tren Utama: Komunitas teknologi sedang ramai membahas rilis terbaru Tauri v2 berbasis Rust dengan performa memori ultra-ringan dan kompatibilitas mobile (iOS/Android).
- Perkembangan Penting: Next.js 15 mendukung React 19 secara native dengan perbaikan performa routing, Server Actions yang disempurnakan, dan optimalisasi Turbopack.
- Best Practices: Penulisan hook video yang sukses memerlukan visual hook (seperti pattern interrupt) dalam 3 detik pertama, diikuti oleh penyampaian solusi yang to-the-point tanpa bertele-tele agar penonton tidak bosan.`;
    };

    if (!scraperConf || !scraperConf.encryptedKey) {
      console.log(`[Search Tool] API Key 'firecrawl' belum dikonfigurasi untuk workspace ${workspaceId}. Menggunakan mock search.`);
      return mockSearchFallback(query);
    }

    const key = scraperConf.encryptedKey;
    const baseUrl = scraperConf.baseUrl || "https://api.openai.com/v1";
    let scraperModel = "tavily";
    let scraperMode = "search";

    const rawModel = scraperConf.selectedModel || "tavily";
    if (rawModel.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(rawModel);
        scraperModel = parsed.model || "tavily";
        scraperMode = parsed.mode || "search";
      } catch {}
    } else {
      scraperModel = rawModel;
    }

    let cleanBaseUrl = baseUrl.replace(/\/$/, "");
    if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
      cleanBaseUrl += "/v1";
    }

    try {
      const searchEndpoint = `${cleanBaseUrl}/search`;
      console.log(`[Search Tool] Menghubungi scraper 9Router: ${searchEndpoint} untuk query: "${query}"`);

      const searchRes = await fetch(searchEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`
        },
        body: JSON.stringify({
          model: scraperModel,
          query,
          search_type: "web",
          max_results: 3
        })
      });

      if (!searchRes.ok) {
        throw new Error(`Endpoint scraper mengembalikan status ${searchRes.status}`);
      }

      return await searchRes.text();
    } catch (error: any) {
      console.warn(`[Search Tool] Gagal menghubungi scraper langsung, menggunakan mock fallback:`, error.message);
      return mockSearchFallback(query);
    }
  }

  /**
   * P2: Chat with AI during the ideation phase
   */
  static async chatIdeation(
    workspaceId: string,
    projectTitle: string,
    durationSeconds: number,
    visualStyle: string,
    aspectRatio: string,
    chatHistory: { sender: string; message: string }[],
    language: string
  ): Promise<string> {
    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "openai",
        },
      },
    });

    const mockFallback = () => {
      return `Halo! Terdengar seperti konsep video yang sangat menarik. Bagaimana kalau kita membaginya menjadi beberapa adegan? Misalnya, di awal kita tampilkan terminal mockup, lalu demo koding, dan terakhir visualisasi grafis. Apakah Anda memiliki library tertentu yang ingin difokuskan di dalam potongan kode?`;
    };

    if (!apiKeyRecord || !apiKeyRecord.encryptedKey) {
      return mockFallback();
    }

    const key = apiKeyRecord.encryptedKey;
    const baseUrl = apiKeyRecord.baseUrl || "https://api.openai.com/v1";
    const model = apiKeyRecord.selectedModel || "gpt-4o";

    try {
      let cleanBaseUrl = baseUrl.replace(/\/$/, "");
      if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
        cleanBaseUrl += "/v1";
      }
      const endpoint = `${cleanBaseUrl}/chat/completions`;

      const formattedMessages = chatHistory.map(h => ({
        role: h.sender === "user" ? "user" as const : "assistant" as const,
        content: h.message
      }));

      const tools = [
        {
          type: "function" as const,
          function: {
            name: "web_search",
            description: "Perform a web search to look up the latest tech, programming, frameworks, library versions, or coding details on the internet.",
            parameters: {
              type: "object",
              properties: {
                query: {
                  type: "string",
                  description: "The search query to look up"
                }
              },
              required: ["query"]
            }
          }
        }
      ];

      const systemPrompt = `You are an interactive AI video co-creator. The user is planning a short technical coding video project titled "${projectTitle}".
Details:
- Duration: ${durationSeconds} seconds
- Visual Style: ${visualStyle}
- Aspect Ratio: ${aspectRatio}
- Base Language: ${language === "en" ? "English" : "Indonesian (Bahasa Indonesia)"}

Your goal is to guide the user in designing a structured, highly engaging storyboard and drafting the narration script.

Crucial Guidelines:
1. Web Search Capability: You have access to a tool 'web_search'. If the user asks about the latest tech stack, library versions, features, trending tools, or asks you to search/lookup something, you MUST use 'web_search' to get the latest info.
2. Hook Optimization: Actively advise the user on how to construct a killer verbal + visual hook in the first 3 seconds to make the video viral/trending (e.g., curiosity gap, pattern interrupt, immediate problem demo).
3. Non-Robotic/Conversational Pacing: Shape all storyboard suggestions to be conversational, natural, and energetic. Strongly discourage robotic developer introductions (like "Halo teman-teman, hari ini saya akan...", "Hello everyone, in this video I will..."). Encourage starting directly with the hook.
4. Narration Script Discussion & Bilingual Learning: Actively discuss, suggest, and draft narration scripts (naskah suara pembawaan) directly in the chat if requested. If the user wants to practice or learn English, you should suggest a bilingual script (mixing Indonesian and English, or adding English vocabulary/explanations for technical parts).
5. Language Flexibility: By default, output responses in the Base Language. However, if the user converses in a mix of languages (e.g., mixing Indonesian and English) or requests a mixed/bilingual script, you MUST adapt and write the scripts and suggestions in that bilingual/mixed style.
6. Multi-Part Recommendation: If the concept discussed by the user is too broad, complex, or too long to fit well within the specified ${durationSeconds} seconds duration, you MUST suggest splitting the video into multiple parts (e.g., Part 1, Part 2, etc.) to keep the pacing tight and engaging. Ask the user: "Apakah Anda setuju jika kita membagi video ini menjadi [N] Part?" (e.g. 2 Part).

Ask clarifying questions one at a time, suggest specific visual panels, and keep your answers conversational, helpful, and concise (under 3-4 sentences if possible).`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: model,
          messages: [
            {
              role: "system",
              content: systemPrompt
            },
            ...formattedMessages
          ],
          tools,
          tool_choice: "auto",
          stream: false
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`LLM API returned error: ${response.status} - ${errorText}. Falling back to mock.`);
        return mockFallback();
      }

      const resJson: any = await response.json();
      const aiMessage = resJson.choices?.[0]?.message;
      if (!aiMessage) {
        return mockFallback();
      }

      if (aiMessage.tool_calls && aiMessage.tool_calls.length > 0) {
        console.log(`[chatIdeation] LLM requested search tool calls:`, aiMessage.tool_calls);
        const toolMessages: any[] = [];

        for (const toolCall of aiMessage.tool_calls) {
          if (toolCall.function?.name === "web_search") {
            let args: any = {};
            try {
              args = JSON.parse(toolCall.function.arguments);
            } catch {}
            const searchQuery = args.query || projectTitle;

            const searchResult = await NineRouterService.performSearch(workspaceId, searchQuery);
            toolMessages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              name: "web_search",
              content: searchResult
            });
          }
        }

        // Call LLM second time with tool response
        const secondResponse = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: model,
            messages: [
              {
                role: "system",
                content: systemPrompt
              },
              ...formattedMessages,
              aiMessage, // The tool request message
              ...toolMessages // The tool responses
            ],
            stream: false
          })
        });

        if (!secondResponse.ok) {
          const secondErrorText = await secondResponse.text();
          console.warn(`LLM API second response returned error: ${secondResponse.status} - ${secondErrorText}. Falling back to mock.`);
          return mockFallback();
        }

        const secondResJson: any = await secondResponse.json();
        return secondResJson.choices?.[0]?.message?.content || mockFallback();
      }

      return aiMessage.content || mockFallback();
    } catch (e) {
      console.error("Failed to chat in ideation phase, falling back to mock:", e);
      return mockFallback();
    }
  }

  /**
   * P2: Compile the storyboard panels outline based on the ideation chat history
   */
  static async compileStoryboardFromChat(
    workspaceId: string,
    projectTitle: string,
    durationSeconds: number,
    visualStyle: string,
    aspectRatio: string,
    chatHistory: { sender: string; message: string }[],
    language: string
  ): Promise<MultiPartStoryboardOutline> {
    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: {
        workspaceId_providerName: {
          workspaceId,
          providerName: "openai",
        },
      },
    });

    const mockFallback = () => {
      const perSceneDuration = Math.round(durationSeconds / 4);
      return {
        parts: [
          {
            title: projectTitle,
            description: `Storyboard untuk ${projectTitle} disusun berdasarkan hasil diskusi.`,
            visualStyle,
            panels: [
              {
                sequenceNumber: 1,
                estimatedDurationSeconds: perSceneDuration,
                promptInstruction: `Tampilkan animasi ketik judul: "${projectTitle}" dengan mockup terminal bertema ${visualStyle}.`,
                narrationScript: language === "en" ? `Hello everyone! Today we are looking at: ${projectTitle}.` : `Halo semua! Hari ini kita akan membahas tentang: ${projectTitle}.`
              },
              {
                sequenceNumber: 2,
                estimatedDurationSeconds: perSceneDuration,
                promptInstruction: `Tampilkan potongan kode pemrograman utama hasil diskusi ideasi.`,
                narrationScript: language === "en" ? "Let's dive into the core implementation code." : "Mari kita langsung lihat implementasi kode utamanya."
              },
              {
                sequenceNumber: 3,
                estimatedDurationSeconds: perSceneDuration,
                promptInstruction: "Visualisasikan log eksekusi dan output dari program yang dijalankan.",
                narrationScript: language === "en" ? "As we run the program, the outputs print instantly." : "Ketika program dijalankan, output-nya langsung terlihat."
              },
              {
                sequenceNumber: 4,
                estimatedDurationSeconds: durationSeconds - perSceneDuration * 3,
                promptInstruction: "Tampilkan ringkasan kesimpulan dan ajakan bertindak (outro).",
                narrationScript: language === "en" ? "Thanks for watching, and make sure to subscribe!" : "Terima kasih telah menonton, jangan lupa klik subscribe!"
              },
            ],
          }
        ]
      };
    };

    if (!apiKeyRecord || !apiKeyRecord.encryptedKey) {
      return mockFallback();
    }

    const key = apiKeyRecord.encryptedKey;
    const baseUrl = apiKeyRecord.baseUrl || "https://api.openai.com/v1";
    const model = apiKeyRecord.selectedModel || "gpt-4o";

    try {
      let cleanBaseUrl = baseUrl.replace(/\/$/, "");
      if (!cleanBaseUrl.endsWith("/v1") && cleanBaseUrl.includes("20128")) {
        cleanBaseUrl += "/v1";
      }
      const endpoint = `${cleanBaseUrl}/chat/completions`;

      const transcriptStr = chatHistory
        .map(h => `${h.sender.toUpperCase()}: ${h.message}`)
        .join("\n");

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: model,
          messages: [
            {
              role: "system",
              content: `You are a professional video producer and storyboard creator.
Analyze the discussion transcript between the creator and the AI.
If the transcript shows that the creator and the AI agreed to split the video into multiple parts (e.g., Part 1, Part 2), you MUST generate a storyboard outline for EACH part. If they decided on a single video, generate only 1 part.

Target Language / Script Style:
By default, write all titles, descriptions, promptInstructions, and narrationScripts in the language preference of the project: ${language === "en" ? "English" : "Indonesian"}.
HOWEVER, if the discussion transcript shows that the user and AI discussed bilingual scripts, mixed English/Indonesian naskah, or if the user requested to practice/learn English by mixing terms, you MUST generate the 'narrationScript' for each panel in that exact mixed/bilingual style discussed in the transcript.

Crucial Scripting & Structure Rules for EACH generated Part:
1. Viral Hook Required: The first panel (sequenceNumber: 1) MUST contain a powerful visual and verbal hook (first 3-5 seconds of the video). Examples: pattern interrupt, direct controversial/curiosity question, coding challenge intro. It must NOT start with a boring developer introduction (like "Halo teman-teman, hari ini saya akan...", "Hello everyone...").
2. Conversational/Non-Monotonous Narration: Make the 'promptInstruction' outline sound natural, energetic, and engaging. Avoid dry/robotic pacing. Describe lively transitions, mockup codes, terminal typings, or side-by-side comparisons rather than static scenes.
3. Narration Script (narrationScript): For EACH panel, you MUST provide a detailed, conversational narration script/text (what the presenter actually says during this scene) in the 'narrationScript' field, strictly respecting the language style (bilingual/mixed or single language) agreed upon in the chat history. Ensure the voice is natural, relatable, and human-like (not robotic or monotonous).
4. Aspect Ratio and Visual consistency: Respect the visualStyle ('minimalist', 'cyberpunk', 'retro-pixel') throughout all panels.

You MUST return a JSON object containing:
1. 'parts': an array of storyboard outlines representing each part. If there is only one part, the array will contain 1 item. Each item in the 'parts' array MUST be a JSON object containing:
   - 'title': a clean, final title for this specific part (e.g., "Project Title - Part 1" or "Project Title - Part 2")
   - 'description': a short description summarizing the concept for this part.
   - 'visualStyle': one of: 'minimalist', 'cyberpunk', 'retro-pixel'.
   - 'panels': an array of panels/scenes where each panel has:
      * 'sequenceNumber': (integer starting at 1)
      * 'estimatedDurationSeconds': (integer representing how long this scene lasts)
      * 'promptInstruction': (detailed description of the visual scene, code prompt, or visual action to render)
      * 'narrationScript': (narration script/text for this scene)
The sum of all panels' estimatedDurationSeconds within EACH part MUST EXACTLY equal the target duration of ${durationSeconds} seconds.
Return ONLY raw JSON, with no markdown formatting or backticks.`
            },
            {
              role: "user",
              content: `Discussion Transcript:\n${transcriptStr}\n\nTarget Duration: ${durationSeconds} seconds`
            }
          ],
          response_format: { type: "json_object" },
          stream: false
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`LLM API returned error: ${response.status} - ${errorText}. Falling back to mock.`);
        return mockFallback();
      }

      const resJson: any = await response.json();
      const content = resJson.choices?.[0]?.message?.content;
      if (!content) {
        return mockFallback();
      }

      const cleanJsonStr = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      const outline = JSON.parse(cleanJsonStr) as MultiPartStoryboardOutline;
      
      if (!Array.isArray(outline.parts)) {
        throw new Error("Invalid structure returned from LLM");
      }

      return outline;
    } catch (e) {
      console.error("Failed to compile storyboard from chat, falling back to mock:", e);
      return mockFallback();
    }
  }
}

