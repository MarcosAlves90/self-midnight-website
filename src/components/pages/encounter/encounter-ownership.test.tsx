// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEncounterState, type EncounterParticipant } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterMovementEffectControls } from "./encounter-movement-effect-controls";
import { EncounterProtectionControls } from "./encounter-protection-controls";
import { EncounterTurnSidebar } from "./encounter-console";
import { EncounterSpatialPosition } from "./encounter-spatial-position";
import { canPlayEncounterParticipant, getEncounterParticipantRole } from "./encounter-ui";

vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...originalNavigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

const red = { id: "red", userId: "player", characterId: "red-sheet", label: "Vermelha", initiative: 12 } satisfies EncounterParticipant;
const blue = { id: "blue", userId: "guest", characterId: "blue-sheet", label: "Azul", initiative: 10 } satisfies EncounterParticipant;
const green = { id: "green", userId: "player", characterId: "green-sheet", label: "Verde", initiative: 8 } satisfies EncounterParticipant;
const npc = { id: "npc", userId: "gm", characterId: "npc-sheet", npcCampaignId: "campaign", label: "Sentinela", initiative: 3 } satisfies EncounterParticipant;
const scene = { id: "scene", label: "Cena", initiative: 1 } satisfies EncounterParticipant;
const object = { id: "object", userId: "gm", kind: "object", label: "Caixa", initiative: 0 } satisfies EncounterParticipant;

