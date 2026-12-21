import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "yt_stream_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type UserRole = "ADMIN" | "USER";

export const ASSIGNABLE_PAGES = [
  "overview",
  "live-stream",
  "analytics",
  "broadcasts",
  "profile",
] as const;

export const DEFAULT_USER_PAGES: AssignablePage[] = [
  "overview",
  "analytics",
  "profile",
];

export const STREAMING_PLAN_PAGES: AssignablePage[] = [
  "overview",
  "live-stream",
  "analytics",
  "profile",
];

export type AssignablePage = (typeof ASSIGNABLE_PAGES)[number];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  mobile?: string | null;
  role: UserRole;
  isActive: boolean;
  maxStreams: number;
  allowedPages: string[];
  planTier?: string;
  planBillingCycle?: string | null;
  planExpiresAt?: string | null;
  createdAt?: string;
}

interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  exp: number;
}

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || "techamitjha@gmail.com").trim().toLowerCase();
}

export function isAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === getAdminEmail();
}

export function sanitizeAllowedPages(pages?: string[] | null): AssignablePage[] {
  if (!pages || pages.length === 0) {
    return [...DEFAULT_USER_PAGES];
  }
  const allowedSet = new Set<string>(ASSIGNABLE_PAGES);
  const filtered = pages.filter((p): p is AssignablePage => allowedSet.has(p));
  return filtered.length > 0 ? filtered : [...DEFAULT_USER_PAGES];
}

export function canUserAccessPage(
  user: Pick<SessionUser, "role" | "allowedPages">,
  page: string
): boolean {
  if (user.role === "ADMIN") return true;
  if (page === "users" || page === "system") return false;
  return user.allowedPages.includes(page);
}

export function getDefaultPathForUser(
  user: Pick<SessionUser, "role" | "allowedPages">
): string {
  if (user.role === "ADMIN") return "/live-stream";
  const priority: AssignablePage[] = [
    "analytics",
    "live-stream",
    "overview",
    "broadcasts",
    "profile",
  ];
  for (const page of priority) {
    if (user.allowedPages.includes(page)) {
      return `/${page}`;
    }
  }
  return "/profile";
}

function getAuthSecret(): string {
  const secret =
    process.env.AUTH_SESSION_SECRET || process.env.STREAM_KEY_ENCRYPTION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SESSION_SECRET must be at least 16 characters");
  }
  return secret;
}

export function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtpCode(email: string, code: string): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex");
}

export function signSessionToken(user: {
  id: string;
  email: string;
  name: string;
}): string {
  const payload: SessionPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(encoded)
      .digest("base64url");

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;

    if (!payload.userId || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = verifySessionToken(token);
    if (!payload) return null;

    let user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        role: true,
        isActive: true,
        maxStreams: true,
        allowedPages: true,
        planTier: true,
        planBillingCycle: true,
        planExpiresAt: true,
        createdAt: true,
      },
    });
    if (!user) return null;

    if (
      user.role !== "ADMIN" &&
      user.planTier !== "FREE" &&
      user.planExpiresAt &&
      user.planExpiresAt.getTime() < Date.now()
    ) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          planTier: "FREE",
          planBillingCycle: null,
          planExpiresAt: null,
          allowedPages: [...DEFAULT_USER_PAGES],
          maxStreams: 1,
        },
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          role: true,
          isActive: true,
          maxStreams: true,
          allowedPages: true,
          planTier: true,
          planBillingCycle: true,
          planExpiresAt: true,
          createdAt: true,
        },
      });
    }

    if (isAdminEmail(user.email) && (user.role !== "ADMIN" || !user.isActive)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          role: "ADMIN",
          isActive: true,
          allowedPages: [...ASSIGNABLE_PAGES],
        },
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          role: true,
          isActive: true,
          maxStreams: true,
          allowedPages: true,
          planTier: true,
          planBillingCycle: true,
          planExpiresAt: true,
          createdAt: true,
        },
      });
    }

    if (!isAdminEmail(user.email) && user.isActive === false) {
      return null;
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      isActive: user.isActive,
      maxStreams: user.maxStreams,
      allowedPages:
        user.role === "ADMIN"
          ? [...ASSIGNABLE_PAGES]
          : user.allowedPages && user.allowedPages.length > 0
          ? user.allowedPages
          : [...DEFAULT_USER_PAGES],
      planTier: user.planTier,
      planBillingCycle: user.planBillingCycle,
      planExpiresAt: user.planExpiresAt ? user.planExpiresAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}
