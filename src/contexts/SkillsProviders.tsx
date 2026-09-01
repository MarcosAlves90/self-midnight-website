"use client";

import { AttributesProvider } from "./AttributesContext";
import { SkillsProvider } from "./SkillsContext";
import { StatusProvider } from "./StatusContext";

export function SkillsProviders({ children }: { children: React.ReactNode }) {
  return (
    <StatusProvider>
      <AttributesProvider>
        <SkillsProvider>{children}</SkillsProvider>
      </AttributesProvider>
    </StatusProvider>
  );
}
