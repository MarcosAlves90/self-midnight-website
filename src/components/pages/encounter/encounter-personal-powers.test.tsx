// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterPersonalPowers } from "./encounter-personal-powers";

vi.hoisted(() => {
  const base = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...base, userAgent: "Node.js/26", get locks() { return base.locks; } },
    configurable: true,
  });
});
afterEach(cleanup);

const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "sombra" } as const;
function fixture() {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = { id: state.id, title: "Fixture", adminId: "gm", state,
    session, version: 3, status: "active", participantUserIds: ["actor"],
    createdAt: new Date(0), updatedAt: new Date(0) };
  const onApply = vi.fn().mockResolvedValue(undefined);
  return { encounter, onApply };
}
function showDetails(container: HTMLElement) {
  for (const details of container.querySelectorAll("details")) details.open = true;
}

it.each([false, true])("GM can flip the exact purchased focus at the current version: %s", async (approved) => {
  const f = fixture();
  const onLoad = vi.fn().mockResolvedValue({ actorId: "actor", version: 3, powers: [], secondChance: [{ focus, approved }] });
  showDetails(render(<EncounterPersonalPowers {...f} userId="gm" isAdmin adjudicationOnly isApplying={false} onLoad={onLoad} />).container);
  fireEvent.click(screen.getByRole("button", { name: "Consultar poderes" }));
  fireEvent.click(await screen.findByRole("button", { name: approved ? /Revogar aprova/ : "Aprovar foco" }));
  expect(f.onApply).toHaveBeenCalledWith({ type: "approve-second-chance-focus", participantId: "actor",
    expectedVersion: 3, focus, approved: !approved });
});

it.each([["actor", false, 3], ["gm", true, 2]] as const)(
  "hides approval for unauthorized users or stale results", async (userId, isAdmin, version) => {
    const f = fixture();
    const onLoad = vi.fn().mockResolvedValue({ actorId: "actor", version, powers: [], secondChance: [{ focus, approved: false }] });
    showDetails(render(<EncounterPersonalPowers {...f} userId={userId} isAdmin={isAdmin} adjudicationOnly={isAdmin} isApplying={false} onLoad={onLoad} />).container);
    fireEvent.click(screen.getByRole("button", { name: "Consultar poderes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Atualizar poderes" })).toBeDefined());
    expect(screen.queryByRole("button", { name: "Aprovar foco" })).toBeNull();
    expect(f.onApply).not.toHaveBeenCalled();
  },
);

it("keeps player powers out of the GM approval panel for another person's sheet", async () => {
  const f = fixture();
  const onLoad = vi.fn().mockResolvedValue({
    actorId: "actor", version: 3,
    powers: [{ powerId: "grow", kind: "manage-personal-size", name: "Crescer" }],
    secondChance: [{ focus, approved: false }],
  });
  const view = render(<EncounterPersonalPowers {...f} userId="gm" isAdmin isApplying={false} onLoad={onLoad} />);
  expect(screen.queryByRole("button", { name: "Consultar poderes" })).toBeNull();
  view.rerender(<EncounterPersonalPowers {...f} userId="gm" isAdmin adjudicationOnly isApplying={false} onLoad={onLoad} />);
  showDetails(view.container);
  fireEvent.click(screen.getByRole("button", { name: "Consultar poderes" }));
  expect(await screen.findByRole("button", { name: "Aprovar foco" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Ativar Crescer" })).toBeNull();
  view.rerender(<EncounterPersonalPowers {...f} userId="actor" isAdmin={false} isApplying={false} onLoad={onLoad} />);
  showDetails(view.container);
  expect(await screen.findByRole("button", { name: "Ativar Crescer" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Aprovar foco" })).toBeNull();
});
