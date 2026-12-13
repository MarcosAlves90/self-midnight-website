// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDamageAttackOptions, EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterDamageAction } from "./encounter-damage-action";
import { EncounterSpatialPosition, tokenDetailsFrame } from "./encounter-spatial-position";
import { EncounterMapFinishing } from "./encounter-map-finishing";
import { EncounterMapConditionAttack } from "./encounter-map-condition-attack";
import { EncounterMapCureAction } from "./encounter-map-cure-action";
import { listCharacterCureOptions } from "@/modules/encounter-session-state/application/execute-character-cure";
import { EncounterWakeSleeper } from "./encounter-wake-sleeper";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";

const perspectiveProbe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tabletop-account-client", () => ({
  resolveTabletopGmSheetPerspective: perspectiveProbe,
}));
beforeEach(() => { perspectiveProbe.mockReset().mockResolvedValue(null); });

afterEach(cleanup);

function fixture(): EncounterDocument {
  const { encounter: state, session } = disarmFixture();
  return {
    id: "map-attack", state, session, version: 3, title: "Test map", adminId: "gm",
    participantUserIds: ["actor", "holder"], status: "active",
    createdAt: new Date(0), updatedAt: new Date(0),
  };
}
function choices(targetId = "holder", range: "close" | "ranged" = "ranged"): EncounterDamageAttackOptions {
  return {
    actorId: "actor",
    attacks: [{ powerId: "blast", effectId: "dano", label: "Rajada", range, rank: 8 }],
    targets: [{ participantId: targetId, label: targetId }],
    areaBursts: [], areaCloseCones: [], areaCloseLines: [], areaRangedBursts: [],
    areaRangedLines: [], areaPerceptions: [], areaPerceptionLines: [],
    multiattacks: [], splits: [], secondaries: [], vehicleTargets: [], objectTargets: [],
    areaPerceptionTargets: [],
  };
}

it("selects the opponent on the map and rolls their damage without manual values", async () => {
  const encounter = fixture();
  const onExecute = vi.fn().mockResolvedValue({
    actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano", outcome: "hit",
    attackTotal: 19, defenseClass: 12, criticalHit: false,
    resistance: { outcome: "failed", total: 14, difficultyClass: 23, degree: 2 },
    target: { damage: 1, damageResistancePenalty: 1, conditions: ["Atordoado"] },
  });
  function Map() {
    const [targetId, setTargetId] = useState<string>();
    return <>
      <EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
        isApplying={false} onApplyEvent={vi.fn()}
        onOpenAction={(action, id) => { if (action === "damage") setTargetId(id); }} />
      {targetId && <EncounterDamageAction encounter={encounter} currentUserId="actor"
        preferredTargetId={targetId} onLoadOptions={async () => choices()} onExecute={onExecute} />}
    </>;
  }
  render(<Map />);
  expect(screen.queryByRole("button", { name: "Atacar Holder" })).toBeNull();
  const token = screen.getByRole("button", { name: "Ver Holder no mapa" });
  fireEvent.click(token);
  expect(screen.queryByRole("menuitem", { name: "Atacar" })).toBeNull();
  fireEvent.contextMenu(token);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Atacar" }));
  const roll = await screen.findByRole("button", { name: "Rolar ataque" });
  fireEvent.click(roll);
  fireEvent.click(roll);
  expect(onExecute).toHaveBeenCalledTimes(1);
  expect(onExecute).toHaveBeenCalledWith({
    powerId: "blast", effectId: "dano", targetId: "holder", powerAttackPenalty: 0,
  });
  expect(await screen.findByText(/14 contra CD 23/)).toBeDefined();
  expect(screen.queryByRole("spinbutton")).toBeNull();
});

it.each(["holder", "gm"])("does not offer attacking on a different player's turn (%s)", (viewer) => {
  render(<EncounterSpatialPosition encounter={fixture()} currentUserId={viewer} isAdministrator={viewer === "gm"}
    isApplying={false} onApplyEvent={vi.fn()} onOpenAction={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /Holder pelo mapa|Ver Holder no mapa/ }));
  expect(screen.queryByRole("button", { name: "Atacar Holder" })).toBeNull();
});

