import type { EncounterParticipant } from "@/modules/encounter-state";

// Index all passengers, not only the rendered ones, so a sibling keeps the
// same spot when a passenger is outside the current view or initiative order.
export function indexPassengerOffsets(
  participants: Readonly<Record<string, EncounterParticipant>>,
): ReadonlyMap<string, { x: number; y: number }> {
  const counts = new Map<string, number>();
  const offsets = new Map<string, { x: number; y: number }>();
  for (const participant of Object.values(participants)) {
    const carrierId = participant.ridingVehicleParticipantId;
    if (!carrierId) continue;
    const index = counts.get(carrierId) ?? 0;
    counts.set(carrierId, index + 1);
    const ring = Math.floor(index / 8) + 1;
    const angle = ((index % 8) * Math.PI) / 4;
    offsets.set(participant.id, { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring });
  }
  return offsets;
}
