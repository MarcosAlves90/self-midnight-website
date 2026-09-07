"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { IndividualSkeleton } from "@/components/pages/individual/individual-skeleton";
import { StatusSkeleton } from "@/components/pages/status/status-skeleton";
import { InventorySkeleton } from "@/components/pages/inventory/inventory-skeleton";
import {
  getDashboardPageKind,
  type DashboardPageKind,
} from "./dashboard-runtime-routing";

const IndividualProviders = dynamic(
  () =>
    import("./IndividualProviders").then(
      (module) => module.IndividualProviders,
    ),
  { loading: () => <IndividualSkeleton /> },
);
const SkillsProviders = dynamic(
  () => import("./SkillsProviders").then((module) => module.SkillsProviders),
  { loading: () => <StatusSkeleton /> },
);
const StatusProviders = dynamic(
  () => import("./StatusProviders").then((module) => module.StatusProviders),
  { loading: () => <StatusSkeleton /> },
);
const InventoryProviders = dynamic(
  () =>
    import("./InventoryProviders").then((module) => module.InventoryProviders),
  { loading: () => <InventorySkeleton /> },
);

function BaseProviders({ children }: { children: React.ReactNode }) {
  return children;
}

const providers: Record<
  DashboardPageKind,
  React.ComponentType<{ children: React.ReactNode }>
> = {
  base: BaseProviders,
  individual: IndividualProviders,
  status: StatusProviders,
  skills: SkillsProviders,
  inventory: InventoryProviders,
  encounter: BaseProviders,
};

export function DashboardRuntimeProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const Providers = providers[getDashboardPageKind(usePathname() || "")];

  if (Providers === BaseProviders) return children;

  return <Providers>{children}</Providers>;
}
