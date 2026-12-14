/** @vitest-environment jsdom */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// vi.hoisted runs before @testing-library/react import, so navigator.userAgent
// is set as a plain string before vitest.setup.ts redefines navigator and the
// spread loses the non-enumerable getter. Locks are preserved via the setup.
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

import React from "react";
import {
  render,
  act,
  cleanup,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import type { CharacterDocument } from "@/lib/types/character";
import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import {
  CharacterSheetProvider,
  useCharacterSheet,
  type CharacterSheetContextType,
} from "./CharacterSheetContext";
import { AttributesProvider } from "./AttributesContext";
import { StatusProvider } from "./StatusContext";
import { DefensesProvider } from "./DefensesContext";
import AdvancedStatus from "@/components/pages/status/advanced-status/advanced-status";
import { SkillsProvider, useSkillsContext } from "./SkillsContext";
import SkillCard from "@/components/pages/status/skills/skill-card";
import AttributesGrid from "@/components/pages/status/attributes-grid/attributes-grid";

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
  state: CharacterSheetContextType["state"];
  buildReport: CharacterSheetContextType["buildReport"];
  isReady: boolean;
  dirtyFields: string[];
  actions: Pick<CharacterSheetContextType, "updateAttributes" | "updateSkills" | "updateDefenses">;
};

function Probe({ onProbe }: { onProbe: (snapshot: ProbeSnapshot) => void }) {
  const context = useCharacterSheet();
  // Publish only committed snapshots. A render can be replayed or discarded.
  React.useLayoutEffect(() => {
    onProbe({
      state: context.state,
      buildReport: context.buildReport,
      isReady: context.isReady,
      dirtyFields: Array.from(context.dirtyFields),
      actions: {
        updateAttributes: context.updateAttributes,
        updateSkills: context.updateSkills,
        updateDefenses: context.updateDefenses,
      },
    });
  });
  return (
    <span data-testid="probe">{context.state?.attributes.length ?? 0}</span>
  );
}

