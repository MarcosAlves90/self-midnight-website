import type { CharacterDocument } from "@/lib/types/character";

const owner = "synthetic-owner";
const date = new Date(0);
const target: CharacterDocument = {
  id: "assistant-sheet", userId: owner, version: 1, createdAt: date, updatedAt: date,
  identity: { heroName: "Íris", name: "Síntese" } as CharacterDocument["identity"],
  status: { powerLevel: 8, extraPoints: 0 }, attributes: [], skills: [], powers: [], advantages: [], customDescriptors: [],
  constructProfile: { kind: "construct", absentAbilities: "intellect-presence", noStamina: true, fortitudeImmunity: true },
};
const revoked = new Set<() => void>();
const trace = {
  reads: [] as string[],
  revoke: () => revoked.forEach((notify) => notify()),
};
Object.assign(window, { entityFixture: trace });

export class LazyCharacterRepository {
  constructor(private readonly uid: string) {}
  onCharacterChange(id: string, accept: (result: CharacterDocument | null) => void, reject?: (error: Error) => void) {
    trace.reads.push(id);
    let active = true;
    const deny = () => reject?.(new Error("Synthetic permission loss"));
    revoked.add(deny);
    queueMicrotask(() => { if (active) accept(this.uid === owner && id === target.id ? target : null); });
    return () => { active = false; revoked.delete(deny); };
  }
}
