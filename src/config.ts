import crypto from "node:crypto";

function env(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

const sessionSecret = env("SESSION_SECRET");
if (!sessionSecret && process.env.NODE_ENV === "production") {
  throw new Error("SESSION_SECRET üretim ortamında zorunludur.");
}

export const config = {
  port: Number(env("PORT", "3000")),
  appName: env("APP_NAME", "RandevuAsist"),
  publicUrl: env("PUBLIC_URL", "http://localhost:3000"),
  sessionSecret: sessionSecret || crypto.randomBytes(32).toString("hex"),
  sessionSecretIsEphemeral: !sessionSecret,
  registrationCode: env("REGISTRATION_CODE"),
  adminEmails: env("ADMIN_EMAILS")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  databasePath: env("DATABASE_PATH", "data/app.db"),

  claudeModel: env("CLAUDE_MODEL", "claude-opus-5-5"),
  claudeEffort: env("CLAUDE_EFFORT", "low") as "low" | "medium" | "high" | "xhigh" | "max",

  wa: {
    accessToken: env("WA_ACCESS_TOKEN"),
    appSecret: env("WA_APP_SECRET"),
    verifyToken: env("WA_VERIFY_TOKEN"),
    graphVersion: env("WA_GRAPH_VERSION", "v23.0"),
    reminderTemplate: env("WA_REMINDER_TEMPLATE"),
    templateLang: env("WA_TEMPLATE_LANG", "tr"),
  },
};
