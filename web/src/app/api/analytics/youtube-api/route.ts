import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  checkOfficialKeywordRank,
  compareTwoChannels,
  discoverChannelCompetitors,
  fetchChannelRelatedTrending,
  fetchChannelSnapshot,
  fetchKeywordOpportunity,
  fetchOfficialComments,
  fetchTrendingVideos,
  testYoutubeApiKey,
} from "@/lib/youtube-api";

export const dynamic = "force-dynamic";

function resolveApiKey(req: NextRequest, bodyKey?: unknown): string {
  const fromHeader = (req.headers.get("x-youtube-api-key") || "").trim();
  const fromBody = typeof bodyKey === "string" ? bodyKey.trim() : "";
  const fromEnv = (process.env.YOUTUBE_API_KEY || "").trim();
  return fromHeader || fromBody || fromEnv;
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`ytapi:${user.id}`, 30, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `YouTube API request limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const apiKey = resolveApiKey(req, body.apiKey);
    if (!apiKey || apiKey.length < 20) {
      return NextResponse.json(
        { error: "Please enter a valid YouTube Data API v3 key." },
        { status: 400 }
      );
    }

    const action = String(body.action || "test");

    if (action === "test") {
      const result = await testYoutubeApiKey(apiKey);
      return NextResponse.json(result);
    }

    if (action === "channel") {
      const channelInput = String(body.channelInput || "").trim();
      if (!channelInput) {
        return NextResponse.json({ error: "Enter a channel @handle or URL." }, { status: 400 });
      }
      const maxVideos = Math.min(50, Math.max(5, Number(body.maxVideos || 25)));
      const snapshot = await fetchChannelSnapshot(apiKey, channelInput, maxVideos);
      return NextResponse.json(snapshot);
    }

    if (action === "keyword") {
      const keyword = String(body.keyword || "").trim();
      if (keyword.length < 2) {
        return NextResponse.json({ error: "Enter a target keyword." }, { status: 400 });
      }
      const regionCode = String(body.regionCode || "IN").toUpperCase().slice(0, 2);
      const data = await fetchKeywordOpportunity(apiKey, keyword, regionCode);
      return NextResponse.json(data);
    }

    if (action === "rank") {
      const videoInput = String(body.videoInput || "").trim();
      const keyword = String(body.keyword || "").trim();
      if (!videoInput || keyword.length < 2) {
        return NextResponse.json({ error: "Provide a video URL/ID and keyword." }, { status: 400 });
      }
      const result = await checkOfficialKeywordRank(apiKey, videoInput, keyword);
      return NextResponse.json(result);
    }

    if (action === "trending") {
      const regionCode = String(body.regionCode || "IN").toUpperCase().slice(0, 2);
      const categoryId = String(body.categoryId || "10").replace(/\D/g, "") || "10";
      const videos = await fetchTrendingVideos(apiKey, regionCode, categoryId);
      return NextResponse.json({ videos, regionCode, categoryId });
    }

    if (action === "comments") {
      const videoInput = String(body.videoInput || "").trim();
      if (!videoInput) {
        return NextResponse.json({ error: "Enter a YouTube video URL or ID." }, { status: 400 });
      }
      const analysis = await fetchOfficialComments(apiKey, videoInput, 50);
      return NextResponse.json(analysis);
    }

    if (action === "compare") {
      const ownInput = String(body.ownInput || "").trim();
      const competitorInput = String(body.competitorInput || "").trim();
      if (!ownInput || !competitorInput) {
        return NextResponse.json(
          { error: "Enter both your channel and a competitor channel." },
          { status: 400 }
        );
      }
      const result = await compareTwoChannels(apiKey, ownInput, competitorInput);
      return NextResponse.json(result);
    }

    if (action === "discover_competitors") {
      const ownChannelId = String(body.ownChannelId || "").trim();
      const nicheKeywords = Array.isArray(body.nicheKeywords)
        ? body.nicheKeywords.map((k) => String(k)).slice(0, 5)
        : [];
      const competitors = await discoverChannelCompetitors(
        apiKey,
        ownChannelId,
        nicheKeywords
      );
      return NextResponse.json({ competitors });
    }

    if (action === "niche_trending") {
      const nicheKeywords = Array.isArray(body.nicheKeywords)
        ? body.nicheKeywords.map((k) => String(k)).slice(0, 5)
        : [];
      const regionCode = String(body.regionCode || "IN").toUpperCase().slice(0, 2);
      const data = await fetchChannelRelatedTrending(apiKey, nicheKeywords, regionCode);
      return NextResponse.json(data);
    }

    return NextResponse.json({ error: "Unknown YouTube API action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "YouTube API request failed." },
      { status: 400 }
    );
  }
}
