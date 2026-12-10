import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { assertIndividualOffensiveUseAvailable } from "@/modules/powers/domain/linked-offensive-profile";
import {
  counteringManifestationRef,
  findPersistentCounteringManifestation,
  endPersistentCounteringManifestation,
} from "./countering-persistent-manifestation";
import type { D20Roller } from "@/modules/check-resolution";
import { resolveCounteringCheck } from "./resolve-countering-check";
import { consumeEncounterAction } from "@/modules/combat-actions";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
} from "@/modules/powers";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import type {
  CounteringEffectRef,
  CounteringInput,
  CounteringManifestation,
  CounteringRecord,
} from "./countering-types";

const MAX_RECORDS = 96;
const supportedActions = {
  padrao: "standard",
  movimento: "move",
  livre: "free",
} as const;

export function counteringTurn(state: EncounterState): string {
  return JSON.stringify([state.round, state.activeParticipantId]);
}

function eligibleCountering(
  state: EncounterState,
  session: SessionState,
  input: CounteringInput,
  counterPower: Power,
  sourcePower: Power,
) {
  if (
    !state.started ||
    state.activeParticipantId !== input.counter.participantId
  ) {
    throw new Error("A contraposição requer o turno atual do personagem.");
  }
  const ids = [
    input.counter.participantId,
    input.source.participantId,
    input.subjectId,
  ];
  if (
    ids.some(
      (id) =>
        !Object.hasOwn(state.participants, id) ||
        !Object.hasOwn(session.participants, id) ||
        state.participants[id].kind === "object",
    )
  ) {
    throw new Error("Participantes da contraposição inválidos.");
  }
  if (input.counter.participantId === input.source.participantId) {
    throw new Error("São necessários dois usuários de efeitos distintos.");
  }
  if (
    counterPower.id !== input.counter.powerId ||
    sourcePower.id !== input.source.powerId
  ) {
    throw new Error("Os poderes não correspondem às fichas indicadas.");
  }
  const counter = getPowerEffectProfile(counterPower, input.counter.effectId);
  const manifestation = counteringManifestationRef(input);
  const counterAction =
    supportedActions[counter.action as keyof typeof supportedActions];
  if (manifestation) {
    const active = findPersistentCounteringManifestation(state, manifestation);
    if (!active)
      throw new Error("A manifestação indicada não está mais ativa.");
    const source = getPowerEffectProfile(
      active.power,
      active.reference.effectId,
    );
    const sourceAction =
      supportedActions[source.action as keyof typeof supportedActions];
    if (
      !counterAction ||
      !sourceAction ||
      counter.effectId === "nulificar" ||
      counter.rank < 1 ||
      getEffectDescriptors(counterPower, counter.effectId).length === 0
    ) {
      throw new Error(
        "Use uma contrapartida com ação e descritores compatíveis.",
      );
    }
    if (
      counter.range === "pessoal" &&
      input.counter.participantId !== input.subjectId
    ) {
      throw new Error("Um efeito pessoal só alcança o próprio usuário.");
    }
    return {
      counterEffect: {
        label: `${counterPower.name} · ${counter.effect.name}`,
        rank: counter.rank,
        descriptors: [...getEffectDescriptors(counterPower, counter.effectId)],
        action: counterAction,
        range: counter.range,
      },
      sourceEffect: {
        label: active.label,
        rank: active.rank,
        descriptors: active.descriptors,
        action: sourceAction,
        range: source.range,
      },
      conditionIds: [],
      manifestationBinding: active.binding,
    };
  }
  const schedule = counteringRecoverySchedule(
    state,
    input.subjectId,
    input.source,
  );
  if (!schedule) throw new Error("Não há Aflição ativa dessa fonte no alvo.");
  // The active application can differ from the current sheet, e.g. Power Attack.
  const appliedPower = schedule.request.power;
  const source = getPowerEffectProfile(appliedPower, input.source.effectId);
  const sourceRank = (schedule.request.difficulty?.value ?? 0) - 10;
  const action =
    supportedActions[counter.action as keyof typeof supportedActions];
  const sourceAction =
    supportedActions[source.action as keyof typeof supportedActions];
  if (
    !action ||
    counter.effectId === "nulificar" ||
    !sourceAction ||
    source.effectId !== "aflicao" ||
    counter.rank < 1 ||
    sourceRank < 1
  ) {
    throw new Error(
      "É necessário um efeito utilizável e uma Aflição atual. Nulificar tem fluxo próprio.",
    );
  }
  if (
    [
      "progressivo",
      "concentracao",
      "efeito-secundario",
      "concentracao-aflicao",
      "teleguiado",
    ].some(
      (id) =>
        countModifierApplications(appliedPower.modifiers, source.effectId, id) >
        0,
    ) ||
    source.duration === "concentracao"
  )
    throw new Error("Aflições com agendamento próprio não são compatíveis.");
  if (
    getEffectDescriptors(counterPower, counter.effectId).length === 0 ||
    getEffectDescriptors(appliedPower, source.effectId).length === 0
  ) {
    throw new Error(
      "Ambos os poderes precisam de descritores para julgamento do GM.",
    );
  }
  if (
    counter.range === "pessoal" &&
    input.counter.participantId !== input.subjectId
  ) {
    throw new Error("Um efeito pessoal só alcança o próprio usuário.");
  }
  const conditionIds = counteringConditions(
    state,
    session,
    input.subjectId,
    input.source,
  );
  if (conditionIds.length === 0)
    throw new Error("Não há Aflição ativa dessa fonte no alvo.");
  const manifest = (
    power: Power,
    profile: typeof counter,
    action: CounteringManifestation["action"],
  ): CounteringManifestation => ({
    label: `${power.name} · ${profile.effect.name}`,
    rank: profile.rank,
    descriptors: getEffectDescriptors(power, profile.effectId),
    action,
    range: profile.range,
  });
  return {
    counterEffect: manifest(counterPower, counter, action),
    sourceEffect: manifest(
      appliedPower,
      { ...source, rank: sourceRank },
      sourceAction,
    ),
    conditionIds,
  };
}

