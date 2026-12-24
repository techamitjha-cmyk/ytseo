import assert from "node:assert/strict";

process.env.DATABASE_URL ||= "postgresql://postgres:postgres@127.0.0.1:5433/postgres";
process.env.STREAM_KEY_ENCRYPTION_SECRET ||= "unit-test-encryption-secret-32chars";

async function main() {
  const {
    auditVideo,
    buildOptimizedDescription,
    buildRelevanceContext,
    buildSeedQueries,
    buildSuggestedTitles,
    isPublicYoutubeVideoMetadata,
    isTagRelevantToVideo,
    joinedTagsCharLength,
    MAX_YOUTUBE_DESCRIPTION_CHARS,
    MAX_YOUTUBE_TITLE_CHARS,
    scoreTag,
    selectCombinedTagsWithBudget,
  } = await import("../src/analytics");
  const { decryptStreamKey } = await import("../src/crypto");
  const { resolveYtDlpCommand } = await import("../src/runner");

  type TagScoreItem = import("../src/analytics").TagScoreItem;
  const makeTag = (
    tag: string,
    score: number,
    searchRank: number | null = null
  ): TagScoreItem => ({
    tag,
    score,
    demand: score >= 70 ? "High" : score >= 45 ? "Medium" : "Low",
    autocompletePos: null,
    searchRank,
  });

  // 1. Tag carry-over keeps high-scoring & ranking old tags strictly under 500 chars
  //    and filters out new candidates scoring below 70 unless live-ranked
  const oldTags = [
    makeTag("weak tag one", 35, null),
    makeTag("medium tag two", 60, null),
    makeTag("already ranking tag", 64, 4),
    makeTag("high score old tag", 82, null),
    makeTag("Aarti Live Bhajan", 78, null),
  ];
  const newCandidates: TagScoreItem[] = [
    makeTag("aarti live bhajan", 90, 2),
    makeTag("low filler tag", 58, null),
    ...Array.from({ length: 20 }, (_, i) =>
      makeTag(`suggested keyword phrase number ${i + 1}`, 85 - i, null)
    ),
  ];

  const { chosen, totalChars } = selectCombinedTagsWithBudget(newCandidates, oldTags, 500);
  const joined = chosen.map((c) => c.tag).join(", ");
  assert.equal(joined.length, totalChars);
  assert.ok(joined.length <= 500);
  assert.ok(chosen.some((c) => c.source === "kept" && c.tag === "already ranking tag"));
  assert.ok(chosen.some((c) => c.source === "kept" && c.tag === "high score old tag"));
  assert.ok(!chosen.some((c) => c.tag === "weak tag one"));
  assert.ok(!chosen.some((c) => c.tag === "medium tag two"));
  assert.ok(!chosen.some((c) => c.tag === "low filler tag"));
  assert.ok(chosen.every((c) => c.score >= 70 || c.searchRank !== null));
  assert.equal(new Set(chosen.map((c) => c.tag.toLowerCase())).size, chosen.length);

  // 2. Empty candidates allow full 500-char kept budget
  const onlyOld = Array.from({ length: 15 }, (_, i) =>
    makeTag(`bhakti live stream tag ${i + 1}`, 80 - (i % 5), null)
  );
  const oldOnlyRes = selectCombinedTagsWithBudget([], onlyOld, 500);
  assert.equal(
    joinedTagsCharLength(oldOnlyRes.chosen.map((c) => c.tag)),
    oldOnlyRes.totalChars
  );
  assert.ok(oldOnlyRes.totalChars > 220 && oldOnlyRes.totalChars <= 500);

  // 3. Pipe-delimited Hindi + English titles extract clean topic seeds without "108 tutorial/tips"
  const mahaTitle =
    "महामृत्युंजय मंत्र 108 बार 🔱 | Maha Mrityunjaya Mantra 108 Times | Powerful Shiva Mantra";
  const mahaDesc =
    "Experience the divine vibrations of the sacred Maha Mrityunjaya Mantra with 108 repetitions dedicated to Lord Shiva (Mahadev).";
  const mahaSeeds = buildSeedQueries(mahaTitle, mahaDesc, ["maha mrityunjaya mantra"]);
  assert.ok(mahaSeeds.some((s) => s.includes("maha mrityunjaya mantra")));
  assert.ok(mahaSeeds.some((s) => s.includes("shiva mantra")));
  assert.ok(mahaSeeds.some((s) => s.includes("महामृत्युंजय मंत्र")));
  assert.ok(!mahaSeeds.some((s) => s.includes("108 tutorial") || s.includes("108 tips")));

  // 4. Irrelevant autocomplete hits are rejected even when they match "108" or "experience divine"
  const mahaCtx = buildRelevanceContext(mahaTitle, mahaDesc, ["mahadev mantra"]);
  assert.equal(isTagRelevantToVideo("omnichord 108 tutorial", mahaCtx), false);
  assert.equal(isTagRelevantToVideo("salmo 108 tutorial piano", mahaCtx), false);
  assert.equal(isTagRelevantToVideo("108 hanuman chalisa experience", mahaCtx), false);
  assert.equal(isTagRelevantToVideo("maha mrityunjaya mantra 108 times", mahaCtx), true);
  assert.equal(isTagRelevantToVideo("mahamrityunjaya mantra lyrics", mahaCtx), true);
  assert.equal(isTagRelevantToVideo("powerful shiva mantra", mahaCtx), true);
  assert.equal(isTagRelevantToVideo("महामृत्युंजय मंत्र 108 बार", mahaCtx), true);

  const stotramTitle =
    "श्री शिवाष्टकम् स्तोत्रम् 🔱 | Powerful Shiva Stotram | भगवान शिव की दिव्य स्तुति | हर हर महादेव";
  const stotramDesc =
    "Experience the divine energy and peaceful devotion of श्री शिवाष्टकम् स्तोत्रम् dedicated to Lord Shiva.";
  const stotramSeeds = buildSeedQueries(stotramTitle, stotramDesc, ["Shiv Ashtakam Stotram"]);
  assert.ok(stotramSeeds.some((s) => s.includes("shiva stotram")));
  assert.ok(!stotramSeeds.some((s) => s.includes("experience divine")));

  const stotramCtx = buildRelevanceContext(stotramTitle, stotramDesc, ["Shiv Ashtakam Stotram"]);
  assert.equal(isTagRelevantToVideo("experience the divine bette midler", stotramCtx), false);
  assert.equal(isTagRelevantToVideo("divine experience bk hussain", stotramCtx), false);
  assert.equal(isTagRelevantToVideo("experience divine power om dum durgayei namaha", stotramCtx), false);
  assert.equal(isTagRelevantToVideo("powerful shiva stotram", stotramCtx), true);
  assert.equal(isTagRelevantToVideo("shiva stotram lyrics", stotramCtx), true);

  // 5. Relevant autocomplete hit scores High (>= 70)
  const autoMap = new Map<string, number>([
    ["maha mrityunjaya mantra 108 times", 1],
    ["powerful shiva stotram", 2],
  ]);
  const scoredMaha = scoreTag("maha mrityunjaya mantra 108 times", mahaCtx, autoMap);
  assert.ok(scoredMaha.score >= 70 && scoredMaha.demand === "High");

  // 6. Suggested titles: at least 3 distinct high-ranking titles, each <= 100 chars
  const rankedTagsForTitles: TagScoreItem[] = [
    makeTag("maha mrityunjaya mantra 108 times", 98, 2),
    makeTag("powerful shiva mantras", 94, null),
    makeTag("maha mrityunjaya mantra fast", 89, null),
    makeTag("महामृत्युंजय मंत्र 108 बार", 97, null),
  ];
  const titles = buildSuggestedTitles(mahaTitle, rankedTagsForTitles);
  assert.ok(titles.length >= 3, `Expected at least 3 titles, got ${titles.length}`);
  assert.equal(new Set(titles.map((t) => t.toLowerCase())).size, titles.length);
  for (const t of titles) {
    assert.ok(t.length <= MAX_YOUTUBE_TITLE_CHARS, `Title too long: ${t.length}`);
  }
  assert.ok(titles[2].length <= 70, `Option 3 should be <= 70 chars, got ${titles[2].length}`);

  // 7. Optimized description preserves content, includes hashtags, and enforces <= 5,000 chars
  const longDesc = `${"ॐ त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम्। ".repeat(160)}\n#ShivaMantra`;
  const optDesc = buildOptimizedDescription({
    title: mahaTitle,
    description: longDesc,
    suggestedTitle: titles[0],
    chosenTags: rankedTagsForTitles,
  });
  assert.ok(optDesc.length <= MAX_YOUTUBE_DESCRIPTION_CHARS);
  assert.ok(optDesc.includes("#MahaMrityunjayaMantra108Times") || optDesc.includes("#ShivaMantra"));

  const normalDesc = buildOptimizedDescription({
    title: mahaTitle,
    description: mahaDesc,
    suggestedTitle: titles[0],
    chosenTags: rankedTagsForTitles,
  });
  assert.ok(normalDesc.length <= MAX_YOUTUBE_DESCRIPTION_CHARS);
  assert.ok(normalDesc.includes(mahaDesc));
  assert.ok(/#[\p{L}\p{M}\p{N}_]+/u.test(normalDesc));

  // 8. auditVideo flags > 5,000 char descriptions and recognizes Unicode hashtags
  const overLimitAudit = auditVideo({
    title: "Maha Mrityunjaya Mantra 108 Times | Shiva Mantra",
    description: `${"a".repeat(5100)} #महामृत्युंजयमंत्र`,
    tags: ["maha mrityunjaya mantra"],
    hasCaptions: true,
    oldAvgScore: 80,
  });
  assert.ok(overLimitAudit.issues.some((i) => i.area === "description" && i.message.includes("5,000")));
  assert.ok(!overLimitAudit.issues.some((i) => i.message.includes("No #hashtags")));

  // 9. Unlisted, private, members-only, and upcoming videos are excluded from scans
  assert.equal(isPublicYoutubeVideoMetadata({ availability: "public", title: "Shiva Mantra" }).allowed, true);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: null, title: "Shiva Mantra" }).allowed, true);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: "unlisted", title: "Live Replay" }).allowed, false);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: "private", title: "Draft" }).allowed, false);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: "subscriber_only", title: "Members" }).allowed, false);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: null, title: "[Private video]" }).allowed, false);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: null, title: "[Deleted video]" }).allowed, false);
  assert.equal(isPublicYoutubeVideoMetadata({ availability: "public", live_status: "is_upcoming", title: "Upcoming" }).allowed, false);

  // 10. Invalid cipher payload rejects cleanly
  assert.throws(() => decryptStreamKey("invalid-format"), /Invalid encrypted/);

  // 11. resolveYtDlpCommand preserves arguments
  const cmd = resolveYtDlpCommand(["--version"]);
  assert.ok(cmd.args.includes("--version"));

  // 11. Encode progress: reports each 10% step once, with ETA, ignores `progress=end`
  const { createEncodeProgressTracker } = await import("../src/encode-progress");
  const feed = (track: (l: string) => string | null, outSec: number, speed: string, progress = "continue") =>
    [`out_time_us=${Math.round(outSec * 1e6)}`, `speed=${speed}`, `progress=${progress}`].map(track).filter(Boolean);
  const track = createEncodeProgressTracker({ durationSec: 2924 });
  assert.deepEqual(feed(track, 100, "5.5x"), []); // 3% — below first step
  assert.deepEqual(feed(track, 300, "5.5x"), ["10% (05:00 / 48:44) at 5.5x, ~07:57 left"]);
  assert.deepEqual(feed(track, 310, "5.5x"), []); // still 10%, no repeat
  assert.deepEqual(feed(track, 1800, "5.6x"), ["60% (30:00 / 48:44) at 5.6x, ~03:20 left"]); // jumps straight to 60
  assert.deepEqual(feed(track, 2924, "5.6x", "end"), []);

  // 12. Encode progress without a known duration: time-based, throttled
  let clock = 0;
  const trackNoDur = createEncodeProgressTracker({ durationSec: null, intervalMs: 30_000, now: () => clock });
  clock = 10_000;
  assert.deepEqual(feed(trackNoDur, 50, "6x"), []);
  clock = 31_000;
  assert.deepEqual(feed(trackNoDur, 180, "6x"), ["03:00 of video encoded at 6x"]);

  // 13. Audio Studio lyric parser separates stage cues from spoken chants & ACE-Step sections
  const { mixDevotionalAudio, parseLyricsForStudio } = await import("../src/audio-studio");
  const parsed = parseLyricsForStudio(
    [
      "# वेदसार शिव स्तोत्रम् – महादेव दिव्य स्तुति",
      "[Intro – 25 Seconds]",
      "[Deep Tanpura Drone, Temple Bells, Soft Damru]",
      "ॐ नमः शिवाय।",
      "[Verse 1 – Deep Male Devotional Voice]",
      "पशूनां पतिं पापनाशं परेशं",
      "[Chorus – Male Lead]",
      "हर हर महादेव!",
    ].join("\n")
  );
  assert.ok(!parsed.spokenText.includes("Deep Tanpura"));
  assert.ok(!parsed.spokenText.includes("Verse 1"));
  assert.ok(parsed.spokenText.includes("ॐ नमः शिवाय।"));
  assert.ok(parsed.spokenText.includes("पशूनां पतिं पापनाशं परेशं"));
  assert.ok(parsed.formattedForAceStep.includes("[intro]"));
  assert.ok(parsed.formattedForAceStep.includes("[inst]"));
  assert.ok(parsed.formattedForAceStep.includes("[verse]"));
  assert.ok(parsed.formattedForAceStep.includes("[chorus]"));
  await assert.rejects(
    () => mixDevotionalAudio({ vocalMode: "none", instrumentalMode: "none" }),
    /Select at least/
  );

  // 14. Competitor keyword gap analysis computes averages, patterns, and flags missing keywords
  const { computeCompetitorInsights } = await import("../src/analytics");
  const compResult = computeCompetitorInsights(
    "Shiva Stotram",
    [
      {
        youtubeVideoId: "c1",
        videoUrl: "https://www.youtube.com/watch?v=c1",
        title: "श्री शिवाष्टकम् स्तोत्रम् | Powerful Shiva Stotram 108 Times LIVE",
        channelName: "Devotional A",
        views: 100000,
        likes: 2000,
        durationSeconds: 1800,
        publishedAt: "2026-01-01",
        viewsPerDay: 500,
        tags: ["shiva stotram", "shiv tandav", "mahadev mantra"],
      },
      {
        youtubeVideoId: "c2",
        videoUrl: "https://www.youtube.com/watch?v=c2",
        title: "Powerful Shiva Stotram | Shiv Tandav Stotram | 24/7 Nonstop",
        channelName: "Devotional B",
        views: 200000,
        likes: 4000,
        durationSeconds: 3600,
        publishedAt: "2026-06-01",
        viewsPerDay: 1000,
        tags: ["shiva stotram", "shiv tandav", "bholenath bhajan"],
      },
    ],
    ["Shiva Stotram Morning Chant"]
  );
  assert.equal(compResult.summary.avgViews, 150000);
  assert.equal(compResult.summary.avgDurationSec, 2700);
  assert.equal(compResult.summary.medianViewsPerDay, 750);
  assert.ok(compResult.summary.patterns.some((p) => p.label.includes("Pipe-separated") && p.count === 2));
  assert.ok(compResult.keywordGaps.some((g) => g.keyword.toLowerCase().includes("shiv tandav")));

  // 15. Shorts auto-detect picks top non-overlapping heatmap peaks & generates Short SEO pack
  const {
    buildFallbackShortSegments,
    buildShortMetadata,
    pickBestHeatmapSegments,
  } = await import("../src/shorts-clipper");
  const hmSegments = pickBestHeatmapSegments(
    [
      { start_time: 0, end_time: 60, value: 0.2 },
      { start_time: 60, end_time: 120, value: 0.95 },
      { start_time: 120, end_time: 180, value: 0.4 },
      { start_time: 180, end_time: 240, value: 0.88 },
      { start_time: 240, end_time: 300, value: 0.15 },
      { start_time: 300, end_time: 360, value: 0.72 },
    ],
    360,
    30,
    3
  );
  assert.equal(hmSegments.length, 3);
  assert.equal(hmSegments[0].source, "heatmap");
  assert.ok(hmSegments[0].startSec >= 60 && hmSegments[0].startSec <= 120);

  const fallbackSegs = buildFallbackShortSegments(600, 30);
  assert.equal(fallbackSegs.length, 3);
  assert.ok(fallbackSegs.every((s) => s.durationSec === 30 && s.endSec <= 600));

  const shortSeo = buildShortMetadata({
    videoTitle: "श्री शिवाष्टकम् स्तोत्रम् | Powerful Shiva Stotram",
    videoUrl: "https://www.youtube.com/watch?v=abc123",
    tags: ["shiva stotram", "mahadev mantra"],
  });
  assert.ok(shortSeo.title.includes("#Shorts") && shortSeo.title.length <= 70);
  assert.ok(shortSeo.description.includes("https://www.youtube.com/watch?v=abc123"));
  assert.ok(shortSeo.hashtags.includes("#Shorts"));

  // 16. Comment miner extracts requests, sentiment, themes, and timestamps
  const {
    analyzeCommentsData,
    evaluateTranscriptSeo,
    parseVttCues,
  } = await import("../src/youtube-insights");
  const commentRes = analyzeCommentsData(
    [
      { author: "Devotee 1", text: "Amazing peaceful chant! Please upload Rudrashtakam next 🙏", like_count: 42 },
      { author: "Devotee 2", text: "Goosebumps at 02:15 har har mahadev", like_count: 19 },
      { author: "Viewer 3", text: "Audio volume is a bit low at start, great chant though", like_count: 5 },
    ],
    "Shiva Stotram",
    "https://www.youtube.com/watch?v=abc123"
  );
  assert.equal(commentRes.totalAnalyzed, 3);
  assert.equal(commentRes.viewerRequests.length, 1);
  assert.equal(commentRes.timestampMentions.length, 1);
  assert.equal(commentRes.timestampMentions[0].timestamp, "02:15");
  assert.equal(commentRes.sentiment.issues, 1);

  // 17. Transcript SEO parser detects keyword in first 30 seconds & builds chapters
  const sampleVtt = [
    "WEBVTT",
    "",
    "00:00:02.000 --> 00:00:10.000",
    "Welcome to this powerful Shiva Stotram chant",
    "",
    "00:01:00.000 --> 00:01:15.000",
    "Listen peacefully to the sacred shiva stotram mantra",
    "",
    "00:04:00.000 --> 00:04:20.000",
    "Thank you for chanting shiva stotram with us today",
  ].join("\n");
  const cues = parseVttCues(sampleVtt);
  assert.equal(cues.length, 3);
  const txRes = evaluateTranscriptSeo(cues, "shiva stotram", "Shiva Stotram");
  assert.equal(txRes.hasCaptions, true);
  assert.equal(txRes.spokenInFirst30s, true);
  assert.equal(txRes.keywordMentionCount, 3);
  assert.ok(txRes.transcriptChapters.length >= 3);

  // 18. Storyboard prompt & FX parser detects Hindi/English moods & camera motions
  const { detectSceneEffect, parseStoryboardMotion } = await import("../src/storyboard-studio");
  assert.equal(parseStoryboardMotion("slow zoom out reveal", 0), "zoom_out");
  assert.equal(parseStoryboardMotion("pan right across temple", 0), "pan_right");
  assert.equal(parseStoryboardMotion("tilt up toward the sky", 0), "tilt_up");
  assert.equal(parseStoryboardMotion("dramatic close up zoom in", 0), "zoom_in");
  assert.equal(parseStoryboardMotion("", 1), "pan_right");
  assert.equal(detectSceneEffect("", "एक दिन बारिश के बाद वह उदास होकर घर लौट रहा था।"), "rain");
  assert.equal(detectSceneEffect("", "रास्ते में उसने एक छोटे से दीपक को देखा"), "flicker");
  assert.equal(detectSceneEffect("", "रात का समय था और चाँद चमक रहा था"), "night");
  assert.equal(detectSceneEffect("", "उसका सपना था कि वह सफल इंसान बने"), "golden");
  assert.equal(detectSceneEffect("zoom in", "plain neutral scene", "clean"), "clean");

  console.log("WORKER_UNIT_TESTS_PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
