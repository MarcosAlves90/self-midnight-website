import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { Power } from "@/modules/powers";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { executeCharacterDamageAttack } from "./execute-character-damage-attack";
import { listInterposeCandidates } from "./interpose-damage";
import { getUnarmedSceneDamageRank } from "./execute-slam-attack";
import { unarmedSkill } from "./execute-unarmed-disarm";

export const finishingModes = ["routine", "rolled", "lethal"] as const;
export type FinishingAttackMode = (typeof finishingModes)[number];
export interface FinishingAttackCommand {
  type: "finishing-attack";
  participantId: string;
  targetId: string;
  expectedVersion: number;
  resolution: FinishingAttackMode;
}
export interface FinishingAttackReceipt {
  attackerId: string;
  targetId: string;
  round: number;
  outcome: "hit" | "miss";
  resolution: FinishingAttackMode;
  critical: boolean;
  defeated: boolean;
}

/** Deluxe pp. 249–250. This specialized action is unarmed; bought close
 * Damage's native ordinary Defenseless attack remains available separately. */
export function executeFinishingAttack(
  state: EncounterState, session: SessionState, version: number, event: FinishingAttackCommand,
  attacker: CharacterDocument, target: CharacterDocument, roll: D20Roller,
  observeAttack?: (attack: Extract<ReturnType<typeof executeCharacterDamageAttack>, { engine: unknown }>["engine"]["attack"]["execution"], recoil?: number) => void,
) {
  assertEncounterMutationAllowed(state);
  const { participantId, targetId, resolution } = event;
  if (!finishingModes.includes(resolution) || !Number.isSafeInteger(version) || version < 1 ||
      !state.started || version !== event.expectedVersion || state.activeParticipantId !== participantId || targetId === participantId)
    throw new Error("Confirme o turno e o alvo atuais da finalização.");
  for (const [id, sheet] of [[participantId, attacker], [targetId, target]] as const) {
    const row = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
    if (!row?.characterId || row.kind === "object" || row.characterId !== sheet.id ||
        getEncounterParticipantUserId(row) !== sheet.userId || session.participants[id]?.kind !== "character")
      throw new Error("A finalização exige dois personagens com fichas vinculadas.");
  }
  if (session.participants[targetId].conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead"))
    throw new Error("O alvo já está morto.");
  if (listInterposeCandidates(state, session, participantId, targetId).length)
    throw new Error("Há Interposição elegível. Use o ataque normal ou adjudique a combinação.");
  const unarmed = getUnarmedSceneDamageRank(attacker, session, participantId);
  if (unarmed < 1 || !Number.isSafeInteger(unarmed))
    throw new Error("Este recorte exige pelo menos 1 graduação de Dano desarmado.");
  const id = "scene-finishing";
  if (attacker.powers.some((power) => power.id === id))
    throw new Error("A ficha usa o identificador reservado da finalização.");
  const power: Power = { id, name: "Ataque de finalização", rank: unarmed, descriptors: ["impacto"], modifiers: [],
    effects: [{ id: "dano", range: "perto", action: "padrao", name: "Dano", duration: "instantaneo",
      category: "ataque", baseCost: 1, description: "" }] };
  const result = executeCharacterDamageAttack(state, session, {
    actorId: participantId, targetId, powerId: id, effectId: "dano",
    actorCharacter: { ...attacker, powers: [...attacker.powers, power] }, targetCharacter: target,
    sceneAttack: { permanentDamageRank: unarmed, skill: { label: "Combate corpo a corpo desarmado",
      base: unarmedSkill(attacker, undefined, participantId), effective: unarmedSkill(attacker, session, participantId) } },
    sceneFinishingMode: resolution === "routine" ? "routine" : "normal",
  }, roll);
  const resistance = result.engine.resistance;
  const defeated = resolution === "lethal" && result.summary.outcome === "hit" &&
    resistance?.outcome === "failed" && Math.abs(resistance.check.degree) >= 3;
  const final = defeated ? applySessionEvent(result.session, { type: "apply-condition", condition: {
    id: `finishing:${version}:${targetId}`, participantId: targetId, conditionId: "morto", label: "Morto",
    components: ["condition"], source: "damage-resistance", effectSource: "scene-finishing", duration: { kind: "permanent" },
  } }).state : result.session;
  const receipt: FinishingAttackReceipt = { attackerId: participantId, targetId, round: state.round, resolution,
    outcome: result.summary.outcome, critical: result.summary.criticalHit, defeated };
  observeAttack?.(result.engine.attack.execution);
  return { encounter: { ...result.encounter, lastFinishingAttack: receipt }, session: final, receipt };
}
