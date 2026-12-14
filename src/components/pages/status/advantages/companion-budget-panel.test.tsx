// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import { CompanionBudgetPanel } from "./companion-budget-panel";

const sheets = vi.hoisted(() => {
  // The shared Web Locks shim copies navigator without prototype getters.
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
  }
  return {
    owner: null as CharacterDocument | null,
    uid: "owner",
    read: vi.fn(),
    subscribe: vi.fn(),
    stop: vi.fn(),
  };
});
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: sheets.uid } }),
}));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({ selectedCharacter: sheets.owner }),
}));
vi.mock("@/services/repository/lazy-character-repo", () => ({
  LazyCharacterRepository: class {
    getCharacter = sheets.read;
    onCharactersChange = sheets.subscribe;
  },
}));

function sheet(id: string, cost: number, userId = "owner"): CharacterDocument {
  const date = new Date("2026-11-26T00:00:00Z");
  return {
    id,
    userId,
    version: 1,
    createdAt: date,
    updatedAt: date,
    identity: { heroName: id } as CharacterDocument["identity"],
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    customDescriptors: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: cost,
      vontade: 0,
    },
  };
}
const lead = sheet("lead", 0);
const minion = sheet("minion", 15);
const expensive = sheet("over-budget", 16);
const foreign = sheet("foreign", 0, "other");
let publish: (characters: CharacterDocument[]) => void;
let fail: () => void;
const advantage: AdvantageInstance = {
  id: "adv-1",
  advantageId: "capanga",
  ranks: 1,
};

function Harness() {
  const [advantages, update] = useState([advantage]);
  return (
    <>
      <output aria-label="Link saved">{JSON.stringify(advantages)}</output>
      <CompanionBudgetPanel
        advantages={advantages}
        onAdvantagesChange={update}
        ownerPowerPoints={150}
        isEditMode
      />
    </>
  );
}

beforeEach(() => {
  sheets.owner = lead;
  sheets.uid = "owner";
  sheets.read.mockReset();
  sheets.subscribe.mockReset().mockImplementation((callback, error) => {
    publish = callback;
    fail = () => error(new Error("Subscription stopped"));
    callback([lead, minion, expensive, foreign]);
    return sheets.stop;
  });
});
afterEach(cleanup);

describe("companion budget panel", () => {
  it("clears a previously shown linked sheet when its subscription fails", () => {
    render(<CompanionBudgetPanel advantages={[{ ...advantage, companionCharacterId: minion.id }]}
      onAdvantagesChange={vi.fn()} ownerPowerPoints={150} isEditMode />);
    expect(screen.getByRole("link", { name: "Abrir ficha de minion" })).toBeTruthy();
    act(() => fail());
    expect(screen.queryByRole("link", { name: "Abrir ficha de minion" })).toBeNull();
    expect(screen.getByText(/Vínculo: ficha não disponível/)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Não foi possível carregar");
  });

  it("disables invalid links, rechecks before linking, handles stale snapshots, and only updates the lead", async () => {
    render(<Harness />);
    const select = screen.getByLabelText("Escolher ficha de Capanga");
    const link = screen.getByRole("button", {
      name: "Vincular ficha",
    }) as HTMLButtonElement;
    expect(screen.queryByRole("option", { name: "foreign" })).toBeNull();
    expect(screen.queryByRole("option", { name: "lead" })).toBeNull();
    fireEvent.change(select, { target: { value: expensive.id } });
    expect(screen.getByText(/16 \/ 15 PP gastos/)).toBeTruthy();
    expect(link.disabled).toBe(true);

    fireEvent.change(select, { target: { value: minion.id } });
    sheets.read.mockResolvedValueOnce({ ...expensive, id: minion.id });
    fireEvent.click(link);
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "acima do limite",
      ),
    );
    expect(screen.getByLabelText("Link saved").textContent).not.toContain(
      "companionCharacterId",
    );

    sheets.read.mockResolvedValueOnce(minion);
    fireEvent.click(link);
    await waitFor(() =>
      expect(screen.getByLabelText("Link saved").textContent).toContain(
        '"companionCharacterId":"minion"',
      ),
    );
    expect(sheets.read).toHaveBeenCalledWith(minion.id);
    expect(minion.advantages).toEqual([]);

    act(() => publish([lead, expensive]));
    expect(
      screen.getByText(/ficha vinculada não está mais disponível/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desvincular ficha" }));
    expect(screen.getByLabelText("Link saved").textContent).not.toContain(
      "companionCharacterId",
    );
  });

  it("does not read or expose companion links on another account's lead sheet", () => {
    sheets.uid = "another-owner";
    render(<Harness />);
    expect(
      screen.queryByRole("region", { name: "Fichas companheiras" }),
    ).toBeNull();
    expect(sheets.subscribe).not.toHaveBeenCalled();
  });
});
