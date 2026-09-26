import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import { nanoid } from "nanoid";

const viteLogger = createLogger();

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(import.meta.dirname, "public");

  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // 1. Главная страница - всегда лендинг
    // Разделение: если внутри Telegram WebApp -> отдаем игру, если чистый веб -> лендинг
    // Если это Telegram WebApp (по query параметрам или заголовкам) - отдаем игру
    
  // Главная точка входа приложения и Telegram WebApp
  app.get(["/", "/game", "/game/*", "/app", "/app/*"], (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.sendFile(path.resolve(distPath, "index.html"));
  });

  // Лендинг доступен по прямым ссылкам
  app.get(["/landing", "/start"], (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });

  app.get("/landing", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });
  app.get("/start", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });
  app.get(["/game", "/app"], (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.sendFile(path.resolve(distPath, "index.html"));
  });
  app.get("/landing", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });
  app.get("/start", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });

  // 2. Статика без авто-индекса index.html
  app.use(express.static(distPath, { index: false }));

  // Второй роут удален, обработка на строке 82
  app.get("/landing", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });
  app.get("/start", (_req, res) => {
    res.sendFile(path.resolve(distPath, "landing.html"));
  });

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
