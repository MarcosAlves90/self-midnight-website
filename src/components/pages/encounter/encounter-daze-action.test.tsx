import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { EncounterDazeAction } from "./encounter-daze-action";

function encounter(): EncounterDocument {
  const f = disarmFixture();
  return {
    id: "daze-1",
    adminId: "gm",
    participantUserIds: ["actor", "holder"],
    title: "Cena",
    status: "active",
    version: 3,
    state: f.encounter,
    session: f.session,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

describe("Atordoar action panel", () => {
  it("keeps optional controls collapsed and clarifies the actual condition and selection", () => {
    const markup = renderToStaticMarkup(<EncounterDazeAction encounter={encounter()} onApplyEvent={vi.fn()} />);
    expect(markup).toContain("Atordoar (deixa Tonto)");
    expect(markup).toContain("Perícia escolhida na ficha");
    expect(markup).toContain("Confirme como mestre");
    expect(markup).not.toContain("<details open");
    expect(markup).toContain('value="holder"');
    expect(markup).not.toContain('value="object"');
    expect(markup).toMatch(/type="submit"[^>]* disabled=""/);
  });

  it("does not mount without an active encounter and preserves outcome wording", () => {
    const active = encounter();
    const inactive = { ...active, status: "ended" as const };
    expect(renderToStaticMarkup(<EncounterDazeAction encounter={inactive} onApplyEvent={vi.fn()} />)).toBe("");
    const saved: EncounterDocument = { ...active, state: { ...active.state, lastDaze: {
      actorId: "actor", targetId: "holder", skillId: "ENGANACAO",
      round: active.state.round, outcome: "dazed", checkTotal: 18, resistanceTotal: 9,
    } } };
    const markup = renderToStaticMarkup(<EncounterDazeAction encounter={saved} onApplyEvent={vi.fn()} />);
    expect(markup).toContain('role="status"');
    expect(markup).toContain("18 contra 9");
    expect(markup).not.toContain("Stunned");
  });
});
