"use client";

import { useStudio } from "@/components/StudioContext";
import UserAccessPanel from "@/components/UserAccessPanel";

export default function AdminUsersView() {
  const { user, fetchAll } = useStudio();
  return (
    <UserAccessPanel
      currentAdminEmail={user.email}
      onRefreshStreams={fetchAll}
    />
  );
}
