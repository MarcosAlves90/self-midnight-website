import { describe, expect, it } from "vitest";
import { getVehiclePassengerParticipantIds, type EncounterParticipant } from "@/modules/encounter-state";
import { indexPassengerOffsets } from "./encounter-map-passenger-offsets";

describe("indexPassengerOffsets", () => {
  it("matches the prior placement order with interleaved carriers and multiple rings", () => {
    const participants: Record<string, EncounterParticipant> = {};
    const add = (id: string, ridingVehicleParticipantId?: string) => {
      participants[id] = { id, ridingVehicleParticipantId } as EncounterParticipant;
    };
    add("not-riding");
    for (let i = 0; i < 20; i++) {
      add(`a-${i}`, "carrier-a");
      add(`b-${i}`, "carrier-b");
    }
    const index = indexPassengerOffsets(participants);
    expect(index.size).toBe(40);
    expect(index.has("not-riding")).toBe(false);
    for (const carrier of ["carrier-a", "carrier-b"]) {
      const ids = getVehiclePassengerParticipantIds(participants, carrier);
      ids.forEach((id, slot) => {
        const angle = (slot % 8) * Math.PI / 4;
        const ring = Math.floor(slot / 8) + 1;
        expect(index.get(id)).toEqual({ x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
      });
    }
    expect(indexPassengerOffsets({}).size).toBe(0);
  });
});
