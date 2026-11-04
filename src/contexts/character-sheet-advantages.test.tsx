import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import {
  applyListSectionUpdate,
  buildCharacterFingerprint,
  CharacterSheetProvider,
  type CharacterSheetState,
  useCharacterSheet,
} from "./CharacterSheetContext";

const persistenceMock = vi.hoisted(() => ({
  scheduleAutoSave: vi.fn(),
  saveImmediately: vi.fn(),
  setOnSaveSuccess: vi.fn(),
  setOnSaveError: vi.fn(),
}));

const selectedCharacterRef = vi.hoisted(() => ({
  current: null as CharacterDocument | null,
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ user: { uid: "user-1" } }),
}));

vi.mock("./CharacterContext", () => ({
  useCharacter: () => ({ selectedCharacter: selectedCharacterRef.current }),
}));

vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => persistenceMock,
}));

type ProbeSnapshot = {
  advantages: AdvantageInstance[];
  dirtyFields: string[];
};

function Probe({ onProbe }: { onProbe: (snapshot: ProbeSnapshot) => void }) {
  const { state, dirtyFields } = useCharacterSheet();
  onProbe({
    advantages: state?.advantages ?? [],
    dirtyFields: Array.from(dirtyFields),
  });
  return <span>{state?.advantages.length ?? 0}</span>;
}

describe("CharacterSheetProvider advantages", () => {
  beforeEach(() => {
    selectedCharacterRef.current = characterWithAdvantages([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
    ]);
    persistenceMock.scheduleAutoSave.mockClear();
    persistenceMock.saveImmediately.mockClear();
    persistenceMock.setOnSaveSuccess.mockClear();
    persistenceMock.setOnSaveError.mockClear();
  });

  it("hydrates selected character advantages into sheet state", () => {
    let latestProbe: ProbeSnapshot | undefined;

    renderToStaticMarkup(
      <CharacterSheetProvider>
        <Probe onProbe={(snapshot) => (latestProbe = snapshot)} />
      </CharacterSheetProvider>,
    );

    expect(latestProbe?.advantages).toEqual([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
    ]);
  });

  it("includes advantages in the character fingerprint", () => {
    const baseCharacter = characterWithAdvantages([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
    ]);
    const changedAdvantages = characterWithAdvantages([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 2 },
    ]);

    expect(buildCharacterFingerprint(baseCharacter)).not.toBe(
      buildCharacterFingerprint(changedAdvantages),
    );
  });

  it("marks only changed advantages dirty and skips equal content", () => {
    const previousState = sheetState([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
    ]);
    let dirtyFields = new Set<string>();
    let isSyncing = false;
    const stateRef = { current: previousState };

    applyListSectionUpdate(
      previousState.advantages,
      [{ id: "advantage-1", advantageId: "accurate-attack", ranks: 1 }],
      "advantages",
      persistenceMock.scheduleAutoSave,
      (updater) => {
        dirtyFields =
          typeof updater === "function" ? updater(dirtyFields) : updater;
      },
      (updater) => {
        isSyncing =
          typeof updater === "function" ? updater(isSyncing) : updater;
      },
      stateRef,
      (nextSection) => ({ ...previousState, advantages: nextSection }),
    );

    expect(Array.from(dirtyFields)).toEqual([]);
    expect(isSyncing).toBe(false);
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();

    applyListSectionUpdate(
      previousState.advantages,
      [
        { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
        {
          id: "advantage-2",
          advantageId: "improved-initiative",
          ranks: 1,
          notes: "Apenas vantagem mudou.",
        },
      ],
      "advantages",
      persistenceMock.scheduleAutoSave,
      (updater) => {
        dirtyFields =
          typeof updater === "function" ? updater(dirtyFields) : updater;
      },
      (updater) => {
        isSyncing =
          typeof updater === "function" ? updater(isSyncing) : updater;
      },
      stateRef,
      (nextSection) => ({ ...previousState, advantages: nextSection }),
    );

    expect(Array.from(dirtyFields)).toEqual(["advantages"]);
    expect(isSyncing).toBe(true);
    expect(stateRef.current.advantages).toEqual([
      { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
      {
        id: "advantage-2",
        advantageId: "improved-initiative",
        ranks: 1,
        notes: "Apenas vantagem mudou.",
      },
    ]);
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalledWith({
      advantages: [
        { id: "advantage-1", advantageId: "accurate-attack", ranks: 1 },
        {
          id: "advantage-2",
          advantageId: "improved-initiative",
          ranks: 1,
          notes: "Apenas vantagem mudou.",
        },
      ],
    });
  });
});

function characterWithAdvantages(
  advantages: AdvantageInstance[],
): CharacterDocument {
  return {
    id: "character-1",
    userId: "user-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    version: 1,
    identity: {
      name: "Marcos",
      heroName: "Self Midnight",
      alternateIdentity: "",
      gender: "",
      age: "",
      height: "",
      weight: "",
      eyes: "",
      hair: "",
      groupAffiliation: "",
      baseOfOperations: "",
      powerOrigin: "",
      motivation: "",
      placeOfBirth: "",
      occupation: "",
      favoriteColor: "#000000",
      history: "",
      complications: [],
    },
    attributes: [],
    skills: [],
    powers: [],
    advantages,
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function sheetState(advantages: AdvantageInstance[]): CharacterSheetState {
  const character = characterWithAdvantages(advantages);
  return {
    identity: character.identity,
    attributes: character.attributes,
    skills: character.skills,
    powers: character.powers,
    advantages: character.advantages,
    assets: character.assets ?? [],
    status: character.status,
    defenses: character.defenses,
    customDescriptors: character.customDescriptors,
  };
}
