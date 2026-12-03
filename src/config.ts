function env(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

export const config = {
  port: Number(env("PORT", "3000")),
  publicUrl: env("PUBLIC_URL", "http://localhost:3000").replace(/\/$/, ""),
  databasePath: env("DATABASE_PATH", "data/site.db"),
  adminPassword: env("ADMIN_PASSWORD"),
};

/** Sitede görünen marka bilgileri. İsim kesinleşince yalnızca SITE_NAME değiştirilir. */
export const site = {
  name: env("SITE_NAME", "Ders Arkadaşım"),
  contactEmail: env("CONTACT_EMAIL"),
  priceMonthly: env("PRICE_MONTHLY"),
  priceFamily: env("PRICE_FAMILY"),
};