export function counteringRecoverySchedule(
  state: EncounterState,
  subjectId: string,
  source: CounteringEffectRef,
) {
  return state.afflictionRecoverySchedule?.pending.find(
    ({ request }) =>
      request.actorId === source.participantId &&
      request.targetId === subjectId &&
      request.power.id === source.powerId &&
      request.effectId === source.effectId &&
      (request.difficulty?.value ?? 0) > 10,
  );
}

/** Link only authoritative direct casts, not a similarly named or independently scheduled condition. */
export function counteringConditions(
  state: EncounterState,
  session: SessionState,
  subjectId: string,
  source: CounteringEffectRef,
): string[] {
  if (!counteringRecoverySchedule(state, subjectId, source)) return [];
  const sourceKey = `power:${source.powerId}:effect:${source.effectId}`;
  const prefix = `encounter:${state.id}:version:`;
  const link = `:affliction:${source.participantId}:${subjectId}:degree-`;
  return (session.participants[subjectId]?.conditions ?? [])
    .filter((condition) => {
      if (condition.source !== sourceKey || !condition.id.startsWith(prefix))
        return false;
      const payload = condition.id.slice(prefix.length);
      const endOfVersion = payload.indexOf(":");
      if (endOfVersion < 1 || !/^\d+$/.test(payload.slice(0, endOfVersion)))
        return false;
      const entry = payload.slice(endOfVersion);
      return (
        entry.startsWith(link) &&
        /^[1-3](?::extra-\d+)?$/.test(entry.slice(link.length))
      );
    })
    .map((condition) => condition.id)
    .sort();
}

export function listCounteringPowers(
  powers: readonly Power[],
  role: "counter" | "source",
) {
  return powers.flatMap((power) =>
    power.effects.flatMap((effect) => {
      try {
        if (role === "counter") assertIndividualOffensiveUseAvailable(power);
        const profile = getPowerEffectProfile(power, effect.id);
        if (
          !Object.hasOwn(supportedActions, profile.action) ||
          !getEffectDescriptors(power, effect.id).length ||
          profile.rank < 1 ||
          (role === "source"
            ? effect.id !== "aflicao"
            : effect.id === "nulificar")
        )
          return [];
        return [
          {
            powerId: power.id,
            effectId: effect.id,
            label: `${power.name} · ${effect.name}`,
            rank: profile.rank,
            descriptors: getEffectDescriptors(power, effect.id),
          },
        ];
      } catch {
        return [];
      }
    }),
  );
}