it.each(["gm", "actor"])("offers a map-based hearing check only to the GM (%s)", async (viewer) => {
  const encounter = fixture();
  encounter.session = applySessionEvent(encounter.session!, { type: "apply-condition", condition: {
    id: "sleep", conditionId: "asleep", participantId: "holder", label: "Dormindo", components: ["condition"],
  } }).state;
  encounter.state.participants.actor.position = { x: 0, y: 0 };
  encounter.state.participants.holder.position = { x: 15, y: 0 };
  const onConfirm = vi.fn();
  function Map() {
    const [selected, select] = useState<string>();
    return <>
      <EncounterSpatialPosition encounter={encounter} currentUserId={viewer} isAdministrator={viewer === "gm"}
        onApplyEvent={vi.fn()} onOpenAction={(action, id) => { if (action === "wake-hearing") select(id); }} />
      {selected && <EncounterWakeSleeper encounter={encounter} targetId={selected} disabled={false} onConfirm={onConfirm} />}
    </>;
  }
  render(<Map />);
  fireEvent.contextMenu(screen.getByRole("button", { name: /Mover Holder pelo mapa|Ver Holder no mapa/ }));
  if (viewer !== "gm") {
    expect(screen.queryByRole("menuitem", { name: /Mestre/ })).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    return;
  }
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre/ }), { key: "ArrowRight" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Despertar/ }));
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Testar audição" });
  expect(within(button.closest("form")!).queryByRole("spinbutton")).toBeNull();
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Origem do som"), { target: { value: "actor" } });
  fireEvent.change(screen.getByLabelText("Barreira entre as peças"), { target: { value: "door" } });
  fireEvent.click(button);
  expect(onConfirm).toHaveBeenCalledWith({ type: "roll-wake-hearing", participantId: "holder",
    expectedVersion: 3, sourceParticipantId: "actor", subtle: false, barrier: "door" });
});

it("only lists executable condition powers of the acting sheet under Atacar", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  const open = vi.fn();
  const power = { powerId: "snare", effectId: "affliction-effect", label: "Laço", rank: 4, eligibleTargetIds: ["holder"] };
  render(<EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
    onApplyEvent={vi.fn()} onOpenAction={open}
    conditionAttackOptions={{
      affliction: {
        actorId: "actor",
        attacks: [power, { ...power, powerId: "close", label: "Toque", eligibleTargetIds: ["other"] }],
        targets: [{ participantId: "holder" }],
      },
      weaken: { actorId: "holder", attacks: [power], targets: [{ participantId: "holder" }] },
    }} />);
  const target = screen.getByRole("button", { name: "Ver Holder no mapa" });
  fireEvent.contextMenu(target);
  expect(screen.queryByRole("menuitem", { name: /Aflição/ })).toBeNull();
  expect(screen.queryByRole("menuitem", { name: /Mestre/ })).toBeNull();
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: "Atacar" }), { key: "ArrowRight" });
  expect(screen.queryByRole("menuitem", { name: /Enfraquecer/ })).toBeNull();
  expect(screen.queryByRole("menuitem", { name: /Toque/ })).toBeNull();
  fireEvent.click(await screen.findByRole("menuitem", { name: /Laço · Aflição/ }));
  expect(open).toHaveBeenCalledWith("affliction", "holder", undefined, "actor",
    JSON.stringify(["snare", "affliction-effect", null]));
});

it("keeps authorization and clicked GM target independent of the acting sheet", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  const open = vi.fn();
  const view = render(<EncounterSpatialPosition encounter={encounter} currentUserId="gm" isAdministrator
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  fireEvent.contextMenu(screen.getByRole("button", { name: "Mover Holder pelo mapa" }));
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre Só GM/ }), { key: "ArrowRight" });
  expect(screen.queryByRole("menuitem", { name: /Recuperação natural/ })).toBeNull();
  fireEvent.click(await screen.findByRole("menuitem", { name: /Conceder ponto heroico Só GM/ }));
  expect(open).toHaveBeenCalledWith("hero-point-grant", "holder");
  view.rerender(<EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  fireEvent.contextMenu(screen.getByRole("button", { name: "Ver Holder no mapa" }));
  expect(screen.queryByRole("menuitem", { name: /Mestre/ })).toBeNull();
});

it("does not silently replace a chosen power if the latest options no longer contain it", async () => {
  const execute = vi.fn();
  const preferred = JSON.stringify(["missing", "aflicao", null]);
  render(<EncounterMapConditionAttack label="Aflição" actorId="actor" actorName="Actor"
    targetId="holder" targetName="Holder" version={3} isExecuting={false} powerKey={preferred}
    load={async () => ({
      actorId: "actor",
      attacks: [{ powerId: "other", effectId: "aflicao", label: "Outro poder", rank: 1 }],
      targets: [{ participantId: "holder" }],
    })}
    execute={execute} />);
  const roll = await screen.findByRole<HTMLButtonElement>("button", { name: "Rolar Aflição" });
  await screen.findByText(/não tem um poder desse tipo disponível/);
  expect(roll.disabled).toBe(true);
  expect(screen.queryByText(/Outro poder/)).toBeNull();
  fireEvent.click(roll);
  expect(execute).not.toHaveBeenCalled();
});

it("never substitutes a different eligible target when the selected target is missing", async () => {
  const onExecute = vi.fn();
  render(<EncounterDamageAction encounter={fixture()} currentUserId="actor" preferredTargetId="holder"
    onLoadOptions={async () => choices("other")} onExecute={onExecute} />);
  expect(await screen.findByText(/não está disponível para um ataque direto/)).toBeDefined();
  expect(screen.queryByRole("button", { name: "Rolar ataque" })).toBeNull();
  expect(onExecute).not.toHaveBeenCalled();
});

