import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ASSIGNABLE_PAGES,
  DEFAULT_USER_PAGES,
  hashOtpCode,
  isAdminEmail,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";

const verifySchema = z.object({
  email: z.string().trim().email(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the 6-digit code"),
  mode: z.enum(["login", "register"]).default("login"),
  name: z.string().trim().max(100).optional(),
  mobile: z.string().trim().max(30).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid verification code" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const code = parsed.data.code;
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    const ipRate = checkRateLimit(`otp-verify:${email}:${ip}`, 8, 10 * 60 * 1000);
    if (!ipRate.allowed) {
      await prisma.emailOtp.updateMany({
        where: { email, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      return NextResponse.json(
        {
          error: `Too many verification attempts. Please request a new code after ${ipRate.retryAfterSec}s.`,
        },
        { status: 429 }
      );
    }

    const codeHash = hashOtpCode(email, code);

    const otpRecord = await prisma.emailOtp.findFirst({
      where: {
        email,
        codeHash,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord) {
      const failRate = checkRateLimit(`otp-fail:${email}`, 5, 10 * 60 * 1000);
      if (!failRate.allowed) {
        await prisma.emailOtp.updateMany({
          where: { email, consumedAt: null },
          data: { consumedAt: new Date() },
        });
        return NextResponse.json(
          {
            error:
              "Too many wrong code attempts. Your OTP has been invalidated — please request a new 6-digit code.",
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: "Invalid or expired 6-digit code. Please request a new one." },
        { status: 400 }
      );
    }

    resetRateLimit(`otp-fail:${email}`);
    resetRateLimit(`otp-verify:${email}:${ip}`);

    await prisma.emailOtp.update({
      where: { id: otpRecord.id },
      data: { consumedAt: new Date() },
    });

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const displayName =
        parsed.data.name?.trim() ||
        otpRecord.name?.trim() ||
        email.split("@")[0] ||
        "Streamer";
      const cleanedMobile =
        otpRecord.mobile ||
        parsed.data.mobile?.replace(/[\s()-]/g, "").trim() ||
        null;
      user = await prisma.user.create({
        data: {
          email,
          name: displayName,
          mobile: cleanedMobile,
          role: isAdminEmail(email) ? "ADMIN" : "USER",
          isActive: true,
          allowedPages: isAdminEmail(email)
            ? [...ASSIGNABLE_PAGES]
            : [...DEFAULT_USER_PAGES],
        },
      });
    } else if (isAdminEmail(email) && (user.role !== "ADMIN" || !user.isActive)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { role: "ADMIN", isActive: true, allowedPages: [...ASSIGNABLE_PAGES] },
      });
    }

    if (!isAdminEmail(email) && user.isActive === false) {
      return NextResponse.json(
        { error: "Your account has been suspended by the administrator." },
        { status: 403 }
      );
    }

    const sessionUser = {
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
      createdAt: user.createdAt.toISOString(),
    };
    const token = signSessionToken(sessionUser);

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.nextUrl.protocol === "https:";

    const response = NextResponse.json({
      ok: true,
      user: sessionUser,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify code";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
