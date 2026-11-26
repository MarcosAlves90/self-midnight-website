import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./route.ts", import.meta.url), "utf8");

describe("character Multiattack Damage route", () => {
  it("keeps authentication, explicit mode parsing and transactional writes", () => {
    expect(source).toContain('request.headers.get("Authorization")');
    expect(source).toContain('header?.startsWith("Bearer ")');
    expect(source.replace(/\s+/g, "")).toContain(
      'newSet(["powerId","effectId","targetIds","mode","powerAttackPenalty",])',
    );
    expect(source).toContain('mode: "multiattack"');
    expect(source).toContain("db.runTransaction");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("validates and dispatches the optional Power Attack penalty through the authenticated Multiattack route", () => {
    const parserStart = source.indexOf('if (input.mode === "multiattack")');
    const parserEnd = source.indexOf(
      "  const allowedFields = new Set([",
      parserStart + 60,
    );
    const multiattackParser = source.slice(parserStart, parserEnd);
    expect(multiattackParser).toContain("powerAttackPenalty");
    expect(multiattackParser).toContain("input.powerAttackPenalty");
    expect(multiattackParser).toContain("Number.isInteger");

    const dispatchStart = source.indexOf(
      "} else if (isMultiattackInput(input)) {",
    );
    const dispatchEnd = source.indexOf("} else {", dispatchStart + 10);
    const multiattackDispatch = source.slice(dispatchStart, dispatchEnd);
    expect(multiattackDispatch).toContain(
      "powerAttackPenalty: input.powerAttackPenalty",
    );
    expect(multiattackDispatch).not.toContain("hasPowerAttack");
  });

  it("resolves every selected target sheet before invoking the character bridge", () => {
    expect(source).toContain("executeCharacterDamageMultiattack(");
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("Object.fromEntries(");
    expect(source).toContain("fixedRoller(checkRolls)");
    expect(source).toContain("targetIds");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/toughness\s*:/i);
  });
});

describe("inanimate object Damage route", () => {
  it("allowlists object mode, attack mode and intent without numeric client authority", () => {
    const objectParser = source.slice(
      source.indexOf('if (input.mode === "object")'),
      source.indexOf('if (input.mode === "area-perception-line")'),
    );
    for (const field of [
      '"powerId"',
      '"effectId"',
      '"targetId"',
      '"mode"',
      '"objectAttackMode"',
      '"intent"',
    ]) {
      expect(objectParser).toContain(field);
    }
    expect(objectParser).toContain('mode: "object"');
    expect(objectParser).toContain("finishing-routine");
    expect(objectParser).toContain("finishing-normal");
    expect(objectParser).toContain("bend-break-destroy");
    expect(objectParser).not.toMatch(/attackBonus\s*:/);
    expect(objectParser).not.toMatch(/failureDegrees\s*:/);
    expect(objectParser).not.toMatch(/toughness\s*:/i);
  });

  it("loads the trusted holder sheet and invokes the object domain bridge transactionally", () => {
    expect(source).toContain("isObjectInput(input)");
    expect(source).toContain("heldByParticipantId");
    expect(source).toContain("holderCharacterReference");
    expect(source).toContain("executeInanimateObjectDamageAttack(");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("current.session.participants[targetId]");
  });
});

describe("character Split Damage route", () => {
  it("validates optional Power Attack and dispatches its server-derived Split budget", () => {
    const parser = source.slice(
      source.indexOf('if (input.mode === "split")'),
      source.indexOf('if (input.mode === "multiattack")'),
    );
    expect(parser).toContain('"powerAttackPenalty"');
    expect(parser).toContain("Number.isInteger(input.powerAttackPenalty)");
    const dispatch = source.slice(
      source.indexOf("} else if (isSplitInput(input)) {"),
      source.indexOf("} else if (isMultiattackInput(input)) {"),
    );
    expect(dispatch).toContain("powerAttackPenalty: input.powerAttackPenalty");
    expect(dispatch).toContain("stableSplitRoller()");
    expect(dispatch).not.toContain("hasPowerAttack");
  });

  it("allowlists Split mode, targets and explicit rank allocation", () => {
    expect(source).toContain("const allowedFields = new Set([");
    expect(source).toContain('"targetRanks"');
    expect(source).toContain('"mode"');
    expect(source).toContain('mode: "split"');
    expect(source).toContain("input.targetRanks");
    expect(source).toContain("executeCharacterDamageSplit(");
    expect(source).toContain("fixedRoller(checkRolls)");
  });

  it("keeps character identity and mechanical authority on the server", () => {
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("Object.fromEntries(");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/toughness\s*:/i);
  });
});