it("hides target attacks and stops an open attack after a synchronized stun", async () => {
  const ready: EncounterDocument = { ...fixture(), tabletop: true };
  const onExecute = vi.fn();
  const onOpenAction = vi.fn();
  const stunned = { ...ready, version: 4,
    session: applySessionEvent(ready.session!, {
      type: "apply-condition",
      condition: { id: "stun", participantId: "actor", conditionId: "atordoado", label: "Atordoado", components: ["action"] },
    }).state,
  };
  const view = render(<EncounterDamageAction encounter={ready} currentUserId="actor"
    preferredTargetId="holder" onLoadOptions={async () => choices()} onExecute={onExecute} />);
  expect(await screen.findByRole("button", { name: "Rolar ataque" })).toBeTruthy();
  view.rerender(<EncounterDamageAction encounter={stunned} currentUserId="actor"
    preferredTargetId="holder" onLoadOptions={async () => choices()} onExecute={onExecute} />);
  expect(screen.queryByRole("button", { name: "Rolar ataque" })).toBeNull();
  expect(screen.getByText(/Uma condição impede esta ficha de agir/)).toBeTruthy();
  expect(onExecute).not.toHaveBeenCalled();
  view.rerender(<EncounterSpatialPosition encounter={stunned} currentUserId="actor" isAdministrator={false}
    isApplying={false} onApplyEvent={vi.fn()} onOpenAction={onOpenAction} allowDemoralize />);
  fireEvent.contextMenu(screen.getByRole("button", { name: "Ver Holder no mapa" }));
  for (const name of ["Atacar", "Fintar", "Desmoralizar", "Causar Aflição", "Enfraquecer"]) {
    expect(screen.queryByRole("menuitem", { name })).toBeNull();
  }
  expect(onOpenAction).not.toHaveBeenCalled();
});

it("prevents submitting a melee option when map positions are out of reach", async () => {
  const onExecute = vi.fn();
  const encounter = fixture();
  encounter.state.participants.holder.position = { x: 100, y: 0 };
  render(<EncounterDamageAction encounter={encounter} currentUserId="actor" preferredTargetId="holder"
    onLoadOptions={async () => choices("holder", "close")} onExecute={onExecute} />);
  const roll = await screen.findByRole<HTMLButtonElement>("button", { name: "Rolar ataque" });
  await waitFor(() => expect(roll.disabled).toBe(true));
  fireEvent.click(roll);
  expect(onExecute).not.toHaveBeenCalled();
});

it("keeps advanced actions locked while the same attack request is pending", async () => {
  let release!: () => void;
  const onExecute = vi.fn().mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
  render(<EncounterDamageAction encounter={fixture()} currentUserId="actor" preferredTargetId="holder"
    onLoadOptions={async () => choices()} onExecute={onExecute} />);
  fireEvent.click(await screen.findByRole("button", { name: "Rolar ataque" }));
  const advanced = screen.getByRole<HTMLButtonElement>("button", { name: "Ver outras formas de causar Dano" });
  expect(advanced.disabled).toBe(true);
  fireEvent.click(advanced);
  expect(screen.getByRole("region", { name: "Ataque pelo mapa" })).toBeDefined();
  expect(onExecute).toHaveBeenCalledTimes(1);
  release();
  await waitFor(() => expect(advanced.disabled).toBe(false));
});

