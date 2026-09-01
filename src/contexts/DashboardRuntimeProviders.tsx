"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { DashboardPageSkeleton } from "@/components/dashboard-page-skeleton";
import {
  getDashboardPageKind,
  type DashboardPageKind,
} from "./dashboard-runtime-routing";

const IndividualProviders = dynamic(
  () =>
    import("./IndividualProviders").then(
      (module) => module.IndividualProviders,
    ),
  { loading: () => <DashboardPageSkeleton /> },
);
const CharacterSheetRuntimeProvider = dynamic(
  () =>
    import("./CharacterSheetRuntimeProvider").then(
      (module) => module.CharacterSheetRuntimeProvider,
    ),
  { loading: () => <DashboardPageSkeleton /> },
);
const SkillsProviders = dynamic(
  () => import("./SkillsProviders").then((module) => module.SkillsProviders),
  { loading: () => <DashboardPageSkeleton /> },
);
const StatusProviders = dynamic(
  () => import("./StatusProviders").then((module) => module.StatusProviders),
  { loading: () => <DashboardPageSkeleton /> },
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
};

export function DashboardRuntimeProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const Providers = providers[getDashboardPageKind(usePathname() || "")];

  if (Providers === BaseProviders) return children;

  return (
    <CharacterSheetRuntimeProvider>
      <Providers>{children}</Providers>
    </CharacterSheetRuntimeProvider>
  );
}
