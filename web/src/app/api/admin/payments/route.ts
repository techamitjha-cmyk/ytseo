import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, STREAMING_PLAN_PAGES } from "@/lib/auth";
import { sendPaymentReviewedUserEmail } from "@/lib/mailer";
import { BILLING_CYCLE_OPTIONS, PAID_PLAN_CONFIG } from "@/lib/plans";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
  notes: z.string().trim().max(300).optional(),
});

export async function GET() {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const payments = await prisma.subscriptionPayment.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  const totalRevenueInr = payments
    .filter((p) => p.status === "APPROVED")
    .reduce((sum, p) => sum + p.amountInr, 0);
  const pendingCount = payments.filter((p) => p.status === "PENDING").length;

  return NextResponse.json({ payments, totalRevenueInr, pendingCount });
}

export async function PATCH(req: NextRequest) {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request" },
      { status: 400 }
    );
  }

  const payment = await prisma.subscriptionPayment.findUnique({
    where: { id: parsed.data.id },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!payment) {
    return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
  }
  if (payment.status !== "PENDING") {
    return NextResponse.json(
      { error: `Payment has already been ${payment.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  if (parsed.data.action === "REJECT") {
    const updated = await prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: "REJECTED",
        notes: parsed.data.notes || null,
        reviewedAt: new Date(),
      },
    });
    void sendPaymentReviewedUserEmail({
      toEmail: payment.user.email,
      userName: payment.user.name,
      planTier: payment.planTier,
      billingCycle: payment.billingCycle,
      amountInr: payment.amountInr,
      status: "REJECTED",
      notes: parsed.data.notes || null,
    });
    return NextResponse.json({ ok: true, payment: updated });
  }

  const tier = payment.planTier === "GOLD" ? "GOLD" : "DIAMOND";
  const planCfg = PAID_PLAN_CONFIG[tier];
  const cycleOpt =
    BILLING_CYCLE_OPTIONS.find((c) => c.id === payment.billingCycle) ??
    BILLING_CYCLE_OPTIONS[0];

  const targetUser = await prisma.user.findUnique({
    where: { id: payment.userId },
    select: { planExpiresAt: true },
  });
  const baseDate =
    targetUser?.planExpiresAt && targetUser.planExpiresAt.getTime() > Date.now()
      ? new Date(targetUser.planExpiresAt)
      : new Date();
  baseDate.setMonth(baseDate.getMonth() + cycleOpt.months);

  const [updatedPayment] = await prisma.$transaction([
    prisma.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: "APPROVED",
        notes: parsed.data.notes || null,
        reviewedAt: new Date(),
      },
    }),
    prisma.user.update({
      where: { id: payment.userId },
      data: {
        planTier: tier,
        planBillingCycle: cycleOpt.id,
        planExpiresAt: baseDate,
        allowedPages: [...STREAMING_PLAN_PAGES],
        maxStreams: planCfg.maxStreams,
      },
    }),
  ]);

  void sendPaymentReviewedUserEmail({
    toEmail: payment.user.email,
    userName: payment.user.name,
    planTier: tier,
    billingCycle: cycleOpt.id,
    amountInr: payment.amountInr,
    status: "APPROVED",
    notes: parsed.data.notes || null,
    expiresAt: baseDate,
  });

  return NextResponse.json({ ok: true, payment: updatedPayment });
}
