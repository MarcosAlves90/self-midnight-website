import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterCounteredDamageSummary,
  EncounterDamageAttackSummary,
} from "@/modules/encounter-session-state/application/execute-character-damage-attack";
import { getPowerEffectProfile, type Power } from "@/modules/powers";
import type { CounteringEffectRef } from "./countering-types";

export interface CounteringDeclarationRequest {
  id: string;
  incoming: CounteringEffectRef;
  subjectId: string;
}

export type DirectCounteringAttackSummary =
  | EncounterDamageAttackSummary
  | EncounterCounteredDamageSummary;

export interface CounteringDeclaration extends CounteringDeclarationRequest {
  ownerId: string;
  label: string;
  descriptors: readonly string[];
  declaredRound: number;
  status: "announced" | "withdrawn" | "resolved";
  summary?: DirectCounteringAttackSummary;
}

export function sameCounteringDescriptors(
  left: readonly string[],
  right: readonly string[],
): boolean {
  const key = (value: readonly string[]) =>
    JSON.stringify([...new Set(value)].sort());
  return key(left) === key(right);
}

function identical(
  left: CounteringDeclarationRequest,
  right: CounteringDeclarationRequest,
) {
  return (
    left.incoming.participantId === right.incoming.participantId &&
    left.incoming.effectId === right.incoming.effectId &&
    left.incoming.powerId === right.incoming.powerId &&
    left.subjectId === right.subjectId
  );
}

export function isCounteringDeclarationCurrent(
  state: EncounterState,
  row: CounteringDeclaration,
): boolean {
  return (
    state.started &&
    row.status === "announced" &&
    state.round >= row.declaredRound &&
    state.round <= row.declaredRound + 1 &&
    Object.hasOwn(state.participants, row.incoming.participantId) &&
    Object.hasOwn(state.participants, row.subjectId)
  );
}

export function declareIncomingDamage(
  state: EncounterState,
  session: SessionState,
  input: CounteringDeclarationRequest,
  ownerId: string,
  power?: Power,
) {
  const records = session.counteringDeclarations ?? [];
  const prior = records.find(({ id }) => id === input.id);
  if (prior) {
    if (prior.ownerId !== ownerId || !identical(prior, input))
      throw new Error("Identificador já vinculado a outro anúncio.");
    return { session, declaration: prior };
  }
  if (records.length >= 96)
    throw new Error("Limite de anúncios de ataque deste encontro atingido.");
  if (
    !power ||
    power.id !== input.incoming.powerId ||
    !getEffectDescriptors(power, input.incoming.effectId).length ||
    input.incoming.effectId !== "dano" ||
    !state.started ||
    input.incoming.participantId === input.subjectId ||
    ![input.incoming.participantId, input.subjectId].every(
      (id) =>
        Object.hasOwn(state.participants, id) &&
        Object.hasOwn(session.participants, id) &&
        session.participants[id]?.kind === "character",
    )
  )
    throw new Error(
      "Anuncie um Dano direto da sua ficha contra um personagem do encontro.",
    );
  assertIndividualOffensiveUseAvailable(power);
  const profile = getPowerEffectProfile(power, input.incoming.effectId);
  if (
    profile.action !== "padrao" ||
    (profile.range !== "perto" && profile.range !== "distancia") ||
    profile.rank < 1
  )
    throw new Error(
      "O efeito deste anúncio não é um Dano padrão ao alcance apropriado.",
    );
  if (
    records.some(
      (row) =>
        isCounteringDeclarationCurrent(state, row) && identical(row, input),
    )
  )
    throw new Error("Esse ataque já tem um anúncio aberto.");
  const declaration: CounteringDeclaration = {
    ...input,
    ownerId,
    status: "announced",
    label: `${power.name} · ${profile.effect.name}`,
    descriptors: [...getEffectDescriptors(power, input.incoming.effectId)],
    declaredRound: state.round,
  };
  return {
    session: { ...session, counteringDeclarations: [...records, declaration] },
    declaration,
  };
}

export function replaceCounteringDeclaration(
  session: SessionState,
  declaration: CounteringDeclaration,
): SessionState {
  return {
    ...session,
    counteringDeclarations: (session.counteringDeclarations ?? []).map((row) =>
      row.id === declaration.id ? declaration : row,
    ),
  };
}

export function requireCounteringDeclaration(
  state: EncounterState,
  session: SessionState,
  request: CounteringDeclarationRequest,
) {
  const row = session.counteringDeclarations?.find(
    ({ id }) => id === request.id,
  );
  if (
    !row ||
    !identical(row, request) ||
    !isCounteringDeclarationCurrent(state, row)
  )
    throw new Error("O anúncio já não corresponde a esse ataque.");
  return row;
}

export function findCounteringDamageReplay(
  session: SessionState,
  request: CounteringDeclarationRequest,
  owner: string,
) {
  const row = session.counteringDeclarations?.find(
    ({ id }) => id === request.id,
  );
  if (!row || !identical(row, request) || row.ownerId !== owner)
    throw new Error("O anúncio não corresponde ao ataque desta ficha.");
  return row.status === "resolved" ? row.summary : undefined;
}
