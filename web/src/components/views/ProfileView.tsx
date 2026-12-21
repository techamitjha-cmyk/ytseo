"use client";

import ProfilePanel from "@/components/ProfilePanel";
import { useStudio } from "@/components/StudioContext";

export default function ProfileView() {
  const { user, streams, setUser } = useStudio();
  return (
    <ProfilePanel
      user={user}
      streams={streams}
      onUserUpdated={(updated) => setUser(updated)}
    />
  );
}
