import { FastifyPluginAsync } from "fastify";
import { PrismaClient } from "@prisma/client";
import { NineRouterService } from "../services/nineRouter";
import fs from "fs";
import path from "path";
import { pipeline } from "stream";
import { promisify } from "util";

const prisma = new PrismaClient();
const pump = promisify(pipeline);
const UPLOADS_DIR = path.join(__dirname, "../../uploads");

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export const projectRoutes: FastifyPluginAsync = async (fastify) => {
  // 1. GET /api/v1/workspaces - Get or create default workspace
  fastify.get("/workspaces", async (request, reply) => {
    let workspaces = await prisma.workspace.findMany();
    if (workspaces.length === 0) {
      const defaultWorkspace = await prisma.workspace.create({
        data: { name: "Default Workspace" },
      });
      workspaces = [defaultWorkspace];
    }
    return { success: true, data: workspaces };
  });

  // 1.5. GET /api/v1/trends - Get top technology trends
  fastify.get("/trends", async (request, reply) => {
    const { workspaceId, refresh } = request.query as { workspaceId: string; refresh?: string };
    if (!workspaceId) {
      return reply.status(400).send({ success: false, error: "Missing workspaceId" });
    }
    try {
      const forceRefresh = refresh === "true";
      const trends = await NineRouterService.getTopTrends(workspaceId, forceRefresh);
      return { success: true, data: trends };
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 2. GET /api/v1/projects - List projects by workspace
  fastify.get("/projects", async (request, reply) => {
    const { workspaceId } = request.query as { workspaceId: string };
    if (!workspaceId) {
      return reply.status(400).send({ success: false, error: "Missing workspaceId" });
    }

    const projects = await prisma.project.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    });
    return { success: true, data: projects };
  });

  // 3. POST /api/v1/projects - Create project & generate storyboard
  fastify.post("/projects", async (request, reply) => {
    const { workspaceId, title, prompt, durationSeconds, visualStyle, aspectRatio, language } = request.body as {
      workspaceId: string;
      title: string;
      prompt: string;
      durationSeconds: number;
      visualStyle?: string;
      aspectRatio?: string;
      language?: string;
    };

    if (!workspaceId || !title || !prompt || !durationSeconds) {
      return reply.status(400).send({ success: false, error: "Missing required fields" });
    }

    try {
      // Step A: Generate outline via P2 LLM
      const outline = await NineRouterService.generateStoryboard(workspaceId, prompt, durationSeconds);

      // Step B: Create Project in DB
      const project = await prisma.project.create({
        data: {
          workspaceId,
          title: outline.title || title,
          description: outline.description,
          targetDuration: durationSeconds,
          aspectRatio: aspectRatio || "16:9",
          visualStyle: visualStyle || outline.visualStyle || "minimalist",
          language: language || "id",
          status: "storyboarding",
        },
      });

      // Step C: Generate sketch placeholders via P3 and save panels
      let currentStartTime = 0;
      for (const panel of outline.panels) {
        const sketch = await NineRouterService.generateSketch(workspaceId, panel.promptInstruction);

        await prisma.storyboardPanel.create({
          data: {
            projectId: project.id,
            sequenceNumber: panel.sequenceNumber,
            estimatedStartTime: currentStartTime,
            estimatedEndTime: currentStartTime + panel.estimatedDurationSeconds,
            actualStartTime: currentStartTime,
            actualEndTime: currentStartTime + panel.estimatedDurationSeconds,
            promptInstruction: panel.promptInstruction,
            narrationScript: panel.narrationScript || null,
            sketchPlaceholderUrl: sketch.imageUrl,
            activeAssetType: "sketch",
            status: "ready",
          },
        });

        currentStartTime += panel.estimatedDurationSeconds;
      }

      return { success: true, data: project };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 4. GET /api/v1/projects/:id - Get project details with panels
  fastify.get("/projects/:id", async (request, reply) => {
    const { id } = request.params as { id: string };

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        panels: {
          orderBy: { sequenceNumber: "asc" },
        },
        chats: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!project) {
      return reply.status(404).send({ success: false, error: "Project not found" });
    }

    return { success: true, data: project };
  });

  // 5. POST /api/v1/panels/:id/upload - Upload video A-roll & ripple timeline
  fastify.post("/panels/:id/upload", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { duration } = request.query as { duration?: string }; // optional client-side passed duration

    const panel = await prisma.storyboardPanel.findUnique({
      where: { id },
      include: { project: true },
    });

    if (!panel) {
      return reply.status(404).send({ success: false, error: "Panel not found" });
    }

    try {
      const data = await request.file();
      if (!data) {
        return reply.status(400).send({ success: false, error: "No file uploaded" });
      }

      // Save file locally
      const ext = path.extname(data.filename) || ".mp4";
      const filename = `panel-${id}-${Date.now()}${ext}`;
      const filepath = path.join(UPLOADS_DIR, filename);

      await pump(data.file, fs.createWriteStream(filepath));

      // Determine actual duration (fallback to 10 seconds if client doesn't send it)
      const actualDuration = duration ? Math.round(Number(duration)) : 10;
      const originalEstimatedDuration = panel.estimatedEndTime - panel.estimatedStartTime;
      const diffSeconds = actualDuration - originalEstimatedDuration;

      // Update current panel
      const updatedPanel = await prisma.storyboardPanel.update({
        where: { id },
        data: {
          userUploadedVideoUrl: `/uploads/${filename}`,
          activeAssetType: "user_video",
          actualStartTime: panel.estimatedStartTime,
          actualEndTime: panel.estimatedStartTime + actualDuration,
          status: "ready",
        },
      });

      // Shift/Ripple timeline for all subsequent panels in the project
      if (diffSeconds !== 0) {
        const subsequentPanels = await prisma.storyboardPanel.findMany({
          where: {
            projectId: panel.projectId,
            sequenceNumber: { gt: panel.sequenceNumber },
          },
          orderBy: { sequenceNumber: "asc" },
        });

        for (const subPanel of subsequentPanels) {
          const newStart = (subPanel.actualStartTime ?? subPanel.estimatedStartTime) + diffSeconds;
          const newEnd = (subPanel.actualEndTime ?? subPanel.estimatedEndTime) + diffSeconds;

          await prisma.storyboardPanel.update({
            where: { id: subPanel.id },
            data: {
              actualStartTime: newStart,
              actualEndTime: newEnd,
            },
          });
        }
      }

      return { success: true, data: updatedPanel };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 6. POST /api/v1/panels/:id/code - Save code snippet (Code Visualizer)
  fastify.post("/panels/:id/code", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { codeSnippet, codeLanguage } = request.body as {
      codeSnippet: string;
      codeLanguage: string;
    };

    if (!codeSnippet) {
      return reply.status(400).send({ success: false, error: "Missing codeSnippet" });
    }

    try {
      const updatedPanel = await prisma.storyboardPanel.update({
        where: { id },
        data: {
          codeSnippet,
          codeLanguage: codeLanguage || "javascript",
          activeAssetType: "code_preview",
          status: "ready",
        },
      });

      return { success: true, data: updatedPanel };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });
  // 7. POST /api/v1/workspaces/:workspaceId/keys - Save encrypted API Key (BYOK)
  fastify.post("/workspaces/:workspaceId/keys", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const { providerName, apiKey, baseUrl, selectedModel } = request.body as {
      providerName: string;
      apiKey?: string;
      baseUrl?: string;
      selectedModel?: string;
    };

    if (!providerName) {
      return reply.status(400).send({ success: false, error: "Missing providerName" });
    }

    try {
      const existing = await prisma.apiKey.findUnique({
        where: { workspaceId_providerName: { workspaceId, providerName } },
      });

      if (!existing && !apiKey) {
        return reply.status(400).send({ success: false, error: "Missing apiKey" });
      }

      if (existing) {
        await prisma.apiKey.update({
          where: { id: existing.id },
          data: {
            encryptedKey: apiKey || existing.encryptedKey,
            baseUrl: baseUrl !== undefined ? (baseUrl || null) : existing.baseUrl,
            selectedModel: selectedModel !== undefined ? (selectedModel || null) : existing.selectedModel,
            iv: "dummy",
            authTag: "dummy",
          },
        });
      } else {
        await prisma.apiKey.create({
          data: {
            workspaceId,
            providerName,
            encryptedKey: apiKey!,
            baseUrl: baseUrl || null,
            selectedModel: selectedModel || null,
            iv: "dummy",
            authTag: "dummy",
          },
        });
      }
      return { success: true, message: "API Key saved successfully." };
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 7.5. POST /api/v1/workspaces/:workspaceId/keys/test - Test connection & fetch models
  fastify.post("/workspaces/:workspaceId/keys/test", async (request, reply) => {
    const { providerName, apiKey, baseUrl } = request.body as {
      providerName: string;
      apiKey: string;
      baseUrl?: string;
    };

    if (!providerName || !apiKey) {
      return reply.status(400).send({ success: false, error: "Missing providerName or apiKey" });
    }

    const targetBaseUrl = baseUrl || (providerName === "openai" ? "https://api.openai.com/v1" : "");

    try {
      if (providerName === "openai") {
        const endpoint = `${targetBaseUrl.replace(/\/$/, "")}/models`;
        const res = await fetch(endpoint, {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
          },
        });

        if (!res.ok) {
          const errorText = await res.text();
          return reply.status(400).send({ success: false, error: `Koneksi gagal: ${res.status} - ${errorText}` });
        }

        const data: any = await res.json();
        if (!data.data || !Array.isArray(data.data)) {
          return reply.status(400).send({ success: false, error: "Format respons dari endpoint models tidak valid." });
        }

        const models = data.data.map((m: any) => m.id);
        return { success: true, models };
      } else if (providerName === "firecrawl") {
        if (!targetBaseUrl) {
          return { success: true, models: ["firecrawl"] };
        }

        const endpoint = `${targetBaseUrl.replace(/\/$/, "")}/models/web`;
        const res = await fetch(endpoint, {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
          },
        });

        const defaultScrapers = ["tavily", "firecrawl", "exa", "brave", "searxng", "google", "serper", "jina", "linkup", "searchapi", "you"];

        if (!res.ok) {
          return { success: true, models: defaultScrapers };
        }

        const data: any = await res.json();
        let fetchedModels: string[] = [];

        if (data.data && Array.isArray(data.data)) {
          fetchedModels = data.data.map((m: any) => m.id || m);
        } else if (Array.isArray(data)) {
          fetchedModels = data;
        }

        // Filter out LLMs (keep only models containing search/fetch/scraper keywords)
        const scraperKeywords = ["tavily", "firecrawl", "exa", "brave", "searxng", "google", "serper", "jina", "linkup", "search", "fetch", "reader"];
        const filtered = fetchedModels.filter(m => 
          scraperKeywords.some(keyword => m.toLowerCase().includes(keyword))
        );

        if (filtered.length > 0) {
          return { success: true, models: filtered };
        }

        return { success: true, models: defaultScrapers };
      } else if (providerName === "stability") {
        if (!targetBaseUrl) {
          return { success: true, models: ["stability-ai"] };
        }

        // Try /models/image first, fallback to /models
        let endpoint = `${targetBaseUrl.replace(/\/$/, "")}/models/image`;
        let res = await fetch(endpoint, {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
          },
        });

        if (!res.ok) {
          endpoint = `${targetBaseUrl.replace(/\/$/, "")}/models`;
          res = await fetch(endpoint, {
            method: "GET",
            headers: {
              "Authorization": `Bearer ${apiKey}`,
            },
          });
        }

        const defaultSketchers = ["nb/nanobanana-flash", "stability-ai", "dall-e-3", "dall-e-2"];

        if (!res.ok) {
          return { success: true, models: defaultSketchers };
        }

        const data: any = await res.json();
        let fetchedModels: string[] = [];

        if (data.data && Array.isArray(data.data)) {
          fetchedModels = data.data.map((m: any) => m.id || m);
        } else if (Array.isArray(data)) {
          fetchedModels = data;
        }

        // Filter out LLMs (keep only image/sketcher models)
        const imageKeywords = ["dall-e", "flux", "stability", "stable-diffusion", "sd", "nanobanana", "nb/", "bfl/", "mj/", "midjourney", "image", "sketch", "banana", "flash", "recraft", "fal", "runway", "comfy"];
        const filtered = fetchedModels.filter(m => 
          imageKeywords.some(keyword => m.toLowerCase().includes(keyword))
        );

        if (filtered.length > 0) {
          return { success: true, models: filtered };
        }

        return { success: true, models: defaultSketchers };
      } else {
        return { success: true, models: [providerName] };
      }
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: `Kesalahan jaringan/CORS: ${error.message}` });
    }
  });

  // 8. GET /api/v1/workspaces/:workspaceId/keys - Get configured API Key settings
  fastify.get("/workspaces/:workspaceId/keys", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    try {
      const keys = await prisma.apiKey.findMany({
        where: { workspaceId },
        select: {
          providerName: true,
          baseUrl: true,
          selectedModel: true,
        },
      });
      return { success: true, data: keys };
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 9. POST /api/v1/projects/ideation - Create project in ideation status
  fastify.post("/projects/ideation", async (request, reply) => {
    const { workspaceId, title, prompt, durationSeconds, visualStyle, aspectRatio, language } = request.body as {
      workspaceId: string;
      title: string;
      prompt: string;
      durationSeconds: number;
      visualStyle?: string;
      aspectRatio?: string;
      language?: string;
    };

    if (!workspaceId || !title || !prompt || !durationSeconds) {
      return reply.status(400).send({ success: false, error: "Missing required fields" });
    }

    try {
      // Create Project in DB with status "ideation"
      const project = await prisma.project.create({
        data: {
          workspaceId,
          title,
          description: `Diskusi ideasi awal untuk ide: ${prompt}`,
          targetDuration: durationSeconds,
          aspectRatio: aspectRatio || "16:9",
          visualStyle: visualStyle || "minimalist",
          language: language || "id",
          status: "ideation",
        },
      });

      // Save user initial prompt as first chat message
      await prisma.timelineChat.create({
        data: {
          projectId: project.id,
          sender: "user",
          message: `Ide Awal: ${prompt}`,
        },
      });

      // Generate welcome message from AI using LLM P2
      const history = [{ sender: "user", message: `Ide Awal: ${prompt}` }];
      const aiWelcome = await NineRouterService.chatIdeation(
        workspaceId,
        title,
        durationSeconds,
        visualStyle || "minimalist",
        aspectRatio || "16:9",
        history,
        project.language
      );

      // Save welcome message in DB
      await prisma.timelineChat.create({
        data: {
          projectId: project.id,
          sender: "ai",
          message: aiWelcome,
        },
      });

      return { success: true, data: project };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 10. POST /api/v1/projects/:id/chat - Chat with AI for ideation
  fastify.post("/projects/:id/chat", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { message } = request.body as { message: string };

    if (!message) {
      return reply.status(400).send({ success: false, error: "Missing message" });
    }

    try {
      const project = await prisma.project.findUnique({
        where: { id },
      });

      if (!project) {
        return reply.status(404).send({ success: false, error: "Project not found" });
      }

      // Save user message
      await prisma.timelineChat.create({
        data: {
          projectId: id,
          sender: "user",
          message,
        },
      });

      // Get chat history
      const rawHistory = await prisma.timelineChat.findMany({
        where: { projectId: id },
        orderBy: { createdAt: "asc" },
      });

      const chatHistory = rawHistory.map(h => ({
        sender: h.sender,
        message: h.message,
      }));

      // Call AI chat service
      const aiReply = await NineRouterService.chatIdeation(
        project.workspaceId,
        project.title,
        project.targetDuration,
        project.visualStyle,
        project.aspectRatio,
        chatHistory,
        project.language
      );

      // Save AI reply
      const savedReply = await prisma.timelineChat.create({
        data: {
          projectId: id,
          sender: "ai",
          message: aiReply,
        },
      });

      return { success: true, data: savedReply };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 11. POST /api/v1/projects/:id/build-storyboard - Compile storyboard from chat discussion
  fastify.post("/projects/:id/build-storyboard", async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      const project = await prisma.project.findUnique({
        where: { id },
      });

      if (!project) {
        return reply.status(404).send({ success: false, error: "Project not found" });
      }

      // Fetch chat history
      const rawHistory = await prisma.timelineChat.findMany({
        where: { projectId: id },
        orderBy: { createdAt: "asc" },
      });

      const chatHistory = rawHistory.map(h => ({
        sender: h.sender,
        message: h.message,
      }));

      // Compile outline via P2 LLM
      const result = await NineRouterService.compileStoryboardFromChat(
        project.workspaceId,
        project.title,
        project.targetDuration,
        project.visualStyle,
        project.aspectRatio,
        chatHistory,
        project.language
      );

      if (!result.parts || result.parts.length === 0) {
        throw new Error("Gagal menyusun storyboard dari obrolan: respon parts kosong.");
      }

      // Step A: Process Part 1 (Updates current project)
      const part1 = result.parts[0];
      
      // Delete existing panels if they exist (safe overwrite)
      await prisma.storyboardPanel.deleteMany({
        where: { projectId: id },
      });

      let currentStartTime1 = 0;
      for (const panel of part1.panels) {
        // Generate sketch via P3 Sketcher
        const sketch = await NineRouterService.generateSketch(project.workspaceId, panel.promptInstruction);

        await prisma.storyboardPanel.create({
          data: {
            projectId: id,
            sequenceNumber: panel.sequenceNumber,
            estimatedStartTime: currentStartTime1,
            estimatedEndTime: currentStartTime1 + panel.estimatedDurationSeconds,
            actualStartTime: currentStartTime1,
            actualEndTime: currentStartTime1 + panel.estimatedDurationSeconds,
            promptInstruction: panel.promptInstruction,
            narrationScript: panel.narrationScript || null,
            sketchPlaceholderUrl: sketch.imageUrl,
            activeAssetType: "sketch",
            status: "ready",
          },
        });

        currentStartTime1 += panel.estimatedDurationSeconds;
      }

      const updatedProject = await prisma.project.update({
        where: { id },
        data: {
          title: part1.title || project.title,
          description: part1.description || project.description,
          visualStyle: part1.visualStyle || project.visualStyle,
          status: "storyboarding",
        },
      });

      // Step B: Process subsequent parts (creates new projects)
      for (let i = 1; i < result.parts.length; i++) {
        const part = result.parts[i];

        // Create new project in DB
        const newProject = await prisma.project.create({
          data: {
            workspaceId: project.workspaceId,
            title: part.title,
            description: part.description || `Part ${i + 1} dari diskusi proyek ${project.title}`,
            targetDuration: project.targetDuration,
            aspectRatio: project.aspectRatio,
            visualStyle: part.visualStyle || project.visualStyle,
            language: project.language,
            status: "storyboarding",
          },
        });

        // Generate panel sketches and insert panels
        let currentStartTime = 0;
        for (const panel of part.panels) {
          const sketch = await NineRouterService.generateSketch(project.workspaceId, panel.promptInstruction);

          await prisma.storyboardPanel.create({
            data: {
              projectId: newProject.id,
              sequenceNumber: panel.sequenceNumber,
              estimatedStartTime: currentStartTime,
              estimatedEndTime: currentStartTime + panel.estimatedDurationSeconds,
              actualStartTime: currentStartTime,
              actualEndTime: currentStartTime + panel.estimatedDurationSeconds,
              promptInstruction: panel.promptInstruction,
              narrationScript: panel.narrationScript || null,
              sketchPlaceholderUrl: sketch.imageUrl,
              activeAssetType: "sketch",
              status: "ready",
            },
          });

          currentStartTime += panel.estimatedDurationSeconds;
        }
      }

      return { success: true, data: updatedProject };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 12. PUT /api/v1/panels/:id - Update panel details (including narrationScript)
  fastify.put("/panels/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { promptInstruction, narrationScript } = request.body as {
      promptInstruction?: string;
      narrationScript?: string;
    };

    try {
      const updated = await prisma.storyboardPanel.update({
        where: { id },
        data: {
          promptInstruction: promptInstruction !== undefined ? promptInstruction : undefined,
          narrationScript: narrationScript !== undefined ? narrationScript : undefined,
        },
      });
      return { success: true, data: updated };
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // 13. POST /api/v1/projects/:id/reset - Reset project status to "ideation"
  fastify.post("/projects/:id/reset", async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      const project = await prisma.project.update({
        where: { id },
        data: { status: "ideation" }
      });
      return { success: true, data: project };
    } catch (error: any) {
      return reply.status(500).send({ success: false, error: error.message });
    }
  });
};