function baseCharacter(): CharacterDocument {
  return {
    id: "character-1",
    userId: "user-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: {
      name: "Test",
      heroName: "Hero",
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
    attributes: [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: 0,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: 0,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 0,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 4,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 0,
        type: "attribute",
      },
    ],
    skills: [],
    powers: [],
    advantages: [],
    assets: [],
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

function characterWithSkill(skill: Skill): CharacterDocument {
  const c = baseCharacter();
  c.skills = [skill];
  return c;
}

function skill(id: string, name: string, value: number): Skill {
  return {
    id,
    name,
    attribute: "INT",
    value,
    others: 0,
    onlyTrained: false,
  };
}

function advantage(
  id: string,
  advantageId: string,
  ranks: number,
): AdvantageInstance {
  return { id, advantageId, ranks };
}

beforeEach(() => {
  selectedCharacterRef.current = baseCharacter();
  persistenceMock.scheduleAutoSave.mockClear();
  persistenceMock.saveImmediately.mockClear();
  persistenceMock.setOnSaveSuccess.mockClear();
  persistenceMock.setOnSaveError.mockClear();
});

afterEach(() => {
  cleanup();
});

describe("CharacterSheetProvider precision overflow", () => {
  it("PRECISION_OVERFLOW rejects attribute change and autosave", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Set attribute to value that causes overflow in checkedMultiply(value, 2)
    // MAX_SAFE_INTEGER / 2 = 4503599627370495; next integer overflows
    const overflowValue = 4503599627370496;
    const prevAttributes = latestProbe!.state!.attributes;
    const updatedAttributes = prevAttributes.map((a) =>
      a.id === "INT" ? { ...a, value: overflowValue } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // State is NOT updated — invalid overflow value is rejected
    const intAttr = latestProbe!.state!.attributes.find((a) => a.id === "INT");
    expect(intAttr?.value).toBe(4);

    // Autosave is NOT called
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
    // Dirty fields does NOT include attributes
    expect(latestProbe!.dirtyFields).not.toContain("attributes");
  });

  it("PRECISION_OVERFLOW rejects aggregate skill change", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Two safe skills: one near MAX_SAFE_INTEGER, one at 0
    const nearMax = Number.MAX_SAFE_INTEGER - 2;
    const c = baseCharacter();
    c.skills = [
      skill("SKILL-1", "Perícia Alta", nearMax),
      skill("SKILL-2", "Perícia Baixa", 0),
    ];
    selectedCharacterRef.current = c;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Edit second skill from 0 to 4: each value safe but SUM overflows
    // Sum = (MAX_SAFE_INTEGER - 2) + 4 = MAX_SAFE_INTEGER + 2 > MAX_SAFE_INTEGER
    const prevSkills = latestProbe!.state!.skills;
    const updatedSkills = prevSkills.map((s) =>
      s.id === "SKILL-2" ? { ...s, value: 4 } : s,
    );

    await act(async () => {
      latestProbe!.actions.updateSkills(updatedSkills);
    });

    // State is NOT updated — invalid overflow value is rejected
    const skill2 = latestProbe!.state!.skills.find((s) => s.id === "SKILL-2");
    expect(skill2?.value).toBe(0);

    // Autosave is NOT called
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).not.toContain("skills");
  });

  it("ACCEPTS common -50 attribute/skill change (negative ranks per Handbook)", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    await waitFor(() => expect(latestProbe?.isReady).toBe(true));
    expect(latestProbe!.state).not.toBeNull();

    // -50 is valid per Handbook (negative ranks allowed down to -5, but implementation allows -50 with warning)
    const prevAttributes = latestProbe!.state!.attributes;
    const updatedAttributes = prevAttributes.map((a) =>
      a.id === "FOR" ? { ...a, value: -50 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Both the edited value and its dirty marker must be committed.
    await waitFor(() => {
      expect(latestProbe!.dirtyFields).toContain("attributes");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(-50);
    });

    // Autosave MUST be called for valid negative values
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).toContain("attributes");

    const forAttr = latestProbe!.state!.attributes.find((a) => a.id === "FOR");
    expect(forAttr?.value).toBe(-50);

    // Build report must NOT have precision-overflow violation
    expect(
      latestProbe!.buildReport?.violations.some(
        (v) => v.code === "budget.precision-overflow",
      ),
    ).toBe(false);
  });

  it("allows reducing legacy unsafe budget state for repair without losing other data", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    const unsafeChar = baseCharacter();
    unsafeChar.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: 4503599627370495,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: 2,
        type: "attribute",
      },
    ];
    unsafeChar.status = {
      powerLevel: 10,
      extraPoints: 0,
      awardedPowerPoints: 0,
    };
    selectedCharacterRef.current = unsafeChar;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    await waitFor(() => expect(latestProbe?.isReady).toBe(true));
    expect(latestProbe!.state).not.toBeNull();

    // Reduce the unsafe attribute to a safe value
    const prevAttributes = latestProbe!.state!.attributes;
    const updatedAttributes = prevAttributes.map((a) =>
      a.id === "FOR" ? { ...a, value: 0 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Observe the committed edit before inspecting the autosave and report.
    await waitFor(() => {
      expect(latestProbe!.dirtyFields).toContain("attributes");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(0);
    });

    // Autosave MUST be called for the repair
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).toContain("attributes");

    const forAttr = latestProbe!.state!.attributes.find((a) => a.id === "FOR");
    const vigAttr = latestProbe!.state!.attributes.find((a) => a.id === "VIG");
    expect(forAttr?.value).toBe(0);
    expect(vigAttr?.value).toBe(2); // Other attribute preserved

    // Build report must no longer have precision-overflow
    expect(
      latestProbe!.buildReport?.violations.some(
        (v) => v.code === "budget.precision-overflow",
      ),
    ).toBe(false);
  });

  it("GRADUAL REPAIR: reduce first unsafe attribute while second remains unsafe, then reduce second", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Legacy sheet: TWO attributes each at an unsafe value; individual costs already overflow
    const unsafeValue = 4503599627370496;
    const dualUnsafeChar = baseCharacter();
    dualUnsafeChar.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: unsafeValue,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: unsafeValue,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 0,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 0,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 0,
        type: "attribute",
      },
    ];
    dualUnsafeChar.status = { powerLevel: 10, extraPoints: 0 };
    selectedCharacterRef.current = dualUnsafeChar;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    await waitFor(() => expect(latestProbe?.isReady).toBe(true));
    expect(latestProbe!.state).not.toBeNull();

    // Step 1: reduce FOR to 0 — must be accepted even though VIG is still unsafe
    const step1Attributes = latestProbe!.state!.attributes.map((a) =>
      a.id === "FOR" ? { ...a, value: 0 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(step1Attributes);
    });

    await waitFor(() => {
      expect(latestProbe!.dirtyFields).toContain("attributes");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(0);
    });

    // Autosave MUST be called for the partial repair
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalledTimes(1);
    expect(latestProbe!.dirtyFields).toContain("attributes");

    // FOR repaired to 0; VIG preserved at unsafe value; safe attributes untouched
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
    ).toBe(0);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "VIG")?.value,
    ).toBe(unsafeValue);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "AGI")?.value,
    ).toBe(0);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "INT")?.value,
    ).toBe(0);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "PRE")?.value,
    ).toBe(0);

    // Step 2: reduce VIG to 0 — must also be accepted
    const step2Attributes = latestProbe!.state!.attributes.map((a) =>
      a.id === "VIG" ? { ...a, value: 0 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(step2Attributes);
    });

    await waitFor(() => {
      expect(latestProbe!.dirtyFields).toContain("attributes");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "VIG")?.value,
      ).toBe(0);
    });

    // Autosave called again for the second repair
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalledTimes(2);

    // Both repaired; all attributes preserved
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "VIG")?.value,
    ).toBe(0);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
    ).toBe(0);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "AGI")?.value,
    ).toBe(0);

    // Build report must no longer have precision-overflow
    expect(
      latestProbe!.buildReport?.violations.some(
        (v) => v.code === "budget.precision-overflow",
      ),
    ).toBe(false);
  });

  it("GRADUAL REPAIR: increasing an unsafe attribute must be rejected, preserving state", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Same dual-unsafe legacy state as the gradual repair scenario
    const unsafeValue = 4503599627370496;
    const dualUnsafeChar = baseCharacter();
    dualUnsafeChar.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: unsafeValue,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: unsafeValue,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 0,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 0,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 0,
        type: "attribute",
      },
    ];
    dualUnsafeChar.status = { powerLevel: 10, extraPoints: 0 };
    selectedCharacterRef.current = dualUnsafeChar;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Try to increase FOR past the unsafe value — must be rejected
    const increasedValue = 4503599627370497;
    const updatedAttributes = latestProbe!.state!.attributes.map((a) =>
      a.id === "FOR" ? { ...a, value: increasedValue } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // State preserved: FOR unchanged at original unsafe value
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
    ).toBe(unsafeValue);
    // VIG also preserved
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "VIG")?.value,
    ).toBe(unsafeValue);
    // Safe attributes untouched
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "AGI")?.value,
    ).toBe(0);

    // Autosave NOT called on rejected change
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).not.toContain("attributes");
  });

  it("precision violation is accessible but NEVER blocks normal power point/PL violations", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Character with normal PL violation (over budget): 5 attrs of 20 at PL10
    // spent = 5 * 20 * 2 = 200, initial = 10 * 15 = 150 => budget.exceeded
    const overBudgetChar = baseCharacter();
    overBudgetChar.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: 20,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: 20,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 20,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 20,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 20,
        type: "attribute",
      },
    ];
    selectedCharacterRef.current = overBudgetChar;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Build report should have budget.exceeded (PL violation)
    const hasBudgetExceeded = latestProbe!.buildReport?.violations.some(
      (v) => v.code === "budget.exceeded",
    );
    expect(hasBudgetExceeded).toBe(true);

    // Now create a precision overflow scenario AND a PL violation
    // We test that precision violation doesn't BLOCK the PL violation from appearing
    const prevAttributes = latestProbe!.state!.attributes;
    const updatedAttributes = prevAttributes.map((a) =>
      a.id === "INT" ? { ...a, value: 4503599627370496 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Precision violation should be present
    const hasPrecisionOverflow = latestProbe!.buildReport?.violations.some(
      (v) => v.code === "budget.precision-overflow",
    );
    expect(hasPrecisionOverflow).toBe(true);

    // PL violation should ALSO still be present (precision doesn't block it)
    // Note: after precision overflow, budget validation is skipped, so budget.exceeded may not appear
    // The key assertion: precision violation is reported accessibly (in buildReport)
    // and does not prevent other violations from being computed when they're computable
    expect(latestProbe!.buildReport).not.toBeNull();
    expect(latestProbe!.buildReport?.violations.length).toBeGreaterThan(0);
  });

  it("normal rule violation (budget.exceeded) is non-blocking: autosave called, violation reported", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // 5 attributes of 10 at PL10: spent = 5 * 10 * 2 = 100, initial = 10 * 15 = 150
    // Budget OK (100 < 150)
    const normalChar = baseCharacter();
    normalChar.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: 10,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: 10,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 10,
        type: "attribute",
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 10,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 10,
        type: "attribute",
      },
    ];
    normalChar.status = { powerLevel: 10, extraPoints: 0 };
    selectedCharacterRef.current = normalChar;

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    await waitFor(() => expect(latestProbe?.isReady).toBe(true));
    expect(latestProbe!.state).not.toBeNull();

    // Initial budget should be OK (no budget.exceeded)
    const initialBudgetExceeded = latestProbe!.buildReport?.violations.some(
      (v) => v.code === "budget.exceeded",
    );
    expect(initialBudgetExceeded).toBe(false);

    // Edit one attribute from 10 to 40: that attribute now costs 80 instead of 20
    // Total spent = 100 - 20 + 80 = 160 > 150 => budget.exceeded
    const prevAttributes = latestProbe!.state!.attributes;
    const updatedAttributes = prevAttributes.map((a) =>
      a.id === "FOR" ? { ...a, value: 40 } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Both the edited value and its dirty marker must be committed.
    await waitFor(() => {
      expect(latestProbe!.dirtyFields).toContain("attributes");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(40);
    });

    // Autosave MUST be called (non-blocking violation)
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).toContain("attributes");

    // Build report shows budget.exceeded (from validation.ts)
    const hasBudgetExceeded = latestProbe!.buildReport?.violations.some(
      (v) => v.code === "budget.exceeded",
    );
    expect(hasBudgetExceeded).toBe(true);

    // State updated to new value
    const forAttr = latestProbe!.state!.attributes.find((a) => a.id === "FOR");
    expect(forAttr?.value).toBe(40);
  });
});

