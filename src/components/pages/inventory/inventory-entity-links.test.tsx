// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { InventoryEntityLinks } from "./inventory-entity-links";

const mocks = vi.hoisted(() => {
  // The shared Web Locks shim copies navigator without its prototype getters.
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
  }
  return { read: vi.fn(), tables: vi.fn(), stop: vi.fn() };
});
vi.mock("@/services/repository/lazy-character-repo", () => ({
  LazyCharacterRepository: class {
    onCharacterChange = mocks.read;
  },
}));
vi.mock("@/services/repository/lazy-encounter-repo", () => ({
  LazyEncounterRepository: class {
    onAvailableEncounters = mocks.tables;
  },
}));

function character(id: string, account = "owner"): CharacterDocument {
  const date = new Date(0);
  return {
    id, userId: account, version: 1, createdAt: date, updatedAt: date,
    identity: { heroName: id === "assistant" ? "Íris" : "Aurora", name: "Síntese" } as CharacterDocument["identity"],
    attributes: [], skills: [], powers: [], advantages: [], customDescriptors: [],
    status: { powerLevel: 8, extraPoints: 0 },
  };
}
const profile = {
  kind: "construct", absentAbilities: "intellect-presence", noStamina: true, fortitudeImmunity: true,
} as const;
const source = { ...character("lead"), advantages: [
  { id: "minion-link", advantageId: "capanga", ranks: 3, companionCharacterId: "assistant" },
] };
const target = { ...character("assistant"), constructProfile: profile };
const own = { sheet: source, viewerId: source.userId, isAdmin: false, ownerPowerPoints: 120 };
let receive: ((result: CharacterDocument | null) => void) | undefined;
let reject: (() => void) | undefined;
let receiveTables: ((tables: EncounterDocument[]) => void) | undefined;

beforeEach(() => {
  mocks.read.mockReset();
  mocks.tables.mockReset();
  mocks.stop.mockReset();
  mocks.read.mockImplementation((_id, update, error) => {
    receive = update;
    reject = () => error(new Error("unavailable"));
    return mocks.stop;
  });
  mocks.tables.mockImplementation((update) => {
    receiveTables = update;
    return mocks.stop;
  });
});
afterEach(cleanup);

