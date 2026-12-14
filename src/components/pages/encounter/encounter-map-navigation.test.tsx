// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { executeCharacterDamageAttack } from "@/modules/encounter-session-state/application/execute-character-damage-attack";
import { executeCharacterCure, listCharacterCureOptions } from "@/modules/encounter-session-state/application/execute-character-cure";
import { disarmCharacter, disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { resistanceFixture } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { EncounterLiveConsole } from "./encounter-live-console";
import { useState, type ComponentProps } from "react";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { EncounterSpatialPosition } from "./encounter-spatial-position";

// Match the JSDOM React initialization used by the other encounter suites.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});
const crossAccountProbe = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
const perspectiveProbe = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/runtime-mode", async (original) => ({
  ...await original<typeof import("@/lib/runtime-mode")>(), isLocalMode: false,
}));
vi.mock("@/lib/tabletop-account-client", async (original) => ({
  ...await original<typeof import("@/lib/tabletop-account-client")>(),
  resolveTabletopGmActiveSheet: crossAccountProbe,
  resolveTabletopGmSheetPerspective: perspectiveProbe,
}));
afterEach(cleanup);

const encounter: EncounterDocument = {
  id: "map-test",
  adminId: "gm",
  title: "Mapa de teste",
  participantUserIds: [],
  state: createEncounterState("map-test"),
  status: "active",
  version: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe("map navigation", () => {
  it("has one keyboard entry instead of focusable cells, pans and resets locally", () => {
    const apply = vi.fn(async () => {});
    const { container } = render(
      <EncounterSpatialPosition
        encounter={encounter}
        currentUserId="gm"
        isAdministrator
        onApplyEvent={apply}
      />,
    );

    const viewport = screen.getByRole("group", {
      name: "Área interativa do mapa",
    });
    const grid = container.querySelector<HTMLElement>("[data-map-grid]")!;
    const initialPosition = grid.style.backgroundPosition;
    expect(viewport.tabIndex).toBe(0);
    expect(within(viewport).queryAllByRole("gridcell")).toHaveLength(0);
    expect(grid.querySelectorAll("button")).toHaveLength(0);

    expect(fireEvent.keyDown(viewport, { key: "ArrowRight" })).toBe(false);
    expect(grid.style.backgroundPosition).not.toBe(initialPosition);
    expect(fireEvent.keyDown(viewport, { key: "Home" })).toBe(false);
    expect(grid.style.backgroundPosition).toBe(initialPosition);
    expect(
      fireEvent.keyDown(viewport, { key: "ArrowDown", ctrlKey: true }),
    ).toBe(true);
    expect(apply).not.toHaveBeenCalled();
  });

  it("coalesces high-frequency pointer moves and commits the last one on release", () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    const schedule = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callbacks.set(++frameId, callback);
      return frameId;
    });
    const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      callbacks.delete(id);
    });
    const apply = vi.fn(async () => {});
    try {
      const { container, unmount } = render(
        <EncounterSpatialPosition encounter={encounter} currentUserId="gm"
          isAdministrator onApplyEvent={apply} />,
      );
      const viewport = screen.getByRole("group", { name: /interativa do mapa/ });
      Object.assign(viewport, {
        setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn(),
      });
      const event = (type: string, clientX: number, id = 11) => fireEvent(
        viewport, Object.assign(new MouseEvent(type, { bubbles: true, clientX, button: 0 }), { pointerId: id }),
      );
      const grid = container.querySelector<HTMLElement>("[data-map-grid]")!;
      const before = parseFloat(grid.style.backgroundPosition);
      event("pointerdown", 10);
      event("pointermove", 20);
      event("pointerdown", 999, 12);
      event("pointermove", 110);
      event("pointermove", 999, 12);
      expect(schedule).toHaveBeenCalledTimes(1);
      expect(parseFloat(grid.style.backgroundPosition)).toBe(before);
      act(() => {
        const callback = callbacks.get(1)!;
        callbacks.delete(1);
        callback(16);
      });
      expect(parseFloat(grid.style.backgroundPosition)).toBe(before + 100);
      event("pointermove", 235);
      event("pointerup", 235);
      expect(cancel).toHaveBeenCalledWith(2);
      expect(callbacks.size).toBe(0);
      expect(parseFloat(grid.style.backgroundPosition)).toBe(before + 225);
      expect(apply).not.toHaveBeenCalled();

      event("pointerdown", 235);
      event("pointermove", 400);
      unmount();
      expect(cancel).toHaveBeenCalledWith(3);
      expect(callbacks.size).toBe(0);
    } finally {
      schedule.mockRestore();
      cancel.mockRestore();
    }
  });

  it("does not intercept browser scrolling for an ordinary mouse wheel", () => {
    render(
      <EncounterSpatialPosition
        encounter={encounter}
        currentUserId="player"
        isAdministrator={false}
        onApplyEvent={vi.fn(async () => {})}
      />,
    );
    const viewport = screen.getByRole("group", {
      name: "Área interativa do mapa",
    });
    expect(fireEvent.wheel(viewport, { deltaY: 60, cancelable: true })).toBe(
      true,
    );
    expect(
      fireEvent.wheel(viewport, {
        deltaY: -60,
        ctrlKey: true,
        cancelable: true,
      }),
    ).toBe(false);
  });
});

function consoleProps(): ComponentProps<typeof EncounterLiveConsole> {
  // The unrelated combat handlers are not called by map management.
  const unexpectedCombat = async (): Promise<never> => {
    throw new Error("Unexpected combat action");
  };
  return {
    encounter,
    currentUserId: "gm",
    isAdministrator: true,
    isApplying: false,
    onApplyEvent: vi.fn(),
    onApplyEventWithResult: vi.fn(),
    onLoadDamageAttackOptions: unexpectedCombat,
    onExecuteDamageAttack: unexpectedCombat,
    onLoadCureOptions: unexpectedCombat,
    onExecuteCure: unexpectedCombat,
    onLoadComplicationOptions: unexpectedCombat,
    onExecuteComplication: unexpectedCombat,
    onExecuteHeroPointGrant: unexpectedCombat,
    onLoadNullifyAttackOptions: unexpectedCombat,
    onExecuteNullifyAttack: unexpectedCombat,
    onLoadNullifyAreaOptions: unexpectedCombat,
    onExecuteNullifyArea: unexpectedCombat,
    onLoadNullifySimultaneousOptions: unexpectedCombat,
    onExecuteNullifySimultaneous: unexpectedCombat,
    onLoadAfflictionAttackOptions: unexpectedCombat,
    onExecuteAfflictionAttack: unexpectedCombat,
    onLoadWeakenAttackOptions: unexpectedCombat,
    onExecuteWeakenAttack: unexpectedCombat,
    onLoadTeamDamageAttackOptions: unexpectedCombat,
    onExecuteTeamDamageAttack: unexpectedCombat,
    onLoadTeamAfflictionAttackOptions: unexpectedCombat,
    onExecuteTeamAfflictionAttack: unexpectedCombat,
    onLoadTeamWeakenAttackOptions: unexpectedCombat,
    onExecuteTeamWeakenAttack: unexpectedCombat,
  };
}