describe("character Secondary Damage route", () => {
  it("allowlists Secondary mode and a single target", () => {
    expect(source).toContain(
      'new Set(["powerId", "effectId", "targetId", "mode"])',
    );
    expect(source).toContain('mode: "secondary"');
    expect(source).toContain("executeCharacterDamageSecondary(");
    expect(source).toContain("listCharacterDamageSecondaryOptions(");
    expect(source).toContain("fixedRoller(checkRolls)");
  });

  it("persists the queued occurrence from the character-backed server flow", () => {
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).not.toMatch(/attackBonus\s*:/);
    expect(source).not.toMatch(/toughness\s*:/i);
  });
});

describe("character Burst Area Damage route", () => {
  it("allowlists a closed area-burst payload without client-selected targets or geometry", () => {
    expect(source).toContain('input.mode === "area-burst"');
    expect(source).toContain('new Set(["powerId", "effectId", "mode"])');
    expect(source).toContain("executeCharacterDamageArea(");
    expect(source).toContain("initiativeOrder");
    expect(source).toContain("getAreaTargetIds");
  });

  it("loads the server-derived roster in the transaction and persists the result", () => {
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("stableAreaRoller");
    expect(source).toContain("targetCharacters");
  });
});

describe("character Range Perception Burst Damage route", () => {
  it("allowlists the origin and perception evidence without accepting client targets", () => {
    expect(source).toContain('input.mode === "area-perception"');
    const perceptionParser = source.slice(
      source.indexOf('if (input.mode === "area-perception")'),
      source.indexOf('if (input.mode === "area-burst")'),
    );
    for (const field of [
      '"powerId"',
      '"effectId"',
      '"mode"',
      '"geometry"',
      '"perception"',
    ]) {
      expect(perceptionParser).toContain(field);
    }
    expect(perceptionParser).toContain('"selection"');
    expect(perceptionParser).toContain("parseDamagePerceptionSelection");
    expect(source).toContain('mode: "area-perception"');
    expect(source).toContain("targetEvidence");
    expect(source).toContain("geometry");
    expect(source).toContain("perception");
  });

  it("derives the roster inside the transaction and invokes the no-Dodge character bridge", () => {
    expect(source).toContain("getAreaPerceptionTargetIds");
    expect(source).toContain("executeCharacterDamagePerceptionArea(");
    expect(source).toContain("stableAreaPerceptionRoller");
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
  });
});

describe("character Ranged Burst Area Damage route", () => {
  it("allowlists only the server-validated power, effect, mode and burst origin", () => {
    expect(source).toContain('input.mode === "area-ranged-burst"');
    const rangedParser = source.slice(
      source.indexOf('if (input.mode === "area-ranged-burst")'),
      source.indexOf('if (input.mode === "secondary")'),
    );
    expect(rangedParser).toContain(
      'new Set(["powerId", "effectId", "mode", "geometry"])',
    );
    expect(rangedParser).toContain(
      'hasExactFields(input.geometry, ["shape", "origin"])',
    );
    expect(rangedParser).toContain('geometry.shape !== "burst"');
    expect(rangedParser).not.toContain('"targetIds"');
    expect(rangedParser).not.toContain("radiusFeet");
    expect(rangedParser).not.toContain("targetCharacters");
    expect(source).toContain('mode: "area-ranged-burst"');
  });

  it("derives the ranged roster and invokes the server-side Dodge/Toughness flow", () => {
    expect(source).toContain("getAreaPerceptionTargetIds");
    expect(source).toContain("executeCharacterDamageRangedArea(");
    expect(source).toContain("stableAreaRoller");
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
    expect(source).toContain("actorCharacter");
  });
});

