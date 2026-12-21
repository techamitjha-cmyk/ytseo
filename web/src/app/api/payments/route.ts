import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { getAdminEmail, getSessionUser } from "@/lib/auth";
import { sendPaymentSubmittedAdminEmail } from "@/lib/mailer";
import {
  BillingCycleId,
  buildUpiUri,
  computePlanTotalInr,
  getPaymentGatewayConfig,
} from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const submitPaymentSchema = z.object({
  planTier: z.enum(["GOLD", "DIAMOND"]),
  billingCycle: z.enum(["monthly", "quarterly", "halfYearly", "yearly"]),
  paymentMethod: z.enum(["UPI", "PAYPAL"]),
  transactionRef: z
    .string()
    .trim()
    .min(4, "Please enter a valid UPI UTR / PayPal Transaction ID")
    .max(120),
});

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  const tierParam = (req.nextUrl.searchParams.get("tier") || "DIAMOND").toUpperCase();
  const cycleParam = (req.nextUrl.searchParams.get("cycle") || "monthly") as BillingCycleId;

  const tier = tierParam === "GOLD" ? "GOLD" : "DIAMOND";
  const cycle: BillingCycleId = ["monthly", "quarterly", "halfYearly", "yearly"].includes(
    cycleParam
  )
    ? cycleParam
    : "monthly";

  const pricing = computePlanTotalInr(tier, cycle);
  const gateway = getPaymentGatewayConfig();
  const upiUri = buildUpiUri(pricing.totalInr, `YTStream ${tier} ${cycle}`);
  const upiQrDataUrl = await QRCode.toDataURL(upiUri, {
    width: 240,
    margin: 1,
  });

  const payments = user
    ? await prisma.subscriptionPayment.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
    : [];

  return NextResponse.json({
    gateway: {
      upiId: gateway.upiId,
      upiName: gateway.upiName,
      paypalMeUrl: `${gateway.paypalMeUrl}/${pricing.totalInr}INR`,
      upiUri,
      upiQrDataUrl,
    },
    pricing,
    payments,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first to submit payment." }, { status: 401 });
  }

  try {
    const rate = checkRateLimit(`payment:${user.id}`, 6, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many payment submissions. Please wait ${rate.retryAfterSec}s before trying again.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = submitPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details" },
        { status: 400 }
      );
    }

    const { planTier, billingCycle, paymentMethod, transactionRef } = parsed.data;
    const duplicateRef = await prisma.subscriptionPayment.findFirst({
      where: {
        transactionRef: { equals: transactionRef, mode: "insensitive" },
        status: { in: ["PENDING", "APPROVED"] },
      },
      select: { id: true },
    });
    if (duplicateRef) {
      return NextResponse.json(
        {
          error:
            "This Transaction ID / UTR has already been submitted. Wait for admin verification or enter a new reference.",
        },
        { status: 409 }
      );
    }

    const pricing = computePlanTotalInr(planTier, billingCycle);

    const payment = await prisma.subscriptionPayment.create({
      data: {
        userId: user.id,
        planTier,
        billingCycle,
        amountInr: pricing.totalInr,
        paymentMethod,
        transactionRef,
        status: "PENDING",
      },
    });

    void sendPaymentSubmittedAdminEmail({
      adminEmail: getAdminEmail(),
      userName: user.name,
      userEmail: user.email,
      planTier,
      billingCycle,
      amountInr: pricing.totalInr,
      paymentMethod,
      transactionRef,
    });

    return NextResponse.json({ ok: true, payment }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to submit payment";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