it("heals the token selected in the context menu and consumes exactly one action", async () => {
  const combat = disarmFixture();
  const state = {
    ...combat.encounter,
    participants: {
      ...combat.encounter.participants,
      actor: { ...combat.encounter.participants.actor, position: { x: 0, y: 0 } },
      holder: { ...combat.encounter.participants.holder, position: { x: 5, y: 0 } },
    },
  };
  const session = applySessionEvent(combat.session, {
    type: "apply-condition", condition: {
      id: "holder-damage", participantId: "holder", conditionId: "abatido", label: "Abatido",
      duration: { kind: "until-recovery" }, components: ["condition"],
    },
  }).state;
  const sheet = {
    ...disarmCharacter("actor", 0, 0),
    skills: [],
    powers: [{
      id: "healing", name: "Cura", rank: 4, descriptors: [], modifiers: [],
      effects: [{
        id: "cura", name: "Cura", baseCost: 2, description: "",
        category: "geral", action: "padrao", range: "perto", duration: "instantaneo",
      } as const],
    }],
  };
  const resolve = vi.fn();
  const initial: EncounterDocument & { session: typeof session } = {
    ...encounter, state, session, participantUserIds: ["actor", "holder"],
  };
  function Table() {
    const [table, setTable] = useState(initial);
    return <EncounterLiveConsole {...consoleProps()} encounter={table}
      currentUserId="actor" isAdministrator={false}
      onLoadCureOptions={async () => ({
        ...listCharacterCureOptions(sheet, [{ participantId: "holder", label: "Holder" }], {
          encounter: table.state, session: table.session, actorId: "actor",
        }),
        actorId: "actor",
      })}
      onExecuteCure={async (input) => {
        if (input.mode !== undefined || input.expectedVersion !== table.version) throw new Error("Expected current tabletop version");
        const result = executeCharacterCure(table.state, table.session, {
          actorId: "actor", targetId: input.targetId, powerId: input.powerId, effectId: input.effectId,
          actorCharacter: sheet,
        }, () => 11);
        resolve(result);
        setTable({ ...table, version: table.version + 1, state: result.encounter, session: result.session });
        return result.summary;
      }} />;
  }
  render(<Table />);
  const target = screen.getByRole("button", { name: "Ver Holder no mapa" });
  // The action list is populated from the authoritative options before the menu is opened.
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: /^Curar$/ }));
  const panel = await screen.findByRole("dialog", { name: "Curar" });
  expect(within(panel).queryByRole("combobox")).toBeNull();
  fireEvent.click(within(panel).getByRole("button", { name: "Rolar Cura" }));
  expect(await within(panel).findByText("1 condição de Dano recuperada.")).toBeDefined();
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(resolve.mock.calls[0][0]).toMatchObject({
    encounter: { actionsByParticipant: { actor: { standard: 0 } } },
    summary: { actorId: "actor", targetId: "holder", checkTotal: 15, healed: 1 },
  });
});

function openToolbarMenuItem(group: "Cena" | "Extras da mesa", item: string) {
  const trigger = screen.getByRole("button", { name: group });
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
  return trigger;
}

