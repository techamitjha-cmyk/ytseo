import nodemailer from "nodemailer";

export interface SendOtpResult {
  deliveredVia: "smtp" | "dev-preview";
  devOtp?: string;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || "465");
  const secure = process.env.SMTP_SECURE !== "false";
  const from = process.env.SMTP_FROM?.trim() || user || "noreply@localhost";
  if (!host || !user || !pass) return null;
  return {
    from,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    }),
  };
}

export async function sendOtpEmail(
  toEmail: string,
  code: string,
  purpose: "LOGIN" | "REGISTER"
): Promise<SendOtpResult> {
  const smtp = getSmtpConfig();

  if (smtp) {
    const actionLabel = purpose === "REGISTER" ? "Complete your registration" : "Sign in";

    await smtp.transporter.sendMail({
      from: smtp.from,
      to: toEmail,
      subject: `${code} is your YT Stream Studio verification code`,
      text: `${actionLabel} to YT Stream Studio.\n\nYour 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes.`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="margin-bottom: 8px;">YT Stream Studio</h2>
          <p style="color: #52525b;">${actionLabel} using the 6-digit verification code below:</p>
          <div style="margin: 20px 0; padding: 16px; background: #f4f4f5; border-radius: 10px; font-size: 28px; font-weight: bold; letter-spacing: 6px; text-align: center;">
            ${code}
          </div>
          <p style="color: #71717a; font-size: 13px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
        </div>
      `,
    });

    return { deliveredVia: "smtp" };
  }

  console.info(`[AUTH DEV OTP] ${purpose} code for ${toEmail}: ${code}`);

  const showDevOtp =
    process.env.AUTH_DEV_SHOW_OTP === "true" ||
    process.env.NODE_ENV !== "production";

  return {
    deliveredVia: "dev-preview",
    ...(showDevOtp ? { devOtp: code } : {}),
  };
}

export async function sendPaymentSubmittedAdminEmail(input: {
  adminEmail: string;
  userName: string;
  userEmail: string;
  planTier: string;
  billingCycle: string;
  amountInr: number;
  paymentMethod: string;
  transactionRef: string;
}): Promise<void> {
  const smtp = getSmtpConfig();
  if (!smtp || !input.adminEmail) return;
  try {
    await smtp.transporter.sendMail({
      from: smtp.from,
      to: input.adminEmail,
      subject: `[Action Required] New ${input.planTier} Payment (₹${input.amountInr}) from ${input.userName}`,
      text: `A user submitted a subscription payment for approval:\n\nUser: ${input.userName} (${input.userEmail})\nPlan: ${input.planTier} (${input.billingCycle})\nAmount: ₹${input.amountInr}\nMethod: ${input.paymentMethod}\nTransaction Ref / UTR: ${input.transactionRef}\n\nLog in to Admin > User Access & Payments to approve or reject.`,
    });
  } catch (err) {
    console.warn("Failed to send admin payment alert email:", err);
  }
}

export async function sendPaymentReviewedUserEmail(input: {
  toEmail: string;
  userName: string;
  planTier: string;
  billingCycle: string;
  amountInr: number;
  status: "APPROVED" | "REJECTED";
  notes?: string | null;
  expiresAt?: Date | null;
}): Promise<void> {
  const smtp = getSmtpConfig();
  if (!smtp || !input.toEmail) return;
  try {
    const approved = input.status === "APPROVED";
    await smtp.transporter.sendMail({
      from: smtp.from,
      to: input.toEmail,
      subject: approved
        ? `Your ${input.planTier} Plan is Active — YT Stream Studio`
        : `Payment Update (${input.planTier}) — YT Stream Studio`,
      text: approved
        ? `Hi ${input.userName},\n\nYour ${input.planTier} (${input.billingCycle}) payment of ₹${input.amountInr} has been approved! Your Live Streaming workspace is now active${input.expiresAt ? ` until ${input.expiresAt.toDateString()}` : ""
        }.${input.notes ? `\n\nAdmin note: ${input.notes}` : ""}`
        : `Hi ${input.userName},\n\nYour ${input.planTier} (${input.billingCycle}) payment of ₹${input.amountInr} was not approved.${input.notes ? `\nReason: ${input.notes}` : ""
        }\n\nIf you believe this is an error, please reply or submit the correct UTR / Transaction ID.`,
    });
  } catch (err) {
    console.warn("Failed to send user payment status email:", err);
  }
}
