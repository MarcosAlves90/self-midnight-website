import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "@/modules/session-state";
import { getCharacterAssetAvailability } from "./asset-availability";
import {
  adjudicateDeviceLifecycle,
  getDeviceCondition,
  isSessionDevicePowerAvailable,
  isEncounterDevicePowerAvailable,
} from "./device-lifecycle";

const regular: CharacterAsset = {
  id: "device",
  name: "Emitter",
  kind: "device",
  pointCost: 11,
  linkedPowerIds: ["power"],
};
const base = () =>
  applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
  }).state;
function change(
  session: SessionState,
  operation: Parameters<typeof adjudicateDeviceLifecycle>[3]["operation"],
  asset = regular,
) {
  return adjudicateDeviceLifecycle(session, [asset], new Set(["power"]), {
    participantId: "hero",
    assetId: "device",
    operation,
  });
}

describe("Device outcomes", () => {
  it("carries the current Dynamic arrangement to its unavailable owning power", () => {
    const lost = change(base(), "off-action-loss");
    const recovered = change(lost, "recover");
    const option = { powerId: "dynamic-member", effectId: "aflicao", rank: 2 };
    const prior = { actorId: "hero", arrayId: "power", points: 2, round: 1, entries: [option] };
    const current = { ...prior, round: 2 };
    expect(isEncounterDevicePowerAvailable({ dynamicArrayHistory: [prior, current] }, lost, "hero", "dynamic-member")).toBe(false);
    expect(isEncounterDevicePowerAvailable({ dynamicArrayHistory: [prior, current] }, recovered, "hero", "dynamic-member")).toBe(true);
    expect(isEncounterDevicePowerAvailable({ dynamicArrayHistory: [prior, { ...current, entries: [] }] }, lost, "hero", "dynamic-member")).toBe(true);
    expect(isEncounterDevicePowerAvailable({ dynamicArrayHistory: [prior, current] }, lost, "hero", "unrelated")).toBe(true);
  });

  it("allows adjudicated disarm only for an easily removable Device and preserves its links on reload and edits", () => {
    const session = base();
    expect(() => change(session, "disarm-or-grab")).toThrow(/facilmente/);
    const easy = {
      ...regular,
      deviceRemovability: "easily-removable" as const,
    };
    const lost = change(session, "disarm-or-grab", easy);
    const reopened = JSON.parse(JSON.stringify(lost)) as SessionState;
    expect(
      getCharacterAssetAvailability(reopened, [easy], {
        participantId: "hero",
        assetId: "device",
      }),
    ).toMatchObject({ status: "device-unavailable", condition: "lost" });
    expect(isSessionDevicePowerAvailable(reopened, "hero", "power")).toBe(
      false,
    );
    expect(isSessionDevicePowerAvailable(reopened, "hero", "another")).toBe(
      true,
    );
    expect(
      change(reopened, "off-action-loss", {
        ...easy,
        linkedPowerIds: ["new-power"],
      }),
    ).toBe(reopened);
    const restored = change(reopened, "recover", {
      ...easy,
      linkedPowerIds: ["new-power"],
    });
    expect(isSessionDevicePowerAvailable(restored, "hero", "power")).toBe(true);
    expect(
      restored.participants.hero.deviceLifecycle?.assets[0].linkedPowerIds,
    ).toEqual(["power"]);
    expect(restored.participants.hero.heroPoints).toBe(
      session.participants.hero.heroPoints,
    );
    expect(change(restored, "recover", easy)).toBe(restored);
  });

  it("requires inability to resist for defeated removal, but supports GM off-action loss", () => {
    const session = base();
    expect(() => change(session, "defeated-removal")).toThrow(/indefeso/);
    const defeated = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "held",
        participantId: "hero",
        label: "Incapacitated",
        conditionId: "incapacitado",
        components: ["condition"],
      },
    }).state;
    expect(
      getDeviceCondition(
        change(defeated, "defeated-removal"),
        "hero",
        "device",
      ),
    ).toBe("lost");
    expect(
      getDeviceCondition(change(session, "off-action-loss"), "hero", "device"),
    ).toBe("lost");
  });

  it("separates damage/destruction, recovery and repair, including Indestructible", () => {
    const session = base();
    const damaged = change(session, "disabling-damage");
    expect(getDeviceCondition(damaged, "hero", "device")).toBe("damaged");
    expect(() => change(damaged, "recover")).toThrow(/perdido/);
    const destroyed = change(damaged, "destroyed");
    expect(getDeviceCondition(destroyed, "hero", "device")).toBe("destroyed");
    expect(
      getDeviceCondition(
        change(destroyed, "repair-or-replace"),
        "hero",
        "device",
      ),
    ).toBe("intact");
    const special = { ...regular, deviceIndestructible: true };
    expect(() => change(session, "disabling-damage", special)).toThrow(
      /indestrutível/,
    );
    expect(
      getDeviceCondition(
        change(session, "off-action-loss", special),
        "hero",
        "device",
      ),
    ).toBe("lost");
  });
});
