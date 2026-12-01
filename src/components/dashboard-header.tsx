"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { DynamicBreadcrumb } from "@/components/ui/custom/dynamic-breadcrumb";
import { useAuth } from "@/contexts/AuthContext";

export function DashboardHeader() {
  const { loading } = useAuth();
  return (
    <header data-dashboard-breadcrumb className="max-md:sticky max-md:top-0 max-md:z-30 max-md:bg-background max-md:pt-[max(0.25rem,env(safe-area-inset-top))] flex min-h-(--header-height) min-w-0 shrink-0 items-center gap-2 border-b px-4 py-1 lg:px-6">
      <SidebarTrigger
        aria-label="Mostrar ou ocultar menu"
        className="-ml-1 size-11 shrink-0"
      />
      <Separator
        orientation="vertical"
        className="shrink-0 mx-1 data-[orientation=vertical]:h-4"
      />
      <DynamicBreadcrumb isLoading={loading} />
    </header>
  );
}
