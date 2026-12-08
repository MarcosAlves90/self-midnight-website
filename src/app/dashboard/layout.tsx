import type { CSSProperties } from "react";
import { Sidebar } from "@/components/ui/custom/sidebar";
import { DashboardHeader } from "@/components/dashboard-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { Metadata } from "next";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { DashboardRuntimeProviders } from "@/contexts/DashboardRuntimeProviders";
import { CharacterProviders } from "@/contexts/CharacterProviders";
import { DashboardNewCharacterDialog } from "@/components/dashboard/dashboard-new-character-dialog";
import { AuthProviders } from "@/contexts/Providers";

const title = "Dashboard";
const description = "Painel de controle do MidNight Blue.";

export const metadata: Metadata = {
  title: {
    template: "%s | MidNight Blue",
    default: title,
  },
  description,
  ...buildSocialMetadata({ title, description }),
};

interface DashboardLayoutProps {
  children: React.ReactNode;
}

import RequireAuth from "@/components/config/auth/require-auth";

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <AuthProviders>
      <CharacterProviders>
        <SidebarProvider
          defaultOpen
          style={
            {
              "--sidebar-width": "calc(var(--spacing) * 72)",
              "--header-height": "calc(var(--spacing) * 12)",
            } as CSSProperties
          }
        >
          <Sidebar variant="inset" />
          <SidebarInset data-dashboard-scroll-layout className="min-w-0">
            <DashboardHeader />
            <div data-dashboard-content className="@container/main flex min-w-0 flex-1 flex-col px-4 py-4 md:py-6 lg:px-6">
              <RequireAuth>
                <DashboardRuntimeProviders>
                  {children}
                </DashboardRuntimeProviders>
              </RequireAuth>
            </div>
          </SidebarInset>
          <DashboardNewCharacterDialog />
        </SidebarProvider>
      </CharacterProviders>
    </AuthProviders>
  );
}
