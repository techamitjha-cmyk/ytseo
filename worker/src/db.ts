import { Pool } from "pg";

export type StreamStatus =
  | "IDLE"
  | "SCHEDULED"
  | "PREPARING"
  | "DOWNLOADING"
  | "LIVE"
  | "STOPPING"
  | "STOPPED"
  | "ERROR";

export interface DestinationEntry {
  platform: string;
  rtmpUrl: string;
  keyEncrypted: string;
  keyLast4: string;
}

export interface StreamJobRow {
  id: string;
  user_id: string | null;
  title: string;
  youtube_url: string;
  youtube_urls: string[] | null;
  youtube_video_id: string;
  thumbnail_url: string | null;
  rtmp_url: string;
  stream_key_encrypted: string;
  stream_key_last4: string;
  destinations_json: DestinationEntry[] | null;
  loop: boolean;
  resolution: string;
  bitrate_kbps: number;
  duration_hours: number | null;
  scheduled_start_at: Date | null;
  scheduled_end_at: Date | null;
  watermark_data: string | null;
  watermark_pos: string | null;
  ticker_text: string | null;
  ticker_color: string | null;
  ticker_speed: number | null;
  ticker_live: boolean;
  status: StreamStatus;
  worker_pid: number | null;
  error_message: string | null;
  started_at: Date | null;
  ended_at: Date | null;
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}

export const pool = new Pool({ connectionString, max: 30 });

// An idle client whose connection drops (DB restart, network blip) emits 'error' on the
// pool. Without a listener Node treats it as unhandled and kills the worker. The pool
// discards that client by itself and opens a fresh one on the next query.
pool.on("error", (err) => {
  console.error("Postgres idle client error (connection dropped, will reconnect):", err.message);
});

export async function getStreamJob(id: string): Promise<StreamJobRow | null> {
  const result = await pool.query<StreamJobRow>(
    `SELECT id, user_id, title, youtube_url, youtube_urls, youtube_video_id, thumbnail_url, rtmp_url,
            stream_key_encrypted, stream_key_last4, destinations_json,
            loop, resolution, bitrate_kbps,
            duration_hours, scheduled_start_at, scheduled_end_at,
            watermark_data, watermark_pos,
            ticker_text, ticker_color, ticker_speed,
            ticker_live, status, worker_pid, error_message, started_at, ended_at
     FROM stream_jobs
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function claimDueScheduledJobs(): Promise<string[]> {
  const result = await pool.query<{ id: string }>(
    `UPDATE stream_jobs
     SET status = 'PREPARING',
         error_message = NULL,
         updated_at = NOW()
     WHERE id IN (
       SELECT id FROM stream_jobs
       WHERE status = 'SCHEDULED'
         AND scheduled_start_at IS NOT NULL
         AND scheduled_start_at <= NOW()
       ORDER BY scheduled_start_at ASC
       LIMIT 5
       FOR UPDATE SKIP LOCKED
     )
     RETURNING id`
  );
  return result.rows.map((r) => r.id);
}

export async function verifyUserEligibleForScheduledStart(
  jobId: string
): Promise<{ ok: boolean; reason?: string }> {
  const res = await pool.query<{
    user_id: string | null;
    role: string | null;
    is_active: boolean | null;
    max_streams: number | null;
    plan_tier: string | null;
    plan_expires_at: Date | null;
    allowed_pages: string[] | null;
  }>(
    `SELECT j.user_id, u.role, u.is_active, u.max_streams, u.plan_tier, u.plan_expires_at, u.allowed_pages
     FROM stream_jobs j
     LEFT JOIN users u ON u.id = j.user_id
     WHERE j.id = $1`,
    [jobId]
  );
  const row = res.rows[0];
  if (!row) return { ok: false, reason: "Stream job not found" };
  if (!row.user_id || row.role === "ADMIN") return { ok: true };
  if (row.is_active === false) {
    return {
      ok: false,
      reason: "Account suspended before scheduled start time.",
    };
  }

  if (
    row.plan_tier &&
    row.plan_tier !== "FREE" &&
    row.plan_expires_at &&
    new Date(row.plan_expires_at).getTime() < Date.now()
  ) {
    await pool.query(
      `UPDATE users
       SET plan_tier = 'FREE',
           plan_billing_cycle = NULL,
           plan_expires_at = NULL,
           allowed_pages = ARRAY['overview', 'analytics', 'profile'],
           max_streams = 1,
           updated_at = NOW()
       WHERE id = $1`,
      [row.user_id]
    );
    return {
      ok: false,
      reason:
        "Paid subscription expired before the scheduled start time. Renew Gold or Diamond to run scheduled broadcasts.",
    };
  }

  const allowedPages = Array.isArray(row.allowed_pages) ? row.allowed_pages : [];
  if (!allowedPages.includes("live-stream")) {
    return {
      ok: false,
      reason: "Live streaming permission is not active on this account.",
    };
  }

  const maxStreams = Math.max(1, Number(row.max_streams || 1));
  const activeRes = await pool.query<{ active_count: number }>(
    `SELECT COUNT(*)::int AS active_count
     FROM stream_jobs
     WHERE user_id = $1
       AND id <> $2
       AND status IN ('PREPARING', 'DOWNLOADING', 'LIVE')`,
    [row.user_id, jobId]
  );
  const activeCount = Number(activeRes.rows[0]?.active_count || 0);
  if (activeCount >= maxStreams) {
    return {
      ok: false,
      reason: `Active stream limit reached (max ${maxStreams} concurrent stream(s)) when scheduled start arrived.`,
    };
  }

  return { ok: true };
}

export async function updateStreamJob(
  id: string,
  updates: Partial<{
    status: StreamStatus;
    worker_pid: number | null;
    error_message: string | null;
    started_at: Date | null;
    ended_at: Date | null;
    scheduled_end_at: Date | null;
  }>
): Promise<void> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      fields.push(`${key} = $${idx}`);
      values.push(value);
      idx++;
    }
  }

  if (fields.length === 0) return;

  fields.push(`updated_at = NOW()`);
  values.push(id);

  await pool.query(
    `UPDATE stream_jobs SET ${fields.join(", ")} WHERE id = $${idx}`,
    values
  );
}

export async function appendLog(
  streamJobId: string,
  level: "info" | "warn" | "error",
  message: string
): Promise<void> {
  const trimmed = message.trim().slice(0, 2000);
  if (!trimmed) return;
  try {
    await pool.query(
      `INSERT INTO stream_logs (stream_job_id, level, message)
       SELECT $1, $2, $3
       WHERE EXISTS (SELECT 1 FROM stream_jobs WHERE id = $1)`,
      [streamJobId, level, trimmed]
    );
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "23503") {
      return;
    }
    console.warn("appendLog warning:", err instanceof Error ? err.message : err);
  }
}

export async function resetStaleJobsOnStartup(): Promise<number> {
  const result = await pool.query<{ id: string }>(
    `UPDATE stream_jobs
     SET status = 'STOPPED',
         worker_pid = NULL,
         scheduled_end_at = NULL,
         ended_at = NOW(),
         error_message = COALESCE(error_message, 'Worker restarted while stream was active'),
         updated_at = NOW()
     WHERE status IN ('PREPARING', 'DOWNLOADING', 'LIVE', 'STOPPING')
     RETURNING id`
  );
  return result.rowCount ?? 0;
}