function encounter(activeParticipantId = red.id, placed = false): EncounterDocument {
  const participants = [red, blue, green, npc].map((sheet, index) =>
    placed ? { ...sheet, position: { x: index * 5, y: 0 } } : sheet);
  return {
    id: "ownership-test",
    adminId: "gm",
    title: "Mesa de teste",
    participantUserIds: ["gm", "player", "guest"],
    tabletop: true,
    state: {
      ...createEncounterState("ownership-test"),
      participants: Object.fromEntries(participants.map((p) => [p.id, p])),
      initiativeOrder: participants.map((p) => p.id),
      started: true,
      activeParticipantId,
      actionsByParticipant: { [activeParticipantId]: { standard: 1, move: 1, free: 1 } },
    },
    status: "active",
    version: 1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

function encounterWithRecovery(activeParticipantId = red.id): EncounterDocument {
  const ready = encounter(activeParticipantId, true);
  let session = createSessionState();
  for (const participantId of [red.id, blue.id]) {
    session = applySessionEvent(session, {
      type: "register-participant", participantId, kind: "character",
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: { id: participantId + ":fatigue", participantId,
        conditionId: "fatigado", label: "Fatigado", components: ["condition"] },
    }).state;
  }
  return { ...ready, session };
}

describe("tabletop participant ownership", () => {
  it("tells linked sheets, NPCs and scene pieces apart", () => {
    expect(getEncounterParticipantRole(red, "player")).toBe("own");
    expect(getEncounterParticipantRole(green, "player")).toBe("own");
    expect(getEncounterParticipantRole(blue, "player")).toBe("other");
    expect(getEncounterParticipantRole(npc, "gm")).toBe("gm");
    expect(canPlayEncounterParticipant(blue, "gm", true)).toBe(false);
    expect(canPlayEncounterParticipant(npc, "gm", true)).toBe(true);
    expect(canPlayEncounterParticipant(scene, "gm", true)).toBe(true);
    expect(canPlayEncounterParticipant(object, "gm", true)).toBe(false);
    expect(canPlayEncounterParticipant(npc, "guest", false)).toBe(false);
  });

  it("marks both of the player's sheets and does not treat inspecting a guest as selecting their actor", () => {
    const onSelectParticipant = vi.fn();
    const onApplyEvent = vi.fn(async () => {});
    const view = render(
      <EncounterSpatialPosition encounter={encounterWithRecovery(red.id)} currentUserId="player" isAdministrator={false}
        onSelectParticipant={onSelectParticipant} onApplyEvent={onApplyEvent} onOpenAction={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: /^Ver Vermelha no mapa, seu personagem/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Ver Verde no mapa, seu personagem/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir ações de Vermelha" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir ações de Verde" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Ver Verde no mapa/ }));
    const controls = screen.getByRole("group", { name: "Controles do mapa" });
    const trigger = screen.getByRole("button", { name: "Abrir ações de Verde" });
    expect(controls.contains(trigger)).toBe(true);
    expect(screen.queryByRole("button", { name: "Abrir ações de Vermelha" })).toBeNull();
    onSelectParticipant.mockClear();
    expect(screen.queryByRole("button", { name: "Abrir ações de Azul" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver Azul no mapa" }));
    expect(onSelectParticipant.mock.calls).toEqual([[null]]);
    expect(onApplyEvent).not.toHaveBeenCalled();

    view.rerender(
      <EncounterSpatialPosition encounter={encounterWithRecovery(blue.id)} currentUserId="guest" isAdministrator={false}
        onSelectParticipant={onSelectParticipant} onApplyEvent={onApplyEvent} onOpenAction={vi.fn()} />,
    );
    const azul = screen.getByRole("button", { name: /^Ver Azul no mapa, seu personagem/ });
    expect(azul.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("button", { name: "Abrir ações de Azul" })).toBeNull();
    fireEvent.click(azul);
    expect(screen.getByRole("button", { name: "Abrir ações de Azul" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir ações de Vermelha" })).toBeNull();
  });
  it("keeps the focused dock action when its selected token moves out of view", () => {
    const ready = encounterWithRecovery(red.id);
    const props = { currentUserId: "player", isAdministrator: false, onApplyEvent: vi.fn(async () => {}), onOpenAction: vi.fn() };
    const view = render(<EncounterSpatialPosition {...props} encounter={ready} />);
    fireEvent.click(screen.getByRole("button", { name: /^Ver Vermelha no mapa/ }));
    const trigger = screen.getByRole("button", { name: "Abrir ações de Vermelha" });
    trigger.focus();
    view.rerender(<EncounterSpatialPosition {...props} encounter={{ ...ready, version: 2, state: {
      ...ready.state, participants: { ...ready.state.participants, red: { ...ready.state.participants.red,
        position: { x: 100000, y: 100000 } } },
    } }} />);
    expect(screen.queryByRole("button", { name: /^Ver Vermelha no mapa/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir ações de Vermelha" })).toBe(trigger);
    expect(document.activeElement).toBe(trigger);
    view.rerender(<EncounterSpatialPosition {...props} encounter={{ ...ready, version: 3, state: {
      ...ready.state, participants: Object.fromEntries(Object.entries(ready.state.participants).filter(([id]) => id !== red.id)),
      initiativeOrder: ready.state.initiativeOrder.filter((id) => id !== red.id),
    } }} />);
    expect(screen.queryByRole("button", { name: "Abrir ações de Vermelha" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Área interativa do mapa" }));
    expect(props.onApplyEvent).not.toHaveBeenCalled();
  });

  it("lets the GM advance a guest turn, but only the guest can spend its actions", () => {
    const onAdvance = vi.fn();
    const onSpendAction = vi.fn();
    const props = { encounter: encounter(blue.id).state, onAdvance, onSpendAction, onDelay: vi.fn() };
    const view = render(<EncounterTurnSidebar {...props} currentUserId="gm" isAdministrator />);
    fireEvent.click(screen.getByRole("button", { name: "Próximo turno" }));
    expect(onAdvance).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar ações do turno" }));
    const standardAction = screen.getByRole("button", { name: "Ação padrão" }) as HTMLButtonElement;
    expect(standardAction.disabled).toBe(true);
    fireEvent.click(standardAction);
    expect(onSpendAction).not.toHaveBeenCalled();

    view.rerender(<EncounterTurnSidebar {...props} currentUserId="guest" isAdministrator={false} />);
    expect(standardAction.disabled).toBe(false);
    fireEvent.click(standardAction);
    expect(onSpendAction).toHaveBeenCalledWith("standard");
  });

  it("shows ordinary Protection and movement controls only to the active character's owner", () => {
    const viewModel = encounter(blue.id);
    viewModel.session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: blue.id,
      kind: "character",
      protectionEffects: [
        { powerId: "shield", label: "Escudo", duration: "sustentado", status: "inactive", rank: 2, impervious: 0 },
      ],
      movementEffects: [
        { powerId: "swim", effectId: "natacao", label: "Nado", mode: "swim", duration: "sustentado", status: "inactive", rank: 2 },
      ],
    }).state;
    const onApply = vi.fn(async () => {});
    const tools = (userId: string, isAdmin: boolean) => (
      <>
        <EncounterProtectionControls encounter={viewModel} userId={userId} isAdmin={isAdmin} isApplying={false} onApply={onApply} />
        <EncounterMovementEffectControls encounter={viewModel} userId={userId} isAdmin={isAdmin} isApplying={false} onApply={onApply} />
      </>
    );
    const view = render(tools("gm", true));
    expect(screen.queryByRole("region", { name: "Duração de Proteção" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Poderes de movimento e alcance" })).toBeNull();
    view.rerender(tools("guest", false));
    expect(screen.getByRole("region", { name: "Duração de Proteção" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Poderes de movimento e alcance" })).toBeTruthy();
  });

});