describe("character Close Cone Area Damage route", () => {
  it("allowlists only the contracted direction and preserves server-derived origin", () => {
    expect(source).toContain('input.mode === "area-close-cone"');
    const coneParser = source.slice(
      source.indexOf('if (input.mode === "area-close-cone")'),
      source.indexOf('if (input.mode === "area-burst")'),
    );
    expect(coneParser).toContain(
      'new Set(["powerId", "effectId", "mode", "geometry"])',
    );
    expect(coneParser).toContain(
      'hasExactFields(input.geometry, ["shape", "direction"])',
    );
    expect(coneParser).toContain('geometry.shape !== "cone"');
    expect(coneParser).toContain("parseDamageAreaDirection");
    expect(coneParser).not.toContain('"origin"');
    expect(coneParser).not.toContain('"targetIds"');
    expect(coneParser).not.toContain("widthFeet");
    expect(source).toContain('mode: "area-close-cone"');
  });

  it("derives the Close roster and invokes the Cone character bridge transactionally", () => {
    expect(source).toContain("getAreaTargetIds");
    expect(source).toContain("executeCharacterDamageCloseConeArea(");
    expect(source).toContain("stableAreaRoller");
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
  });
});

describe("character Close Line Area Damage route", () => {
  it("allowlists only the contracted direction and preserves server-derived origin", () => {
    expect(source).toContain('input.mode === "area-close-line"');
    const lineParser = source.slice(
      source.indexOf('if (input.mode === "area-close-line")'),
      source.indexOf('if (input.mode === "area-burst")'),
    );
    expect(lineParser).toContain(
      'new Set(["powerId", "effectId", "mode", "geometry"])',
    );
    expect(lineParser).toContain(
      'hasExactFields(input.geometry, ["shape", "direction"])',
    );
    expect(lineParser).toContain('geometry.shape !== "line"');
    expect(lineParser).toContain("parseDamageAreaDirection");
    expect(lineParser).not.toContain('"origin"');
    expect(lineParser).not.toContain('"targetIds"');
    expect(lineParser).not.toContain("widthFeet");
    expect(lineParser).not.toContain("lengthFeet");
    expect(source).toContain('mode: "area-close-line"');
  });

  it("derives the Close roster and invokes the Line character bridge transactionally", () => {
    expect(source).toContain("getAreaTargetIds");
    expect(source).toContain("executeCharacterDamageCloseLineArea(");
    expect(source).toContain("stableAreaRoller");
    expect(source).toContain("targetCharacterReferences");
    expect(source).toContain("transaction.update(encounterReference");
  });
});

describe("character Ranged Line Area Damage route", () => {
  it("allowlists line origin and direction without client targets or dimensions", () => {
    expect(source).toContain('input.mode === "area-ranged-line"');
    const lineParser = source.slice(
      source.indexOf('if (input.mode === "area-ranged-line")'),
      source.indexOf('if (input.mode === "secondary")'),
    );
    expect(lineParser).toContain(
      'new Set(["powerId", "effectId", "mode", "geometry"])',
    );
    expect(lineParser).toContain(
      'hasExactFields(input.geometry, ["shape", "origin", "direction"])',
    );
    expect(lineParser).toContain('geometry.shape !== "line"');
    expect(lineParser).toContain("parseDamageAreaPosition");
    expect(lineParser).toContain("parseDamageAreaDirection");
    expect(lineParser).not.toContain('"targetIds"');
    expect(lineParser).not.toContain("widthFeet");
    expect(lineParser).not.toContain("lengthFeet");
    expect(source).toContain('mode: "area-ranged-line"');
  });

  it("derives the actor-inclusive Ranged roster and dispatches the Line bridge transactionally", () => {
    expect(source).toContain("getAreaPerceptionTargetIds");
    expect(source).toContain("isAreaRangedLineInput");
    expect(source).toContain("executeCharacterDamageRangedLineArea(");
    expect(source).toContain("targetCharacterIds");
    expect(source).toContain("stableAreaRoller");
    expect(source).toContain("transaction.update(encounterReference");
  });
});