it("keeps the selected owned sheet separate from target and turn", async () => {
  const encounter = fixture();
  // Keep a second sheet under the same owner.
  encounter.state = { ...encounter.state, participants: { ...encounter.state.participants,
    holder: { ...encounter.state.participants.holder, userId: "actor" },
  } };
  const open = vi.fn();
  const view = render(<EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  const actor = screen.getByRole("button", { name: "Ver Actor no mapa, seu personagem, ficha em uso" });
  const holder = screen.getByRole("button", { name: "Ver Holder no mapa, seu personagem" });
  const useIcon = "[data-token-perspective-cue]";
  const ownIcon = "[data-token-ownership-cue]";
  expect(actor.querySelector(useIcon)?.querySelector("svg.lucide-clipboard-check")).toBeTruthy();
  expect(actor.querySelector(ownIcon)?.querySelector("svg.lucide-user-round")).toBeTruthy();
  expect(actor.querySelector(ownIcon)?.getAttribute("title")).toBe("Seu personagem");
  expect(holder.querySelector(ownIcon)).toBeTruthy();
  expect(holder.querySelector(useIcon)).toBeNull();
  fireEvent.contextMenu(holder);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Usar esta ficha" }));
  expect(screen.getByRole("button", { name: "Ver Holder no mapa, seu personagem, ficha em uso" })).toBeDefined();
  expect(holder.querySelector(useIcon)).toBeTruthy();
  expect(actor.querySelector(useIcon)).toBeNull();
  fireEvent.click(actor);
  expect(holder.querySelector(useIcon)).toBeTruthy();
  view.rerender(<EncounterSpatialPosition encounter={{ ...encounter, version: encounter.version + 1,
    state: { ...encounter.state, activeParticipantId: "actor" } }} currentUserId="actor" isAdministrator={false}
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  expect(holder.querySelector(useIcon)).toBeTruthy();
  expect(actor.querySelector(useIcon)).toBeNull();
  fireEvent.contextMenu(actor);
  expect(await screen.findByRole("menuitem", { name: "Usar esta ficha" })).toBeDefined();
  expect(screen.queryByRole("menuitem", { name: "Atacar" })).toBeNull();
  expect(open).not.toHaveBeenCalled();
});

it("offers the one placed cross-account sheet outside combat and rechecks before choosing it", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  encounter.state = { ...encounter.state, started: false, activeParticipantId: null,
    participants: { ...encounter.state.participants,
      actor: { ...encounter.state.participants.actor, position: undefined },
      holder: { ...encounter.state.participants.holder, position: { x: 0, y: 0 } },
    },
  };
  const choose = vi.fn();
  const write = vi.fn();
  perspectiveProbe.mockResolvedValue("holder");
  const view = render(<EncounterSpatialPosition encounter={encounter} currentUserId="gm" isAdministrator
    onApplyEvent={write} onSheetPerspectiveChange={choose} />);
  expect(perspectiveProbe).not.toHaveBeenCalled();
  fireEvent.contextMenu(screen.getByRole("button", { name: /Holder pelo mapa/ }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Usar esta ficha" }));
  const chosen = await screen.findByRole("button", { name: /Holder pelo mapa, ficha em uso/ });
  expect(chosen.querySelector("[data-token-perspective-cue]")).toBeTruthy();
  expect(chosen.querySelector("[data-token-ownership-cue]")).toBeNull();
  await waitFor(() => expect(choose).toHaveBeenLastCalledWith("holder"));
  expect(perspectiveProbe).toHaveBeenCalledTimes(2);
  expect(write).not.toHaveBeenCalled();
  view.rerender(<EncounterSpatialPosition encounter={encounter} currentUserId="spectator"
    isAdministrator={false} onApplyEvent={write} onSheetPerspectiveChange={choose} />);
  expect(screen.getByRole("button", { name: "Ver Holder no mapa" }).querySelector("[data-token-perspective-cue]")).toBeNull();
});

it("does not adopt a cross-account sheet revoked after the menu opened", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  encounter.state.participants.holder.position = { x: 0, y: 0 };
  perspectiveProbe.mockResolvedValueOnce("holder").mockResolvedValueOnce(null);
  render(<EncounterSpatialPosition encounter={encounter} currentUserId="gm" isAdministrator onApplyEvent={vi.fn()} />);
  fireEvent.contextMenu(screen.getByRole("button", { name: /Holder pelo mapa/ }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Usar esta ficha" }));
  expect(await screen.findByText("Esta ficha não está disponível.")).toBeDefined();
  expect(screen.queryByRole("button", { name: /Holder pelo mapa, ficha em uso/ })).toBeNull();
});

it("clears a chosen cross-account perspective when the sheet is no longer visible on focus", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  encounter.state.participants.holder.position = { x: 0, y: 0 };
  perspectiveProbe.mockResolvedValue("holder");
  const onPerspective = vi.fn();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  try {
    render(<EncounterSpatialPosition encounter={encounter} currentUserId="gm" isAdministrator
      onApplyEvent={vi.fn()} onSheetPerspectiveChange={onPerspective} />);
    fireEvent.contextMenu(screen.getByRole("button", { name: /Holder pelo mapa/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Usar esta ficha" }));
    await screen.findByRole("button", { name: /Holder pelo mapa, ficha em uso/ });
    // The cue can paint before the passive effects subscribe to window focus.
    await waitFor(() => expect(onPerspective).toHaveBeenLastCalledWith("holder"));
    const before = perspectiveProbe.mock.calls.length;
    perspectiveProbe.mockResolvedValue(null);
    visibility.mockReturnValue("hidden");
    fireEvent(window, new Event("focus"));
    expect(perspectiveProbe).toHaveBeenCalledTimes(before);

    visibility.mockReturnValue("visible");
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(perspectiveProbe).toHaveBeenCalledTimes(before + 1));
    expect(await screen.findByText("Esta ficha não está disponível.")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Holder pelo mapa, ficha em uso/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Holder pelo mapa/ }).querySelector("[data-token-perspective-cue]")).toBeNull();
    await waitFor(() => expect(onPerspective).toHaveBeenLastCalledWith(null));
  } finally {
    visibility.mockRestore();
  }
});

it("does not offer Atacar from a context click while another action is applying", async () => {
  const encounter = fixture();
  const open = vi.fn();
  const props = { encounter, currentUserId: "actor", isAdministrator: false, onApplyEvent: vi.fn(), onOpenAction: open };
  const view = render(<EncounterSpatialPosition {...props} isApplying />);
  const holder = screen.getByRole("button", { name: "Ver Holder no mapa" });
  fireEvent.contextMenu(holder);
  expect(screen.queryByRole("menuitem", { name: "Atacar" })).toBeNull();
  expect(open).not.toHaveBeenCalled();
  view.rerender(<EncounterSpatialPosition {...props} isApplying={false} />);
  fireEvent.contextMenu(holder);
  expect(await screen.findByRole("menuitem", { name: "Atacar" })).toBeDefined();
});

it("opens Cure for exactly the chosen eligible target from the active sheet", async () => {
  const encounter = fixture();
  const open = vi.fn();
  render(<EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
    onApplyEvent={vi.fn()} onOpenAction={open} ordinaryCureTargetIds={new Set(["holder"])} />);
  const target = screen.getByRole("button", { name: "Ver Holder no mapa" });
  fireEvent.click(target);
  expect(open).not.toHaveBeenCalled();
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: /^Curar$/ }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith("cure", "holder", undefined, "actor");
});

it("submits neither stale nor repeated Cure and binds the valid action to version and target", async () => {
  const execute = vi.fn().mockResolvedValue({ outcome: "success", healed: 1 });
  const base = {
    ...listCharacterCureOptions({ powers: [], skills: [] }), actorId: "actor",
    targets: [{ participantId: "holder", label: "Holder" }],
    cures: [{ powerId: "aid-1", effectId: "cura", label: "Cura", rank: 2, range: "close" as const }],
  };
  const props = {
    actorId: "actor", targetId: "holder", actorName: "Actor", targetName: "Holder",
    version: 3, isExecuting: false, execute,
  };
  const view = render(<EncounterMapCureAction {...props} options={{ ...base, actorId: "other" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Rolar Cura" }));
  expect(execute).not.toHaveBeenCalled();
  view.rerender(<EncounterMapCureAction {...props} options={base} />);
  const button = screen.getByRole("button", { name: "Rolar Cura" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(await screen.findByText("1 condição de Dano recuperada.")).toBeDefined();
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledWith({
    powerId: "aid-1", effectId: "cura", targetId: "holder", expectedVersion: 3,
  });
});

it.each([["affliction", "Aflição"], ["weaken", "Enfraquecer"]] as const)(
  "locks %s to the right-clicked token and acting sheet",
  async (action, label) => {
    const open = vi.fn();
    const power = { powerId: "test-power", effectId: action, label: "Poder", rank: 3, eligibleTargetIds: ["holder"] };
    render(<EncounterSpatialPosition encounter={fixture()} currentUserId="actor" isAdministrator={false}
      onApplyEvent={vi.fn()} onOpenAction={open}
      conditionAttackOptions={{ [action]: { actorId: "actor", attacks: [power], targets: [{ participantId: "holder" }] } }} />);
    const target = screen.getByRole("button", { name: "Ver Holder no mapa" });
    fireEvent.click(target);
    expect(screen.queryByRole("menuitem", { name: "Atacar" })).toBeNull();
    fireEvent.contextMenu(target);
    fireEvent.keyDown(await screen.findByRole("menuitem", { name: "Atacar" }), { key: "ArrowRight" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Poder · " + label }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(action, "holder", undefined, "actor",
      JSON.stringify(["test-power", action, null]));
  },
);

it("uses the authoritative actor, target and rank, rejects a removed target and guards rapid repeated rolls", async () => {
  const attack = { powerId: "p1", effectId: "af1", label: "Poder do medo", rank: 9, eligibleTargetIds: ["holder"] };
  const execute = vi.fn().mockResolvedValue({ outcome: "miss" });
  const load = vi.fn().mockResolvedValueOnce({
    actorId: "another-sheet", attacks: [attack], targets: [{ participantId: "holder" }],
  }).mockResolvedValue({
    actorId: "actor", attacks: [attack], targets: [{ participantId: "holder" }],
  });
  const props = { actorId: "actor", actorName: "Actor", targetId: "holder", targetName: "Holder",
    label: "Aflição", isExecuting: false, load, execute };
  const view = render(<EncounterMapConditionAttack {...props} version={3} />);
  await screen.findByText(/não tem um poder/);
  const roll = screen.getByRole<HTMLButtonElement>("button", { name: "Rolar Aflição" });
  expect(roll.disabled).toBe(true);
  view.rerender(<EncounterMapConditionAttack {...props} version={4} />);
  await screen.findByText("Poder do medo · graduação 9");
  expect(roll.disabled).toBe(false);
  view.rerender(<EncounterMapConditionAttack {...props} version={5} targetName={undefined} />);
  expect(await screen.findByText("Esse alvo não está mais na mesa.")).toBeDefined();
  fireEvent.click(roll);
  expect(execute).not.toHaveBeenCalled();
  view.rerender(<EncounterMapConditionAttack {...props} version={6} />);
  await screen.findByText("Poder do medo · graduação 9");
  fireEvent.click(roll);
  fireEvent.click(roll);
  expect(execute).toHaveBeenCalledTimes(1); expect(execute).toHaveBeenCalledWith({
    powerId: "p1", effectId: "af1", targetId: "holder", expectedVersion: 6,
  });
  await screen.findByText("O ataque errou o alvo.");
});


function finishingFixture(): EncounterDocument {
  const encounter = fixture();
  encounter.tabletop = true;
  encounter.state.participants.actor.position = { x: 0, y: 0 };
  encounter.state.participants.holder.position = { x: 5, y: 0 };
  encounter.session = applySessionEvent(encounter.session!, {
    type: "apply-condition", condition: {
      id: "down", conditionId: "indefeso", participantId: "holder", label: "Indefeso", components: ["condition"],
    },
  }).state;
  return encounter;
}

it.each(["owner", "other-gm", "npc-gm", "distant", "wall", "cover", "unknown"] as const)("scopes map finalization for %s", async (scenario) => {
  const encounter = finishingFixture();
  const gm = scenario === "other-gm" || scenario === "npc-gm";
  if (scenario === "npc-gm") encounter.state.participants.actor.npcCampaignId = "npc-demo";
  if (scenario === "distant") encounter.state.participants.holder.position = { x: 10, y: 0 };
  if (scenario === "wall") encounter.state = applyEncounterEvent(encounter.state, { type: "add-line-of-effect-blocker",
    blocker: { id: "private-wall", start: { x: 2, y: -1 }, end: { x: 2, y: 1 } } }).state;
  if (scenario === "cover" || scenario === "unknown") encounter.state = applyEncounterEvent(encounter.state, {
    type: "set-direct-attack-visibility", attackerId: "actor", targetId: "holder", expectedVersion: encounter.version,
    cover: scenario === "cover" ? "complete" : "none", concealment: scenario === "unknown" ? "unknown-location" : "none",
  }).state;
  const open = vi.fn();
  render(<EncounterSpatialPosition encounter={encounter} currentUserId={gm ? "gm" : "actor"} isAdministrator={gm}
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  const target = screen.getByRole("button", { name: /Holder pelo mapa|Ver Holder no mapa/ });
  fireEvent.click(target);
  expect(open).not.toHaveBeenCalled();
  fireEvent.contextMenu(target);
  if (scenario !== "owner" && scenario !== "npc-gm") {
    expect(screen.queryByRole("menuitem", { name: "Finalização desarmada" })).toBeNull();
    return;
  }
  fireEvent.click(await screen.findByRole("menuitem", { name: "Finalização desarmada" }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith("finishing", "holder", undefined, "actor");
});

it("never substitutes another target and never sends an outdated or repeated finalization", async () => {
  const encounter = finishingFixture();
  const apply = vi.fn().mockResolvedValue({ ...encounter, version: 6, state: { ...encounter.state,
    lastFinishingAttack: { attackerId: "actor", targetId: "holder", round: encounter.state.round,
      outcome: "hit", resolution: "routine", critical: false, defeated: false },
  } });
  const props = { encounter, actorId: "actor", targetId: "holder", isReferee: true, disabled: false, apply };
  const view = render(<EncounterMapFinishing {...props} />);
  const go = screen.getByRole<HTMLButtonElement>("button", { name: "Executar finalização" });
  fireEvent.change(screen.getByLabelText("Modo da finalização"), { target: { value: "lethal" } });
  expect(go.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(go.disabled).toBe(false);
  view.rerender(<EncounterMapFinishing {...props}
    encounter={{ ...encounter, version: 4, state: { ...encounter.state, activeParticipantId: "holder" } }} />);
  expect(go.disabled).toBe(true);
  fireEvent.click(go);
  expect(apply).not.toHaveBeenCalled();
  view.rerender(<EncounterMapFinishing {...props} key="another-open" encounter={{ ...encounter, version: 5 }} isReferee={false} />);
  const fresh = screen.getByRole<HTMLButtonElement>("button", { name: "Executar finalização" });
  expect(screen.queryByText("Ataque rolado com intenção letal")).toBeNull();
  fireEvent.click(fresh);
  fireEvent.click(fresh);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith({type: "finishing-attack", participantId: "actor", targetId: "holder", expectedVersion: 5, resolution: "routine"});
  expect(await screen.findByRole("status")).toBeDefined();
});


it("does not report success when the mutation returned no confirmation", async () => {
  const encounter = finishingFixture();
  const apply = vi.fn().mockResolvedValue(undefined);
  render(<EncounterMapFinishing encounter={encounter} actorId="actor" targetId="holder"
    isReferee={false} disabled={false} apply={apply} />);
  fireEvent.click(screen.getByRole("button", { name: "Executar finalização" }));
  expect((await screen.findByRole("alert")).textContent).toContain("não confirmou a manobra");
  expect(screen.queryByText("Acertou.")).toBeNull();
});


it.each(["owner", "spectator", "gm-visiting", "wall", "distant", "legacy-owner"] as const)("orders Trip from the target menu: %s", async (viewer) => {
  const encounter = fixture();
  if (viewer !== "legacy-owner") encounter.tabletop = true;
  encounter.state.participants.actor.position = { x: 0, y: 0 };
  encounter.state.participants.holder.position = { x: viewer === "distant" ? 20 : 5, y: 0 };
  if (viewer === "wall") encounter.state = applyEncounterEvent(encounter.state, { type: "add-line-of-effect-blocker",
    blocker: { id: "wall", start: { x: 2, y: -1 }, end: { x: 2, y: 1 } } }).state;
  const open = vi.fn();
  render(<EncounterSpatialPosition encounter={encounter}
    currentUserId={viewer === "spectator" ? "spectator" : viewer === "gm-visiting" ? "other-gm" : "actor"} isAdministrator={viewer === "gm-visiting"}
    onApplyEvent={vi.fn()} onOpenAction={open} />);
  const target = screen.getByRole("button", { name: /Holder pelo mapa|Ver Holder no mapa/ });
  fireEvent.click(target);
  expect(open).not.toHaveBeenCalled();
  fireEvent.contextMenu(target);
  if (viewer !== "owner") {
    expect(screen.queryByRole("menuitem", { name: "Derrubar" })).toBeNull();
    return;
  }
  fireEvent.click(await screen.findByRole("menuitem", { name: "Derrubar" }));
  expect(open).toHaveBeenCalledWith("trip", "holder", undefined, "actor");
  expect(open).toHaveBeenCalledOnce();
});


it.each(["owner", "other-gm", "no-ally", "non-tabletop"] as const)("scopes token Aid to its selected actor and opponent (%s)", async (scenario) => {
  const encounter = fixture();
  if (scenario !== "non-tabletop") encounter.tabletop = true;
  if (scenario !== "no-ally") {
    encounter.state = { ...encounter.state, participants: { ...encounter.state.participants,
      ally: { ...encounter.state.participants.holder, id: "ally", label: "Ally", position: { x: 5, y: 0 } },
    } };
    encounter.session = applySessionEvent(encounter.session!, {
      type: "register-participant", participantId: "ally", kind: "character",
    }).state;
  }
  const open = vi.fn();
  render(<EncounterSpatialPosition encounter={encounter} currentUserId={scenario === "other-gm" ? "gm" : "actor"}
    isAdministrator={scenario === "other-gm"} onApplyEvent={vi.fn()} onOpenAction={open} />);
  const target = screen.getByRole("button", { name: /Holder pelo mapa|Ver Holder no mapa/ });
  fireEvent.contextMenu(target);
  if (scenario !== "owner") {
    expect(screen.queryByRole("menuitem", { name: "Ajudar" })).toBeNull();
    return;
  }
  fireEvent.click(await screen.findByRole("menuitem", { name: "Ajudar" }));
  expect(open).toHaveBeenCalledWith("aid", "holder", undefined, "actor");
});


async function openHolderRemoval() {
  fireEvent.contextMenu(screen.getByRole("button", { name: "Mover Holder pelo mapa" }));
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre Só GM/ }), { key: "ArrowRight" });
  const option = await screen.findByRole("menuitem", { name: /Remover da mesa/ });
  expect(option.textContent).toContain("Só GM");
  expect(option.dataset.variant === "destructive" || option.querySelector(".text-destructive")).toBeTruthy();
  fireEvent.click(option);
  return screen.findByRole("alertdialog", { name: "Remover Holder da mesa?" });
}

it("removes only the piece named in the GM menu after explicit confirmation", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  const remove = vi.fn().mockResolvedValue(undefined);
  render(<EncounterSpatialPosition encounter={encounter} currentUserId="gm" isAdministrator
    onApplyEvent={vi.fn()} onRemoveTabletopPiece={remove} onOpenAction={vi.fn()} />);
  const confirmed = await openHolderRemoval();
  expect(confirmed.textContent).toContain("A ficha original e o acesso da conta não serão apagados.");
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(within(confirmed).getByRole("button", { name: "Remover da mesa" }));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith("holder", 3);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(await screen.findByText("Holder foi removido do mapa.")).toBeTruthy();
});

it("blocks a confirmation once the map revision changes and restores focus on cancel", async () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  const remove = vi.fn();
  const map = (state: EncounterDocument) => <EncounterSpatialPosition encounter={state} currentUserId="gm" isAdministrator
    onApplyEvent={vi.fn()} onRemoveTabletopPiece={remove} onOpenAction={vi.fn()} />;
  const view = render(map(encounter));
  const original = await openHolderRemoval();
  view.rerender(map({ ...encounter, version: 4 }));
  expect((within(original).getByRole("button", { name: "Remover da mesa" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(original).getByRole("button", { name: "Cancelar" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Mover Holder pelo mapa" })));
  expect(remove).not.toHaveBeenCalled();
});

it("does not show removal to a player who owns the piece", () => {
  const encounter: EncounterDocument = { ...fixture(), tabletop: true };
  render(<EncounterSpatialPosition encounter={encounter} currentUserId="holder" isAdministrator={false}
    onApplyEvent={vi.fn()} onRemoveTabletopPiece={vi.fn()} />);
  fireEvent.contextMenu(screen.getByRole("button", { name: /Holder (pelo mapa|no mapa)/ }));
  expect(screen.queryByRole("menuitem", { name: /Mestre|Remover da mesa/ })).toBeNull();
});


it.each([
  [{ x: 24, y: 36 }, { width: 390, height: 500 }, { left: 8, top: 64, width: 192 }],
  [{ x: 375, y: 470 }, { width: 390, height: 500 }, { left: 190, top: 362, width: 192 }],
  [{ x: 50, y: 120 }, { width: 100, height: 130 }, { left: 8, top: 12, width: 84 }],
] as const)("keeps token details within the board at its edges (%j)", (anchor, viewport, expected) => {
  expect(tokenDetailsFrame(anchor, 40, viewport)).toEqual(expected);
});

it("opens passive token details outside the token stacking context and keeps the action menu independent", async () => {
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500);
  try {
    const encounter = fixture();
    encounter.state.participants.actor.position = { x: 0, y: 0 };
    encounter.state.participants.holder.position = { x: 5, y: 0 };
    render(<EncounterSpatialPosition encounter={encounter} currentUserId="actor" isAdministrator={false}
      isApplying={false} onApplyEvent={vi.fn()} onOpenAction={vi.fn()} />);
    const token = screen.getByRole("button", { name: "Ver Holder no mapa" });
    const layer = document.querySelector("[data-token-details-layer]")!;
    expect(layer.querySelector("[data-token-details]")).toBeNull();
    expect(document.getElementById(token.getAttribute("aria-describedby")!)?.textContent).toContain("Tamanho");
    fireEvent.focus(token);
    const details = layer.querySelector('[data-token-details="holder"]')!;
    expect(layer.classList.contains("pointer-events-none")).toBe(true);
    expect(details.textContent).toContain("Holder");
    expect(token.contains(details)).toBe(false);
    fireEvent.keyDown(token, { key: "Escape" });
    expect(layer.querySelector("[data-token-details]")).toBeNull();
    fireEvent.contextMenu(token);
    expect(await screen.findByRole("menuitem", { name: "Atacar" })).toBeDefined();
  } finally {
    width.mockRestore();
    height.mockRestore();
  }
});

it.each([false, true])("exposes the contextual GM combat command and not the player's (outside=%s)", async (outside) => {
  const draft = fixture();
  const holder = draft.state.participants.holder;
  const encounter: EncounterDocument = { ...draft, tabletop: true, state: { ...draft.state, participants: {
    ...draft.state.participants, holder: { ...holder,
      initiativeProfile: { id: holder.id, agility: 0, dodge: 0, awareness: 0, improvedInitiativeRanks: 0 },
      ...(outside ? { sceneOnly: true as const } : {}),
    },
  } } };
  const action = outside ? "Adicionar ao combate" : "Remover do combate";
  const change = vi.fn().mockResolvedValue(undefined);
  const mount = (gm: boolean) => <EncounterSpatialPosition encounter={encounter}
    currentUserId={gm ? "gm" : "holder"} isAdministrator={gm} isApplying={false}
    onApplyEvent={vi.fn()} onChangeTabletopCombatMembership={change} onRemoveTabletopPiece={vi.fn()} />;
  const { rerender } = render(mount(false));
  fireEvent.contextMenu(screen.getByRole("button", { name: /Ver Holder no mapa/ }));
  expect(screen.queryByRole("menuitem", { name: new RegExp(action) })).toBeNull();
  expect(change).not.toHaveBeenCalled();
  rerender(mount(true));
  fireEvent.contextMenu(screen.getByRole("button", { name: /Mover Holder pelo mapa/ }));
  fireEvent.keyDown(await screen.findByRole("menuitem", { name: /Mestre/ }), { key: "ArrowRight" });
  fireEvent.click(await screen.findByRole("menuitem", { name: new RegExp(action) }));
  await waitFor(() => expect(change).toHaveBeenCalledOnce());
  expect(change).toHaveBeenCalledWith({ type: outside ? "join-combat" : "leave-combat",
    participantId: "holder", expectedVersion: encounter.version });
});
