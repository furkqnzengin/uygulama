import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.ts";
import { get, type Business } from "./db.ts";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const COOKIE = "sid";
const SESSION_DAYS = 30;

function sign(value: string): string {
  return crypto.createHmac("sha256", config.sessionSecret).update(value).digest("base64url");
}

export function setSession(res: Response, userId: number) {
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  const value = `${userId}.${expires}`;
  res.cookie(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.publicUrl.startsWith("https://"),
    maxAge: SESSION_DAYS * 86_400_000,
    path: "/",
  });
}

export function clearSession(res: Response) {
  res.clearCookie(COOKIE, { path: "/" });
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export interface SessionUser {
  id: number;
  email: string;
  business_id: number;
}

export function sessionUser(req: Request): SessionUser | undefined {
  const raw = readCookie(req, COOKIE);
  if (!raw) return undefined;
  const [id, expires, sig] = raw.split(".");
  if (!id || !expires || !sig) return undefined;
  const expected = sign(`${id}.${expires}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return undefined;
  if (Number(expires) < Date.now()) return undefined;
  return get<SessionUser>("SELECT id, email, business_id FROM users WHERE id = ?", Number(id));
}

declare global {
  namespace Express {
    interface Locals {
      user: SessionUser;
      business: Business;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = sessionUser(req);
  const business = user && get<Business>("SELECT * FROM businesses WHERE id = ?", user.business_id);
  if (!user || !business) {
    res.redirect("/giris");
    return;
  }
  res.locals.user = user;
  res.locals.business = business;
  next();
}

export function isAdmin(email: string): boolean {
  return config.adminEmails.includes(email.toLowerCase());
}
