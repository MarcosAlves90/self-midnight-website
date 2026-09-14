import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Complication } from "@/lib/types/character";

let currentComplications: Complication[] = [];

vi.mock("@/contexts/IdentityContext", () => ({
  useIdentityActions: () => ({
    updateIdentity: vi.fn(),
    getField: () => currentComplications,
    subscribeToField: () => () => undefined,
  }),
}));

vi.mock("@/hooks/use-identity-field", () => ({
  useIdentityField: () => currentComplications,
}));

vi.mock("@/components/ui/tip", () => ({
  Tip: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/ui/form-input", () => ({
  FormInput: ({
    debounceMs: _debounceMs,
    ...props
  }: {
    debounceMs?: number;
    [key: string]: unknown;
  }) => <input {...props} />,
}));

import { ComplicationsSection } from "./complications-section";

function complication(
  id: string,
  name: string,
  description = "Descrição suficiente",
): Complication {
  return { id, name, description };
}

function renderSection(complications: Complication[]) {
  currentComplications = complications;
  return renderToStaticMarkup(<ComplicationsSection />);
}

describe("ComplicationsSection approval status", () => {
  it("shows the approved state when the canonical minimum is met", () => {
    const markup = renderSection([
      complication("motivation", "Motivação: Justiça"),
      complication("identity", "Identidade"),
    ]);

    expect(markup).toContain('data-approval-status="approved"');
    expect(markup).toContain("Ficha aprovada");
    expect(markup).toContain("2/2 complicações válidas");
  });

  it("shows actionable pending guidance for incomplete complications", () => {
    const markup = renderSection([
      complication("motivation", "Motivação: Justiça"),
      complication("incomplete", "Identidade", "  "),
    ]);

    expect(markup).toContain('data-approval-status="pending"');
    expect(markup).toContain("Ficha pendente");
    expect(markup).toContain("1/2 complicações válidas");
    expect(markup).toContain("Mínimo 2 complicações válidas");
  });
});
