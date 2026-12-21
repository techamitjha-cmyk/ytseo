export type PlanTierId = "FREE" | "GOLD" | "DIAMOND";
export type BillingCycleId = "monthly" | "quarterly" | "halfYearly" | "yearly";

export const BILLING_CYCLE_OPTIONS: {
  id: BillingCycleId;
  label: string;
  months: number;
  discountPct: number;
  badge?: string;
}[] = [
  { id: "monthly", label: "Monthly", months: 1, discountPct: 0 },
  { id: "quarterly", label: "Quarterly", months: 3, discountPct: 10, badge: "Save 10%" },
  { id: "halfYearly", label: "Half-Yearly", months: 6, discountPct: 15, badge: "Save 15%" },
  { id: "yearly", label: "Yearly", months: 12, discountPct: 25, badge: "Save 25%" },
];

export const PAID_PLAN_CONFIG: Record<
  "GOLD" | "DIAMOND",
  {
    name: string;
    monthlyPriceInr: number;
    maxStreams: number;
    maxDestinations: number;
    maxResolution: "720p" | "1080p";
  }
> = {
  GOLD: {
    name: "Gold",
    monthlyPriceInr: 299,
    maxStreams: 1,
    maxDestinations: 1,
    maxResolution: "720p",
  },
  DIAMOND: {
    name: "Diamond",
    monthlyPriceInr: 799,
    maxStreams: 3,
    maxDestinations: 3,
    maxResolution: "1080p",
  },
};

export function computePlanTotalInr(
  tier: "GOLD" | "DIAMOND",
  cycle: BillingCycleId
): { monthlyInr: number; totalInr: number; months: number; discountPct: number } {
  const plan = PAID_PLAN_CONFIG[tier];
  const opt =
    BILLING_CYCLE_OPTIONS.find((c) => c.id === cycle) ?? BILLING_CYCLE_OPTIONS[0];
  const monthlyInr =
    opt.discountPct > 0
      ? Math.round(plan.monthlyPriceInr * (1 - opt.discountPct / 100))
      : plan.monthlyPriceInr;
  return {
    monthlyInr,
    totalInr: monthlyInr * opt.months,
    months: opt.months,
    discountPct: opt.discountPct,
  };
}

export function getPaymentGatewayConfig() {
  const upiId = process.env.UPI_ID || "yourname@upi";
  const upiName = process.env.UPI_MERCHANT_NAME || "YT Stream Studio";
  const paypalMeUrl = (process.env.PAYPAL_ME_URL || "https://www.paypal.com/paypalme").replace(
    /\/+$/,
    ""
  );
  return { upiId, upiName, paypalMeUrl };
}

export function buildUpiUri(amountInr: number, note: string): string {
  const { upiId, upiName } = getPaymentGatewayConfig();
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    upiName
  )}&am=${amountInr}&cu=INR&tn=${encodeURIComponent(note)}`;
}