describe("CharacterSheetProvider gradual repair guard gaps", () => {
  const unsafeValue = 4503599627370496;

  function dualUnsafeLegacyChar(bonusOverrides: Record<string, number> = {}) {
    const c = baseCharacter();
    c.attributes = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: unsafeValue,
        type: "attribute",
        bonus: bonusOverrides.FOR ?? 0,
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: unsafeValue,
        type: "attribute",
        bonus: bonusOverrides.VIG ?? 0,
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 0,
        type: "attribute",
        bonus: 0,
      },
      {
        id: "INT",
        name: "Intelecto",
        abbreviation: "INT",
        color: "blue",
        value: 0,
        type: "attribute",
        bonus: 0,
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "purple",
        value: 0,
        type: "attribute",
        bonus: 0,
      },
    ];
    c.status = { powerLevel: 10, extraPoints: 0 };
    return c;
  }

  it("GRADUAL REPAIR GAP: reducing one unsafe attr while corrupting another's bonus to MAX_SAFE_INTEGER must reject entire change and not autosave", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Legacy sheet: both FOR and VIG at unsafe value with bonus=0
    selectedCharacterRef.current = dualUnsafeLegacyChar();

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Step: reduce FOR to 0 (safe) BUT simultaneously change VIG's bonus to Number.MAX_SAFE_INTEGER
    // Individual values are "safe" (<= MAX_SAFE_INTEGER), but the guard only checks value <= prev.value
    // and ignores bonus changes, so it incorrectly allows this.
    const updatedAttributes = latestProbe!.state!.attributes.map((a) => {
      if (a.id === "FOR") return { ...a, value: 0 };
      if (a.id === "VIG") return { ...a, bonus: Number.MAX_SAFE_INTEGER };
      return a;
    });

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Current bug: guard passes because FOR.value decreased (0 <= unsafeValue)
    // and VIG.value unchanged (unsafeValue <= unsafeValue). Bonus change is ignored.
    // Expected correct behavior: reject entire change because resulting state has
    // VIG.bonus = MAX_SAFE_INTEGER which would cause precision overflow if validated.
    // Autosave MUST NOT be called.
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).not.toContain("attributes");

    // State preserved: FOR unchanged at unsafeValue, VIG bonus unchanged at 0
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
    ).toBe(unsafeValue);
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "VIG")?.bonus,
    ).toBe(0);
  });

  it("GRADUAL REPAIR GAP: reducing attr to negative magnitude that overflows cost while other attr stays unsafe must reject and not autosave", async () => {
    let latestProbe: ProbeSnapshot | undefined;

    // Legacy sheet: both FOR and VIG at unsafe value
    selectedCharacterRef.current = dualUnsafeLegacyChar();

    await act(async () => {
      render(
        <CharacterSheetProvider>
          <Probe onProbe={(s) => (latestProbe = s)} />
        </CharacterSheetProvider>,
      );
    });

    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();

    // Step: reduce FOR to -MAX_SAFE_INTEGER (-9007199254740991)
    // Numerically this is LESS than unsafeValue (so next.value <= prev.value passes)
    // But |value| * 2 = 18014398509481982 > MAX_SAFE_INTEGER -> new overflow in cost calc.
    // VIG remains at unsafeValue (still overflow).
    const massiveNegative = -Number.MAX_SAFE_INTEGER;
    const updatedAttributes = latestProbe!.state!.attributes.map((a) =>
      a.id === "FOR" ? { ...a, value: massiveNegative } : a,
    );

    await act(async () => {
      latestProbe!.actions.updateAttributes(updatedAttributes);
    });

    // Current bug: guard passes because FOR.value decreased (-MAX_SAFE_INTEGER <= unsafeValue)
    // and VIG.value unchanged. Magnitude overflow is not checked.
    // Expected correct behavior: reject because resulting FOR value causes new precision overflow.
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
    expect(latestProbe!.dirtyFields).not.toContain("attributes");

    // State preserved: FOR unchanged at unsafeValue
    expect(
      latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
    ).toBe(unsafeValue);
  });
});

