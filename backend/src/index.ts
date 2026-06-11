import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import path from "path";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { projectRoutes } from "./routes/projects";

dotenv.config();

const prisma = new PrismaClient();
const fastify = Fastify({ logger: true });

// Register CORS
fastify.register(cors, {
  origin: true, // Allow all origins for dev/local-first Tauri environment
});

// Register Multipart for uploads
fastify.register(multipart);

// Serve static uploads
fastify.register(fastifyStatic, {
  root: path.join(__dirname, "../uploads"),
  prefix: "/uploads/",
});

// Healthcheck Route
fastify.get("/health", async (request, reply) => {
  try {
    // Test database connectivity
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", database: "connected" };
  } catch (error) {
    fastify.log.error(error);
    reply.status(500).send({ status: "error", database: "disconnected" });
  }
});

// Register Project Routes
fastify.register(projectRoutes, { prefix: "/api/v1" });

// Graceful Shutdown
const gracefulShutdown = async () => {
  fastify.log.info("Shutting down fastify server...");
  await fastify.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

const start = async () => {
  try {
    const port = Number(process.env.PORT) || 3001;
    await fastify.listen({ port, host: "0.0.0.0" });
    fastify.log.info(`Backend server running at http://localhost:${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();

