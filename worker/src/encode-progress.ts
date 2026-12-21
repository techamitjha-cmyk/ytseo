// Turns ffmpeg `-progress pipe:1` output (key=value lines) into occasional human-readable
// log lines, so long pre-encodes don't look frozen in the job logs.

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface EncodeProgressOptions {
  /** Source duration in seconds; null/0 if unknown (then only time + speed are reported). */
  durationSec: number | null;
  /** Report every N percent when duration is known. Default 10. */
  stepPercent?: number;
  /** Report at most this often (ms) when duration is unknown. Default 30s. */
  intervalMs?: number;
  now?: () => number;
}

/**
 * Returns a function to feed each stdout line from `ffmpeg -progress pipe:1`.
 * It returns a message to log when there is something worth reporting, else null.
 */
export function createEncodeProgressTracker(opts: EncodeProgressOptions) {
  const duration = opts.durationSec && opts.durationSec > 0 ? opts.durationSec : null;
  const step = opts.stepPercent ?? 10;
  const intervalMs = opts.intervalMs ?? 30_000;
  const now = opts.now ?? Date.now;
  const startedAt = now();

  let outTimeSec = 0;
  let speed = "";
  let lastStep = 0;
  let lastReportAt = startedAt;

  return (line: string): string | null => {
    const eq = line.indexOf("=");
    if (eq < 0) return null;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();

    if (key === "out_time_us" || key === "out_time_ms") {
      // Both are microseconds in ffmpeg (out_time_ms is misnamed).
      const us = Number(value);
      if (Number.isFinite(us) && us >= 0) outTimeSec = us / 1_000_000;
      return null;
    }
    if (key === "speed") {
      speed = value === "N/A" ? "" : value;
      return null;
    }
    // A `progress=continue|end` line closes each block; report only there.
    if (key !== "progress" || value === "end") return null;

    const speedText = speed ? ` at ${speed}` : "";
    if (duration) {
      const pct = Math.min(99, Math.floor((outTimeSec / duration) * 100));
      const reached = Math.floor(pct / step) * step;
      if (reached <= lastStep) return null;
      lastStep = reached;
      const speedNum = parseFloat(speed);
      const eta =
        Number.isFinite(speedNum) && speedNum > 0
          ? `, ~${formatClock((duration - outTimeSec) / speedNum)} left`
          : "";
      return `${reached}% (${formatClock(outTimeSec)} / ${formatClock(duration)})${speedText}${eta}`;
    }

    const t = now();
    if (t - lastReportAt < intervalMs) return null;
    lastReportAt = t;
    return `${formatClock(outTimeSec)} of video encoded${speedText}`;
  };
}
