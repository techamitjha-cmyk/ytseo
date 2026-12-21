import { assertTextClean, inspectYoutubeWatchSafety } from "./moderation";

export const MAX_BROADCAST_VIDEOS = 3;

export interface YoutubePreview {
  videoId: string;
  canonicalUrl: string;
  title: string;
  authorName: string | null;
  thumbnailUrl: string;
  count?: number;
  urls?: string[];
  fromPlaylist?: boolean;
  playlistTitle?: string | null;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

export function extractYoutubePlaylistId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (!YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    if (parsed.hostname.toLowerCase().includes("youtu.be")) {
      return null;
    }
    const listParam = parsed.searchParams.get("list");
    if (!listParam || !/^[a-zA-Z0-9_-]{10,64}$/.test(listParam)) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    if (cleanPath === "/playlist" || !parsed.searchParams.get("v")) {
      return listParam;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractYoutubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (!YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }

    if (parsed.hostname.toLowerCase().includes("youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    const vParam = parsed.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return vParam;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    if (
      segments.length >= 2 &&
      ["shorts", "live", "embed", "v"].includes(segments[0]) &&
      /^[a-zA-Z0-9_-]{11}$/.test(segments[1])
    ) {
      return segments[1];
    }

    return null;
  } catch {
    return null;
  }
}

export function parseYoutubeUrlList(rawInput: string): string[] {
  const parts = rawInput
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error("Please paste at least one valid YouTube video URL");
  }
  if (parts.length > MAX_BROADCAST_VIDEOS) {
    throw new Error(
      `Maximum ${MAX_BROADCAST_VIDEOS} comma-separated video URLs allowed per broadcast`
    );
  }

  const canonicalUrls: string[] = [];
  for (const part of parts) {
    const id = extractYoutubeVideoId(part);
    if (!id) {
      throw new Error(`Invalid YouTube video URL: ${part}`);
    }
    canonicalUrls.push(`https://www.youtube.com/watch?v=${id}`);
  }
  return canonicalUrls;
}

async function fetchPlaylistFirstThree(playlistId: string): Promise<{
  urls: string[];
  playlistTitle: string | null;
}> {
  const playlistUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`;
  let html = "";
  try {
    const res = await fetch(playlistUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    html = await res.text();
  } catch {
    throw new Error(
      "Could not fetch that YouTube playlist. Make sure it is public or paste up to 3 comma-separated video URLs."
    );
  }

  const ids: string[] = [];
  const seen = new Set<string>();
  const rendererRegex =
    /"playlist(?:Panel)?VideoRenderer"\s*:\s*\{\s*"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/g;
  let match: RegExpExecArray | null;
  while ((match = rendererRegex.exec(html)) !== null) {
    const id = match[1];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
      if (ids.length >= MAX_BROADCAST_VIDEOS) break;
    }
  }

  if (ids.length === 0) {
    throw new Error(
      "No playable videos found in that playlist (or playlist is private). Paste up to 3 comma-separated video URLs instead."
    );
  }

  const ogMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);
  const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
  const rawTitle = ogMatch?.[1] || titleTagMatch?.[1]?.replace(/\s*-\s*YouTube\s*$/i, "") || null;
  const playlistTitle = rawTitle ? decodeBasicHtmlEntities(rawTitle.trim()) : null;

  return {
    urls: ids.map((id) => `https://www.youtube.com/watch?v=${id}`),
    playlistTitle,
  };
}

export async function resolveBroadcastUrls(rawInput: string): Promise<{
  urls: string[];
  fromPlaylist: boolean;
  playlistTitle: string | null;
}> {
  const parts = rawInput
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error(
      `Please paste up to ${MAX_BROADCAST_VIDEOS} comma-separated video URLs or 1 playlist URL`
    );
  }

  const playlistIds = parts.map((part) => extractYoutubePlaylistId(part));
  const hasPlaylist = playlistIds.some((id) => id !== null);

  if (hasPlaylist) {
    if (parts.length > 1) {
      throw new Error(
        `Paste 1 playlist URL alone (first ${MAX_BROADCAST_VIDEOS} videos will be streamed), or paste up to ${MAX_BROADCAST_VIDEOS} comma-separated video URLs`
      );
    }
    const { urls, playlistTitle } = await fetchPlaylistFirstThree(playlistIds[0]!);
    return { urls, fromPlaylist: true, playlistTitle };
  }

  if (parts.length > MAX_BROADCAST_VIDEOS) {
    throw new Error(
      `Maximum ${MAX_BROADCAST_VIDEOS} comma-separated video URLs allowed per broadcast`
    );
  }

  const canonicalUrls: string[] = [];
  for (const part of parts) {
    const id = extractYoutubeVideoId(part);
    if (!id) {
      throw new Error(`Invalid YouTube URL: ${part}`);
    }
    canonicalUrls.push(`https://www.youtube.com/watch?v=${id}`);
  }

  return {
    urls: canonicalUrls,
    fromPlaylist: false,
    playlistTitle: null,
  };
}

export async function fetchYoutubePreview(rawUrl: string): Promise<YoutubePreview> {
  const { urls, fromPlaylist, playlistTitle } = await resolveBroadcastUrls(rawUrl);
  if (playlistTitle) {
    assertTextClean([{ label: "Playlist title", value: playlistTitle }]);
  }

  const firstUrl = urls[0];
  const videoId = extractYoutubeVideoId(firstUrl)!;

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const fallbackThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  let title = `YouTube Video (${videoId})`;
  let authorName: string | null = null;
  let thumbnailUrl = fallbackThumb;

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      title = data.title || title;
      authorName = data.author_name ?? null;
      thumbnailUrl = data.thumbnail_url || fallbackThumb;
    }
  } catch {
    // Fall back to default metadata if oEmbed is unreachable
  }

  // Inspect every queued video for age restriction, family-safety, or offensive metadata
  await Promise.all(
    urls.map((url, idx) => {
      const id = extractYoutubeVideoId(url);
      if (!id) return Promise.resolve();
      return inspectYoutubeWatchSafety(id, idx === 0 ? title : null);
    })
  );

  return {
    videoId,
    canonicalUrl,
    title,
    authorName,
    thumbnailUrl,
    count: urls.length,
    urls,
    fromPlaylist,
    playlistTitle,
  };
}
