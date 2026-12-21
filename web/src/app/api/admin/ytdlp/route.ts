import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { updateYtDlpOnWorker } from "@/lib/worker-client";

export async function POST() {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const result = await updateYtDlpOnWorker();
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update yt-dlp";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
