"use client";

import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  Download,
  Loader2,
  Mic,
  Music2,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface Capabilities {
  ffmpegAvailable: boolean;
  ttsAvailable: boolean;
  hasEnvFalKey: boolean;
  hasEnvReplicateKey: boolean;
}

const SAMPLE_STOTRAM = `# वेदसार शिव स्तोत्रम् – महादेव दिव्य स्तुति

[Intro – 25 Seconds]
[Deep Tanpura Drone, Temple Bells, Soft Damru]

ॐ नमः शिवाय।
ॐ नमः शिवाय।

[Verse 1 – Deep Male Devotional Voice]
पशूनां पतिं पापनाशं परेशं
गजेन्द्रस्य कृत्तिं वसानं वरेण्यम्।
जटाजूटमध्ये स्फुरद्गाङ्गवारिं
महादेवमेकं स्मरामि स्मरारिम्॥

[Chorus – Male Lead with Deep Male Group Response]
हर हर महादेव!
शम्भो शंकर महादेव!
ॐ नमः शिवाय!`;

export default function AudioStudioPanel() {
  const [engine, setEngine] = useState<"local" | "acestep">("local");
  const [caps, setCaps] = useState<Capabilities | null>(null);

  const [lyrics, setLyrics] = useState("");
  const [vocalMode, setVocalMode] = useState<"tts" | "upload" | "none">("tts");
  const [voice, setVoice] = useState("hi-IN-MadhurNeural");
  const [ratePercent, setRatePercent] = useState(-15);
  const [pitchHz, setPitchHz] = useState(-6);
  const [vocalFile, setVocalFile] = useState<File | null>(null);

  const [instrumentalMode, setInstrumentalMode] = useState<"drone" | "upload" | "none">("drone");
  const [instrumentalFile, setInstrumentalFile] = useState<File | null>(null);
  const [instrumentalVolume, setInstrumentalVolume] = useState(0.34);
  const [templeReverb, setTempleReverb] = useState(true);
  const [droneDurationSec, setDroneDurationSec] = useState(60);

  // Cloud ACE-Step state
  const [aceProvider, setAceProvider] = useState<"fal" | "replicate">("fal");
  const [aceApiKey, setAceApiKey] = useState("");
  const [aceTags, setAceTags] = useState(
    "sanskrit devotional chant, deep tanpura drone, bansuri flute, soft damru, temple bells, meditative, 75 BPM, deep male voice"
  );
  const [aceDurationSec, setAceDurationSec] = useState(90);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputFileName, setOutputFileName] = useState("devotional-mix.mp3");
  const [outputDuration, setOutputDuration] = useState<string | null>(null);
  const outputUrlRef = useRef<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/audio-studio", { cache: "no-store" });
        if (res.ok) {
          setCaps((await res.json()) as Capabilities);
        }
      } catch {
        // Ignore capability probe error
      }
    })();

    return () => {
      if (outputUrlRef.current) {
        URL.revokeObjectURL(outputUrlRef.current);
      }
    };
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGenerating(true);

    try {
      const form = new FormData();
      form.append("engine", engine);

      if (engine === "acestep") {
        form.append("provider", aceProvider);
        if (aceApiKey.trim()) form.append("apiKey", aceApiKey.trim());
        form.append("tags", aceTags);
        form.append("lyrics", lyrics);
        form.append("durationSec", String(aceDurationSec));
      } else {
        form.append("vocalMode", vocalMode);
        form.append("lyrics", lyrics);
        form.append("voice", voice);
        form.append("ratePercent", String(ratePercent));
        form.append("pitchHz", String(pitchHz));
        if (vocalMode === "upload" && vocalFile) {
          form.append("vocalFile", vocalFile);
        }

        form.append("instrumentalMode", instrumentalMode);
        if (instrumentalMode === "upload" && instrumentalFile) {
          form.append("instrumentalFile", instrumentalFile);
        }
        form.append("instrumentalVolume", String(instrumentalVolume));
        form.append("templeReverb", String(templeReverb));
        form.append("droneDurationSec", String(droneDurationSec));
      }

      const res = await fetch("/api/audio-studio", {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setError(errData.error || "Failed to generate audio");
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") || "";
      const match = disp.match(/filename="([^"]+)"/i);
      const nextName = match?.[1] || `devotional-${Date.now()}.mp3`;
      const durHeader = res.headers.get("x-audio-duration-sec");

      if (outputUrlRef.current) {
        URL.revokeObjectURL(outputUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(blob);
      outputUrlRef.current = nextUrl;
      setOutputUrl(nextUrl);
      setOutputFileName(nextName);
      setOutputDuration(durHeader);
    } catch {
      setError("Network error while creating devotional audio.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="studio-card rounded-2xl border p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
            <Music2 className="h-3.5 w-3.5" />
            Devotional Audio &amp; Music Studio
          </div>
          <h3 className="studio-text mt-2 text-lg font-semibold">
            Create Sanskrit / Hindi Stotram Audio without Lyric Blocks
          </h3>
          <p className="studio-muted mt-1 text-xs leading-relaxed">
            Mix your own recording or Hindi/Sanskrit neural chanting with an instrumental bed
            (e.g. Suno Instrumental or built-in Tanpura drone) using local FFmpeg, or run
            open-weights <strong>ACE-Step</strong> via cloud GPU (fal.ai / Replicate).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {caps && (
            <>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-medium ${
                  caps.ffmpegAvailable ? "pill-ok" : "pill-err"
                }`}
              >
                FFmpeg: {caps.ffmpegAvailable ? "Ready" : "Missing"}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-medium ${
                  caps.ttsAvailable ? "pill-ok" : "studio-subcard studio-muted"
                }`}
              >
                Neural TTS: {caps.ttsAvailable ? "Ready" : "Offline"}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setEngine("local")}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            engine === "local"
              ? "border-red-500/50 bg-red-500/15 text-red-500"
              : "studio-subcard studio-muted hover:opacity-90"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Local FFmpeg Mixer + Neural Chant (Free)
        </button>
        <button
          type="button"
          onClick={() => setEngine("acestep")}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            engine === "acestep"
              ? "border-red-500/50 bg-red-500/15 text-red-500"
              : "studio-subcard studio-muted hover:opacity-90"
          }`}
        >
          <Cloud className="h-3.5 w-3.5" />
          Cloud ACE-Step AI Song (fal.ai / Replicate)
        </button>
      </div>

      <form onSubmit={handleGenerate} className="mt-5 space-y-4">
        {/* Lyrics / Sloka Script */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="studio-text text-xs font-semibold">
              Lyrics / Sanskrit Sloka Script
            </label>
            <button
              type="button"
              onClick={() => setLyrics(SAMPLE_STOTRAM)}
              className="text-xs font-medium text-red-500 hover:underline"
            >
              Load Sample: Vedasara Shiva Stotram
            </button>
          </div>
          <textarea
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            rows={6}
            placeholder="Paste your Sanskrit/Hindi lyrics here (stage notes like [Intro], [Verse], [Instrumental] are automatically handled)..."
            className="studio-input w-full rounded-xl border p-3 text-xs leading-relaxed focus:border-red-500 focus:outline-none"
          />
        </div>

        {engine === "local" ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Vocal Source */}
            <div className="studio-subcard space-y-3 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                  <Mic className="h-3.5 w-3.5 text-red-500" />
                  1. Vocal Source
                </span>
                <select
                  value={vocalMode}
                  onChange={(e) =>
                    setVocalMode(e.target.value as "tts" | "upload" | "none")
                  }
                  className="studio-input rounded-lg border px-2 py-1 text-xs"
                >
                  <option value="tts">Neural Voice (Hindi/Sanskrit)</option>
                  <option value="upload">Upload Vocal Audio</option>
                  <option value="none">None (Instrumental Only)</option>
                </select>
              </div>

              {vocalMode === "tts" && (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="studio-muted mb-1 block text-[11px]">
                      Voice Model
                    </label>
                    <select
                      value={voice}
                      onChange={(e) => setVoice(e.target.value)}
                      className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs"
                    >
                      <option value="hi-IN-MadhurNeural">
                        Madhur (Hindi/Sanskrit Deep Male)
                      </option>
                      <option value="hi-IN-SwaraNeural">
                        Swara (Hindi/Sanskrit Devotional Female)
                      </option>
                      <option value="en-IN-PrabhatNeural">
                        Prabhat (Indian English Male)
                      </option>
                      <option value="en-IN-NeerjaNeural">
                        Neerja (Indian English Female)
                      </option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="studio-muted mb-1 block text-[11px]">
                        Chant Pace ({ratePercent >= 0 ? `+${ratePercent}%` : `${ratePercent}%`})
                      </label>
                      <input
                        type="range"
                        min={-35}
                        max={15}
                        step={5}
                        value={ratePercent}
                        onChange={(e) => setRatePercent(Number(e.target.value))}
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div>
                      <label className="studio-muted mb-1 block text-[11px]">
                        Tone Depth ({pitchHz >= 0 ? `+${pitchHz}Hz` : `${pitchHz}Hz`})
                      </label>
                      <input
                        type="range"
                        min={-16}
                        max={8}
                        step={2}
                        value={pitchHz}
                        onChange={(e) => setPitchHz(Number(e.target.value))}
                        className="w-full accent-red-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {vocalMode === "upload" && (
                <div className="space-y-1.5">
                  <label className="studio-muted block text-[11px]">
                    Upload your vocal recording (.mp3, .wav, .m4a, max 25 MB)
                  </label>
                  <label className="studio-input flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs hover:border-red-500/50">
                    <Upload className="h-4 w-4 text-red-500" />
                    <span className="truncate">
                      {vocalFile ? vocalFile.name : "Choose vocal audio file..."}
                    </span>
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,.aac,.flac,audio/*"
                      onChange={(e) => setVocalFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {vocalMode !== "none" && (
                <label className="studio-text flex cursor-pointer items-center gap-2 pt-1 text-xs">
                  <input
                    type="checkbox"
                    checked={templeReverb}
                    onChange={(e) => setTempleReverb(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-red-600"
                  />
                  Apply Temple Reverb &amp; Warmth (FFmpeg)
                </label>
              )}
            </div>

            {/* Backing Music */}
            <div className="studio-subcard space-y-3 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                  <Music2 className="h-3.5 w-3.5 text-amber-500" />
                  2. Backing Instrumental
                </span>
                <select
                  value={instrumentalMode}
                  onChange={(e) =>
                    setInstrumentalMode(e.target.value as "drone" | "upload" | "none")
                  }
                  className="studio-input rounded-lg border px-2 py-1 text-xs"
                >
                  <option value="drone">Built-in Tanpura Drone</option>
                  <option value="upload">Upload Suno / Custom Instrumental</option>
                  <option value="none">None (Vocals Only)</option>
                </select>
              </div>

              {instrumentalMode === "upload" && (
                <div className="space-y-1.5">
                  <label className="studio-muted block text-[11px]">
                    Upload instrumental track — auto-loops to fit vocals (max 25 MB)
                  </label>
                  <label className="studio-input flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs hover:border-red-500/50">
                    <Upload className="h-4 w-4 text-amber-500" />
                    <span className="truncate">
                      {instrumentalFile
                        ? instrumentalFile.name
                        : "Choose instrumental MP3/WAV..."}
                    </span>
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,.aac,.flac,audio/*"
                      onChange={(e) =>
                        setInstrumentalFile(e.target.files?.[0] ?? null)
                      }
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {instrumentalMode === "drone" && (
                <p className="studio-muted text-[11px] leading-relaxed">
                  Synthesizes a warm Sa-Pa-Sa harmonic Tanpura drone with gentle fade-in
                  and fade-out tailored to your chanting duration.
                </p>
              )}

              {instrumentalMode !== "none" && vocalMode !== "none" && (
                <div>
                  <label className="studio-muted mb-1 block text-[11px]">
                    Backing Music Volume ({Math.round(instrumentalVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.02}
                    value={instrumentalVolume}
                    onChange={(e) => setInstrumentalVolume(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              )}

              {vocalMode === "none" && instrumentalMode !== "none" && (
                <div>
                  <label className="studio-muted mb-1 block text-[11px]">
                    Instrumental Output Duration ({droneDurationSec}s)
                  </label>
                  <input
                    type="range"
                    min={15}
                    max={300}
                    step={15}
                    value={droneDurationSec}
                    onChange={(e) => setDroneDurationSec(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="studio-subcard space-y-3 rounded-xl border p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="studio-muted mb-1 block text-[11px] font-medium">
                  Cloud GPU Provider (ACE-Step Open-Weights)
                </label>
                <select
                  value={aceProvider}
                  onChange={(e) =>
                    setAceProvider(e.target.value as "fal" | "replicate")
                  }
                  className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs"
                >
                  <option value="fal">fal.ai (fal-ai/ace-step)</option>
                  <option value="replicate">Replicate (lucataco/ace-step)</option>
                </select>
              </div>

              <div>
                <label className="studio-muted mb-1 flex items-center justify-between text-[11px] font-medium">
                  <span>
                    {aceProvider === "fal" ? "fal.ai API Key" : "Replicate API Token"}
                  </span>
                  {((aceProvider === "fal" && caps?.hasEnvFalKey) ||
                    (aceProvider === "replicate" && caps?.hasEnvReplicateKey)) && (
                    <span className="text-emerald-500">Server key configured</span>
                  )}
                </label>
                <input
                  type="password"
                  value={aceApiKey}
                  onChange={(e) => setAceApiKey(e.target.value)}
                  placeholder={
                    (aceProvider === "fal" && caps?.hasEnvFalKey) ||
                    (aceProvider === "replicate" && caps?.hasEnvReplicateKey)
                      ? "Leave blank to use server env key"
                      : "Paste API key (sent only for this request)"
                  }
                  className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="studio-muted mb-1 block text-[11px] font-medium">
                  Musical Style &amp; Instrument Tags
                </label>
                <input
                  type="text"
                  value={aceTags}
                  onChange={(e) => setAceTags(e.target.value)}
                  className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="studio-muted mb-1 block text-[11px] font-medium">
                  Duration ({aceDurationSec}s)
                </label>
                <input
                  type="range"
                  min={30}
                  max={240}
                  step={15}
                  value={aceDurationSec}
                  onChange={(e) => setAceDurationSec(Number(e.target.value))}
                  className="mt-2 w-full accent-red-500"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="pill-err rounded-xl border px-3.5 py-2.5 text-xs font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="submit" disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {engine === "acestep"
                  ? "Generating AI Song (up to 2 min)..."
                  : "Mixing Audio Track..."}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {engine === "acestep"
                  ? "Generate Song with ACE-Step"
                  : "Generate & Mix Devotional Audio"}
              </>
            )}
          </Button>

          {outputUrl && (
            <a
              href={outputUrl}
              download={outputFileName}
              className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold hover:border-red-500/50"
            >
              <Download className="h-3.5 w-3.5 text-emerald-500" />
              Download {outputFileName}
              {outputDuration ? ` (${outputDuration}s)` : ""}
            </a>
          )}
        </div>

        {outputUrl && (
          <div className="studio-subcard rounded-xl border p-3">
            <p className="studio-subtle mb-2 text-[11px] font-semibold uppercase tracking-wider">
              Generated Audio Preview
            </p>
            <audio controls src={outputUrl} className="w-full" />
          </div>
        )}
      </form>
    </div>
  );
}
