import { resolveArrayDevice } from "@/modules/asset-uses/domain/array-device-links";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import { hasSuppressedArray } from "./nullify-suppression-ledger";
import { projectStaticArrayPowers } from "./static-alternate-effects";
import { isSessionDevicePowerAvailable, requireEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { SessionState } from "@/modules/session-state";
import type { CharacterDocument } from "@/lib/types/character";
import type { EncounterState } from "@/modules/encounter-state/domain/types";
import {
  DYNAMIC_ALTERNATE_MODIFIER_ID as DYNAMIC,
  doesModifierApplyToEffectDomain,
  getPowerModifierCostPerRankDomain,
  getPowerModifierPricingDomain,
} from "@/modules/powers/domain/power-cost";
import { findAlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import type { Effect, Power } from "@/modules/powers/domain/types";

const isDynamic = (power: Power) =>
  power.modifiers.some((m) => m.modifierId === DYNAMIC);
const rankOf = (power: Power, effect: Effect) =>
  power.effectOptions?.[effect.id]?.rank ?? power.rank;
const isPermanent = (power: Power) =>
  power.effects.some(
    (effect) =>
      (power.effectOptions?.[effect.id]?.duration ?? effect.duration) ===
      "permanente",
  );

export interface DynamicAllocationEntry {
  powerId: string;
  effectId: string;
  rank: number;
}

export interface DynamicAllocationInput {
  arrayId: string;
  encounterVersion: number;
  entries: DynamicAllocationEntry[];
}

export interface DynamicAllocationRecord {
  actorId: string;
  arrayId: string;
  round: number;
  points: number;
  entries: DynamicAllocationEntry[];
}

export interface DynamicArrayOption {
  arrayId: string;
  name: string;
  pool: number;
  members: {
    powerId: string;
    name: string;
    effectId: string;
    effectName: string;
    maxRank: number;
  }[];
  entries: DynamicAllocationEntry[];
  spent: number;
  canChange: boolean;
  changeBlockedReason?: string;
}

function modifierRank(value: unknown): number | undefined {
  const rank = value === undefined ? undefined : Number(value);
  if (
    rank !== undefined &&
    (!Number.isSafeInteger(rank) || rank < 1 || rank > 1000)
  )
    throw new Error("Graduação de modificador inválida.");
  return rank;
}

function arrangementCost(
  power: Power,
  entries: DynamicAllocationEntry[],
): number {
  const paidFlat = new Set<string>();
  let points = 0;
  for (const entry of entries) {
    const effect = power.effects.find(
      (candidate) => candidate.id === entry.effectId,
    )!;
    const opts = power.effectOptions?.[effect.id] ?? {};
    const maxRank = rankOf(power, effect);
    if (!Number.isSafeInteger(maxRank) || maxRank < 1 || maxRank > 1000)
      throw new Error("Graduação comprada inválida.");
    const modifiers = power.modifiers.filter(
      (m) =>
        m.modifierId !== DYNAMIC &&
        doesModifierApplyToEffectDomain(m, effect.id),
    );
    let effectCost = 0;
    const base =
      typeof opts.ppCost === "number" ? opts.ppCost : effect.baseCost;
    if (!Number.isFinite(base)) throw new Error("Custo de efeito inválido.");
    for (let rank = 1; rank <= entry.rank; rank += 1) {
      let perRank = base;
      for (const instance of modifiers) {
        const pricing = getPowerModifierPricingDomain(effect, instance);
        const cost = getPowerModifierCostPerRankDomain(effect, opts, instance);
        if (!Number.isFinite(cost))
          throw new Error("Custo de modificador inválido.");
        const purchased = modifierRank(instance.options?.rank);
        if (pricing.isFlat) {
          if (!paidFlat.has(instance.id)) {
            points += cost * (purchased ?? 1);
            paidFlat.add(instance.id);
          }
        } else if (
          pricing.rankBasis === "effect" ||
          purchased === undefined ||
          rank <= purchased
        ) {
          perRank += cost;
        }
      }
      effectCost += perRank >= 1 ? perRank : 1 / (2 - perRank);
    }
    points += Math.ceil(effectCost - 1e-9);
  }
  return entries.length ? Math.max(1, Math.ceil(points)) : 0;
}

function full(power: Power): DynamicAllocationEntry[] {
  return power.effects.map((effect) => ({
    powerId: power.id,
    effectId: effect.id,
    rank: rankOf(power, effect),
  }));
}

function dynamicArrays(powers: readonly Power[], assets: readonly CharacterAsset[] = []) {
  return powers.flatMap((base) => {
    if (!base.alternatives?.length) return [];
    const arrangements = [base, ...base.alternatives];
    const dynamics = arrangements.filter(isDynamic);
    if (dynamics.length < 2) return [];
    if (arrangements.some(isPermanent)) return [];
    const membership = findAlternateArrayMembership(powers, base.id);
    if (
      membership?.arrayId !== base.id ||
      resolveArrayDevice(assets, membership).kind === "invalid" ||
      arrangements.some(
        (p) =>
          p.effects.length === 0 ||
          new Set(p.effects.map((e) => e.id)).size !== p.effects.length,
      )
    )
      return [];
    try {
      const pool = arrangementCost(base, full(base));
      if (
        dynamics.some((member) => arrangementCost(member, full(member)) > pool)
      )
        return [];
      return [{ base, dynamics, pool, membership }];
    } catch {
      return [];
    }
  });
}

function calculateEntries(
  dynamics: Power[],
  pool: number,
  entries: DynamicAllocationEntry[],
): number {
  const unique = new Set<string>();
  for (const entry of entries) {
    const member = dynamics.find(({ id }) => id === entry.powerId);
    const effect = member?.effects.find(({ id }) => id === entry.effectId);
    if (!member || !effect)
      throw new Error("O efeito selecionado não pertence ao grupo dinâmico.");
    if (
      !Number.isSafeInteger(entry.rank) ||
      entry.rank < 1 ||
      entry.rank > rankOf(member, effect)
    )
      throw new Error("A graduação alocada excede a graduação comprada.");
    const key = JSON.stringify([member.id, effect.id]);
    if (unique.has(key))
      throw new Error("O mesmo efeito só pode ser alocado uma vez.");
    unique.add(key);
  }
  const points = dynamics.reduce(
    (sum, power) =>
      sum +
      arrangementCost(
        power,
        entries.filter((entry) => entry.powerId === power.id),
      ),
    0,
  );
  if (points > pool)
    throw new Error("A alocação excede o pool de pontos de poder.");
  return points;
}

function previous(state: EncounterState, actorId: string, arrayId: string) {
  return state.dynamicArrayHistory?.findLast(
    (record) => record.actorId === actorId && record.arrayId === arrayId,
  );
}

const ALREADY_CHANGED =
  "O grupo dinâmico só pode ser alterado uma vez por turno.";

function freeActionBlock(
  state: EncounterState,
  session: SessionState,
  actorId: string,
) {
  try {
    assertEncounterActionAllowed(state, actorId, "free", session);
    return undefined;
  } catch {
    return "O participante não pode realizar ações livres na condição atual.";
  }
}

export function listDynamicArrays(
  state: EncounterState,
  session: SessionState,
  actorId: string,
  powers: readonly Power[],
  assets: readonly CharacterAsset[] = [],
): DynamicArrayOption[] {
  const restriction = freeActionBlock(state, session, actorId);
  return dynamicArrays(powers, assets).map(({ base, dynamics, pool, membership }) => {
    const last = previous(state, actorId, base.id);
    const unavailable = !isSessionDevicePowerAvailable(session, actorId, base.id);
    const changeBlockedReason =
      (hasSuppressedArray(state.nullifySuppressions, actorId, membership) ? "O arranjo está suprimido." : undefined) ??
      (unavailable ? "O grupo está ligado a um Device indisponível." : undefined) ??
      restriction ??
      (last?.round === state.round ? ALREADY_CHANGED : undefined);
    return {
      arrayId: base.id,
      name: base.name,
      pool,
      members: dynamics.flatMap((power) =>
        power.effects.map((effect) => ({
          powerId: power.id,
          name: power.name,
          effectId: effect.id,
          effectName: effect.name,
          maxRank: rankOf(power, effect),
        })),
      ),
      entries: last?.entries ?? (isDynamic(base) ? full(base) : []),
      spent: last?.points ?? pool,
      canChange: changeBlockedReason === undefined,
      ...(changeBlockedReason === undefined ? {} : { changeBlockedReason }),
    };
  });
}

export function allocateDynamicArray(
  state: EncounterState,
  session: SessionState,
  actorId: string,
  powers: readonly Power[],
  input: DynamicAllocationInput,
  assets: readonly CharacterAsset[] = [],
): EncounterState {
  if (
    !state.started ||
    state.activeParticipantId !== actorId ||
    !state.participants[actorId]
  )
    throw new Error(
      "Somente o participante ativo pode alocar efeitos dinâmicos.",
    );
  const restriction = freeActionBlock(state, session, actorId);
  if (restriction) throw new Error(restriction);
  const array = dynamicArrays(powers, assets).find(
    ({ base }) => base.id === input.arrayId,
  );
  if (!array) throw new Error("Grupo dinâmico não disponível na ficha.");
  if (hasSuppressedArray(state.nullifySuppressions, actorId, array.membership))
    throw new Error("O arranjo está suprimido.");
  requireEncounterDevicePowerAvailable(state, session, actorId, array.base.id);
  for (const entry of input.entries)
    requireEncounterDevicePowerAvailable(state, session, actorId, entry.powerId);
  if (previous(state, actorId, input.arrayId)?.round === state.round)
    throw new Error(ALREADY_CHANGED);
  const points = calculateEntries(array.dynamics, array.pool, input.entries);
  return {
    ...state,
    dynamicArrayHistory: [
      ...(state.dynamicArrayHistory ?? []),
      {
        actorId,
        arrayId: input.arrayId,
        round: state.round,
        points,
        entries: input.entries.map((entry) => ({ ...entry })),
      },
    ],
  };
}

export function projectDynamicPowers(
  state: EncounterState,
  actorId: string,
  character: CharacterDocument,
): CharacterDocument {
  const projectedCharacter = projectStaticArrayPowers(state, actorId, character);
  const hasHistory = state.dynamicArrayHistory?.some((record) => record.actorId === actorId);
  const hasSuppression = state.nullifySuppressions?.some((entry) => entry.token.effectUserId === actorId);
  const assets = character.assets ?? [];
  if (!hasHistory && !hasSuppression && !assets.length) return projectedCharacter;
  // Verify IDs against the original sheet, including alternate IDs removed by static projection.
  const arrays = dynamicArrays(character.powers, assets);
  return {
    ...projectedCharacter,
    powers: projectedCharacter.powers.flatMap((power) => {
      const membership = findAlternateArrayMembership(character.powers, power.id);
      if (membership && resolveArrayDevice(assets, membership).kind === "invalid") return [];
      const array = arrays.find(({ base }) => base === power);
      if (array && hasSuppressedArray(state.nullifySuppressions, actorId, array.membership)) return [];
      const last = previous(state, actorId, power.id);
      if (!last) return [power];
      if (!array) return [];
      try {
        calculateEntries(array.dynamics, array.pool, last.entries);
      } catch {
        return [];
      }
      return array.dynamics.flatMap((member) => {
        const entries = last.entries.filter(
          (entry) => entry.powerId === member.id,
        );
        if (entries.length === 0) return [];
        const projected: Power = {
          ...member,
          rank: Math.max(...entries.map((entry) => entry.rank)),
          modifiers: member.modifiers.filter(
            (modifier) => modifier.modifierId !== DYNAMIC,
          ),
          effects: member.effects.filter((effect) =>
            entries.some((entry) => effect.id === entry.effectId),
          ),
          effectOptions: Object.fromEntries(
            entries.map((entry) => [
              entry.effectId,
              { ...member.effectOptions?.[entry.effectId], rank: entry.rank },
            ]),
          ),
        };
        delete projected.alternatives;
        return [projected];
      });
    }),
  };
}

export function parseDynamicAllocation(value: unknown): DynamicAllocationInput {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Alocação inválida.");
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).length !== 3 ||
    typeof body.arrayId !== "string" ||
    !body.arrayId.trim() ||
    body.arrayId.length > 200 ||
    !Number.isSafeInteger(body.encounterVersion) ||
    Number(body.encounterVersion) < 1 ||
    !Array.isArray(body.entries) ||
    body.entries.length > 100
  )
    throw new Error("Alocação inválida.");
  const entries = body.entries.map((value): DynamicAllocationEntry => {
    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value) ||
      Object.keys(value).length !== 3 ||
      typeof value.powerId !== "string" ||
      !value.powerId ||
      typeof value.effectId !== "string" ||
      !value.effectId ||
      !Number.isSafeInteger(value.rank) ||
      Number(value.rank) < 1 ||
      value.powerId.length > 200 ||
      value.effectId.length > 200
    )
      throw new Error("Graduação dinâmica inválida.");
    return {
      powerId: value.powerId,
      effectId: value.effectId,
      rank: Number(value.rank),
    };
  });
  return {
    arrayId: body.arrayId,
    encounterVersion: Number(body.encounterVersion),
    entries,
  };
}
