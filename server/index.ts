import "dotenv/config";
import { startAdminTelegramServices } from './telegram/admin-bot';
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { startTelegramServices } from "./telegram/bot";
import { startAdminTelegramServices } from "./telegram/admin-bot.ts";
import { startBlogTelegramServices } from "./telegram/blog-bot.ts";
import { scheduleDuelClosingTask } from './cron/duelsCloser';
import { initializeScheduledTasks } from './telegram/scheduled-tasks';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = process.env.PORT ? parseInt(process.env.PORT) : 5000;
  server.listen({
    port,
    host: "127.0.0.1",
  }, () => {
    log(`serving on port ${port}`);

    // Запускаем Telegram бота и сервис уведомлений
    startTelegramServices()
      .then(() => log('Telegram сервисы инициализированы', 'express'))
      .catch(err => log(`Ошибка инициализации Telegram сервисов: ${err}`, 'express'));

    startAdminTelegramServices()
      .then((res) => console.log('[EXPRESS] Admin Telegram сервисы запущены, результат:', res))
      .catch((err) => console.error('[EXPRESS] Ошибка старта Admin Telegram сервисов:', err));

    startBlogTelegramServices();
    
    // Запускаем крон для автоматического закрытия дуэлей
    scheduleDuelClosingTask();
    log('Запущена задача автоматического закрытия дуэлей', 'express');
    
    // Запускаем задачи планировщика уведомлений для задач
    initializeScheduledTasks();
    log('Запущены запланированные задачи для уведомлений', 'express');
  });
})();
