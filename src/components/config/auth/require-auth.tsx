"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { rememberCampaignInvitation } from "@/lib/campaign-route";
import { useAuth } from "@/contexts/AuthContext";

export default function RequireAuth({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { loading, user } = useAuth();

  React.useEffect(() => {
    if (!loading && !user) {
      try {
        rememberCampaignInvitation(window.location, window.sessionStorage);
      } catch {
        // Login should still work in restricted browser sessions.
      }
      router.replace("/login");
    }
  }, [loading, router, user]);

  return <>{children}</>;
}
