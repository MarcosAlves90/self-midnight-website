import { renderToStaticMarkup } from "react-dom/server";
import type { SetStateAction } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument, Skill } from "@/lib/types/character";
import { exportCharacterPack } from "@/lib/character-exchange/export";
import { parseCharacterPack } from "@/lib/character-exchange/parse";
import { serializeCharacterPack } from "@/lib/character-exchange/serialize";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { CharacterSheetState } from "./CharacterSheetContext";
import { SkillsProvider, useSkillsContext } from "./SkillsContext";

const sheetContextRef = vi.hoisted(() => ({
  current: {
    state: null as CharacterSheetState | null,
    updateSkills: vi.fn(),
    updateAdvantages: vi.fn(),
    isSyncing: false,
    dirtyFields: new Set<string>(),
    markFieldDirty: vi.fn(),
  },
}));

vi.mock("./CharacterSheetContext", () => ({
  useCharacterSheet: () => sheetContextRef.current,
}));

const specialization: Skill = {
  id: "ESPECIALIDADE-1",
  name: "Especialidade: Esgrima",
  attribute: "INT",
  value: 0,
  others: 0,
  parentId: "ESPECIALIDADE",
  specialization: "Esgrima",
};
const otherMasteredSkill: Skill = {
  id: "INVESTIGACAO",
  name: "Investigação",
  attribute: "INT",
  value: 1,
  others: 0,
  onlyTrained: true,
};
const mastery: AdvantageInstance = {
  id: "mastery",
  advantageId: "maestria_em_pericia",
  ranks: 2,
  masteredSkillIds: [specialization.id, otherMasteredSkill.id],
};
const character: CharacterDocument = {
  id: "character-1",
  userId: "user-1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  version: 1,
  identity: {
    name: "Heroína de teste",
    heroName: "Esgrima",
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
    favoriteColor: "",
    history: "",
    complications: [],
  },
  attributes: [
    {
      id: "INT",
      name: "Intelecto",
      abbreviation: "INT",
      color: "blue",
      value: 4,
      type: "attribute",
    },
  ],
  skills: [specialization, otherMasteredSkill],
  powers: [],
  advantages: [mastery],
  assets: [],
  status: { powerLevel: 10, extraPoints: 0 },
  defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
  customDescriptors: [],
};

function SkillContextProbe() {
  useSkillsContext().removeSkill(specialization.id);
  return null;
}

beforeEach(() => {
  sheetContextRef.current.state = {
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
  sheetContextRef.current.updateSkills.mockClear();
  sheetContextRef.current.updateAdvantages.mockClear();
  sheetContextRef.current.markFieldDirty.mockClear();
});

describe("SkillsProvider mastery cleanup", () => {
  it("clears removed specialization from Skill Mastery before export/import", () => {
    renderToStaticMarkup(
      <SkillsProvider>
        <SkillContextProbe />
      </SkillsProvider>,
    );
    const skillUpdater = sheetContextRef.current.updateSkills.mock
      .calls[0]?.[0] as SetStateAction<Skill[]>;
    const advantageUpdater = sheetContextRef.current.updateAdvantages.mock
      .calls[0]?.[0] as SetStateAction<AdvantageInstance[]>;
    expect(typeof skillUpdater).toBe("function");
    expect(typeof advantageUpdater).toBe("function");

    const previousState = sheetContextRef.current.state!;
    const skills =
      typeof skillUpdater === "function"
        ? skillUpdater(previousState.skills)
        : skillUpdater;
    const advantages =
      typeof advantageUpdater === "function"
        ? advantageUpdater(previousState.advantages)
        : advantageUpdater;

    expect(skills.map((skill) => skill.id)).toEqual([otherMasteredSkill.id]);
    expect(advantages[0].masteredSkillIds).toEqual([
      null,
      otherMasteredSkill.id,
    ]);

    const exported = exportCharacterPack({
      characters: [{ ...character, skills, advantages }],
      folders: [],
    });
    const result = parseCharacterPack(serializeCharacterPack(exported));
    expect(result).toMatchObject({ ok: true });
  });
});
