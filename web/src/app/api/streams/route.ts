import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { encryptStreamKey } from "@/lib/crypto";
import { assertTextClean } from "@/lib/moderation";
import { prisma } from "@/lib/prisma";
import { startWorkerStream } from "@/lib/worker-client";
import { fetchYoutubePreview, MAX_BROADCAST_VIDEOS } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const FREE_TRIAL_DURATION_HOURS = Number((4 / 60).toFixed(4));

const destinationInputSchema = z.object({
  platform: z.enum(["youtube", "facebook", "twitch"]),
  rtmpUrl: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith("rtmp://") || val.startsWith("rtmps://"),
      "RTMP URL must start with rtmp:// or rtmps://"
    ),
  streamKey: z.string().trim().max(200).optional().default(""),
});

const createStreamSchema = z.object({
  youtubeUrl: z.string().trim().min(1, "At least one YouTube URL is required"),
  title: z.string().trim().max(150).optional(),
  rtmpUrl: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith("rtmp://") || val.startsWith("rtmps://"),
      "RTMP URL must start with rtmp:// or rtmps://"
    )
    .optional(),
  streamKey: z.string().trim().max(200).optional(),
  destinations: z.array(destinationInputSchema).max(3).optional(),
  loop: z.boolean().default(true),
  resolution: z.enum(["480p", "720p", "1080p"]).default("720p"),
  bitrateKbps: z.number().int().min(500).max(12000).optional(),
  durationHours: z.number().min(0.05).max(168).nullable().optional(),
  scheduledStartAt: z.string().trim().nullable().optional(),
  watermarkData: z
    .string()
    .max(680000, "Watermark image must be under 450 KB")
    .nullable()
    .optional(),
  watermarkPos: z
    .enum(["top-left", "top-right", "bottom-left", "bottom-right"])
    .default("top-right"),
  tickerText: z
    .string()
    .trim()
    .max(300, "Scrolling ticker text must be 300 characters or fewer")
    .nullable()
    .optional(),
  tickerColor: z
    .enum(["#dc2626", "#111827", "#b45309", "#1d4ed8"])
    .default("#dc2626"),
  tickerSpeed: z.number().int().min(40).max(200).default(90),
  tickerLive: z.boolean().default(false),
  autoStart: z.boolean().default(true),
});

const safeSelect = {
  id: true,
  userId: true,
  title: true,
  youtubeUrl: true,
  youtubeUrls: true,
  youtubeVideoId: true,
  thumbnailUrl: true,
  rtmpUrl: true,
  streamKeyLast4: true,
  destinationsJson: true,
  loop: true,
  resolution: true,
  bitrateKbps: true,
  durationHours: true,
  scheduledStartAt: true,
  scheduledEndAt: true,
  watermarkPos: true,
  tickerText: true,
  tickerColor: true,
  tickerSpeed: true,
  tickerLive: true,
  status: true,
  workerPid: true,
  errorMessage: true,
  startedAt: true,
  endedAt: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
};

function sanitizeStreamRow<
  T extends { destinationsJson?: unknown; watermarkPos?: string | null }
>(row: T) {
  const rawDests = Array.isArray(row.destinationsJson)
    ? (row.destinationsJson as Array<{
        platform?: string;
        rtmpUrl?: string;
        keyLast4?: string;
      }>)
    : [];
  const destinations = rawDests.map((d) => ({
    platform: d.platform || "youtube",
    rtmpUrl: d.rtmpUrl || "",
    keyLast4: d.keyLast4 || "****",
  }));
  const rest = { ...row } as Record<string, unknown>;
  delete rest.destinationsJson;
  return {
    ...rest,
    destinations,
  };
}

