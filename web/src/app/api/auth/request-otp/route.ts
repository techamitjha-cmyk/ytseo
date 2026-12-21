import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateSixDigitOtp, hashOtpCode, isAdminEmail } from "@/lib/auth";
import { sendOtpEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(200),
  mode: z.enum(["login", "register"]).default("login"),
  name: z.string().trim().max(100).optional(),
  mobile: z.string().trim().max(30).optional(),
});

function normalizeMobile(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`otp:${email}:${ip}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please wait ${rate.retryAfterSec}s before trying again.`,
        },
        { status: 429 }
      );
    }
    const mode = parsed.data.mode;
    const name = parsed.data.name?.trim();
    const normalizedMobile = normalizeMobile(parsed.data.mobile);

    const existingUser = await prisma.user.findUnique({ where: { email } });

    if (mode === "login") {
      if (!existingUser) {
        return NextResponse.json(
          {
            error: "No account found with this email. Switch to Register to create one.",
            needsRegister: true,
          },
          { status: 404 }
        );
      }
      if (!isAdminEmail(email) && existingUser.isActive === false) {
        return NextResponse.json(
          { error: "Your account has been suspended by the administrator." },
          { status: 403 }
        );
      }
    }

    if (mode === "register") {
      if (existingUser) {
        return NextResponse.json(
          {
            error: "An account with this email already exists. Switch to Login.",
            alreadyRegistered: true,
          },
          { status: 409 }
        );
      }
      if (!name || name.length < 2) {
        return NextResponse.json(
          { error: "Please enter your name (at least 2 characters)." },
          { status: 400 }
        );
      }
      if (!normalizedMobile) {
        return NextResponse.json(
          { error: "Please enter a valid mobile number (7 to 15 digits)." },
          { status: 400 }
        );
      }
    }

    const code = generateSixDigitOtp();
    const codeHash = hashOtpCode(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.emailOtp.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await prisma.emailOtp.create({
      data: {
        email,
        name: mode === "register" ? name : existingUser?.name,
        mobile: mode === "register" ? normalizedMobile : existingUser?.mobile,
        codeHash,
        purpose: mode === "register" ? "REGISTER" : "LOGIN",
        expiresAt,
      },
    });

    const delivery = await sendOtpEmail(
      email,
      code,
      mode === "register" ? "REGISTER" : "LOGIN"
    );

    return NextResponse.json({
      ok: true,
      email,
      expiresInSeconds: 600,
      deliveredVia: delivery.deliveredVia,
      devOtp: delivery.devOtp,
      message:
        delivery.deliveredVia === "smtp"
          ? `A 6-digit verification code was sent to ${email}. Paste it below to sign in.`
          : `6-digit code generated for ${email}. Paste the code below to sign in automatically.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send verification code";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