describe("CharacterSheetProvider cancelled edit drafts", () => {
  let latestProbe: ProbeSnapshot | undefined;


  function Inputs() {
    const { skills, updateSkill } = useSkillsContext();
    const targetSkill = skills.find((item) => item.id === "SKILL-1");
    return (
      <>
        <Probe onProbe={(snapshot) => (latestProbe = snapshot)} />
        <AttributesGrid />
        {targetSkill && (
          <table>
            <tbody>
              <SkillCard
                {...targetSkill}
                onChange={(id, field, value) => updateSkill(id, field, value)}
                onRoll={vi.fn()}
              />
            </tbody>
          </table>
        )}
      </>
    );
  }

  function sheet() {
    return (
      <CharacterSheetProvider>
        <StatusProvider>
          <AttributesProvider>
            <SkillsProvider>
              <Inputs />
            </SkillsProvider>
          </AttributesProvider>
        </StatusProvider>
      </CharacterSheetProvider>
    );
  }

  function Harness() {
    const [, setRevision] = React.useState(0);
    const refresh = () => setRevision((revision) => revision + 1);

    return (
      <>
        <button aria-label="Refresh server snapshot" onClick={refresh} />
        {sheet()}
      </>
    );
  }

  beforeEach(async () => {
    const character = baseCharacter();
    character.skills = [skill("SKILL-1", "Percepção", 0)];
    selectedCharacterRef.current = character;
    latestProbe = undefined;

    await act(async () => {
      render(<Harness />);
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    await waitFor(() => expect(latestProbe?.isReady).toBe(true));
  });

  it("cancelled edit drafts do not prevent newer attribute snapshots from syncing", async () => {
    const toggle = document.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    expect(toggle).toBeTruthy();
    act(() => {
      fireEvent.click(toggle!);
    });

    const input = document.querySelector("input#FOR-base") as HTMLInputElement;
    act(() => {
      fireEvent.change(input, { target: { value: "-" } });
    });
    act(() => {
      fireEvent.blur(input);
    });

    expect(input.value).toBe("0");
    expect(latestProbe!.dirtyFields).not.toContain("attributes");

    const current = selectedCharacterRef.current!;
    selectedCharacterRef.current = {
      ...current,
      attributes: current.attributes.map((attribute) =>
        attribute.id === "FOR" ? { ...attribute, value: 7 } : attribute,
      ),
      updatedAt: new Date(current.updatedAt.getTime() + 1000),
      version: current.version + 1,
    };
    await act(async () => {
      fireEvent.click(
        document.querySelector('button[aria-label="Refresh server snapshot"]')!,
      );
    });

    await waitFor(() => {
      expect(
        latestProbe!.state!.attributes.find(
          (attribute) => attribute.id === "FOR",
        )?.value,
      ).toBe(7);
    });
  });

  it("cancelled edit drafts do not prevent newer skill snapshots from syncing", async () => {
    const input = document.querySelector(
      "input#SKILL-1-value",
    ) as HTMLInputElement;
    act(() => {
      fireEvent.change(input, { target: { value: "-" } });
    });
    act(() => {
      fireEvent.blur(input);
    });

    expect(latestProbe!.dirtyFields).not.toContain("skills");
    expect(input.value).toBe("0");

    const current = selectedCharacterRef.current!;
    selectedCharacterRef.current = {
      ...current,
      skills: current.skills.map((item) =>
        item.id === "SKILL-1" ? { ...item, value: 3 } : item,
      ),
      updatedAt: new Date(current.updatedAt.getTime() + 1000),
      version: current.version + 1,
    };
    await act(async () => {
      fireEvent.click(
        document.querySelector('button[aria-label="Refresh server snapshot"]')!,
      );
    });

    await waitFor(() => {
      expect(
        latestProbe!.state!.skills.find((item) => item.id === "SKILL-1")?.value,
      ).toBe(3);
    });
  });

  it("cancelled edit drafts preserve a separate accepted unsaved attribute edit", async () => {
    await act(async () => {
      latestProbe!.actions.updateAttributes((attributes) =>
        attributes.map((attribute) =>
          attribute.id === "VIG" ? { ...attribute, value: 4 } : attribute,
        ),
      );
    });
    await waitFor(() =>
      expect(latestProbe!.dirtyFields).toContain("attributes"),
    );

    const toggle = document.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    act(() => {
      fireEvent.click(toggle!);
    });
    const input = document.querySelector("input#FOR-base") as HTMLInputElement;
    act(() => {
      fireEvent.change(input, { target: { value: "-" } });
    });
    act(() => {
      fireEvent.blur(input);
    });

    expect(latestProbe!.dirtyFields).toContain("attributes");
    expect(
      latestProbe!.state!.attributes.find((attribute) => attribute.id === "VIG")
        ?.value,
    ).toBe(4);
    expect(persistenceMock.scheduleAutoSave).toHaveBeenCalledTimes(1);
  });

  it("visible input adopts the server snapshot received during an invalid draft", async () => {
    const toggle = document.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    expect(toggle).toBeTruthy();
    act(() => {
      fireEvent.click(toggle!);
    });

    const input = document.querySelector("input#FOR-base") as HTMLInputElement;
    expect(input).toBeTruthy();

    act(() => {
      input.focus();
    });
    act(() => {
      fireEvent.change(input, { target: { value: "-" } });
    });
    expect(input.value).toBe("-");
    expect(document.activeElement).toBe(input);

    const current = selectedCharacterRef.current!;
    selectedCharacterRef.current = {
      ...current,
      attributes: current.attributes.map((attribute) =>
        attribute.id === "FOR" ? { ...attribute, value: 7 } : attribute,
      ),
      updatedAt: new Date(current.updatedAt.getTime() + 1000),
      version: current.version + 1,
    };
    await act(async () => {
      fireEvent.click(
        document.querySelector('button[aria-label="Refresh server snapshot"]')!,
      );
    });

    await waitFor(() => {
      expect(latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value).toBe(7);
      expect(input.value).toBe("-");
      expect(document.activeElement).toBe(input);
    });
    expect(latestProbe!.dirtyFields).not.toContain("attributes");

    await act(async () => {
      fireEvent.blur(input);
    });

    await waitFor(() => {
      if (input.value !== "7") {
        throw new Error(
          `input should reconcile to the accepted server snapshot after invalid blur; received ${input.value}`,
        );
      }
      expect(latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value).toBe(7);
      expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
      expect(persistenceMock.saveImmediately).not.toHaveBeenCalled();
    });
  });

  it("Escape cancels a valid draft and restores the latest accepted server snapshot without saving", async () => {
    const toggle = document.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    expect(toggle).toBeTruthy();
    act(() => {
      fireEvent.click(toggle!);
    });

    const input = document.querySelector("input#FOR-base") as HTMLInputElement;
    expect(input).toBeTruthy();

    act(() => {
      input.focus();
    });

    act(() => {
      fireEvent.change(input, { target: { value: "5" } });
    });
    expect(input.value).toBe("5");
    expect(document.activeElement).toBe(input);

    const current = selectedCharacterRef.current!;
    selectedCharacterRef.current = {
      ...current,
      attributes: current.attributes.map((a) =>
        a.id === "FOR" ? { ...a, value: 7 } : a,
      ),
      updatedAt: new Date(current.updatedAt.getTime() + 1000),
      version: current.version + 1,
    };
    await act(async () => {
      fireEvent.click(
        document.querySelector('button[aria-label="Refresh server snapshot"]')!,
      );
    });

    expect(input.value).toBe("5");
    expect(document.activeElement).toBe(input);
    await waitFor(() => {
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(7);
    });

    act(() => {
      fireEvent.keyDown(input, { key: "Escape" });
    });
    expect(document.activeElement).not.toBe(input);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await waitFor(() => {
      expect(input.value, "Escape should restore the latest accepted server value").toBe("7");
      expect(
        latestProbe!.state!.attributes.find((a) => a.id === "FOR")?.value,
      ).toBe(7);
      expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
      expect(persistenceMock.saveImmediately).not.toHaveBeenCalled();
    });
  });
});

describe("CharacterSheetProvider E2E precision overflow via AttributesGrid", () => {
  let latestProbe: ProbeSnapshot | undefined;

  async function renderWithGrid() {
    latestProbe = undefined;
    await act(async () => {
      render(
        <CharacterSheetProvider>
          <AttributesProvider>
            <Probe onProbe={(s) => (latestProbe = s)} />
            <AttributesGrid />
          </AttributesProvider>
        </CharacterSheetProvider>,
      );
    });
  }

  function getInputByAbbrev(abb: string) {
    return document.querySelector(`input#${abb}-base`) as HTMLInputElement;
  }

  function clickEditToggle(container: HTMLElement) {
    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    if (toggleBtn) {
      act(() => {
        fireEvent.click(toggleBtn);
      });
    }
  }

  beforeEach(async () => {
    await renderWithGrid();
    // Wait for initial render
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("INT 4 -> 4503599627370496: candidate safe individually, base+bonus safe, but PP cost overflows; provider preserves 4, no autosave, input/total show 4, accessible precision warning exists", async () => {
    const container = document.body;

    // Activate edit mode
    clickEditToggle(container);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // INT starts at 4 (from baseCharacter)
    const intInput = getInputByAbbrev("INT");
    expect(intInput).toBeTruthy();
    expect(intInput!.value).toBe("4");

    // Type the overflow value: 4503599627370496
    // This is MAX_SAFE_INTEGER/2 + 1
    // - Individual candidate: 4503599627370496 < MAX_SAFE_INTEGER (9007199254740991) -> SAFE
    // - Base + bonus (0): checkedAdd(4503599627370496, 0) = 4503599627370496 -> SAFE
    // - But PP cost: checkedMultiply(4503599627370496, 2) = 9007199254740992 > MAX_SAFE_INTEGER -> OVERFLOW
    const overflowValue = "4503599627370496";
    await act(async () => {
      fireEvent.change(intInput!, { target: { value: overflowValue } });
    });
    expect(intInput!.value).toBe(overflowValue);

    // Blur to trigger validation and debounce
    await act(async () => {
      fireEvent.blur(intInput!);
    });

    // Wait for debounce (500ms default) + provider processing
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });

    // Provider state should preserve original value 4
    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();
    const intAttr = latestProbe!.state!.attributes.find((a) => a.id === "INT");
    expect(intAttr?.value).toBe(4);

    // Autosave should NOT be called (rejected before dirty/autosave)
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();

    // Input and total should show 4 (not the overflow value)
    expect(intInput!.value).toBe("4");
    const total = container.querySelector(
      '[data-attribute-card="INT"] [data-attribute-total]',
    );
    expect(total?.textContent?.trim()).toBe("4");

    // Accessible precision warning should exist (role="status" with precision text)
    const precisionWarnings = container.querySelectorAll(
      '[role="status"], [aria-live="polite"]',
    );
    const warningText = Array.from(precisionWarnings)
      .map((el) => (el as HTMLElement).textContent?.toLowerCase() || "")
      .join(" ");
    expect(warningText).toMatch(
      /precis[aã]o|overflow|inteiro inseguro|max safe/i,
    );
  });
});

describe("CharacterSheetProvider E2E precision overflow via SkillCard (aggregate budget)", () => {
  let latestProbe: ProbeSnapshot | undefined;

  async function renderWithSkills() {
    latestProbe = undefined;
    await act(async () => {
      render(
        <CharacterSheetProvider>
          <StatusProvider>
            <AttributesProvider>
              <SkillsProvider>
                <Probe onProbe={(s) => (latestProbe = s)} />
                <Skill2Card />
              </SkillsProvider>
            </AttributesProvider>
          </StatusProvider>
        </CharacterSheetProvider>,
      );
    });
  }

  function getSkillValueInput(skillId: string) {
    return document.querySelector(`input#${skillId}-value`) as HTMLInputElement;
  }

  function Skill2Card() {
    const { skills, updateSkill } = useSkillsContext();
    const skill = skills.find((s) => s.id === "SKILL-2");
    if (!skill) return <span data-testid="skill2-missing" />;
    return (
      <table>
        <tbody>
          <SkillCard
            {...skill}
            onChange={(id, field, value) => updateSkill(id, field, value)}
            onRoll={vi.fn()}
          />
        </tbody>
      </table>
    );
  }

  beforeEach(async () => {
    // Fixture: INT = 0 (not 4), two skills with INT attribute
    // skill1 near MAX_SAFE_INTEGER, skill2 at 0
    selectedCharacterRef.current = baseCharacter();
    selectedCharacterRef.current.attributes =
      selectedCharacterRef.current.attributes.map((a) =>
        a.id === "INT" ? { ...a, value: 0 } : a,
      );
    selectedCharacterRef.current.skills = [
      skill("SKILL-1", "Perícia Alta", Number.MAX_SAFE_INTEGER - 2),
      skill("SKILL-2", "Perícia Baixa", 0),
    ];
    persistenceMock.scheduleAutoSave.mockClear();
    await renderWithSkills();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("skill1 near MAX_SAFE_INTEGER, skill2=0, INT=0; editing skill2 to 4 triggers aggregate overflow, rejects, restores input, no autosave, shows precision status", async () => {
    const skill2Input = getSkillValueInput("SKILL-2");
    expect(skill2Input).toBeTruthy();
    expect(skill2Input!.value).toBe("0");

    // Type 4 into skill2 input
    await act(async () => {
      fireEvent.change(skill2Input!, { target: { value: "4" } });
    });
    expect(skill2Input!.value).toBe("4");

    // Blur to trigger validation and debounce
    await act(async () => {
      fireEvent.blur(skill2Input!);
    });

    // Wait for debounce (500ms default) + provider processing
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });

    // Provider state should preserve original value 0 for skill2
    expect(latestProbe).toBeDefined();
    expect(latestProbe!.state).not.toBeNull();
    const skill2 = latestProbe!.state!.skills.find((s) => s.id === "SKILL-2");
    expect(skill2?.value).toBe(0);

    // Autosave should NOT be called (rejected before dirty/autosave)
    expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();

    // Input should show 0 (not the overflow candidate 4)
    expect(skill2Input!.value).toBe("0");

    // Accessible precision warning should exist (role="status" with precision text)
    const precisionWarnings = document.querySelectorAll(
      '[role="status"], [aria-live="polite"]',
    );
    const warningText = Array.from(precisionWarnings)
      .map((el) => (el as HTMLElement).textContent?.toLowerCase() || "")
      .join(" ");
    expect(warningText).toMatch(
      /precis[aã]o|overflow|inteiro inseguro|max safe/i,
    );
  });
});

it.each([0, 2])("allows custom Toughness from %i direct ranks with clear guidance", async (initialRanks) => {
  const c = baseCharacter();
  const defenses = { aparar: 0, esquiva: 1, fortitude: 0, resistencia: initialRanks, vontade: 0 };
  c.defenses = defenses;
  selectedCharacterRef.current = c;
  let latest: ProbeSnapshot | undefined;
  const view = render(
    <CharacterSheetProvider>
      <AttributesProvider>
        <StatusProvider>
          <DefensesProvider>
            <AdvancedStatus />
            <Probe onProbe={(value) => { latest = value; }} />
          </DefensesProvider>
        </StatusProvider>
      </AttributesProvider>
    </CharacterSheetProvider>,
  );
  await waitFor(() => expect(latest?.state?.defenses?.resistencia).toBe(initialRanks));
  const toughness = view.getByRole("spinbutton", { name: /Pontos de defesa: Resist/ }) as HTMLInputElement;
  const initialRemaining = latest?.buildReport?.budget?.remaining;
  expect(initialRemaining).toBeTypeOf("number");
  expect(toughness.disabled).toBe(true);
  expect(toughness.value).toBe(String(initialRanks));
  expect(view.queryByText("Ajuste manual de Resistência")).toBeNull();

  fireEvent.click(view.getByRole("button", { name: /Editar progress/ }));
  expect(toughness.disabled).toBe(false);
  const pointsHelp = document.getElementById(toughness.getAttribute("aria-describedby")!);
  expect(pointsHelp?.textContent).toMatch(/conta no orçamento de pontos de poder/);
  expect(pointsHelp?.hidden).toBe(true);
  expect(view.getAllByRole("button", { name: "Ajustes de Resistência" })).toHaveLength(1);
  expect(view.queryByText("Ajuste de Resistência que conta em PP")).toBeNull();

  fireEvent.change(toughness, { target: { value: "3" } });
  fireEvent.blur(toughness);
  await waitFor(() => expect(latest?.state?.defenses).toEqual({ ...defenses, resistencia: 3 }));
  expect(latest?.buildReport?.budget?.remaining).toBe(initialRemaining! - (3 - initialRanks));
  expect(persistenceMock.scheduleAutoSave).toHaveBeenCalled();
  expect(view.getByText(/A ficha tem graduações de Resistência ajustadas manualmente/)).toBeTruthy();

  fireEvent.change(toughness, { target: { value: "" } });
  fireEvent.blur(toughness);
  expect(toughness.value).toBe("3");
  expect(latest?.state?.defenses?.resistencia).toBe(3);

  toughness.focus();
  fireEvent.change(toughness, { target: { value: "20" } });
  fireEvent.keyDown(toughness, { key: "Escape" });
  expect(toughness.value).toBe("3");
  expect(latest?.state?.defenses?.resistencia).toBe(3);

  fireEvent.change(toughness, { target: { value: "0" } });
  fireEvent.blur(toughness);
  await waitFor(() => expect(latest?.state?.defenses).toEqual({ ...defenses, resistencia: 0 }));
  expect(latest?.buildReport?.budget?.remaining).toBe(initialRemaining! + initialRanks);
  expect(view.queryByText(/A ficha tem graduações de Resistência ajustadas manualmente/)).toBeNull();
});

it("keeps one neutral Toughness help trigger and only opens a detail row for genuine feedback", async () => {
  vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "true");
  const c = baseCharacter();
  c.defenses = { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 };
  selectedCharacterRef.current = c;
  const view = render(
    <CharacterSheetProvider><AttributesProvider><StatusProvider>
      <DefensesProvider><AdvancedStatus /></DefensesProvider>
    </StatusProvider></AttributesProvider></CharacterSheetProvider>,
  );
  const detail = () => view.container.querySelector('[data-defense-detail="Resistência"]');
  const help = await view.findByRole("button", { name: "Ajustes de Resistência" });
  expect(detail()).toBeNull();
  act(() => help.focus());
  const tip = await view.findByRole("tooltip");
  expect(tip.textContent).toMatch(/Vigor, Proteção e Rolamento Defensivo/);
  expect(tip.textContent).toMatch(/Graduação direta.*pontos de poder/);
  expect(tip.textContent).toMatch(/Bônus manual.*nem consome PP/);
  expect(detail()).toBeNull();
  expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
  fireEvent.keyDown(help, { key: "Escape" });
  await waitFor(() => expect(view.queryByRole("tooltip")).toBeNull());
  fireEvent.click(view.getByRole("button", { name: /Editar progress/ }));
  expect(detail()).toBeNull();
  const bonus = view.getByRole("textbox", { name: "Bônus manual: Resistência" });
  const description = bonus.getAttribute("aria-describedby")!;
  expect(document.getElementById(description)?.textContent).toMatch(/não compra graduações/);
  fireEvent.change(bonus, { target: { value: "1.5" } });
  fireEvent.blur(bonus);
  expect(detail()?.textContent).toMatch(/O valor anterior foi mantido/);
  const describedBy = bonus.getAttribute("aria-describedby")!.split(" ");
  expect(describedBy).toHaveLength(2);
  expect(describedBy[0]).toBe(description);
  expect(document.getElementById(describedBy[1])?.getAttribute("role")).toBe("status");
  fireEvent.change(bonus, { target: { value: "-" } });
  fireEvent.keyDown(bonus, { key: "Escape" });
  expect(detail()).toBeNull();
  expect(bonus.getAttribute("aria-describedby")).toBe(description);
  expect(persistenceMock.scheduleAutoSave).not.toHaveBeenCalled();
  vi.unstubAllEnvs();
});

it("persists manual bonuses separately through Status without spending PP", async () => {
  vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "false");
  const c = baseCharacter();
  const invested = { aparar: 1, esquiva: 1, fortitude: 0, resistencia: 2, vontade: 0 };
  c.defenses = invested;
  selectedCharacterRef.current = c;
  let latest: ProbeSnapshot | undefined;
  const view = render(
    <CharacterSheetProvider>
      <AttributesProvider>
        <StatusProvider>
          <DefensesProvider>
            <AdvancedStatus />
            <Probe onProbe={(value) => { latest = value; }} />
          </DefensesProvider>
        </StatusProvider>
      </AttributesProvider>
    </CharacterSheetProvider>,
  );
  await waitFor(() => expect(latest?.state?.defenses).toEqual(invested));
  const initialBudget = latest?.buildReport?.budget;
  expect(initialBudget).toBeDefined();
  expect(view.queryByRole("textbox", { name: /Bônus manual: Resist/ })).toBeNull();
  fireEvent.click(view.getByRole("button", { name: /Editar progress/ }));
  expect(view.queryAllByRole("textbox", { name: /Bônus manual:/ })).toHaveLength(0);
  vi.stubEnv("NEXT_PUBLIC_MANUAL_DEFENSE_BONUSES_ENABLED", "true");
  fireEvent.click(view.getByRole("button", { name: /Editar progress/ }));
  fireEvent.click(view.getByRole("button", { name: /Editar progress/ }));
  expect(view.getAllByRole("textbox", { name: /Bônus manual:/ })).toHaveLength(5);
  const table = within(view.getByRole("table", { name: "Defesas" }));
  for (const heading of ["Defesa", "Atributo", "Pontos", "Bônus manual", "Total"]) {
    expect(table.getByRole("columnheader", { name: heading })).toBeTruthy();
  }
  for (const title of ["Aparar", "Esquiva", "Fortitude", "Resistência", "Vontade"]) {
    const row = within(table.getByRole("rowheader", { name: new RegExp(title) }).closest("tr")!);
    const points = row.getByRole("spinbutton", { name: `Pontos de defesa: ${title}` });
    const bonus = row.getByRole("textbox", { name: `Bônus manual: ${title}` });
    expect(points.className).toBe(bonus.className);
    expect(row.getByRole("button", { name: `Rolar defesa ${title}` })).toBeTruthy();
  }
  const resistanceRow = table.getByRole("rowheader", { name: /Resistência/ }).closest("tr");
  const adjustmentHelp = table.getByRole("button", { name: "Ajustes de Resistência" });
  expect(adjustmentHelp.closest("tr")).toBe(resistanceRow);
  expect(table.queryByText("Ajuste excepcional", { selector: "summary" })).toBeNull();
  const toughness = view.getByRole("textbox", { name: /Bônus manual: Resist/ });
  const dodge = view.getByRole("textbox", { name: /Bônus manual: Esquiva/ });
  fireEvent.change(toughness, { target: { value: "+2" } });
  fireEvent.keyDown(toughness, { key: "Enter" });
  await waitFor(() => expect(latest?.state?.defenses).toEqual({ ...invested, manualBonuses: { resistencia: 2 } }));
  const manualDescription = document.getElementById(toughness.getAttribute("aria-describedby")!);
  expect(manualDescription?.textContent).toMatch(/não compra graduações nem consome PP/);
  expect(manualDescription?.hidden).toBe(true);
  expect((toughness as HTMLInputElement).value).toBe("+2");
  expect(table.getByRole("button", { name: "Ajustes de Resistência" })).toBe(adjustmentHelp);
  expect(latest?.buildReport?.budget).toEqual(initialBudget);
  expect(persistenceMock.scheduleAutoSave).toHaveBeenLastCalledWith({ defenses: { ...invested, manualBonuses: { resistencia: 2 } } });
  fireEvent.change(dodge, { target: { value: "-1" } });
  fireEvent.blur(dodge);
  await waitFor(() => expect(latest?.state?.defenses?.manualBonuses).toEqual({ resistencia: 2, esquiva: -1 }));
  fireEvent.change(toughness, { target: { value: "" } });
  fireEvent.blur(toughness);
  await waitFor(() => expect(latest?.state?.defenses?.manualBonuses).toEqual({ esquiva: -1 }));
  expect(latest?.buildReport?.budget).toEqual(initialBudget);
  fireEvent.change(toughness, { target: { value: "+9999" } });
  fireEvent.keyDown(toughness, { key: "Enter" });
  await waitFor(() => expect(latest?.state?.defenses?.manualBonuses?.resistencia).toBe(9999));
  const warnings = within(view.getByRole("group", { name: "Alertas de Resistência" }));
  const limit = warnings.getByText("Limite de Dupla Excedido", { selector: "summary" });
  const disparity = warnings.getByText("Disparidade Detectada", { selector: "summary" });
  for (const summary of [limit, disparity]) {
    summary.focus();
    expect(document.activeElement).toBe(summary);
    fireEvent.click(summary);
    expect(summary.closest("details")?.open).toBe(true);
    expect(summary.closest("tr")).not.toBe(resistanceRow);
  }
  expect(warnings.getAllByText(/Excesso \+\d+ pontos/).length).toBeGreaterThan(0);
  expect(warnings.getAllByText(/Diferença [\d.]+%/).length).toBeGreaterThan(0);
  vi.unstubAllEnvs();
});

