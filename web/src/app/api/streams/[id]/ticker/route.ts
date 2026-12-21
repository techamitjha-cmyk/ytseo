import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { assertTextClean } from "@/lib/moderation";
import { prisma } from "@/lib/prisma";
import { updateLiveTickerOnWorker } from "@/lib/worker-client";

const updateTickerSchema = z.object({
  tickerText: z
    .string()
    .trim()
    .max(300, "Scrolling ticker text must be 300 characters or fewer")
    .nullable()
    .optional(),
  tickerColor: z
    .enum(["#dc2626", "#111827", "#b45309", "#1d4ed8"])
    .optional(),
  tickerSpeed: z.number().int().min(40).max(200).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const existing = await prisma.streamJob.findFirst({
      where: user.role === "ADMIN" ? { id } : { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Stream job not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateTickerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid ticker payload" },
        { status: 400 }
      );
    }

    const nextText =
      parsed.data.tickerText === undefined
        ? existing.tickerText
        : parsed.data.tickerText?.trim() || null;
    const nextColor = parsed.data.tickerColor ?? existing.tickerColor;
    const nextSpeed = parsed.data.tickerSpeed ?? existing.tickerSpeed;

    if (nextText) {
      assertTextClean([{ label: "Scrolling ticker text", value: nextText }]);
    }

    if (existing.status === "LIVE" && !existing.tickerLive) {
      return NextResponse.json(
        {
          error:
            "This broadcast did not enable Live Ticker Control before going live. Stop and start a broadcast with Live Ticker Control checked to edit while on air.",
        },
        { status: 400 }
      );
    }

    if (existing.status === "LIVE" && existing.tickerLive) {
      await updateLiveTickerOnWorker(id, {
        tickerText: nextText,
        tickerColor: nextColor,
        tickerSpeed: nextSpeed,
      });
    }

    const updated = await prisma.streamJob.update({
      where: { id },
      data: {
        tickerText: nextText,
        tickerColor: nextColor,
        tickerSpeed: nextSpeed,
      },
      select: {
        id: true,
        tickerText: true,
        tickerColor: true,
        tickerSpeed: true,
        tickerLive: true,
      },
    });

    return NextResponse.json({ ok: true, ticker: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update live ticker";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
