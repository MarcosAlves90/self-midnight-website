"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { DynamicBreadcrumb } from "@/components/ui/custom/dynamic-breadcrumb";
import { useAuth } from "@/contexts/AuthContext";

export function DashboardHeader() {
  const { loading } = useAuth();
  return (
    <header className="flex min-h-16 min-w-0 shrink-0 items-center gap-3 px-4 py-2">
      <SidebarTrigger
        aria-label="Mostrar ou ocultar menu"
        className="-ml-1 size-11 shrink-0"
      />
      <Separator
        orientation="vertical"
        className="shrink-0 data-[orientation=vertical]:h-5"
      />
      <DynamicBreadcrumb isLoading={loading} />
    </header>
  );
}