describe("Inventory entity navigation", () => {
  it("loads only the explicitly linked sheet and gives it its canonical link without creating gear", () => {
    render(<InventoryEntityLinks {...own} />);
    expect(mocks.read).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Consultar constructos e companheiros" }));
    expect(mocks.read.mock.calls.map(([id]) => id)).toEqual(["assistant"]);
    act(() => receive?.(target));
    expect(screen.getByRole("link", { name: "Abrir ficha de Íris" }).getAttribute("href")).toBe("/dashboard/individual/assistant");
    expect(screen.getByRole("link", { name: "Gerenciar vínculos em Vantagens" }).getAttribute("href"))
      .toBe("/dashboard/status/lead#fichas-companheiras");
    expect(screen.getByText("45 PP pela vantagem, sem custo de Equipamento.")).toBeTruthy();
    expect(screen.getByText(/não recupera Dano naturalmente/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /adicionar|comprar|reparar/i })).toBeNull();
  });

  it("does not certify a mixed size build from one Innate and Permanent effect", () => {
    render(<InventoryEntityLinks {...own} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar constructos e companheiros" }));
    const sizes: CharacterDocument["powers"][number] = {
      id: "size", name: "Tamanho", rank: 2, descriptors: [],
      effects: [
        { id: "crescimento", name: "Crescimento", description: "", category: "controle",
          action: "livre", range: "pessoal", duration: "permanente", baseCost: 2 },
        { id: "encolhimento", name: "Encolhimento", description: "", category: "controle",
          action: "livre", range: "pessoal", duration: "sustentado", baseCost: 2 },
      ],
      modifiers: [{ id: "innate", modifierId: "inato", appliesTo: ["crescimento"],
        modifier: { id: "inato", name: "Inato", type: "extra", description: "", costPerRank: 1, isFlat: true } }],
    };
    act(() => receive?.({ ...target, powers: [sizes] }));
    expect(screen.getByText(/Nem todo efeito de tamanho/)).toBeTruthy();
    expect(screen.queryByText(/Tamanho não padrão consta como/)).toBeNull();
    act(() => receive?.({ ...target, powers: [{ ...sizes, effects: [sizes.effects[0]] }] }));
    expect(screen.getByText(/Tamanho não padrão consta como/)).toBeTruthy();
  });

  it("removes stale links on access loss and never accepts a foreign sheet", () => {
    render(<InventoryEntityLinks {...own} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar constructos e companheiros" }));
    act(() => receive?.(target));
    expect(screen.getByRole("link", { name: "Abrir ficha de Íris" })).toBeTruthy();
    act(() => reject?.());
    expect(screen.queryByRole("link", { name: "Abrir ficha de Íris" })).toBeNull();
    act(() => receive?.({ ...target, userId: "different-account" }));
    expect(screen.getByText("Ficha vinculada indisponível nesta conta.")).toBeTruthy();
    expect(screen.queryByText("Capanga · Íris")).toBeNull();
  });

  it("does not query a foreign account even if the current viewer is an administrator", () => {
    render(<InventoryEntityLinks {...own} viewerId="site-admin" isAdmin />);
    expect(screen.queryByRole("region", { name: "Constructos e companheiros" })).toBeNull();
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.tables).not.toHaveBeenCalled();
  });

  it("links only an active Mesa with the exact authorized registered sheet", () => {
    render(<InventoryEntityLinks {...own} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar constructos e companheiros" }));
    act(() => receive?.(target));
    const state = createEncounterState("scene");
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "unit", kind: "character",
      noStamina: true, absentAbilities: ["VIG", "INT", "PRE"], constructBasePair: "intellect-presence",
    }).state;
    const table: EncounterDocument = { id: "table", title: "Mesa de prova", status: "active", version: 1,
      adminId: "gm", participantUserIds: ["owner"], tabletop: true, session,
      state: { ...state, participants: { unit: { id: "unit", userId: "owner", characterId: "assistant",
        label: "Íris", position: { x: 1, y: 1 }, initiative: 0 } } },
      createdAt: new Date(0), updatedAt: new Date(0),
    };
    act(() => receiveTables?.([table]));
    expect(screen.getByRole("link", { name: "Abrir Mesa: Mesa de prova" }).getAttribute("href"))
      .toBe("/dashboard/mesas?mesa=table&painel=construct");
    act(() => receiveTables?.([{ ...table, state: { ...table.state, participants: { unit: {
      ...table.state.participants.unit, userId: "other",
    } } } }]));
    expect(screen.queryByRole("link", { name: "Abrir Mesa: Mesa de prova" })).toBeNull();
  });
});

describe("Inventory temporary Summon presence", () => {
  it("shows the active caster's registered token without exposing a template sheet link", () => {
    const caster: CharacterDocument = { ...character("lead"), powers: [{
      id: "summon", name: "Invocação de teste", rank: 4, descriptors: [], modifiers: [],
      effects: [{ id: "invocar", name: "Invocar", description: "", category: "controle",
        action: "padrao", range: "perto", duration: "sustentado", baseCost: 2 }],
    }] };
    render(<InventoryEntityLinks {...own} sheet={caster} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar constructos e companheiros" }));
    const state = createEncounterState("scene");
    const session = ["caster", "summoned"].reduce((snapshot, participantId) =>
      applySessionEvent(snapshot, { type: "register-participant", participantId, kind: "character" }).state,
    createSessionState());
    const table: EncounterDocument = { id: "table", title: "Mesa de teste", status: "active", version: 3,
      adminId: "gm", participantUserIds: ["owner"], tabletop: true, session,
      state: { ...state, participants: {
        caster: { id: "caster", userId: "owner", characterId: "lead", label: "Aurora", position: { x: 1, y: 1 }, initiative: 1 },
        summoned: { id: "summoned", userId: "gm", characterId: "private-template", label: "Eco", position: { x: 6, y: 1 }, initiative: 0 },
      }, sceneSummons: [{ casterId: "caster", casterSheetId: "lead", casterOwnerId: "owner", powerId: "summon",
        token: "summoned", rank: 4, createdRound: 1, maintainedRound: 1 }] },
      createdAt: new Date(0), updatedAt: new Date(0),
    };
    act(() => receiveTables?.([table]));
    expect(screen.getByText("Eco · Invocação de teste · invocação em cena")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/dashboard/mesas?mesa=table");
    expect(mocks.read).not.toHaveBeenCalled();
    act(() => receiveTables?.([{ ...table, state: { ...table.state, sceneSummons:
      table.state.sceneSummons?.map((item) => ({ ...item, retiring: true })) } }]));
    expect(screen.getByText("Nenhuma invocação ativa desta ficha nas Mesas disponíveis.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
