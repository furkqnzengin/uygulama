import crypto from "node:crypto";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { config } from "./config.ts";
import { addToWaitlist, GRADES, listWaitlist, ROLES, waitlistCounts } from "./db.ts";
import { adminPage, waitlistCsv } from "./pages/admin.ts";
import { errorPage, landingPage, notFoundPage, thanksPage, type FormState } from "./pages/landing.ts";
import { LEGAL_PAGES } from "./pages/legal.ts";

const signupSchema = z.object({
  role: z.enum(Object.keys(ROLES) as [string, ...string[]], { error: "Öğrenci, veli ya da öğretmen seçin." }),
  name: z.string().trim().min(2, { error: "Adınızı yazın." }).max(80, { error: "Ad en fazla 80 karakter olabilir." }),
  email: z.string().trim().toLowerCase().max(120).pipe(z.email({ error: "Geçerli bir e-posta adresi yazın." })),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((s) => s === "" || /^\+?[0-9 ()-]{10,20}$/.test(s), { error: "Telefon numarasını kontrol edin (ör. 0532 123 45 67)." }),
  grade: z.union([z.literal(""), z.enum(GRADES)], { error: "Geçerli bir sınıf seçin." }),
  consent: z.literal("1", { error: "Devam etmek için KVKK onayını işaretleyin." }),
});

/** Basit bellek içi hız sınırı: IP başına pencere içinde en fazla `max` istek. */
export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    list.push(now);
    hits.set(key, list);
    if (hits.size > 10_000) hits.clear();
    return list.length <= max;
  };
}

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (config.adminPassword.length < 12) {
    res.status(503).type("text/plain; charset=utf-8").send("Yönetim paneli kapalı: ADMIN_PASSWORD en az 12 karakter olmalı.");
    return;
  }
  const header = req.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const password = decoded.slice(decoded.indexOf(":") + 1);
    if (safeEqual(password, config.adminPassword)) return next();
  }
  res.set("WWW-Authenticate", 'Basic realm="Yonetim", charset="UTF-8"').status(401).type("text/plain; charset=utf-8").send("Giriş gerekli.");
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  const limit = rateLimiter(5, 10 * 60 * 1000);

  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; script-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    });
    next();
  });
  app.use(express.static(path.join(import.meta.dirname, "..", "public"), { maxAge: "1h" }));
  app.use(express.urlencoded({ extended: false, limit: "10kb" }));

  app.get("/", (_req, res) => {
    res.type("html").send(landingPage());
  });
  app.get("/tesekkurler", (_req, res) => {
    res.type("html").send(thanksPage());
  });
  for (const [route, render] of Object.entries(LEGAL_PAGES)) {
    app.get(route, (_req, res) => {
      res.type("html").send(render());
    });
  }

  app.post("/erken-erisim", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
    // Bot tuzağı: gerçek kullanıcı bu alanı görmez.
    if (str("website")) return res.redirect(303, "/tesekkurler");

    const input = { role: str("role"), name: str("name"), email: str("email"), phone: str("phone"), grade: str("grade"), consent: str("consent") };
    const state: FormState = {
      values: { ...input, consent: input.consent === "1" },
      errors: {},
    };

    if (!limit(req.ip ?? "?")) {
      state.errors.form = "Çok fazla deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.";
      return res.status(429).type("html").send(landingPage(state));
    }

    const parsed = signupSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FormState["errors"];
        state.errors[key] ??= issue.message;
      }
      return res.status(422).type("html").send(landingPage(state));
    }
    const d = parsed.data;
    addToWaitlist({
      role: d.role as keyof typeof ROLES,
      name: d.name,
      email: d.email,
      phone: d.phone,
      grade: d.grade,
      consent_at: new Date().toISOString(),
    });
    // Aynı e-posta zaten listedeyse de teşekkür sayfasına gideriz (kimin kayıtlı olduğu sızdırılmaz).
    res.redirect(303, "/tesekkurler");
  });

  app.get("/yonetim", requireAdmin, (_req, res) => {
    res.set("Cache-Control", "no-store").type("html").send(adminPage(listWaitlist(), waitlistCounts()));
  });
  app.get("/yonetim/liste.csv", requireAdmin, (_req, res) => {
    const date = new Date().toISOString().slice(0, 10);
    res
      .set({ "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="erken-erisim-${date}.csv"` })
      .type("text/csv; charset=utf-8")
      .send(waitlistCsv(listWaitlist()));
  });

  app.use((_req, res) => {
    res.status(404).type("html").send(notFoundPage());
  });
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number }).status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status >= 400 && status < 600 ? status : 500).type("html").send(errorPage());
  });
  return app;
}
