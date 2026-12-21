import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  mobile: z
    .string()
    .trim()
    .max(30)
    .optional()
    .refine(
      (val) => !val || /^\+?\d{7,15}$/.test(val.replace(/[\s()-]/g, "")),
      "Please enter a valid mobile number (7 to 15 digits)"
    ),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [totalStreams, liveStreams, loopedStreams] = await Promise.all([
    prisma.streamJob.count({ where: { userId: user.id } }),
    prisma.streamJob.count({ where: { userId: user.id, status: "LIVE" } }),
    prisma.streamJob.count({ where: { userId: user.id, loop: true } }),
  ]);

  return NextResponse.json({
    user,
    stats: {
      totalStreams,
      liveStreams,
      loopedStreams,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile update" },
      { status: 400 }
    );
  }

  const cleanedMobile = parsed.data.mobile
    ? parsed.data.mobile.replace(/[\s()-]/g, "")
    : null;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      name: parsed.data.name,
      mobile: cleanedMobile,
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

  return NextResponse.json({
    user: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}