function defaultBitrate(res: "480p" | "720p" | "1080p"): number {
  if (res === "1080p") return 4500;
  if (res === "480p") return 1500;
  return 3000;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const streams = await prisma.streamJob.findMany({
    where: user.role === "ADMIN" ? undefined : { userId: user.id },
    select: safeSelect,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ streams: streams.map(sanitizeStreamRow) });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const hasPaidStreaming = canUserAccessPage(user, "live-stream");

    const body = await req.json();
    const parsed = createStreamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const activeDests = (
      input.destinations && input.destinations.length > 0
        ? input.destinations
        : input.streamKey
        ? [
            {
              platform: "youtube" as const,
              rtmpUrl: input.rtmpUrl || "rtmp://a.rtmp.youtube.com/live2",
              streamKey: input.streamKey,
            },
          ]
        : []
    ).filter((d) => d.streamKey.trim().length > 0);

    if (activeDests.length === 0) {
      return NextResponse.json(
        {
          error:
            "Enter at least one Stream Key (YouTube Live, Facebook Live, or Twitch / Custom).",
        },
        { status: 400 }
      );
    }

    for (const d of activeDests) {
      if (d.streamKey.trim().length < 4) {
        return NextResponse.json(
          { error: `Invalid stream key for ${d.platform} (minimum 4 characters).` },
          { status: 400 }
        );
      }
    }

    if (!hasPaidStreaming && activeDests.length > 1) {
      return NextResponse.json(
        {
          error:
            "Free Plan allows 1 destination only. Upgrade to Diamond via UPI or PayPal to simulcast to YouTube, Facebook & Twitch together.",
        },
        { status: 403 }
      );
    }

    if (
      hasPaidStreaming &&
      user.role !== "ADMIN" &&
      user.planTier === "GOLD" &&
      activeDests.length > 1
    ) {
      return NextResponse.json(
        {
          error:
            "Gold Plan supports 1 destination at a time. Upgrade to Diamond to stream to YouTube, Facebook & Twitch simultaneously.",
        },
        { status: 403 }
      );
    }

    if (input.watermarkData) {
      const validImg = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
        input.watermarkData
      );
      if (!validImg) {
        return NextResponse.json(
          { error: "Watermark must be a valid PNG, JPG, or WebP image." },
          { status: 400 }
        );
      }
    }

    let scheduledStartAt: Date | null = null;
    if (input.scheduledStartAt) {
      const dt = new Date(input.scheduledStartAt);
      if (Number.isNaN(dt.getTime())) {
        return NextResponse.json(
          { error: "Invalid schedule date/time" },
          { status: 400 }
        );
      }
      if (dt.getTime() > Date.now() + 15000) {
        scheduledStartAt = dt;
      }
    }

    if (input.title || input.tickerText) {
      assertTextClean([
        { label: "Stream title", value: input.title },
        { label: "Scrolling ticker text", value: input.tickerText },
      ]);
    }

    if (!hasPaidStreaming) {
      const existingCount = await prisma.streamJob.count({
        where: { userId: user.id },
      });
      if (existingCount >= 1) {
        return NextResponse.json(
          {
            error:
              "Free Plan allows 1 live stream (1 video for 4 minutes). Upgrade to Gold or Diamond via UPI or PayPal for more streams.",
          },
          { status: 403 }
        );
      }
      if (input.resolution === "1080p") {
        return NextResponse.json(
          {
            error:
              "Free Plan supports up to 720p HD. Choose 480p/720p or upgrade to Diamond for 1080p Full HD.",
          },
          { status: 403 }
        );
      }
    }

    if (input.autoStart && user.role !== "ADMIN") {
      const activeCount = await prisma.streamJob.count({
        where: {
          userId: user.id,
          status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] },
        },
      });
      if (activeCount >= user.maxStreams) {
        return NextResponse.json(
          {
            error: `Active stream limit reached (max ${user.maxStreams} concurrent stream(s) for your account).`,
          },
          { status: 403 }
        );
      }
    }

    const preview = await fetchYoutubePreview(input.youtubeUrl);
    const urls = (
      preview.urls && preview.urls.length > 0 ? preview.urls : [preview.canonicalUrl]
    ).slice(0, MAX_BROADCAST_VIDEOS);

    if (!hasPaidStreaming && (preview.fromPlaylist || urls.length > 1)) {
      return NextResponse.json(
        {
          error:
            "Free Plan allows 1 single YouTube video URL (4 minutes max). Upgrade to Gold or Diamond for playlists and multi-video streams.",
        },
        { status: 403 }
      );
    }

    const primaryDest = activeDests[0];
    const streamKeyEncrypted = encryptStreamKey(primaryDest.streamKey.trim());
    const streamKeyLast4 = primaryDest.streamKey.trim().slice(-4);
    const destinationsJson = activeDests.map((d) => {
      const rawKey = d.streamKey.trim();
      return {
        platform: d.platform,
        rtmpUrl: d.rtmpUrl.trim(),
        keyEncrypted: encryptStreamKey(rawKey),
        keyLast4: rawKey.slice(-4),
      };
    });
    const bitrateKbps = input.bitrateKbps ?? defaultBitrate(input.resolution);
    const baseTitle =
      preview.fromPlaylist && preview.playlistTitle ? preview.playlistTitle : preview.title;
    const defaultTitle =
      urls.length > 1 ? `${baseTitle} (${urls.length} videos)` : baseTitle;
    const effectiveDurationHours = hasPaidStreaming
      ? input.loop
        ? input.durationHours ?? null
        : null
      : FREE_TRIAL_DURATION_HOURS;

    const initialStatus = scheduledStartAt
      ? "SCHEDULED"
      : input.autoStart
      ? "PREPARING"
      : "IDLE";

    const job = await prisma.streamJob.create({
      data: {
        userId: user.id,
        title: input.title || defaultTitle,
        youtubeUrl: preview.canonicalUrl,
        youtubeUrls: urls,
        youtubeVideoId: preview.videoId,
        thumbnailUrl: preview.thumbnailUrl,
        rtmpUrl: primaryDest.rtmpUrl.trim(),
        streamKeyEncrypted,
        streamKeyLast4,
        destinationsJson,
        loop: input.loop,
        resolution: input.resolution,
        bitrateKbps,
        durationHours: effectiveDurationHours,
        scheduledStartAt,
        watermarkData: input.watermarkData || null,
        watermarkPos: input.watermarkPos,
        tickerText: input.tickerText?.trim() || null,
        tickerColor: input.tickerColor,
        tickerSpeed: input.tickerSpeed,
        tickerLive: input.tickerLive,
        status: initialStatus,
      },
      select: safeSelect,
    });

    if (initialStatus === "PREPARING") {
      try {
        await startWorkerStream(job.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to reach streaming worker";
        const failed = await prisma.streamJob.update({
          where: { id: job.id },
          data: { status: "ERROR", errorMessage: msg },
          select: safeSelect,
        });
        return NextResponse.json(
          { stream: sanitizeStreamRow(failed), warning: msg },
          { status: 201 }
        );
      }
    }

    return NextResponse.json({ stream: sanitizeStreamRow(job) }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create stream";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