describe("maps and session", () => {
  it("opens and focuses a deep-linked construct panel without granting controller authority", async () => {
    const actor = disarmFixture();
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "actor", kind: "character",
      noStamina: true, absentAbilities: ["VIG", "INT", "PRE"], constructBasePair: "intellect-presence",
    }).state;
    const table: EncounterDocument = { ...encounter, tabletop: true, state: actor.encounter, session, version: 7 };
    const apply = vi.fn(async () => {});
    const props = { ...consoleProps(), encounter: table, openConstructLifecycle: true, onApplyEvent: apply };
    const view = render(<EncounterLiveConsole {...props} currentUserId="other-referee" />);
    const dialog = await screen.findByRole("dialog", { name: "Sessão da mesa" });
    const panel = await within(dialog).findByRole("region", { name: "Ciclo de vida de Construct" });
    await waitFor(() => expect(document.activeElement).toBe(panel));
    expect(panel.closest("details")?.open).toBe(true);
    expect(within(panel).queryByText(/Autoridade de comando/)).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: /Reparar Construct/ }));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith({ type: "repair-construct", participantId: "actor", expectedVersion: 7,
      check: { skillId: "TECNOLOGIA", outcome: "success" }, source: "technology-check" });
    view.rerender(<EncounterLiveConsole {...props} currentUserId="other-player" isAdministrator={false} />);
    expect(within(panel).queryByRole("button", { name: /Reparar Construct/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar sessão da mesa" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sessão da mesa" })).toBeNull());
  });

  it("keeps GM map tools separate from the play rail and restores keyboard focus", async () => {
    const gm = consoleProps();
    gm.encounter = { ...gm.encounter, tabletop: true };
    const { container, rerender } = render(<EncounterLiveConsole {...gm} />);
    const play = screen.getByRole("complementary", { name: "Jogo da mesa" });
    const rail = screen.getByRole("group", { name: "Ferramentas do mapa" });
    expect(play.contains(rail)).toBe(false);
    const brush = within(rail).getByRole("button", { name: "Lápis" });
    fireEvent.click(brush);
    const overlay = await screen.findByRole("group", { name: /Lápis no mapa/ });
    expect(document.activeElement).toBe(overlay);
    fireEvent.keyDown(overlay, { key: "Escape" });
    expect(document.activeElement).toBe(brush);
    expect(container.querySelector("[data-map-art-hit-area]")).toBeNull();

    fireEvent.click(brush);
    fireEvent.click(within(play).getByRole("button", { name: /Atividade/ }));
    const activity = await screen.findByRole("dialog", { name: "Atividade" });
    expect(container.querySelector("[data-map-art-hit-area]")).toBeNull();
    fireEvent.click(within(activity).getByRole("button", { name: "Fechar atividade" }));
    await waitFor(() => expect(document.activeElement).toBe(within(play).getByRole("button", { name: /Atividade/ })));
    rerender(<EncounterLiveConsole {...gm} isAdministrator={false} currentUserId="guest" />);
    expect(screen.queryByRole("group", { name: "Ferramentas do mapa" })).toBeNull();
  });

  it("aligns the combat status above the room controls and keeps eligible feedback while collapsed", async () => {
    const table = resistanceFixture();
    const props = { ...consoleProps(), tabletopRoster: <p>Jogadores</p>, currentUserId: "owner-1", isAdministrator: false };
    const { container, rerender } = render(<EncounterLiveConsole {...props} encounter={table} />);
    const canvas = screen.getByRole("region", { name: "Mapa do encontro" });
    const rail = screen.getByRole("complementary", { name: "Jogo da mesa" });
    const status = rail.querySelector("[data-tabletop-zone=scene]")!;
    expect(rail.firstElementChild).toBe(status);
    expect(container.querySelectorAll("[data-tabletop-zone=scene]")).toHaveLength(1);
    expect(status.querySelector("h1")?.textContent).toBe(table.title);
    expect(status.querySelector("[data-play-phase]")?.textContent).toMatch(/^Rodada/);
    expect(status.querySelector("[data-play-active-turn]")?.textContent).toMatch(/^Sua vez · Vez de /);
    const toggle = within(rail).getByRole("button", { name: "Expandir barra da mesa" });
    const disclosure = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    const participants = within(disclosure).getByRole("button", { name: "Participantes" });
    const actions = within(disclosure).getByRole("button", { name: "Mostrar ações do turno" });
    const collapsedButtons = within(disclosure).getAllByRole("button");
    expect(rail.getAttribute("data-collapsed")).toBe("true");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(disclosure.hidden).toBe(false);
    expect(status.querySelector("[data-play-reply-cue]")?.textContent).toBe("Resistência disponível");
    expect(screen.getByRole("region", { name: "Mapa do encontro" })).toBe(canvas);

    rerender(<EncounterLiveConsole {...props} encounter={table} currentUserId="caster-1" />);
    expect(status.querySelector("[data-play-reply-cue]")).toBeNull();
    const nextId = Object.keys(table.state.participants).find((id) => id !== table.state.activeParticipantId)!;
    const next = { ...table, state: { ...table.state, activeParticipantId: nextId, round: table.state.round + 1 } };
    rerender(<EncounterLiveConsole {...props} encounter={next} currentUserId="observer" />);
    expect(status.querySelector("[data-play-active-turn]")?.textContent).toBe(`Vez de ${next.state.participants[nextId].label}`);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(disclosure.hidden).toBe(false);
    expect(document.activeElement).toBe(toggle);
    expect(within(disclosure).getAllByRole("button")).toEqual(collapsedButtons);
    expect(within(disclosure).getByRole("button", { name: "Participantes" })).toBe(participants);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(actions);
    const actionDialog = await screen.findByRole("dialog", { name: "Ações do turno" });
    fireEvent.keyDown(actionDialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Ações do turno" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(actions));
  });

  it("restores a turn panel's focus to the tray when the initiating rail is inert", async () => {
    const table = resistanceFixture();
    render(<EncounterLiveConsole {...consoleProps()} encounter={table} currentUserId="owner-1" />);
    const rail = screen.getByRole("complementary", { name: "Jogo da mesa" });
    const trigger = within(rail).getByRole("button", { name: "Mostrar ações do turno" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Ações do turno" });
    rail.setAttribute("inert", "");
    fireEvent.keyDown(dialog, { key: "Escape" });
    const tray = screen.getByRole("button", { name: "Peças da mesa" });
    await waitFor(() => expect(document.activeElement).toBe(tray));
  });

  it("shows the compact own-turn cue for the GM's NPC without taking the guest's turn", () => {
    const gm = { ...consoleProps(), currentUserId: "gm", isAdministrator: true };
    let state = createEncounterState("map-test");
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id: "session-npc", label: "Sentinela", npcCampaignId: "campaign", initiative: 12 },
    }).state;
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id: "guest-token", label: "Muiraquitã", characterId: "guest-sheet", userId: "guest", initiative: 10 },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const table: EncounterDocument = { ...gm.encounter, tabletop: true, state };
    const view = render(<EncounterLiveConsole {...gm} encounter={table} />);
    const cue = view.container.querySelector("[data-play-active-turn]")!;
    expect(cue.textContent).toBe("Sua vez · Vez de Sentinela");
    expect(cue.getAttribute("title")).toBe("Vez de Sentinela");

    const guestTurn = { ...table, state: { ...state, activeParticipantId: "guest-token" } };
    view.rerender(<EncounterLiveConsole {...gm} encounter={guestTurn} />);
    expect(cue.textContent).toBe("Vez de Muiraquitã");
    view.rerender(<EncounterLiveConsole {...gm} encounter={guestTurn} currentUserId="guest" isAdministrator={false} />);
    expect(cue.textContent).toBe("Sua vez · Vez de Muiraquitã");
  });

  it("opens the existing resources from the collapsed rail in free play", async () => {
    render(<EncounterLiveConsole {...consoleProps()} />);
    const rail = screen.getByRole("complementary", { name: "Jogo da mesa" });
    const toggle = within(rail).getByRole("button", { name: "Expandir barra da mesa" });
    const extras = within(rail).getByRole("button", { name: "Extras da mesa" });
    expect(within(rail).getByText("Cena livre")).toBeTruthy();
    expect(rail.querySelector("[data-play-active-turn]")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    openToolbarMenuItem("Extras da mesa", "Recursos da mesa");
    const panel = await screen.findByRole("dialog", { name: "Ferramentas do encontro" });
    fireEvent.click(within(panel).getByRole("button", { name: "Fechar ferramentas" }));
    await waitFor(() => expect(document.activeElement).toBe(extras));
    fireEvent.click(toggle);
    expect(within(rail).getByRole("button", { name: "Extras da mesa" })).toBe(extras);
    expect(document.activeElement).toBe(toggle);
  });

  it("groups the controls over one persistent canvas and keeps dialog focus reversible", async () => {
    const { container } = render(<EncounterLiveConsole {...consoleProps()} />);
    const canvas = screen.getByRole("region", { name: "Mapa do encontro" });
    const viewport = within(canvas).getByRole("group", {
      name: "Área interativa do mapa",
    });
    const controls = screen.getByRole("group", { name: "Navegação da mesa" });
    expect(controls.closest("[data-encounter-controls]")?.nextElementSibling).toBe(canvas);
    expect(container.querySelectorAll("[data-encounter-canvas]")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Mapa de teste", level: 1 })).toBeTruthy();

    for (const panel of [
      { button: "Sessão da mesa", title: "Sessão da mesa", close: "Fechar sessão da mesa" },
      { button: "Recursos da mesa", title: "Ferramentas do encontro", close: "Fechar ferramentas" },
    ]) {
      const trigger = openToolbarMenuItem("Extras da mesa", panel.button);
      const dialog = await screen.findByRole("dialog", { name: panel.title });
      fireEvent.click(within(dialog).getByRole("button", { name: panel.close }));
      await waitFor(() => expect(document.activeElement, panel.title).toBe(trigger));
      expect(within(canvas).getByRole("group", { name: "Área interativa do mapa" })).toBe(viewport);
    }
  });

  it.each([true, false])("keeps one scene and settings entry, restoring focus without replacing the canvas (GM=%s)", async (admin) => {
    const props = consoleProps();
    const { container } = render(<EncounterLiveConsole {...props}
      encounter={{ ...props.encounter, tabletop: true }}
      isAdministrator={admin} currentUserId={admin ? "gm" : "player"}
      onViewTableList={vi.fn()} tabletopRoster={<p>Convidados da mesa</p>}
      tabletopInventory={<p>Inventário da cena</p>} />);
    const canvas = screen.getByRole("region", { name: "Mapa do encontro" });
    const viewport = within(canvas).getByRole("group", { name: "Área interativa do mapa" });
    const controls = screen.getByRole("group", { name: "Navegação da mesa" });
    const left = within(controls).getByRole("group", { name: "Ferramentas da cena" });
    const play = screen.getByRole("complementary", { name: "Jogo da mesa" });
    const leftRail = within(play).getByRole("group", { name: "Pessoas e atividade" });
    expect(within(left).getAllByRole("button").map((button) => button.getAttribute("aria-label")))
      .toEqual(["Cena"]);
    const app = screen.getByRole("group", { name: "Navegação do aplicativo" });
    expect(within(app).getByRole("button", { name: "Voltar à lista de mesas" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Voltar à lista de mesas" })).toHaveLength(1);
    expect(within(play).getByRole("button", { name: "Extras da mesa" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Participantes" })).toHaveLength(1);
    expect(screen.queryByText("Ajustes do mapa")).toBeNull();
    const scene = within(leftRail).getByRole("button", { name: "Participantes" });
    fireEvent.click(scene);
    const roster = await screen.findByRole("dialog", { name: "Participantes" });
    fireEvent.click(within(roster).getByRole("button", { name: "Fechar participantes" }));
    await waitFor(() => expect(document.activeElement).toBe(scene));

    const camera = within(canvas).getByRole("group", { name: "Controles do mapa" });
    const tools = within(camera).getByRole("button", { name: "Ajustes do mapa" });
    fireEvent.click(tools);
    const settings = await screen.findByRole("region", { name: "Ajustes do mapa" });
    const close = within(settings).getByRole("button", { name: "Fechar ajustes do mapa" });
    await waitFor(() => expect(document.activeElement).toBe(close));
    const grid = container.querySelector<HTMLElement>("[data-map-grid]")!;
    const before = grid.style.backgroundPosition;
    fireEvent.keyDown(viewport, { key: "ArrowRight" });
    expect(grid.style.backgroundPosition).not.toBe(before);
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    escape.preventDefault();
    fireEvent(close, escape);
    expect(screen.queryByRole("region", { name: "Ajustes do mapa" })).toBeNull();
    expect(document.activeElement).toBe(tools);
    expect(within(canvas).getByRole("group", { name: "Área interativa do mapa" })).toBe(viewport);
    expect(props.onApplyEvent).not.toHaveBeenCalled();
  });

  it("shows pending sync without moving the canvas and restores focus when closing Activity", async () => {
    const props = consoleProps();
    const view = render(<EncounterLiveConsole {...props} isApplying />);
    const viewport = screen.getByRole("group", { name: "Área interativa do mapa" });
    expect(screen.getByText("Salvando alterações.").closest("[data-saving]")).not.toBeNull();
    expect(screen.queryByRole("region", { name: "Atualizações da mesa", hidden: true })).toBeNull();
    const activity = screen.getByRole("button", { name: "Atividade" });
    fireEvent.click(activity);
    const dialog = await screen.findByRole("dialog", { name: "Atividade" });
    expect(within(dialog).getByRole("region", { name: "Atualizações da mesa" })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Atividade" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(activity));
    view.rerender(<EncounterLiveConsole {...props} />);
    expect(screen.queryByText("Salvando alterações.")).toBeNull();
    expect(screen.getByRole("group", { name: "Área interativa do mapa" })).toBe(viewport);
  });

  it("keeps a rejected equipment action visible inside the session dialog", async () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
      equipmentAssets: [
        { id: "kit", name: "Kit de campo", kind: "equipment", pointCost: 2 },
      ],
    }).state;
    const repository = vi.fn(async (_event: unknown) => {
      void _event;
      throw new Error("Não foi possível atualizar o equipamento.");
    });
    function ConsoleWithRepositoryError() {
      const [error, setError] = useState<string>();
      return (
        <EncounterLiveConsole
          {...consoleProps()}
          encounter={{ ...encounter, session }}
          error={error}
          onApplyEvent={async (event) => {
            try {
              await repository(event);
            } catch (cause) {
              if (cause instanceof Error) setError(cause.message);
            }
          }}
        />
      );
    }
    render(<ConsoleWithRepositoryError />);
    openToolbarMenuItem("Extras da mesa", "Sessão da mesa");
    const dialog = await screen.findByRole("dialog", { name: "Sessão da mesa" });
    fireEvent.click(within(dialog).getByText("Ajustes da sessão"));
    fireEvent.click(within(dialog).getByRole("button", { name: "− Feature" }));
    expect(repository).toHaveBeenCalledWith(
      expect.objectContaining({ type: "damage-equipment", assetId: "kit" }),
    );
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("Não foi possível atualizar o equipamento.");
    expect(screen.getAllByRole("alert", { hidden: true })).toEqual([alert]);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Fechar sessão da mesa" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(alert.textContent);
  });
});

describe("tabletop preparation and response visibility", () => {
  it("keeps a local surprise draft after the sheet is dismissed and reopened", () => {
    const props = consoleProps();
    let state = createEncounterState("surprise-preparation");
    for (const [id, label] of [["hero", "herói"], ["rival", "rival"]]) {
      state = applyEncounterEvent(state, { type: "add-participant", participant: { id, label, initiative: 10 } }).state;
    }
    render(<EncounterLiveConsole {...props} encounter={{ ...props.encounter, state }} />);
    const trigger = screen.getByRole("button", { name: "Preparar combate" });
    fireEvent.click(trigger);
    let sheet = within(screen.getByRole("dialog", { name: "Antes do primeiro turno" }));
    fireEvent.click(sheet.getByRole("checkbox", { name: /Verificar surpresa/ }));
    const select = sheet.getByRole<HTMLSelectElement>("combobox", { name: "Sentido: herói" });
    fireEvent.change(select, { target: { value: "hearing" } });
    fireEvent.click(sheet.getByRole("button", { name: "Fechar preparação" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);
    sheet = within(screen.getByRole("dialog", { name: "Antes do primeiro turno" }));
    expect(sheet.getByRole("checkbox", { name: /Verificar surpresa/ }).getAttribute("aria-checked")).toBe("true");
    expect(sheet.getByRole<HTMLSelectElement>("combobox", { name: "Sentido: herói" }).value).toBe("hearing");
  });

  it("makes the active owner's resistance immediately discoverable, without notifying other players", () => {
    const props = { ...consoleProps(), encounter: resistanceFixture(), isAdministrator: false };
    const { rerender } = render(<EncounterLiveConsole {...props} currentUserId="owner-1" />);
    const trigger = screen.getByRole("button", { name: "Resistência disponível" });
    expect(screen.getByText("Resistência disponível", { selector: "[data-play-reply-cue]" })).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("dialog", { name: "Atividade" }))
      .getByRole("region", { name: "Resistência por Esforço Extra" })).toBeDefined();

    rerender(<EncounterLiveConsole {...props} currentUserId="caster-1" />);
    expect(trigger.getAttribute("aria-label")).toBe("Atividade");
    expect(screen.queryByText("Resistência disponível", { selector: "[data-play-reply-cue]" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Resistência por Esforço Extra" })).toBeNull();
  });
});

describe("tools reserved for the table GM", () => {
  it.each([
    { label: "the host", uid: "gm", isAdministrator: true, gm: true },
    { label: "a guest", uid: "player", isAdministrator: false, gm: false },
    { label: "a site admin visiting another table", uid: "site", isAdministrator: true, gm: false },
  ])("shows shared tools but only mounts GM tools for $label when authorized", async ({ uid, isAdministrator, gm }) => {
    render(
      <EncounterLiveConsole
        {...consoleProps()}
        currentUserId={uid}
        isAdministrator={isAdministrator}
        gmPrepPanel={<p>Preparação exclusiva</p>}
        informationPanel={<p>Decisão exclusiva</p>}
        fortunePanel={<p>Opções do jogador</p>}
        assessmentPanel={<p>Avaliação disponível</p>}
      />,
    );
    openToolbarMenuItem("Extras da mesa", "Sessão da mesa");
    const session = within(await screen.findByRole("dialog", { name: "Sessão da mesa" }));
    fireEvent.click(session.getByText("Regras e ajustes da sessão"));
    expect(session.getByText("Opções do jogador")).toBeTruthy();
    if (gm) {
      const group = session.getByText("Ajustes da sessão").closest("details")!;
      expect(within(group).getByText("Mestre")).toBeTruthy();
      expect(within(group).getByText("Preparação exclusiva")).toBeTruthy();
    } else {
      expect(session.queryByText("Ajustes da sessão")).toBeNull();
      expect(session.queryByText("Preparação exclusiva")).toBeNull();
      expect(session.queryByRole("button", { name: "Duplicar mapa" })).toBeNull();
    }
    fireEvent.click(session.getByRole("button", { name: "Fechar sessão da mesa" }));
    openToolbarMenuItem("Extras da mesa", "Recursos da mesa");
    const tools = within(await screen.findByRole("dialog", { name: "Ferramentas do encontro" }));
    fireEvent.click(tools.getByText("Planos e complicações"));
    expect(tools.getByText("Avaliação disponível")).toBeTruthy();
    if (gm) {
      const group = tools.getByText("Decisões da mesa").closest("details")!;
      expect(within(group).getByText("Mestre")).toBeTruthy();
      expect(within(group).getByText("Decisão exclusiva")).toBeTruthy();
    } else {
      expect(tools.queryByText("Decisões da mesa")).toBeNull();
      expect(tools.queryByText("Decisão exclusiva")).toBeNull();
    }
  });
});

it("mounts actual ordinary maneuvers for the active sheet owner and GM NPC, not for a GM on a guest turn", async () => {
  const guest = { id: "guest", userId: "guest", label: "Oráculo", initiative: 12, characterId: "guest-sheet" };
  const npc = { id: "npc", userId: "gm", label: "Sentinela", initiative: 8, characterId: "npc-sheet", npcCampaignId: "test-campaign" };
  let session = createSessionState();
  for (const participant of [guest, npc]) {
    session = applySessionEvent(session, { type: "register-participant", participantId: participant.id, kind: "character" }).state;
  }
  const apply = vi.fn(async () => {});
  const props = consoleProps();
  const tabletop = {
    ...encounter, tabletop: true as const, participantUserIds: ["guest", "gm"], session,
    state: {
      ...encounter.state, started: true, round: 1, initiativeOrder: [guest.id, npc.id],
      participants: { [guest.id]: guest, [npc.id]: npc }, activeParticipantId: guest.id,
      actionsByParticipant: { [guest.id]: { standard: 1, move: 1, free: 1 }, [npc.id]: { standard: 1, move: 1, free: 1 } },
    },
  };
  const view = render(<EncounterLiveConsole {...props} encounter={tabletop} onApplyEvent={apply} />);
  fireEvent.click(screen.getByRole("button", { name: "Mostrar ações do turno" }));
  expect(screen.queryByRole("button", { name: "Começar a defender" })).toBeNull();

  view.rerender(<EncounterLiveConsole {...props} currentUserId="guest" isAdministrator={false} encounter={tabletop} onApplyEvent={apply} />);
  fireEvent.click(screen.getByRole("button", { name: "Começar a defender" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ type: "begin-defend", participantId: guest.id }));

  view.rerender(<EncounterLiveConsole {...props} encounter={{ ...tabletop, state: { ...tabletop.state, activeParticipantId: npc.id } }} onApplyEvent={apply} />);
  fireEvent.click(screen.getByRole("button", { name: "Começar a defender" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ type: "begin-defend", participantId: npc.id }));
});

it("selects the placed nonmember character and exposes only scoped actions in the real turn rail", async () => {
  const guest = { id: "player-piece", userId: "player", label: "Oráculo", initiative: 12,
    characterId: "sheet", position: { x: 5, y: 5 } };
  const session = applySessionEvent(createSessionState(), {
    type: "register-participant", participantId: guest.id, kind: "character",
  }).state;
  const apply = vi.fn(async () => {});
  crossAccountProbe.mockResolvedValueOnce(guest.id);
  const tabletop = {
    ...encounter, tabletop: true as const, session,
    state: {
      ...encounter.state, started: true, round: 1, initiativeOrder: [guest.id],
      participants: { [guest.id]: guest }, activeParticipantId: guest.id,
      actionsByParticipant: { [guest.id]: { standard: 1, move: 1, free: 1 } },
    },
  };
  render(<EncounterLiveConsole {...consoleProps()} encounter={tabletop} onApplyEvent={apply} />);
  const token = document.querySelector<HTMLElement>('[data-encounter-participant-id="player-piece"]');
  expect(token).toBeTruthy();
  fireEvent.click(token!);
  fireEvent.click(screen.getByRole("button", { name: "Mostrar ações do turno" }));
  const actions = within(await screen.findByRole("region", { name: "Ações da ficha para o mestre" }));
  fireEvent.click(actions.getByRole("button", { name: "Começar a defender" }));
  expect(apply).toHaveBeenCalledWith({ type: "begin-defend", participantId: guest.id, expectedVersion: tabletop.version });
  expect(screen.queryByRole("button", { name: "Gastar ação padrão" })).toBeNull();
});

it("removes already offered Defend when the chosen sheet is revoked without a table version change", async () => {
  const guest = { id: "guest-actor", userId: "player", label: "Oráculo", initiative: 12,
    characterId: "sheet", position: { x: 5, y: 5 } };
  const target = { id: "map-target", userId: "gm", label: "Sentinela", initiative: 8,
    characterId: "own-sheet", position: { x: 10, y: 5 } };
  let session = createSessionState();
  for (const row of [guest, target]) {
    session = applySessionEvent(session, {
      type: "register-participant", participantId: row.id, kind: "character",
    }).state;
  }
  const apply = vi.fn(async () => {});
  const tabletop: EncounterDocument = {
    ...encounter, tabletop: true, session,
    state: {
      ...encounter.state, started: true, round: 1, initiativeOrder: [guest.id, target.id],
      participants: { [guest.id]: guest, [target.id]: target }, activeParticipantId: guest.id,
      actionsByParticipant: { [guest.id]: { standard: 1, move: 1, free: 1 } },
    },
  };
  perspectiveProbe.mockResolvedValueOnce(guest.id).mockResolvedValueOnce(guest.id).mockResolvedValueOnce(null);
  crossAccountProbe.mockResolvedValueOnce(guest.id);
  render(<EncounterLiveConsole {...consoleProps()} encounter={tabletop} onApplyEvent={apply} />);
  const actorToken = document.querySelector<HTMLElement>('[data-encounter-participant-id="guest-actor"]')!;
  const otherToken = document.querySelector<HTMLElement>('[data-encounter-participant-id="map-target"]')!;
  fireEvent.contextMenu(actorToken);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Usar esta ficha" }));
  await waitFor(() => expect(actorToken.getAttribute("aria-label")).toContain("ficha em uso"));
  fireEvent.click(screen.getByRole("button", { name: "Mostrar ações do turno" }));
  const actions = within(await screen.findByRole("region", { name: "Ações da ficha para o mestre" }));
  fireEvent.click(otherToken);
  expect(actorToken.getAttribute("aria-label")).toContain("ficha em uso");
  fireEvent.click(actions.getByRole("button", { name: "Começar a defender" }));
  expect(apply).toHaveBeenCalledWith({ type: "begin-defend", participantId: guest.id, expectedVersion: tabletop.version });

  // Leave the inspection target on the same actor to exercise the old stale fallback.
  fireEvent.click(actorToken);
  fireEvent(window, new Event("focus"));
  await waitFor(() => {
    expect(actorToken.getAttribute("aria-label")).not.toContain("ficha em uso");
    expect(screen.getByText("Esta ficha não está disponível.")).toBeDefined();
    expect(screen.queryByRole("region", { name: "Ações da ficha para o mestre" })).toBeNull();
  });
  expect(screen.queryByRole("button", { name: "Começar a defender" })).toBeNull();
  expect(apply).toHaveBeenCalledTimes(1);
});

it("keeps GM-only setup and offers standard maneuvers to the guest who owns the sheet", async () => {
  const fixture = disarmFixture();
  const session = applySessionEvent(fixture.session, {
    type: "register-participant", participantId: "object", kind: "object",
    objectProfile: { material: "wood", baseToughness: 3, thicknessRankAdjustment: 0 },
  }).state;
  const state: EncounterDocument["state"] = { ...fixture.encounter, participants: { ...fixture.encounter.participants,
    object: { ...fixture.encounter.participants.object, heldByParticipantId: "actor" },
  } };
  const tabletop = { ...encounter, tabletop: true as const, participantUserIds: ["actor", "holder"], state, session };
  const props = consoleProps();
  const view = render(<EncounterLiveConsole {...props} encounter={tabletop} gmPrepPanel={<p>Preparação da mesa</p>} />);
  const panelsTrigger = openToolbarMenuItem("Extras da mesa", "Sessão da mesa");
  const dialog = within(await screen.findByRole("dialog", { name: "Sessão da mesa" }));
  expect(dialog.queryByText("Mapas salvos")).toBeNull();
  expect(dialog.queryByRole("button", { name: "Novo mapa" })).toBeNull();
  fireEvent.click(dialog.getByText("Ajustes da sessão", { exact: true }));
  expect(dialog.getByText("Preparação da mesa")).toBeTruthy();
  expect(dialog.queryByText("Derrubar", { exact: true })).toBeNull();
  expect(dialog.queryByText("Arremessar objeto", { exact: true })).toBeNull();

  const npcState = { ...state, participants: { ...state.participants,
    actor: { ...state.participants.actor, userId: "gm", npcCampaignId: "campaign-test" },
  } };
  view.rerender(<EncounterLiveConsole {...props} encounter={{ ...tabletop, state: npcState }} />);
  expect(dialog.queryByText("Derrubar", { exact: true })).toBeNull();
  expect(dialog.getByText("Arremessar objeto", { exact: true })).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Fechar sessão da mesa" }));
  await waitFor(() => expect(document.activeElement).toBe(panelsTrigger));

  const apply = vi.fn(async () => {});
  const demoralize = vi.fn(async () => {});
  view.rerender(<EncounterLiveConsole {...props} currentUserId="actor" isAdministrator={false}
    encounter={tabletop} onApplyEvent={apply} onExecuteDemoralize={demoralize} />);
  const turnTrigger = screen.getByRole("button", { name: "Mostrar ações do turno" });
  fireEvent.click(turnTrigger);
  const actions = within(screen.getByRole("dialog"));
  expect(actions.queryByText("Derrubar", { exact: true })).toBeNull();

  const throwPanel = actions.getByText("Arremessar objeto", { exact: true }).closest("details")!;
  expect(within(throwPanel).queryByRole("option", { name: "Improvisar corpo a corpo" })).toBeNull();

  expect(actions.queryByText("Desmoralizar", { exact: true })).toBeNull();
  expect(actions.queryByText("Fintar", { exact: true })).toBeNull();
  fireEvent.click(actions.getByRole("button", { name: /Fechar painel do turno/ }));
  await waitFor(() => expect(document.activeElement).toBe(turnTrigger));
  const target = screen.getByRole("button", { name: "Ver Holder no mapa" });
  fireEvent.click(target);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Desmoralizar" }));
  const morale = within(await screen.findByRole("dialog", { name: "Desmoralizar" }));
  expect(morale.queryByLabelText("Alvo")).toBeNull();
  expect(morale.queryByLabelText(/Condi.*es da intera/)).toBeNull();
  fireEvent.click(morale.getByRole("button", { name: /Resolver desmoraliza/ }));
  expect(demoralize).toHaveBeenCalledWith(expect.objectContaining({ actorId: "actor", targetId: "holder", leverage: 0, interaction: "understands" }));
  fireEvent.click(morale.getByRole("button", {name: /Fechar a/}));
  await waitFor(() => expect(document.activeElement).toBe(target));
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Fintar" }));
  const feint = within(await screen.findByRole("dialog", { name: "Fintar" }));
  expect(feint.queryByLabelText("Alvo da finta")).toBeNull();
  fireEvent.click(feint.getByRole("button", {name: "Fintar"}));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ type: "feint", actorId: "actor", targetId: "holder" }));
  fireEvent.click(feint.getByRole("button", {name: /Fechar a/}));
  await waitFor(() => expect(document.activeElement).toBe(target));
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Agarrar" }));
  const grab = within(await screen.findByRole("dialog", { name: "Agarrar" }));
  expect(grab.queryByRole("combobox")).toBeNull();
  expect(grab.getByText("Alvo: Holder")).toBeTruthy();
  fireEvent.click(grab.getByRole("button", { name: "Agarrar" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ type: "grab-maneuver", kind: "grab", actorId: "actor", targetId: "holder" }));
  fireEvent.click(grab.getByRole("button", {name: /Fechar a/}));
  await waitFor(() => expect(document.activeElement).toBe(target));
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Derrubar" }));
  const trip = within(await screen.findByRole("dialog", { name: "Derrubar" }));
  expect(trip.queryByLabelText("Alvo")).toBeNull();
  expect(trip.queryByLabelText("Perícia do defensor")).toBeNull();
  fireEvent.click(trip.getByRole("button", { name: "Resolver Derrubar" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ type: "trip-maneuver", participantId: "actor", targetId: "holder" }));
  fireEvent.click(trip.getByRole("button", { name: "Fechar ação" }));
  await waitFor(() => expect(document.activeElement).toBe(target));
  fireEvent.contextMenu(screen.getByRole("button", { name: "Ver Holder no mapa" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Improvisar ataque" }));
  const scene = within(await screen.findByRole("dialog", { name: "Improvisar ataque" }));
  expect(scene.queryByLabelText("Alvo")).toBeNull();
  expect(scene.queryByLabelText(/Dano de base/)).toBeNull();
  fireEvent.change(scene.getByLabelText("Objeto empunhado"), { target: { value: "object" } });
  fireEvent.click(scene.getByRole("button", { name: "Resolver ataque" }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({
    type: "scene-object-attack", participantId: "actor", targetId: "holder", mode: "improvised-close",
    baseDamageRank: 0, strengthBased: true, objectId: "object",
  }));

});

it("plays a complete scripted fight through the console with sheet-driven Damage", async () => {
  const { encounter: combat, session } = disarmFixture();
  const initial = { ...encounter, state: combat, session, participantUserIds: ["actor", "holder"] };
  const makeSheet = (id: string) => ({
    ...disarmCharacter(id, 0, 0),
    powers: [{
      id: "blast", name: "Rajada", rank: 8, descriptors: [], modifiers: [],
      effects: [{
        id: "dano", name: "Dano", baseCost: 1, description: "",
        category: "ataque", action: "padrao", range: "distancia", duration: "instantaneo",
      } as const],
    }],
  });
  const results: ReturnType<typeof executeCharacterDamageAttack>["summary"][] = [];
  function RunningTable() {
    const [table, setTable] = useState(initial);
    const [viewer, setViewer] = useState("actor");
    const actorId = table.state.activeParticipantId;
    const other = actorId === "actor" ? "holder" : "actor";
    return <>
      <button type="button" onClick={() => {
        let nextState = applyEncounterEvent(table.state, { type: "advance-turn" }).state;
        if (nextState.activeParticipantId === "object") {
          nextState = applyEncounterEvent(nextState, { type: "advance-turn" }).state;
        }
        setTable({ ...table, version: table.version + 1, state: nextState });
        setViewer(other);
      }}>Switch to next player</button>
      <EncounterLiveConsole {...consoleProps()} encounter={table}
        currentUserId={viewer} isAdministrator={false}
        onLoadDamageAttackOptions={async () => ({
          actorId: viewer,
          attacks: [{ powerId: "blast", effectId: "dano", label: "Rajada", rank: 8, range: "ranged" }],
          targets: [{ participantId: other, label: other }],
          areaBursts: [], areaCloseCones: [], areaCloseLines: [], areaRangedBursts: [], areaRangedLines: [],
          areaPerceptions: [], areaPerceptionLines: [], multiattacks: [], splits: [], secondaries: [],
          vehicleTargets: [], objectTargets: [], areaPerceptionTargets: [],
        })}
        onExecuteDamageAttack={async (input) => {
          if ("mode" in input || !("targetId" in input)) throw new Error("Expected direct Damage");
          const dice = [15, results.length === 2 ? 2 : 18];
          const resolved = executeCharacterDamageAttack(table.state, table.session, {
            actorId: viewer, targetId: input.targetId, powerId: input.powerId, effectId: input.effectId,
            actorCharacter: makeSheet(viewer), targetCharacter: makeSheet(other),
          }, () => dice.shift() ?? 20);
          results.push(resolved.summary);
          setTable({ ...table, version: table.version + 1, state: resolved.encounter, session: resolved.session });
          return resolved.summary;
        }} />
    </>;
  }
  render(<RunningTable />);
  for (const [index, [targetName, targetId]] of [["Holder", "holder"], ["Actor", "actor"], ["Holder", "holder"]].entries()) {
    fireEvent.click(screen.getByRole("button", { name: "Ver " + targetName + " no mapa" }));
    const targetToken = screen.getByRole("button", { name: "Ver " + targetName + " no mapa" });
    fireEvent.contextMenu(targetToken);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Atacar" }));
    const panel = await screen.findByRole("dialog", { name: "Atacar" });
    fireEvent.click(await within(panel).findByRole("button", { name: "Rolar ataque" }));
    expect(await within(panel).findByText(/sofreu as consequências/)).toBeDefined();
    expect(within(panel).queryByRole("spinbutton")).toBeNull();
    expect(results.at(-1)).toMatchObject({ targetId, outcome: "hit", resistance: { outcome: "failed", difficultyClass: 23 } });
    fireEvent.click(within(panel).getByRole("button", { name: "Fechar ação" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Atacar " + targetName })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(targetToken));
    if (index < 2) fireEvent.click(screen.getByRole("button", { name: "Switch to next player" }));
  }
  expect(results).toHaveLength(3);
  expect(results[2]).toMatchObject({ target: { conditions: expect.arrayContaining(["Incapacitado"]) } });
});
it("routes a defended-weapon reaction to the defending sheet owner, not the attacker or observing GM", () => {
  const { encounter: state, session } = disarmFixture();
  const apply = vi.fn(() => new Promise<void>((resolve) => queueMicrotask(resolve)));
  const tabletop: EncounterDocument = {
    ...encounter, tabletop: true, version: 4, status: "active", participantUserIds: ["actor", "holder"], session,
    state: {
      ...state,
      participants: {
        ...state.participants,
        object: { ...state.participants.object, heldByParticipantId: "actor" },
        holder: { ...state.participants.holder, defending: true },
      },
      defendedWeaponWindow: { attackerId: "actor", defenderId: "holder", objectId: "object",
        round: state.round, allowedVersion: 4, options: ["bind", "break"] },
    },
  };
  const props = consoleProps();
  const view = render(<EncounterLiveConsole {...props} encounter={tabletop} onApplyEvent={apply} />);
  const activity = within(screen.getByRole("group", { name: "Pessoas e atividade" })).getByRole("button", { name: "Atividade" });
  fireEvent.click(activity);
  expect(screen.getByRole("region", { name: "Atualizações da mesa" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Travar Arma" })).toBeNull();
  view.rerender(<EncounterLiveConsole {...props} currentUserId="actor" isAdministrator={false} encounter={tabletop} onApplyEvent={apply} />);
  expect(screen.queryByRole("button", { name: "Travar Arma" })).toBeNull();
  view.rerender(<EncounterLiveConsole {...props} currentUserId="holder" isAdministrator={false} encounter={tabletop} onApplyEvent={apply} />);
  const button = screen.getByRole("button", { name: "Travar Arma" });
  const activityPanel = screen.getByRole("dialog", { name: "Atividade" });
  expect(within(activityPanel).getByRole("button", { name: "Travar Arma" })).toBe(button);
  expect(activity.getAttribute("aria-label")).toBe("Reação disponível");
  expect(activity.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Reação disponível", { selector: "[data-play-reply-cue]" })).toBeTruthy();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith({ type: "weapon-defense-reaction", kind: "bind", defenderId: "holder", expectedVersion: 4 });
  view.rerender(<EncounterLiveConsole {...props} currentUserId="holder" isAdministrator={false}
    encounter={{ ...tabletop, version: 5 }} onApplyEvent={apply} />);
  expect(screen.queryByRole("button", { name: "Travar Arma" })).toBeNull();
});

it("keeps social context available for an unplaced target and stops it after a synchronized stun", async () => {
  const fixture = disarmFixture();
  const { position: omitted, ...unplaced } = fixture.encounter.participants.holder;
  expect(omitted).toBeDefined();
  const tabletop: EncounterDocument = {
    ...encounter, tabletop: true, participantUserIds: ["actor", "holder"], session: fixture.session,
    state: { ...fixture.encounter, participants: { ...fixture.encounter.participants, holder: unplaced } },
  };
  const onExecuteDemoralize = vi.fn(async () => {});
  const props = { ...consoleProps(), currentUserId: "actor", isAdministrator: false, onExecuteDemoralize };
  const view = render(<EncounterLiveConsole {...props} encounter={tabletop} />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Abrir ações de Holder" }), { key: "ArrowDown" });
  expect(await screen.findByRole("menuitem", { name: "Fintar" })).toBeTruthy();
  fireEvent.click(await screen.findByRole("menuitem", { name: "Desmoralizar" }));
  const action = within(await screen.findByRole("dialog", { name: "Desmoralizar" }));
  expect(action.getByRole("button", { name: /Resolver desmoraliza/ })).toHaveProperty("disabled", false);
  const session = applySessionEvent(fixture.session, { type: "apply-condition", condition: {
    id: "stun", participantId: "actor", conditionId: "atordoado", label: "Atordoado", components: ["action"],
  } }).state;
  view.rerender(<EncounterLiveConsole {...props} encounter={{ ...tabletop, version: tabletop.version + 1, session }} />);
  const submit = action.getByRole("button", { name: /Resolver desmoraliza/ });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.click(submit);
  expect(onExecuteDemoralize).not.toHaveBeenCalled();
});
