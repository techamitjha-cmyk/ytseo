"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  Check,
  Copy,
  Flame,
  Loader2,
  Lock,
  MessageSquare,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildVideoFixPackage,
  extractNicheKeywords,
  type ChannelComparisonResult,
  type DiscoveredCompetitor,
  type KeywordOpportunityResult,
  type OfficialCommentAnalysis,
  type OfficialRankResult,
  type YoutubeChannelSnapshot,
  type YoutubeVideoMetric,
} from "@/lib/youtube-api";

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtDur(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${mins}:${String(s).padStart(2, "0")}`;
}

export default function YoutubeApiProPanel({
  apiKey,
  defaultChannelHint = "",
}: {
  apiKey: string;
  defaultChannelHint?: string;
}) {
  const [section, setSection] = useState<
    "channel" | "keyword" | "compare" | "trending" | "rank_comments"
  >("channel");
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Slide-over Sidesheet state for fixing any video's SEO!
  const [selectedFixVideo, setSelectedFixVideo] = useState<YoutubeVideoMetric | null>(null);

  // 1. Channel Snapshot & Blueprint
  const [channelInput, setChannelInput] = useState(defaultChannelHint);
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [autoLoadingStatus, setAutoLoadingStatus] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<YoutubeChannelSnapshot | null>(null);
  const autoLoadedRef = useRef(false);

  // 2. Keyword Opportunity
  const [keyword, setKeyword] = useState("");
  const [kwRegion, setKwRegion] = useState("IN");
  const [loadingKw, setLoadingKw] = useState(false);
  const [kwResult, setKwResult] = useState<KeywordOpportunityResult | null>(null);

  // 3. Channel vs Competitor Matrix + Auto-Discovery
  const [ownComp, setOwnComp] = useState(defaultChannelHint);
  const [rivalComp, setRivalComp] = useState("");
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredCompetitor[]>([]);
  const [loadingComp, setLoadingComp] = useState(false);
  const [compResult, setCompResult] = useState<ChannelComparisonResult | null>(null);

  // 4. Trending Waves (Channel-Related by default!)
  const [trendMode, setTrendMode] = useState<"niche" | "general">("niche");
  const [trendKeyword, setTrendKeyword] = useState("");
  const [trendRegion, setTrendRegion] = useState("IN");
  const [trendCat, setTrendCat] = useState("10");
  const [loadingTrend, setLoadingTrend] = useState(false);
  const [trendQueryUsed, setTrendQueryUsed] = useState<string | null>(null);
  const [trendingVideos, setTrendingVideos] = useState<YoutubeVideoMetric[]>([]);

  // 5. Rank Check & Comments (auto-linked to loaded channel videos!)
  const [rankVideo, setRankVideo] = useState("");
  const [rankKw, setRankKw] = useState("");
  const [loadingRank, setLoadingRank] = useState(false);
  const [rankRes, setRankRes] = useState<OfficialRankResult | null>(null);

  const [commentVideo, setCommentVideo] = useState("");
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsRes, setCommentsRes] = useState<OfficialCommentAnalysis | null>(null);

  // Smart niche keywords derived directly from the user's loaded channel!
  const nicheKeywords = useMemo(
    () => (snapshot ? extractNicheKeywords(snapshot.videos, 10) : []),
    [snapshot]
  );

  // Set of all existing tags across the user's loaded videos (for Old vs New comparison!)
  const ownTagSet = useMemo(() => {
    const s = new Set<string>();
    if (!snapshot) return s;
    for (const v of snapshot.videos) {
      for (const t of v.tags) {
        s.add(t.trim().toLowerCase());
      }
    }
    return s;
  }, [snapshot]);

  // Auto-populate inputs whenever a channel snapshot loads
  useEffect(() => {
    if (!snapshot) return;
    const chRef = snapshot.channel.handle || snapshot.channel.channelId;
    if (chRef) setOwnComp(chRef);
    const firstVid = snapshot.videos[0];
    if (firstVid) {
      if (!rankVideo) setRankVideo(firstVid.videoId);
      if (!commentVideo) setCommentVideo(firstVid.videoId);
    }
    const kwList = extractNicheKeywords(snapshot.videos, 6);
    if (kwList[0]) {
      if (!keyword) setKeyword(kwList[0]);
      if (!trendKeyword) setTrendKeyword(kwList[0]);
      if (!rankKw) setRankKw(kwList[0]);
    }
  }, [snapshot]);

  const selectedRankVideoObj = useMemo(
    () => snapshot?.videos.find((v) => v.videoId === rankVideo) || null,
    [snapshot, rankVideo]
  );

  const rankVideoKwChips = useMemo(() => {
    if (!selectedRankVideoObj) return nicheKeywords.slice(0, 6);
    return extractNicheKeywords([selectedRankVideoObj], 6);
  }, [selectedRankVideoObj, nicheKeywords]);

  async function apiCall<T>(payload: Record<string, unknown>): Promise<T> {
    setError(null);
    const res = await fetch("/api/analytics/youtube-api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-youtube-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1600);
    } catch {
      // ignore
    }
  }

  async function runAutoLoadAll(targetChannel: string) {
    const cleanCh = targetChannel.trim();
    if (!cleanCh) return;
    setChannelInput(cleanCh);
    setLoadingChannel(true);
    setAutoLoadingStatus("Loading live channel stats & videos…");
    try {
      const snap = await apiCall<YoutubeChannelSnapshot>({
        action: "channel",
        channelInput: cleanCh,
        maxVideos: 25,
      });
      setSnapshot(snap);
      try {
        window.localStorage.setItem("yt_stream_api_pro_channel", cleanCh);
      } catch {
        // ignore
      }

      const kws = extractNicheKeywords(snap.videos, 8);
      const topKw = kws[0];
      if (!topKw) {
        setAutoLoadingStatus(null);
        return;
      }

      setAutoLoadingStatus(
        "Auto-analyzing keyword opportunity, competitors & niche trends…"
      );

      const [kwSettled, compSettled, trendSettled] = await Promise.allSettled([
        apiCall<KeywordOpportunityResult>({
          action: "keyword",
          keyword: topKw,
          regionCode: kwRegion,
        }),
        apiCall<{ competitors: DiscoveredCompetitor[] }>({
          action: "discover_competitors",
          ownChannelId: snap.channel.channelId,
          nicheKeywords: kws.slice(0, 3),
        }),
        apiCall<{ queryUsed: string; videos: YoutubeVideoMetric[] }>({
          action: "niche_trending",
          nicheKeywords: kws.slice(0, 3),
          regionCode: trendRegion,
        }),
      ]);

      if (kwSettled.status === "fulfilled") {
        setKeyword(topKw);
        setKwResult(kwSettled.value);
      }
      if (compSettled.status === "fulfilled") {
        setDiscovered(compSettled.value.competitors || []);
      }
      if (trendSettled.status === "fulfilled") {
        setTrendKeyword(trendSettled.value.queryUsed || topKw);
        setTrendQueryUsed(trendSettled.value.queryUsed || topKw);
        setTrendingVideos(trendSettled.value.videos || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load channel data.");
    } finally {
      setLoadingChannel(false);
      setAutoLoadingStatus(null);
    }
  }

  // Auto-load everything ONCE when API Pro mounts with a remembered or audited channel!
  useEffect(() => {
    if (autoLoadedRef.current || !apiKey) return;
    let remembered = "";
    try {
      remembered = window.localStorage.getItem("yt_stream_api_pro_channel") || "";
    } catch {
      remembered = "";
    }
    const initialCh = (remembered || defaultChannelHint || "").trim();
    if (initialCh) {
      autoLoadedRef.current = true;
      setChannelInput(initialCh);
      void runAutoLoadAll(initialCh);
    }
  }, [apiKey, defaultChannelHint]);

  async function handleChannelLoad(e: React.FormEvent) {
    e.preventDefault();
    await runAutoLoadAll(channelInput);
  }

  async function runKeywordScore(targetKw: string) {
    const clean = targetKw.trim();
    if (clean.length < 2) return;
    setKeyword(clean);
    setLoadingKw(true);
    try {
      const data = await apiCall<KeywordOpportunityResult>({
        action: "keyword",
        keyword: clean,
        regionCode: kwRegion,
      });
      setKwResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Keyword lookup failed.");
    } finally {
      setLoadingKw(false);
    }
  }

  async function handleDiscoverCompetitors() {
    if (!snapshot) {
      setError("Load your channel stats in 'Channel & Blueprint' first so we can find your real competitors.");
      return;
    }
    setDiscovering(true);
    try {
      const data = await apiCall<{ competitors: DiscoveredCompetitor[] }>({
        action: "discover_competitors",
        ownChannelId: snapshot.channel.channelId,
        nicheKeywords,
      });
      setDiscovered(data.competitors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Competitor discovery failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function runCompare(rivalOverride?: string) {
    const rival = (rivalOverride ?? rivalComp).trim();
    if (!ownComp.trim() || !rival) {
      setError("Enter both your channel and a competitor channel.");
      return;
    }
    setRivalComp(rival);
    setLoadingComp(true);
    try {
      const data = await apiCall<ChannelComparisonResult>({
        action: "compare",
        ownInput: ownComp,
        competitorInput: rival,
      });
      setCompResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Channel comparison failed.");
    } finally {
      setLoadingComp(false);
    }
  }

  async function handleLoadTrending(overrideKw?: string) {
    setLoadingTrend(true);
    try {
      if (trendMode === "niche") {
        const kw = (overrideKw ?? trendKeyword).trim();
        const kwList = kw ? [kw, ...nicheKeywords.filter((k) => k !== kw)] : nicheKeywords;
        const data = await apiCall<{ queryUsed: string; videos: YoutubeVideoMetric[] }>({
          action: "niche_trending",
          nicheKeywords: kwList,
          regionCode: trendRegion,
        });
        setTrendQueryUsed(data.queryUsed);
        setTrendingVideos(data.videos || []);
      } else {
        const data = await apiCall<{ videos: YoutubeVideoMetric[] }>({
          action: "trending",
          regionCode: trendRegion,
          categoryId: trendCat,
        });
        setTrendQueryUsed(null);
        setTrendingVideos(data.videos || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trending videos.");
    } finally {
      setLoadingTrend(false);
    }
  }

  async function runRankCheck(videoOverride?: string, kwOverride?: string) {
    const vid = (videoOverride ?? rankVideo).trim();
    const kw = (kwOverride ?? rankKw).trim();
    if (!vid || kw.length < 2) {
      setError("Select a video and enter a keyword.");
      return;
    }
    setRankVideo(vid);
    setRankKw(kw);
    setLoadingRank(true);
    try {
      const data = await apiCall<OfficialRankResult>({
        action: "rank",
        videoInput: vid,
        keyword: kw,
      });
      setRankRes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rank check failed.");
    } finally {
      setLoadingRank(false);
    }
  }

  async function runComments(videoOverride?: string) {
    const vid = (videoOverride ?? commentVideo).trim();
    if (!vid) {
      setError("Select or paste a video.");
      return;
    }
    setCommentVideo(vid);
    setLoadingComments(true);
    try {
      const data = await apiCall<OfficialCommentAnalysis>({
        action: "comments",
        videoInput: vid,
      });
      setCommentsRes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comment fetch failed.");
    } finally {
      setLoadingComments(false);
    }
  }

  const fixPackage = useMemo(
    () =>
      selectedFixVideo
        ? buildVideoFixPackage(
            selectedFixVideo,
            snapshot?.videos || [],
            snapshot?.channel.title || ""
          )
        : null,
    [selectedFixVideo, snapshot]
  );

  // Old vs New keyword breakdown for Keyword Opportunity tab
  const oldVsNewKeywords = useMemo(() => {
    if (!kwResult) return null;
    const newAdd = kwResult.commonTags.filter((t) => !ownTagSet.has(t.tag.toLowerCase()));
    const alreadyUsed = kwResult.commonTags.filter((t) => ownTagSet.has(t.tag.toLowerCase()));
    const oldOnly = Array.from(ownTagSet)
      .filter((t) => !kwResult.commonTags.some((ct) => ct.tag.toLowerCase() === t))
      .slice(0, 12);
    return { newAdd, alreadyUsed, oldOnly };
  }, [kwResult, ownTagSet]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation for unlocked YouTube API Pro sections */}
      <div className="studio-subcard flex flex-wrap gap-1.5 rounded-2xl border p-1.5">
        {(
          [
            { id: "channel", label: "Channel & Blueprint", icon: Award },
            { id: "keyword", label: "Keyword Opportunity", icon: Target },
            { id: "compare", label: "Channel vs Competitor", icon: Users },
            { id: "trending", label: "Trending Waves", icon: Flame },
            { id: "rank_comments", label: "Rank & Comments", icon: MessageSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                section === item.id
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "studio-muted hover:opacity-80"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. CHANNEL HEALTH & RANKING BLUEPRINT */}
      {section === "channel" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Award className="h-4 w-4 text-emerald-500" />
                Live Channel Health &amp; Ranking Blueprint (Official API)
              </CardTitle>
              <CardDescription>
                Load your channel once to power <strong>all 5 tabs</strong> — click any video&apos;s{" "}
                <strong>SEO score</strong> in the leaderboard below to open the ready-to-paste fix sidesheet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleChannelLoad(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-9">
                  <Label htmlFor="ytapi-ch">Channel @handle, URL, or UC... ID</Label>
                  <Input
                    id="ytapi-ch"
                    value={channelInput}
                    onChange={(e) => setChannelInput(e.target.value)}
                    placeholder="@yourchannel or https://www.youtube.com/@yourchannel"
                    required
                  />
                </div>
                <div className="flex items-end md:col-span-3">
                  <Button type="submit" disabled={loadingChannel} className="w-full">
                    {loadingChannel ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    {snapshot ? "Refresh All Data" : "Auto-Load All"}
                  </Button>
                </div>
              </form>
              {autoLoadingStatus && (
                <p className="studio-muted mt-2.5 flex items-center gap-2 text-xs font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                  {autoLoadingStatus}
                </p>
              )}
            </CardContent>
          </Card>

          {snapshot && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi label="Subscribers" value={snapshot.channel.hiddenSubscriberCount ? "Hidden" : fmtCompact(snapshot.channel.subscriberCount)} sub={snapshot.channel.title} />
                <Kpi label="Total Channel Views" value={fmtCompact(snapshot.channel.viewCount)} sub={`${snapshot.channel.videoCount} total uploads`} />
                <Kpi label="Avg Views (Last 25)" value={fmtCompact(snapshot.summary.avgViews)} sub={`Avg gap: ${snapshot.summary.avgGapDays ?? "—"} days`} />
                <Kpi label="Avg SEO Score" value={`${snapshot.summary.avgSeoScore}/100`} sub={`${snapshot.summary.missingTagsCount} missing tags · ${snapshot.summary.avgLikesPer1k} likes/1K`} />
              </div>

              {/* All-in-One Action Summary: Quick-Win Fixes + Auto-Loaded Insights */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Quick Win Videos to Fix First */}
                <div className="studio-card space-y-2.5 rounded-2xl border p-4">
                  <p className="studio-text text-xs font-bold">
                    Fix These 3 Videos First (Lowest SEO)
                  </p>
                  {[...snapshot.videos]
                    .sort((a, b) => a.seoScore - b.seoScore || b.views - a.views)
                    .slice(0, 3)
                    .map((v) => (
                      <button
                        key={v.videoId}
                        type="button"
                        onClick={() => setSelectedFixVideo(v)}
                        className="studio-subcard flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition hover:border-rose-500/50"
                      >
                        <span className="studio-text line-clamp-1 text-[11px] font-medium">
                          {v.title}
                        </span>
                        <span className="shrink-0 rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-500">
                          {v.seoScore} · Fix
                        </span>
                      </button>
                    ))}
                </div>

                {/* Best Auto-Scored Keyword */}
                <div className="studio-card flex flex-col justify-between space-y-2.5 rounded-2xl border p-4">
                  <div>
                    <p className="studio-text text-xs font-bold">Best Keyword Opportunity</p>
                    {kwResult ? (
                      <div className="mt-2 space-y-1">
                        <p className="studio-text text-sm font-bold text-emerald-500">
                          &quot;{kwResult.keyword}&quot;
                        </p>
                        <p className="studio-muted text-xs">
                          Opportunity: <strong>{kwResult.opportunityScore}/100</strong> ({kwResult.verdict}) · Demand {kwResult.demandScore}
                        </p>
                        <p className="studio-subtle text-[11px]">
                          {kwResult.commonTags.filter((t) => !ownTagSet.has(t.tag.toLowerCase())).length} new keywords to add!
                        </p>
                      </div>
                    ) : (
                      <p className="studio-subtle mt-2 text-xs">
                        {autoLoadingStatus ? "Scoring your top keyword…" : "Click Refresh All Data to score."}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("keyword")}
                    className="studio-subcard studio-text rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-emerald-500/50"
                  >
                    View Old vs New Keywords →
                  </button>
                </div>

                {/* Auto-Discovered Top Competitors */}
                <div className="studio-card flex flex-col justify-between space-y-2.5 rounded-2xl border p-4">
                  <div>
                    <p className="studio-text text-xs font-bold">Top Niche Competitors</p>
                    {discovered.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        {discovered.slice(0, 3).map((c) => (
                          <div key={c.channelId} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="studio-text truncate font-medium">{c.title}</span>
                            <span className="studio-subtle shrink-0 font-mono">
                              {fmtCompact(c.subscriberCount)} subs
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="studio-subtle mt-2 text-xs">
                        {autoLoadingStatus ? "Finding competitors…" : "No competitors loaded yet."}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("compare")}
                    className="studio-subcard studio-text rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-emerald-500/50"
                  >
                    Compare &amp; Steal Missing Tags →
                  </button>
                </div>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Auto-Generated YouTube Ranking Blueprint
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {snapshot.blueprint.map((item, i) => (
                    <div key={i} className="studio-subcard rounded-xl border p-3.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.priority === "HIGH"
                              ? "bg-rose-500/15 text-rose-500"
                              : item.priority === "MEDIUM"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                              : "bg-sky-500/15 text-sky-500"
                          }`}
                        >
                          {item.priority}
                        </span>
                        <span className="studio-text font-bold">{item.area}</span>
                      </div>
                      <p className="studio-text mt-1">{item.action}</p>
                      <p className="studio-muted mt-0.5 text-[11px]">Impact: {item.impact}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <VideoTable
                title="Latest Videos Leaderboard (Click any SEO badge to view ready-to-paste updates →)"
                videos={snapshot.videos.slice(0, 20)}
                onSelectFix={(v) => setSelectedFixVideo(v)}
              />
            </div>
          )}
        </div>
      )}

      {/* 2. KEYWORD OPPORTUNITY SCORER (With Auto-Suggested Channel Keywords + Old vs New!) */}
      {section === "keyword" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4 text-emerald-500" />
                Keyword Demand, Competition &amp; Old vs. New Comparison
              </CardTitle>
              <CardDescription>
                Pick a keyword from your own videos below (or type any topic) to compare your
                existing tags against top-ranking competitor keywords.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runKeywordScore(keyword);
                }}
                className="grid grid-cols-1 gap-3 md:grid-cols-12"
              >
                <div className="space-y-1.5 md:col-span-7">
                  <Label htmlFor="kw-opp">Target Keyword</Label>
                  <Input
                    id="kw-opp"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="e.g. Shiva Stotram 108 times, Morning Mantra"
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="kw-reg">Region</Label>
                  <select
                    id="kw-reg"
                    value={kwRegion}
                    onChange={(e) => setKwRegion(e.target.value)}
                    className="studio-input h-10 w-full rounded-xl border px-3 text-sm"
                  >
                    <option value="IN">India (IN)</option>
                    <option value="US">USA (US)</option>
                    <option value="GB">UK (GB)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="AU">Australia (AU)</option>
                  </select>
                </div>
                <div className="flex items-end md:col-span-3">
                  <Button type="submit" disabled={loadingKw} className="w-full">
                    {loadingKw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />}
                    Score Keyword
                  </Button>
                </div>
              </form>

              {nicheKeywords.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="studio-subtle text-[11px]">Suggested from your videos:</span>
                  {nicheKeywords.slice(0, 7).map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      disabled={loadingKw}
                      onClick={() => void runKeywordScore(kw)}
                      className="studio-subcard studio-muted rounded-full border px-2.5 py-0.5 text-[11px] transition hover:border-emerald-500/50 hover:text-emerald-500"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {kwResult && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi label="Opportunity Score" value={`${kwResult.opportunityScore}/100`} sub={`Verdict: ${kwResult.verdict}`} />
                <Kpi label="Demand Score" value={`${kwResult.demandScore}/100`} sub={`Avg ${fmtCompact(kwResult.avgViews)} views`} />
                <Kpi label="Competition" value={`${kwResult.competitionScore}/100`} sub={`${kwResult.recentUploadPct}% uploaded last 90d`} />
                <Kpi label="Median Velocity" value={`${fmtCompact(kwResult.medianViewsPerDay)}/day`} sub={`Avg length: ${fmtDur(kwResult.avgDurationSec)}`} />
              </div>

              {oldVsNewKeywords && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">Old vs. New Keyword Comparison</CardTitle>
                      {oldVsNewKeywords.newAdd.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              "kw-new-add",
                              oldVsNewKeywords.newAdd.map((t) => t.tag).join(", ")
                            )
                          }
                          className="studio-input inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[10px]"
                        >
                          {copiedKey === "kw-new-add" ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy New Keywords
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="studio-subcard rounded-xl border border-emerald-500/30 p-3">
                      <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        + NEW High-Ranking Keywords to Add ({oldVsNewKeywords.newAdd.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {oldVsNewKeywords.newAdd.length === 0 ? (
                          <span className="studio-subtle text-[11px]">You already cover them all!</span>
                        ) : (
                          oldVsNewKeywords.newAdd.map((t) => (
                            <span key={t.tag} className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              + {t.tag} ({t.count}x)
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="studio-subcard rounded-xl border p-3">
                      <p className="studio-text text-[11px] font-bold">
                        ✓ Already in Your Channel ({oldVsNewKeywords.alreadyUsed.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {oldVsNewKeywords.alreadyUsed.length === 0 ? (
                          <span className="studio-subtle text-[11px]">
                            {snapshot ? "None overlap yet — big opportunity!" : "Load your channel first to compare."}
                          </span>
                        ) : (
                          oldVsNewKeywords.alreadyUsed.map((t) => (
                            <span key={t.tag} className="studio-card studio-text rounded-full border px-2.5 py-0.5 text-[11px]">
                              ✓ {t.tag}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="studio-subcard rounded-xl border p-3">
                      <p className="studio-muted text-[11px] font-bold">
                        Old Tags Not Ranking Here ({oldVsNewKeywords.oldOnly.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {oldVsNewKeywords.oldOnly.length === 0 ? (
                          <span className="studio-subtle text-[11px]">No unused old tags detected.</span>
                        ) : (
                          oldVsNewKeywords.oldOnly.map((t) => (
                            <span key={t} className="studio-card studio-subtle rounded-full border px-2.5 py-0.5 text-[11px]">
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              <VideoTable
                title={`Top 10 Ranking Videos for "${kwResult.keyword}"`}
                videos={kwResult.topVideos}
                onSelectFix={(v) => setSelectedFixVideo(v)}
              />
            </div>
          )}
        </div>
      )}

      {/* 3. CHANNEL VS COMPETITOR MATRIX (With Auto-Discover Competitors!) */}
      {section === "compare" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="h-4 w-4 text-emerald-500" />
                    Auto-Detect Competitors &amp; Channel Matrix
                  </CardTitle>
                  <CardDescription>
                    Let us automatically find your real YouTube competitors from your niche, then
                    compare stats &amp; missing tags in one click.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={discovering}
                  onClick={() => void handleDiscoverCompetitors()}
                >
                  {discovering ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Finding…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-amber-500" />
                      Find My Competitors
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {discovered.length > 0 && (
                <div className="space-y-2">
                  <p className="studio-muted text-[11px] font-semibold uppercase tracking-wider">
                    Detected Real Competitors in Your Niche ({discovered.length})
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {discovered.map((c) => (
                      <div key={c.channelId} className="studio-subcard flex items-center justify-between gap-2.5 rounded-xl border p-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {c.thumbnailUrl && (
                            <img src={c.thumbnailUrl} alt={c.title} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                          )}
                          <div className="min-w-0">
                            <p className="studio-text truncate text-xs font-bold">{c.title}</p>
                            <p className="studio-subtle text-[10px]">
                              {fmtCompact(c.subscriberCount)} subs · {fmtCompact(c.viewCount)} views
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={loadingComp}
                          onClick={() => void runCompare(c.handle || c.channelId)}
                        >
                          Compare
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runCompare();
                }}
                className="grid grid-cols-1 gap-3 md:grid-cols-12"
              >
                <div className="space-y-1.5 md:col-span-5">
                  <Label htmlFor="own-ch">Your Channel (@handle / URL)</Label>
                  <Input id="own-ch" value={ownComp} onChange={(e) => setOwnComp(e.target.value)} placeholder="@yourchannel" required />
                </div>
                <div className="space-y-1.5 md:col-span-5">
                  <Label htmlFor="rival-ch">Competitor Channel (@handle / URL)</Label>
                  <Input id="rival-ch" value={rivalComp} onChange={(e) => setRivalComp(e.target.value)} placeholder="Pick above or enter @competitor" required />
                </div>
                <div className="flex items-end md:col-span-2">
                  <Button type="submit" disabled={loadingComp} className="w-full">
                    {loadingComp ? <Loader2 className="h-4 w-4 animate-spin" /> : "Compare"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {compResult && (
            <div className="space-y-4">
              <div className="pill-ok rounded-xl border p-3 text-xs font-medium">{compResult.summary}</div>
              <Card>
                <CardContent className="overflow-x-auto pt-5">
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead>
                      <tr className="studio-border studio-muted border-b text-[11px] uppercase">
                        <th className="py-2 pr-3">Metric</th>
                        <th className="py-2 pr-3 text-right">{compResult.own.channel.title} (You)</th>
                        <th className="py-2 text-right">{compResult.competitor.channel.title}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/80">
                      <CmpRow label="Subscribers" a={fmtCompact(compResult.own.channel.subscriberCount)} b={fmtCompact(compResult.competitor.channel.subscriberCount)} />
                      <CmpRow label="Total Views" a={fmtCompact(compResult.own.channel.viewCount)} b={fmtCompact(compResult.competitor.channel.viewCount)} />
                      <CmpRow label="Total Videos" a={String(compResult.own.channel.videoCount)} b={String(compResult.competitor.channel.videoCount)} />
                      <CmpRow label="Avg Views (Last 25)" a={fmtCompact(compResult.own.summary.avgViews)} b={fmtCompact(compResult.competitor.summary.avgViews)} />
                      <CmpRow label="Avg Upload Gap" a={`${compResult.own.summary.avgGapDays ?? "—"} days`} b={`${compResult.competitor.summary.avgGapDays ?? "—"} days`} />
                      <CmpRow label="Likes per 1K Views" a={String(compResult.own.summary.avgLikesPer1k)} b={String(compResult.competitor.summary.avgLikesPer1k)} />
                      <CmpRow label="Avg SEO Score" a={`${compResult.own.summary.avgSeoScore}/100`} b={`${compResult.competitor.summary.avgSeoScore}/100`} />
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {compResult.missingTagsFromOwn.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm">Tags Competitor Uses That You&apos;re Missing</CardTitle>
                      <button
                        type="button"
                        onClick={() => void copyText("miss-tags", compResult.missingTagsFromOwn.map((t) => t.tag).join(", "))}
                        className="studio-input inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px]"
                      >
                        {copiedKey === "miss-tags" ? <><Check className="h-3 w-3 text-emerald-500" />Copied</> : <><Copy className="h-3 w-3" />Copy All</>}
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-1.5">
                    {compResult.missingTagsFromOwn.map((t) => (
                      <span key={t.tag} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {t.tag} ({t.count}x)
                      </span>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. TRENDING WAVES (Related to My Channel by Default!) */}
      {section === "trending" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Flame className="h-4 w-4 text-amber-500" />
                    Trending Waves Related to Your Channel
                  </CardTitle>
                  <CardDescription>
                    Shows the fastest-rising videos from the last 30 days inside <strong>your exact niche</strong>{" "}
                    (not random music/movies).
                  </CardDescription>
                </div>
                <div className="studio-subcard inline-flex rounded-xl border p-1">
                  <button
                    type="button"
                    onClick={() => setTrendMode("niche")}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${trendMode === "niche" ? "bg-emerald-600 text-white" : "studio-muted"}`}
                  >
                    My Niche (30d)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendMode("general")}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${trendMode === "general" ? "bg-emerald-600 text-white" : "studio-muted"}`}
                  >
                    General Chart
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                {trendMode === "niche" ? (
                  <div className="space-y-1.5 flex-1 min-w-[220px]">
                    <Label htmlFor="tr-kw">Channel Topic / Niche Keyword</Label>
                    <Input
                      id="tr-kw"
                      value={trendKeyword}
                      onChange={(e) => setTrendKeyword(e.target.value)}
                      placeholder="Auto-filled from your channel (e.g. Shiva Stotram)"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="tr-cat">Category</Label>
                    <select id="tr-cat" value={trendCat} onChange={(e) => setTrendCat(e.target.value)} className="studio-input h-10 rounded-xl border px-3 text-sm">
                      <option value="10">Music / Bhajan / Chants</option>
                      <option value="24">Entertainment</option>
                      <option value="22">People &amp; Blogs</option>
                      <option value="27">Education</option>
                      <option value="1">Film &amp; Animation</option>
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="tr-reg">Region</Label>
                  <select id="tr-reg" value={trendRegion} onChange={(e) => setTrendRegion(e.target.value)} className="studio-input h-10 rounded-xl border px-3 text-sm">
                    <option value="IN">India (IN)</option>
                    <option value="US">USA (US)</option>
                    <option value="GB">UK (GB)</option>
                    <option value="CA">Canada (CA)</option>
                    <option value="AU">Australia (AU)</option>
                  </select>
                </div>
                <Button type="button" disabled={loadingTrend} onClick={() => void handleLoadTrending()}>
                  {loadingTrend ? <Loader2 className="h-4 w-4 animate-spin" /> : <TrendingUp className="h-4 w-4" />}
                  Load Rising Videos
                </Button>
              </div>

              {trendMode === "niche" && nicheKeywords.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="studio-subtle text-[11px]">Your niche topics:</span>
                  {nicheKeywords.slice(0, 6).map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      disabled={loadingTrend}
                      onClick={() => {
                        setTrendKeyword(kw);
                        void handleLoadTrending(kw);
                      }}
                      className="studio-subcard studio-muted rounded-full border px-2.5 py-0.5 text-[11px] transition hover:border-amber-500/50 hover:text-amber-500"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {trendingVideos.length > 0 && (
            <VideoTable
              title={
                trendQueryUsed
                  ? `Rising Videos in Your Niche: "${trendQueryUsed}" (Last 30 Days)`
                  : "Currently Trending Regional Chart"
              }
              videos={trendingVideos}
              onSelectFix={(v) => setSelectedFixVideo(v)}
            />
          )}
        </div>
      )}

      {/* 5. OFFICIAL RANK CHECK & COMMENT MINER (Linked to Your Channel Videos!) */}
      {section === "rank_comments" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Official Search Rank Check (#1–#50)</CardTitle>
              <CardDescription>Pick any of your videos &amp; keywords — no manual ID copy needed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runRankCheck();
                }}
                className="space-y-3"
              >
                {snapshot && snapshot.videos.length > 0 ? (
                  <select
                    value={rankVideo}
                    onChange={(e) => setRankVideo(e.target.value)}
                    className="studio-input h-10 w-full rounded-xl border px-3 text-xs"
                  >
                    {snapshot.videos.map((v) => (
                      <option key={v.videoId} value={v.videoId}>
                        {v.title.slice(0, 58)} ({fmtCompact(v.views)} views)
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input value={rankVideo} onChange={(e) => setRankVideo(e.target.value)} placeholder="Video URL or 11-char ID" required />
                )}
                <Input value={rankKw} onChange={(e) => setRankKw(e.target.value)} placeholder="Target keyword (e.g. Shiva Stotram)" required />
                {rankVideoKwChips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rankVideoKwChips.map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => void runRankCheck(rankVideo, kw)}
                        className="studio-subcard studio-muted rounded-full border px-2 py-0.5 text-[10px] hover:border-emerald-500/50 hover:text-emerald-500"
                      >
                        {kw}
                      </button>
                    ))}
                  </div>
                )}
                <Button type="submit" disabled={loadingRank} className="w-full">
                  {loadingRank ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Check Rank
                </Button>
              </form>
              {rankRes && (
                <div className="studio-subcard rounded-xl border p-3 text-xs">
                  <p className="studio-text font-semibold">
                    Position:{" "}
                    <span className={rankRes.rank ? "text-emerald-500 font-bold" : "text-amber-500 font-bold"}>
                      {rankRes.rank ? `#${rankRes.rank}` : "Not in top 50"}
                    </span>{" "}
                    for &quot;{rankRes.keyword}&quot;
                  </p>
                  {rankRes.topTitle && (
                    <p className="studio-muted mt-1 text-[11px]">
                      #1 Ranking: {rankRes.topTitle} ({rankRes.topChannel})
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Fast Official Comment Miner</CardTitle>
              <CardDescription>Select one of your channel videos (or paste any URL).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runComments();
                }}
                className="space-y-3"
              >
                {snapshot && snapshot.videos.length > 0 ? (
                  <select
                    value={commentVideo}
                    onChange={(e) => setCommentVideo(e.target.value)}
                    className="studio-input h-10 w-full rounded-xl border px-3 text-xs"
                  >
                    {snapshot.videos.map((v) => (
                      <option key={v.videoId} value={v.videoId}>
                        {v.title.slice(0, 58)} ({v.comments} cmts)
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input value={commentVideo} onChange={(e) => setCommentVideo(e.target.value)} placeholder="Video URL or 11-char ID" required />
                )}
                <Button type="submit" disabled={loadingComments} className="w-full">
                  {loadingComments ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                  Fetch &amp; Analyze Comments
                </Button>
              </form>
              {commentsRes && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="studio-subcard rounded-lg border p-2"><p className="studio-subtle text-[10px]">Total</p><p className="font-bold">{commentsRes.totalFetched}</p></div>
                    <div className="studio-subcard rounded-lg border p-2"><p className="studio-subtle text-[10px]">Pos</p><p className="font-bold text-emerald-500">{commentsRes.sentiment.positive}</p></div>
                    <div className="studio-subcard rounded-lg border p-2"><p className="studio-subtle text-[10px]">Req</p><p className="font-bold text-amber-500">{commentsRes.sentiment.requests}</p></div>
                    <div className="studio-subcard rounded-lg border p-2"><p className="studio-subtle text-[10px]">Issue</p><p className="font-bold text-rose-500">{commentsRes.sentiment.issues}</p></div>
                  </div>
                  {commentsRes.requests.slice(0, 3).map((r, i) => (
                    <div key={i} className="studio-subcard rounded-lg border p-2 text-[11px]">
                      <span className="font-semibold text-amber-500">Request: </span>{r.text}
                    </div>
                  ))}
                  {commentsRes.timestamps.slice(0, 3).map((t, i) => (
                    <div key={i} className="studio-subcard rounded-lg border p-2 text-[11px]">
                      <span className="font-mono font-bold text-red-500">{t.timestamp}</span> — {t.text}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Honest OAuth note */}
      <div className="studio-subcard flex items-start gap-3 rounded-2xl border border-dashed p-4 text-xs">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <p className="studio-muted">
          <strong className="studio-text">Note:</strong> Private YouTube Studio data (real{" "}
          <strong>Impressions, CTR %, Audience Retention drop-off curve, Revenue</strong>) and{" "}
          <strong>one-click Push/Upload</strong> require Google <strong>OAuth 2.0</strong> — an API
          key only unlocks public YouTube Data API v3 insights above.
        </p>
      </div>

      {/* SLIDE-OVER SIDESHEET: Ready-to-Paste YouTube Studio Fix Content */}
      {selectedFixVideo && fixPackage && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSelectedFixVideo(null)}
          />
          <aside className="studio-card relative z-10 flex h-full w-full max-w-xl flex-col border-l shadow-2xl">
            <div className="studio-border flex items-start justify-between gap-3 border-b p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      selectedFixVideo.seoScore >= 75
                        ? "bg-emerald-500/15 text-emerald-500"
                        : selectedFixVideo.seoScore >= 50
                        ? "bg-amber-500/15 text-amber-500"
                        : "bg-rose-500/15 text-rose-500"
                    }`}
                  >
                    SEO {selectedFixVideo.seoScore}/100
                  </span>
                  <span className="studio-subtle text-[11px]">
                    Update Content for YouTube Studio
                  </span>
                </div>
                <h3 className="studio-text mt-1.5 line-clamp-2 text-sm font-bold">
                  {selectedFixVideo.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFixVideo(null)}
                className="studio-subcard studio-muted shrink-0 rounded-full border p-1.5 hover:opacity-80"
                aria-label="Close update sheet"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Quick jump buttons */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://studio.youtube.com/video/${selectedFixVideo.videoId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Open in YouTube Studio
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const kw = extractNicheKeywords([selectedFixVideo], 1)[0] || selectedFixVideo.title.slice(0, 35);
                    setSelectedFixVideo(null);
                    setSection("keyword");
                    void runKeywordScore(kw);
                  }}
                  className="studio-subcard studio-text rounded-xl border px-3 py-1.5 text-xs font-medium hover:border-emerald-500/50"
                >
                  Score Keyword →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const kw = extractNicheKeywords([selectedFixVideo], 1)[0] || selectedFixVideo.title.slice(0, 35);
                    setSelectedFixVideo(null);
                    setSection("rank_comments");
                    void runRankCheck(selectedFixVideo.videoId, kw);
                  }}
                  className="studio-subcard studio-text rounded-xl border px-3 py-1.5 text-xs font-medium hover:border-sky-500/50"
                >
                  Check Rank →
                </button>
              </div>

              {/* Issues Explaining Why It's Red/Amber */}
              <div className="space-y-1.5">
                <p className="studio-muted text-[11px] font-semibold uppercase tracking-wider">
                  What Needs Fixing
                </p>
                {fixPackage.issues.map((iss, i) => (
                  <div
                    key={i}
                    className={`rounded-xl border p-2.5 text-xs ${
                      iss.severity === "HIGH"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        : iss.severity === "MEDIUM"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    <p className="font-semibold">{iss.message}</p>
                    <p className="mt-0.5 opacity-90">{iss.fix}</p>
                  </div>
                ))}
              </div>

              {/* Optimized Title + Alternatives */}
              <SheetCopyBlock
                label={`1. Updated Title (${fixPackage.optimizedTitle.length}/100 chars)`}
                value={fixPackage.optimizedTitle}
                copied={copiedKey === "fix-title"}
                onCopy={() => void copyText("fix-title", fixPackage.optimizedTitle)}
              />
              <div className="space-y-1.5">
                <p className="studio-subtle text-[10px] font-semibold uppercase tracking-wider">
                  A/B Title Alternatives
                </p>
                {fixPackage.altTitles.map((alt, i) => (
                  <SheetCopyBlock
                    key={i}
                    label={`Option ${i + 2} (${alt.length} chars)`}
                    value={alt}
                    copied={copiedKey === `fix-alt-${i}`}
                    onCopy={() => void copyText(`fix-alt-${i}`, alt)}
                  />
                ))}
              </div>

              {/* Optimized Description with Chapters & Hashtags */}
              <SheetCopyBlock
                label={`2. Updated Description (${fixPackage.optimizedDescription.length}/5,000 chars)`}
                value={fixPackage.optimizedDescription}
                copied={copiedKey === "fix-desc"}
                onCopy={() => void copyText("fix-desc", fixPackage.optimizedDescription)}
                tall
              />

              {/* Merged Tags (Kept + Added) */}
              <SheetCopyBlock
                label={`3. Updated Tags (${fixPackage.tagsCharLength}/500 chars · ${fixPackage.recommendedTags.length} tags)`}
                value={fixPackage.recommendedTags.join(", ")}
                copied={copiedKey === "fix-tags"}
                onCopy={() => void copyText("fix-tags", fixPackage.recommendedTags.join(", "))}
              />

              {/* Old vs New Tag Diff Pills */}
              <div className="studio-subcard space-y-2 rounded-xl border p-3 text-[11px]">
                <p className="studio-text font-semibold">Old vs. New Tags Summary</p>
                <p className="studio-muted">
                  Kept strong: <strong>{fixPackage.keptTags.length}</strong> · Dropped generic:{" "}
                  <strong>{fixPackage.droppedWeakTags.length}</strong> · Added new:{" "}
                  <strong className="text-emerald-500">{fixPackage.addedTags.length}</strong>
                </p>
                {fixPackage.addedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {fixPackage.addedTags.slice(0, 10).map((t) => (
                      <span key={t} className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        + {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Pinned Comment */}
              <SheetCopyBlock
                label="4. Pinned Comment (Paste & Pin After Updating)"
                value={fixPackage.pinnedComment}
                copied={copiedKey === "fix-pin"}
                onCopy={() => void copyText("fix-pin", fixPackage.pinnedComment)}
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function SheetCopyBlock({
  label,
  value,
  copied,
  onCopy,
  tall = false,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  tall?: boolean;
}) {
  return (
    <div className="studio-subcard rounded-xl border p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="studio-muted text-[10px] font-semibold uppercase tracking-wider">
          {label}
        </span>
        <button
          type="button"
          onClick={onCopy}
          className="studio-input inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className={`studio-text overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed ${tall ? "max-h-56" : "max-h-28"}`}>
        {value}
      </pre>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="studio-card rounded-2xl border p-4">
      <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">{label}</p>
      <p className="studio-text mt-1 text-2xl font-bold">{value}</p>
      <p className="studio-subtle mt-0.5 truncate text-[11px]">{sub}</p>
    </div>
  );
}

function CmpRow({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <tr>
      <td className="studio-muted py-2 pr-3 font-medium">{label}</td>
      <td className="studio-text py-2 pr-3 text-right font-mono font-bold">{a}</td>
      <td className="studio-muted py-2 text-right font-mono">{b}</td>
    </tr>
  );
}

function VideoTable({
  title,
  videos,
  onSelectFix,
}: {
  title: string;
  videos: YoutubeVideoMetric[];
  onSelectFix?: (v: YoutubeVideoMetric) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead>
            <tr className="studio-border studio-muted border-b text-[11px] uppercase">
              <th className="py-2 pr-3">Video</th>
              <th className="py-2 pr-3 text-right">Views</th>
              <th className="py-2 pr-3 text-right">Views/Day</th>
              <th className="py-2 pr-3 text-right">Eng%</th>
              <th className="py-2 pr-3 text-right">Length</th>
              <th className="py-2 pr-3 text-right">Tags</th>
              <th className="py-2 text-right">SEO (Click to Fix)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/80">
            {videos.map((v) => (
              <tr
                key={v.videoId}
                onClick={() => onSelectFix?.(v)}
                className={onSelectFix ? "cursor-pointer transition hover:bg-red-500/5" : "hover:bg-zinc-500/5"}
              >
                <td className="py-2 pr-3">
                  <div className="flex items-center gap-1.5">
                    <span className="studio-text line-clamp-1 font-medium">{v.title}</span>
                    <a
                      href={`https://www.youtube.com/watch?v=${v.videoId}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="studio-subtle shrink-0 hover:text-red-500"
                      title="Open on YouTube"
                    >
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </td>
                <td className="studio-text py-2 pr-3 text-right font-mono">{fmtCompact(v.views)}</td>
                <td className="py-2 pr-3 text-right font-mono text-emerald-500">{fmtCompact(v.viewsPerDay)}</td>
                <td className="studio-muted py-2 pr-3 text-right font-mono">{v.engagementPct}%</td>
                <td className="studio-muted py-2 pr-3 text-right font-mono">{fmtDur(v.durationSeconds)}</td>
                <td className="studio-muted py-2 pr-3 text-right font-mono">{v.tags.length}</td>
                <td className="py-2 text-right font-mono font-bold">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFix?.(v);
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition hover:scale-105 ${
                      v.seoScore >= 75
                        ? "bg-emerald-500/15 text-emerald-500"
                        : v.seoScore >= 50
                        ? "bg-amber-500/15 text-amber-500"
                        : "bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/40"
                    }`}
                  >
                    {v.seoScore} · Fix
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