export function prepareCountering(
  state: EncounterState,
  session: SessionState,
  input: CounteringInput,
  userId: string,
  counterPower?: Power,
  sourcePower?: Power,
): { session: SessionState; record: CounteringRecord } {
  const records = session.counteringRecords ?? [];
  const previous = records.find((record) => record.id === input.id);
  if (previous) {
    if (
      previous.submittedBy !== userId ||
      counteringFingerprint(previous) !== counteringFingerprint(input)
    ) {
      throw new Error("Identificador já associado a outra contraposição.");
    }
    return { session, record: previous };
  }
  if (records.length >= MAX_RECORDS)
    throw new Error("Limite de contraposições deste encontro atingido.");
  if (!counterPower || !sourcePower)
    throw new Error("Poderes não encontrados.");
  const snapshot = eligibleCountering(
    state,
    session,
    input,
    counterPower,
    sourcePower,
  );
  if (
    records.some(
      (record) =>
        record.status === "pending" &&
        record.turnKey === counteringTurn(state) &&
        record.counter.participantId === input.counter.participantId,
    )
  ) {
    throw new Error(
      "Este personagem já tem pedido de contraposição aguardando o GM.",
    );
  }
  const record: CounteringRecord = {
    ...input,
    submittedBy: userId,
    turnKey: counteringTurn(state),
    ...snapshot,
    status: "pending",
  };
  return {
    session: { ...session, counteringRecords: [...records, record] },
    record,
  };
}

function effectRefFingerprint(ref: CounteringEffectRef) {
  return [ref.participantId, ref.powerId, ref.effectId];
}
function counteringFingerprint(input: CounteringInput) {
  return JSON.stringify([
    effectRefFingerprint(input.counter),
    effectRefFingerprint(input.source),
    input.subjectId,
    input.manifestation
      ? [input.manifestation.kind, input.manifestation.occurrenceId]
      : null,
  ]);
}

export function decideCountering(
  state: EncounterState,
  session: SessionState,
  recordId: string,
  approve: boolean,
  powers: { counter: Power; source: Power } | null,
  roller: D20Roller,
): { state: EncounterState; session: SessionState; record: CounteringRecord } {
  const records = session.counteringRecords ?? [];
  const pending = records.find((record) => record.id === recordId);
  if (!pending) throw new Error("Pedido de contraposição não encontrado.");
  if (pending.status !== "pending") return { state, session, record: pending };
  let nextState = state;
  let nextSession = session;
  let record: CounteringRecord = { ...pending, status: "rejected" };
  if (approve) {
    if (pending.turnKey !== counteringTurn(state))
      throw new Error("O turno deste pedido já passou.");
    if (!powers) throw new Error("Poderes não encontrados.");
    const current = eligibleCountering(
      state,
      session,
      pending,
      powers.counter,
      powers.source,
    );
    if (
      JSON.stringify(current.counterEffect) !==
        JSON.stringify(pending.counterEffect) ||
      JSON.stringify(current.sourceEffect) !==
        JSON.stringify(pending.sourceEffect) ||
      JSON.stringify(current.conditionIds) !==
        JSON.stringify(pending.conditionIds) ||
      current.manifestationBinding !== pending.manifestationBinding
    )
      throw new Error(
        "Ficha ou manifestação mudou desde o pedido. Envie um novo pedido.",
      );
    nextState = consumeEncounterAction(
      state,
      pending.counter.participantId,
      current.counterEffect.action,
      session,
    ).encounter;
    const result = resolveCounteringCheck(
      current.counterEffect,
      current.sourceEffect,
      roller,
    );
    if (result.outcome === "countered") {
      const manifestation = counteringManifestationRef(pending);
      if (manifestation && current.manifestationBinding) {
        nextState = endPersistentCounteringManifestation(
          nextState,
          manifestation,
          current.manifestationBinding,
        );
      } else {
        const recovery = counteringRecoverySchedule(
          state,
          pending.subjectId,
          pending.source,
        );
        if (recovery) {
          nextState = applyEncounterEvent(nextState, {
            type: "remove-affliction-recovery-schedules",
            scheduleIds: [recovery.id],
          }).state;
        }
        for (const id of current.conditionIds) {
          nextSession = applySessionEvent(nextSession, {
            type: "remove-condition",
            participantId: pending.subjectId,
            conditionInstanceId: id,
          }).state;
        }
      }
    }
    record = {
      ...pending,
      status: "resolved",
      result,
    };
  }
  return {
    state: nextState,
    session: {
      ...nextSession,
      counteringRecords: records.map((entry) =>
        entry.id === recordId ? record : entry,
      ),
    },
    record,
  };
}
