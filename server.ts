import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleChatRequest } from "./api/chat.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  app.post("/api/chat", async (req, res) => {
    const result = await handleChatRequest(req.body);
    res.status(result.status).json(result.body);
  });

  app.get("/tooth-hero-github.zip", (_req, res) => {
    const zipPath = path.resolve(__dirname, "public", "tooth-hero-github.zip");
    if (fs.existsSync(zipPath)) {
      res.download(zipPath, "tooth-hero-github.zip");
      return;
    }
    res.status(404).send("Not Found");
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
        return;
      }
      res.status(404).send("Not Found");
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
