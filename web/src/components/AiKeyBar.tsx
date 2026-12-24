"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import type { AiKeys, AiProvider } from "@/lib/ai-constants";

const STORAGE_KEY = "yt_studio_ai_keys_v1";

export function loadAiKeys(): AiKeys {
  if (typeof window === "undefined") {
    return { provider: "auto", geminiKey: "", openaiKey: "" };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { provider: "auto", geminiKey: "", openaiKey: "" };
    const parsed = JSON.parse(raw) as Partial<AiKeys>;
    const provider: AiProvider =
      parsed.provider === "gemini" || parsed.provider === "openai"
        ? parsed.provider
        : "auto";
    return {
      provider,
      geminiKey: parsed.geminiKey || "",
      openaiKey: parsed.openaiKey || "",
    };
  } catch {
    return { provider: "auto", geminiKey: "", openaiKey: "" };
  }
}

export function saveAiKeys(keys: AiKeys): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage errors
  }
}

export function useAiKeys() {
  const [keys, setKeys] = useState<AiKeys>({
    provider: "auto",
    geminiKey: "",
    openaiKey: "",
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setKeys(loadAiKeys());
    setReady(true);
  }, []);

  const updateKeys = useCallback((next: AiKeys) => {
    setKeys(next);
    saveAiKeys(next);
  }, []);

  const clearKeys = useCallback(() => {
    const empty: AiKeys = { provider: "auto", geminiKey: "", openaiKey: "" };
    setKeys(empty);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return {
    keys,
    ready,
    updateKeys,
    clearKeys,
    hasAnyKey: Boolean(keys.geminiKey?.trim() || keys.openaiKey?.trim()),
  };
}

export async function callAiApi<T = Record<string, unknown>>(
  keys: AiKeys,
  payload: Record<string, unknown>
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-ai-provider": keys.provider,
  };
  if (keys.geminiKey?.trim()) headers["x-gemini-api-key"] = keys.geminiKey.trim();
  if (keys.openaiKey?.trim()) headers["x-openai-api-key"] = keys.openaiKey.trim();

  const res = await fetch("/api/ai", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...payload, provider: keys.provider }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `AI request failed (${res.status})`);
  }
  return data;
}

export default function AiKeyBar({
  keys,
  onChange,
  onClear,
  compact = false,
}: {
  keys: AiKeys;
  onChange: (next: AiKeys) => void;
  onClear: () => void;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(
    !compact && !keys.geminiKey && !keys.openaiKey
  );
  const [showGemini, setShowGemini] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverStatus, setServerStatus] = useState<{
    hasServerGemini: boolean;
    hasServerOpenai: boolean;
  } | null>(null);

  useEffect(() => {
    void fetch("/api/ai")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setServerStatus({
            hasServerGemini: Boolean(d.hasServerGemini),
            hasServerOpenai: Boolean(d.hasServerOpenai),
          });
        }
      })
      .catch(() => undefined);
  }, []);

  const hasBrowserKey = Boolean(keys.geminiKey?.trim() || keys.openaiKey?.trim());
  const hasServerKey = Boolean(
    serverStatus?.hasServerGemini || serverStatus?.hasServerOpenai
  );
  const hasKey = hasBrowserKey || hasServerKey;

  async function handleTest() {
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await callAiApi<{ message?: string }>(keys, {
        action: "test_connection",
      });
      setStatusMsg({ ok: true, text: res.message || "Connected!" });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Connection failed",
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="studio-card rounded-2xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              hasKey
                ? "bg-emerald-500/15 text-emerald-500"
                : "bg-amber-500/15 text-amber-500"
            }`}
          >
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="studio-text text-sm font-semibold">
                AI Engine (Gemini &amp; ChatGPT / OpenAI)
              </p>
              {hasBrowserKey ? (
                <span className="pill-ok inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold">
                  <CheckCircle2 className="h-3 w-3" />
                  Browser Key Active
                </span>
              ) : hasServerKey ? (
                <span className="pill-ok inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold">
                  <CheckCircle2 className="h-3 w-3" />
                  Server Env Active (
                  {[
                    serverStatus?.hasServerGemini ? "Gemini" : "",
                    serverStatus?.hasServerOpenai ? "OpenAI" : "",
                  ]
                    .filter(Boolean)
                    .join(" + ")}
                  ) · Auto-Failover ON
                </span>
              ) : (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                  Add Key (or Server .env)
                </span>
              )}
            </div>
            <p className="studio-subtle flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-emerald-500" />
                Text/Social/Agents: Gemini → OpenAI
              </span>
              <span>· Images/TTS/STT: OpenAI → Gemini</span>
              <span>· Auto-switches on 429/quota limit</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={keys.provider}
            onChange={(e) =>
              onChange({ ...keys, provider: e.target.value as AiProvider })
            }
            className="studio-input h-8 rounded-lg border px-2.5 text-xs font-medium"
          >
            <option value="auto">Smart Auto + Failover</option>
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI (ChatGPT)</option>
          </select>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="studio-subcard studio-text h-8 rounded-lg border px-3 text-xs font-medium hover:border-red-500/50"
          >
            {expanded ? "Hide Keys" : hasKey ? "Manage Keys" : "Add API Keys"}
          </button>
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
          >
            {testing ? (
              <span className="inline-flex items-center gap-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Testing
              </span>
            ) : (
              "Test"
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800 md:grid-cols-2">
          <div>
            <label className="studio-muted mb-1 block text-xs font-medium">
              Google Gemini API Key (text, story, slides, STT, TTS, Imagen)
            </label>
            <div className="relative">
              <input
                type={showGemini ? "text" : "password"}
                value={keys.geminiKey || ""}
                onChange={(e) => onChange({ ...keys, geminiKey: e.target.value })}
                placeholder="AIzaSy..."
                className="studio-input h-9 w-full rounded-lg border px-3 pr-9 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowGemini((v) => !v)}
                className="studio-subtle absolute right-2 top-2 hover:text-red-500"
                aria-label="Toggle Gemini key visibility"
              >
                {showGemini ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="studio-muted block text-xs font-medium">
                OpenAI / ChatGPT API Key (GPT-4o-mini, DALL·E 3, Whisper, TTS)
              </label>
              {hasKey && (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setStatusMsg(null);
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-500 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showOpenai ? "text" : "password"}
                value={keys.openaiKey || ""}
                onChange={(e) => onChange({ ...keys, openaiKey: e.target.value })}
                placeholder="sk-..."
                className="studio-input h-9 w-full rounded-lg border px-3 pr-9 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowOpenai((v) => !v)}
                className="studio-subtle absolute right-2 top-2 hover:text-red-500"
                aria-label="Toggle OpenAI key visibility"
              >
                {showOpenai ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
            statusMsg.ok ? "pill-ok" : "pill-err"
          }`}
        >
          {statusMsg.text}
        </div>
      )}
    </div>
  );
}
