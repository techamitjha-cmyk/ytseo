import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ASSIGNABLE_PAGES,
  DEFAULT_USER_PAGES,
  getSessionUser,
  isAdminEmail,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Valid email address is required").max(200),
  mobile: z
    .string()
    .trim()
    .max(30)
    .optional()
    .refine(
      (val) => !val || /^\+?\d{7,15}$/.test(val.replace(/[\s()-]/g, "")),
      "Please enter a valid mobile number (7 to 15 digits)"
    ),
  maxStreams: z.number().int().min(1).max(20).default(3),
  allowedPages: z
    .array(z.enum(ASSIGNABLE_PAGES))
    .min(1, "Select at least one page for the user")
    .default([...DEFAULT_USER_PAGES]),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      role: true,
      isActive: true,
      maxStreams: true,
      allowedPages: true,
      createdAt: true,
      _count: {
        select: { streamJobs: true },
      },
      streamJobs: {
        where: { status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] } },
        select: { id: true, status: true },
      },
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      role: u.role,
      isActive: u.isActive,
      maxStreams: u.maxStreams,
      allowedPages:
        u.allowedPages && u.allowedPages.length > 0
          ? u.allowedPages
          : [...ASSIGNABLE_PAGES],
      createdAt: u.createdAt.toISOString(),
      totalStreams: u._count.streamJobs,
      activeStreams: u.streamJobs.length,
    })),
  });
}

export async function POST(req: NextRequest) {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user details" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "A user with this email already exists." },
      { status: 409 }
    );
  }

  const cleanedMobile = parsed.data.mobile
    ? parsed.data.mobile.replace(/[\s()-]/g, "")
    : null;

  const created = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email,
      mobile: cleanedMobile,
      role: isAdminEmail(email) ? "ADMIN" : "USER",
      isActive: true,
      maxStreams: parsed.data.maxStreams,
      allowedPages: parsed.data.allowedPages,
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
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      user: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        totalStreams: 0,
        activeStreams: 0,
      },
    },
    { status: 201 }
  );
}
