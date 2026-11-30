import { expect, it } from "vitest";
import { getSessionPersonalSizeProjection, reconcileSessionPersonalSize, setPersonalSizeSnapshot } from "./personal-size-session";
import { applySessionEvent, createSessionState } from "../../session-state";
import { projectCharacterDefenses } from "../../character-defense";
import { adjudicateDeviceLifecycle } from "../../asset-uses/domain/device-lifecycle";
import type { PersonalSizeSnapshot } from "./maintained-personal-size";

const size: PersonalSizeSnapshot = {
  powerId: "growth", effect: "crescimento", rank: 4, maintainedRound: 1, normalSizeRank: -2,
};
const normal = () => applySessionEvent(createSessionState(), { type: "register-participant", participantId: "hero", kind: "character" }).state;
const values = { attributes: ["VIG", "AGI", "LUT", "PRONT"].map((id) => ({ id, value: 4 })) };

it("projects size and defenses without editing base stats and restores them at expiry", () => {
  const initial = normal();
  const originalDefenses = projectCharacterDefenses(values);
  const withSize = setPersonalSizeSnapshot(initial, "hero", size);
  expect(getSessionPersonalSizeProjection(withSize, "hero")?.sizeRank).toBe(-1);
  const grown = projectCharacterDefenses({ ...values, session: withSize, participantId: "hero" });
  expect(grown.fortitude.total).toBe(originalDefenses.fortitude.total + 4);
  expect(grown.resistencia.total).toBe(originalDefenses.resistencia.total + 4);
  expect(grown.aparar.total).toBe(originalDefenses.aparar.total - 2);
  expect(grown.esquiva.total).toBe(originalDefenses.esquiva.total - 2);
  expect(initial.participants.hero.activePersonalSize).toBeUndefined();
  const expired = reconcileSessionPersonalSize(withSize, { currentRound: 2, completedOwnTurn: { participantId: "hero", round: 2 } });
  expect(projectCharacterDefenses({ ...values, session: expired, participantId: "hero" })).toEqual(originalDefenses);
});

it("makes a removed Device cease to apply and never resumes an expired receipt", () => {
  const growing = setPersonalSizeSnapshot(normal(), "hero", size);
  const device = { id: "module", name: "Módulo", kind: "device" as const, pointCost: 8, linkedPowerIds: ["growth"] };
  const changed = (session: typeof growing, operation: "off-action-loss" | "recover") =>
    adjudicateDeviceLifecycle(session, [device], new Set(["growth"]), { participantId: "hero", assetId: device.id, operation });
  const sourceLost = changed(growing, "off-action-loss");
  expect(getSessionPersonalSizeProjection(sourceLost, "hero")).toBeUndefined();
  const expired = reconcileSessionPersonalSize(sourceLost, { currentRound: 1 });
  expect(getSessionPersonalSizeProjection(changed(expired, "recover"), "hero")).toBeUndefined();
});

it("copies exactly its own server receipt when other conditions are written", () => {
  const growing = setPersonalSizeSnapshot(normal(), "hero", size);
  const cloned = applySessionEvent(growing, { type: "apply-condition", condition: {
    id: "vulnerable", participantId: "hero", conditionId: "vulnerable", label: "Vulnerável", components: ["vulnerable"],
  } }).state;
  expect(cloned.participants.hero.activePersonalSize).toEqual(size);
  expect(cloned.participants.hero.activePersonalSize).not.toBe(growing.participants.hero.activePersonalSize);
  expect(() => setPersonalSizeSnapshot(normal(), "hero", { ...size, normalSizeRank: 99 })).toThrow(/Registro/);
});
