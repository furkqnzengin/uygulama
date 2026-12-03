import express from "express";
import { panelRouter } from "./web/panel.ts";
import { publicRouter } from "./web/public.ts";
import { webhookRouter } from "./web/webhook.ts";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Webhook, imza doğrulaması için ham gövdeye ihtiyaç duyar; gövde ayrıştırıcılardan önce bağlanır.
  app.use(webhookRouter);

  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  app.get("/saglik", (_req, res) => {
    res.json({ ok: true });
  });
  app.use(publicRouter);
  app.use("/panel", panelRouter);

  app.use((_req, res) => {
    res.status(404).send("Sayfa bulunamadı");
  });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[sunucu] hata:", err);
    res.status(500).send("Bir hata oluştu");
  });
  return app;
}