describe("character Perception Line Area Damage route", () => {
  it("allowlists line origin, direction and perception evidence without client targets or dimensions", () => {
    expect(source).toContain('input.mode === "area-perception-line"');
    const lineParser = source.slice(
      source.indexOf('if (input.mode === "area-perception-line")'),
      source.indexOf('if (input.mode === "area-perception")'),
    );
    for (const field of [
      '"powerId"',
      '"effectId"',
      '"mode"',
      '"geometry"',
      '"perception"',
    ]) {
      expect(lineParser).toContain(field);
    }
    expect(lineParser).toContain(
      'hasExactFields(input.geometry, ["shape", "origin", "direction"])',
    );
    expect(lineParser).toContain('geometry.shape !== "line"');
    expect(lineParser).toContain("parseDamageAreaPosition");
    expect(lineParser).toContain("parseDamageAreaDirection");
    expect(lineParser).toContain("targetEvidence");
    expect(lineParser).toContain('"selection"');
    expect(lineParser).toContain("parseDamagePerceptionSelection");
    expect(lineParser).not.toContain("widthFeet");
    expect(lineParser).not.toContain("lengthFeet");
    expect(source).toContain('mode: "area-perception-line"');
  });

  it("derives the actor-inclusive roster and dispatches the no-Dodge Line bridge transactionally", () => {
    expect(source).toContain("getAreaPerceptionTargetIds");
    expect(source).toContain("isAreaPerceptionLineInput");
    expect(source).toContain("executeCharacterDamagePerceptionLineArea(");
    expect(source).toContain("targetCharacterIds");
    expect(source).toContain("stableAreaPerceptionRoller");
    expect(source).toContain("transaction.update(encounterReference");
  });

  it("parses and dispatches the Power Attack tradeoff without client eligibility claims", () => {
    const parser = source.slice(
      source.indexOf("function parseDamageInput"),
      source.indexOf("function isMultiattackInput"),
    );
    expect(parser).toContain("powerAttackPenalty");
    expect(parser).toContain("input.powerAttackPenalty");
    expect(parser).toContain("Number.isInteger");
    expect(parser).not.toContain("hasPowerAttack");
    expect(source).toContain("powerAttackPenalty: input.powerAttackPenalty");
    expect(source).toContain("executeCharacterDamageAttack(");
    const directStart = source.lastIndexOf("result = executeCharacterDamageAttack(");
    const directDispatch = source.slice(
      directStart,
      source.indexOf("const updated: EncounterDocument", directStart),
    );
    expect(directDispatch).toContain("current.state,");
    expect(directDispatch).toContain("stableDirectRoller()");
    expect(directDispatch).not.toContain("fixedRoller(checkRolls)");
    expect(source).toMatch(/const checkRolls =\s*!\("mode" in input\) \|\|/);

  });

  it("returns the server-stored active Power Attack posture in Damage options", () => {
    const optionsStart = source.indexOf(
      "const options: EncounterDamageAttackOptions =",
    );
    const optionsEnd = source.indexOf("return NextResponse.json", optionsStart);
    const options = source.slice(optionsStart, optionsEnd);
    expect(options).toContain("activePowerAttackPenalty");
    expect(options).toContain("powerAttackManeuver");
  });
});
