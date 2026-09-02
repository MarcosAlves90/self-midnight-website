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
        <SidebarProvider defaultOpen>
          <Sidebar />
          <SidebarInset>
            <DashboardHeader />
            <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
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