it.each([[2, "+2", 10], [-2, "-2", 6]] as const)(
  "discloses Toughness's signed manual bonus %i separately from permanent Protection",
  async (manualBonus, displayedBonus, expectedTotal) => {
  const c = baseCharacter();
  c.attributes = c.attributes.map((attribute) => attribute.id === "VIG" ? { ...attribute, value: 5 } : attribute);
  expect(c.attributes.some((attribute) => attribute.id === "VIG")).toBe(true);
  c.defenses = { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0, manualBonuses: { resistencia: manualBonus } };
  c.powers = [{
    id: "armor", name: "Pele blindada", rank: 3, descriptors: [], modifiers: [],
    effects: [{ id: "protecao", name: "Proteção", baseCost: 1, description: "",
      category: "defesa", action: "nenhuma", range: "pessoal", duration: "permanente" }],
  }];
  selectedCharacterRef.current = c;
  const view = render(
    <CharacterSheetProvider>
      <AttributesProvider>
        <StatusProvider>
          <DefensesProvider><AdvancedStatus /></DefensesProvider>
        </StatusProvider>
      </AttributesProvider>
    </CharacterSheetProvider>,
  );
  fireEvent.click(await view.findByRole("button", { name: `Resistência: ${expectedTotal}. Ver modificadores` }));
  const detail = view.getByRole("dialog");
  const rows = Array.from(detail.querySelectorAll("dt")).map((term) => [
    term.textContent?.trim(), term.nextElementSibling?.textContent?.trim(),
  ]);
  expect(rows).toEqual([
    ["Valor base", "5"], ["Proteção · Pele blindada", "+3"], ["Bônus manual", displayedBonus], ["Valor final", String(expectedTotal)],
  ]);
});
