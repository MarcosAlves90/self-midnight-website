"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const CharacterProviders = dynamic(
  () =>
    import("./CharacterProviders").then((module) => module.CharacterProviders),
  { loading: () => null },
);
const IndividualProviders = dynamic(
  () =>
    import("./IndividualProviders").then(
      (module) => module.IndividualProviders,
    ),
  { loading: () => null },
);
const SkillsProviders = dynamic(
  () => import("./SkillsProviders").then((module) => module.SkillsProviders),
  { loading: () => null },
);
const StatusProviders = dynamic(
  () => import("./StatusProviders").then((module) => module.StatusProviders),
  { loading: () => null },
);

export function DashboardRuntimeProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const Providers = pathname.includes("/personagem/individual")
    ? IndividualProviders
    : pathname.includes("/personagem/status")
      ? StatusProviders
      : pathname.includes("/personagem/skills")
        ? SkillsProviders
        : CharacterProviders;

  return <Providers>{children}</Providers>;
}
