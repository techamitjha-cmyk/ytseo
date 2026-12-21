import { redirect } from "next/navigation";
import LiveStreamView from "@/components/views/LiveStreamView";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function LiveStreamPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/live-stream");

  if (canUserAccessPage(user, "live-stream")) {
    return <LiveStreamView />;
  }

  const trialJobs = await prisma.streamJob.findMany({
    where: { userId: user.id },
    select: { id: true, status: true, startedAt: true },
  });
  const hasActiveTrial = trialJobs.some((j) =>
    ["PREPARING", "DOWNLOADING", "LIVE", "STOPPING"].includes(j.status)
  );
  const hasUsedTrial = trialJobs.some(
    (j) => j.startedAt !== null || j.status === "STOPPED"
  );

  return (
    <LiveStreamView
      freeTrialMode={true}
      freeTrialUsed={hasUsedTrial && !hasActiveTrial}
    />
  );
}
