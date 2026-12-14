import { describe, expect, it } from "vitest";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { calculatePowerPointBreakdown } from "@/modules/character-build/domain/economy";
import {
  createCharacterEncounterSessionRegistration,
  createEncounterSession,
} from "@/modules/encounter-session-state/application/create-encounter-session";
import { previewExplicitlyOwnedDeviceQuote } from "./canonical-asset-pricing";
import { partitionEffectReadViews } from "./effect-ownership-views";

const basic = { name: "Fictício", modifiers: [], descriptors: [], effectIds: ["protecao"] };
const legacy = parseCanonicalPowerSelection({ ...basic, id: "legacy", rank: 2 })!;
const deviceRoot = parseCanonicalPowerSelection({
  ...basic, id: "synthetic-device-root", rank: 10,
  modifiers: [{ id: "easy-demo", modifierId: "removivel", options: { removableMode: "easy" } }],
})!;
const device = { kind: "device", id: "synthetic-device", name: "Fictício", pointCost: 6 } as const;
const entry = { root: deviceRoot, owner: { kind: "item", sheetId: "synthetic-sheet", itemId: device.id } } as const;

describe("compatibility evidence for the existing legacy mapper, not a stored-schema proposal", () => {
  it("preserves the previous legacy projection when an isolated synthetic envelope is present", () => {
    const legacyDocument = { userId: "fixture-owner", powers: [legacy], status: { powerLevel: 10, extraPoints: 0 } };
    const before = mapFirestoreToCharacter("synthetic-sheet", legacyDocument);
    // This property deliberately has no proposed wire name or runtime decoder.
    const fixture = { ...legacyDocument, _syntheticUnconsumedEnvelope: [entry] };
    const after = mapFirestoreToCharacter("synthetic-sheet", fixture);

    const calculate = (sheet: typeof before) => {
      if (!sheet.defenses) throw Error("The mapped synthetic fixture must have defenses");
      return calculatePowerPointBreakdown({
        ...sheet, defenses: sheet.defenses, powerLevel: sheet.status.powerLevel, extraPoints: sheet.status.extraPoints,
      });
    };
    expect(after.powers.map((power) => power.id)).toEqual(["legacy"]);
    expect(after).not.toHaveProperty("_syntheticUnconsumedEnvelope");
    expect(calculate(after)).toEqual(calculate(before));
    expect(calculate(after).spentByCategory.powers).toBe(2);
    expect(fixture._syntheticUnconsumedEnvelope).toEqual([entry]);
  });

  it("keeps the genuine legacy registration and its frozen regeneration source unchanged", () => {
    const regeneration = parseCanonicalPowerSelection({
      ...basic, id: "legacy-recovery", rank: 2, effectIds: ["regeneracao"],
    });
    if (!regeneration) throw Error("The synthetic Regeneration fixture must be canonical");
    const priorRecord = { userId: "fixture-owner", powers: [regeneration] };
    const prior = mapFirestoreToCharacter("synthetic-sheet", priorRecord);
    const after = mapFirestoreToCharacter("synthetic-sheet", { ...priorRecord, _syntheticUnconsumedEnvelope: [entry] });
    const participantId = "synthetic-participant";
    const frozenBefore = structuredClone(createEncounterSession([{
      participantId, registration: createCharacterEncounterSessionRegistration(participantId, prior),
    }]));
    const sameLegacyRead = createEncounterSession([{
      participantId, registration: createCharacterEncounterSessionRegistration(participantId, after),
    }]);

    expect(frozenBefore.participants[participantId].regeneration?.powerId).toBe("legacy-recovery");
    expect(sameLegacyRead).toEqual(frozenBefore);
    expect(JSON.stringify(sameLegacyRead)).not.toContain(deviceRoot.id);
  });

  it("can resolve the prepared item quote independently without duplicating a legacy personal cost", () => {
    const scope = {
      sheetId: "synthetic-sheet", explicitRoots: [entry], sameSheetItemIds: new Set([device.id]),
    };
    const partition = partitionEffectReadViews({
      legacy: [legacy], knownGraph: scope, authorizedEncounterItemIds: new Set(),
    });
    const preparation = previewExplicitlyOwnedDeviceQuote(device.id, {
      assets: [device], ownership: { ...scope, reservedLegacyDefinitionIds: new Set([legacy.id]) },
    });
    expect(partition.legacy.map((power) => power.id)).toEqual(["legacy"]);
    expect(partition.personal).toEqual([]);
    expect(partition.encounterItems).toEqual([]);
    expect(preparation).toMatchObject({ kind: "priced", provenance: { itemId: device.id },
      quote: { unit: "PP", gross: 10, points: 6 } });
  });
});
