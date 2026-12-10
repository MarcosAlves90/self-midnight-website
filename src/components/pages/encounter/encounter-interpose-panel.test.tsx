// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {value: {...navigator, userAgent: "Node.js/26"}, configurable: true});
});
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { EFFECTS } from "@/lib/powers/effects";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterInterposePanel } from "./encounter-interpose-panel";

afterEach(cleanup);

function activeWindow(): EncounterDocument {
  const { encounter: state, session } = disarmFixture();
  const effect = EFFECTS.find(({ id }) => id === "dano")!;
  state.interposeWindow = {
    id: "window", round: state.round, eligibleIds: ["holder"],
    hit: {
      actorId: "actor", targetId: "protected", powerId: "strike", effectId: effect.id,
      attackTotal: 17, defenseClass: 12, outcome: "hit", criticalHit: false,
      target: { damage: 0, damageResistancePenalty: 0, conditions: [] },
    },
    use: {
      power: { id: "strike", name: "Strike", rank: 3, effects: [effect], descriptors: [], modifiers: [] },
      actorId: "actor", targetId: "protected", modifiers: [],
      rule: { effectId: effect.id, actionType: "standard" },
      targetDefense: { label: "Aparar", value: 2, kind: "defesa" },
    },
  };
  return { id: "table", title: "Table", version: 7, state, session, tabletop: true,
    adminId: "gm", participantUserIds: ["actor","holder"], status: "active", createdAt: new Date(0), updatedAt: new Date(0) };
}

it("shows the reaction only to the eligible linked owner, not an unrelated viewer", async () => {
  const apply = vi.fn().mockResolvedValue(undefined);
  const encounter = activeWindow();
  const view = render(<EncounterInterposePanel encounter={encounter} uid="actor" isAdministrator={false} apply={apply} />);
  expect(screen.queryByRole("region", { name: "Interposição" })).toBeNull();
  expect(screen.queryByText(/ataque 17/)).toBeNull();
  view.rerender(<EncounterInterposePanel encounter={encounter} uid="holder" isAdministrator={false} apply={apply} />);
  expect(screen.queryByRole("button", { name: "Resolver no alvo original" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Interpor com Holder" }));
  expect(apply).toHaveBeenCalledWith({ command:"claim", windowId:"window", interposerId:"holder", version:7 });
});

it("gives a second GM the ruling without offering another player's reaction, and hides a stale window", () => {
  const apply = vi.fn().mockResolvedValue(undefined);
  const encounter = activeWindow();
  const view = render(<EncounterInterposePanel encounter={encounter} uid="second-gm" isAdministrator apply={apply} />);
  expect(screen.queryByRole("button", { name: "Interpor com Holder" })).toBeNull();
  expect(screen.getByRole("button", { name: "Resolver no alvo original" })).toBeDefined();
  view.rerender(<EncounterInterposePanel encounter={{ ...encounter,
    state:{...encounter.state, round:encounter.state.round+1} }} uid="second-gm" isAdministrator apply={apply} />);
  expect(screen.queryByRole("region", { name: "Interposição" })).toBeNull();
});
