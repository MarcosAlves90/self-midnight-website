import { isSessionDevicePowerAvailable } from "../../asset-uses/domain/device-lifecycle";
import type { SessionState } from "../../session-state/domain/types";
import { protectionCanTakeFreeAction } from "./maintained-protection";
import { hasSuppressedActivePower, type NullifySuppression } from "./nullify-suppression-ledger";
import { parseAlternateAppearance, type BasicPersonalFormSource } from "./personal-form-profile";

export type ActivePersonalForm = BasicPersonalFormSource & { maintainedRound: number };

export function cloneActivePersonalForm(form?: ActivePersonalForm): ActivePersonalForm | undefined {
  if (!form) return undefined;
  if (typeof form !== "object" || Array.isArray(form) || !Number.isSafeInteger(form.maintainedRound) || form.maintainedRound < 1 ||
      typeof form.powerId !== "string" || !form.powerId.trim() || form.powerId.length > 200)
    throw new Error("Registro de forma pessoal inválido.");
  const { powerId, maintainedRound } = form;
  if (form.effectId === "morfar" && form.rank === 1 && Object.keys(form).length === 5 &&
      parseAlternateAppearance(form.alternateAppearance) === form.alternateAppearance && typeof form.alternateAppearance === "string")
    return { powerId, maintainedRound, effectId: "morfar", rank: 1, alternateAppearance: form.alternateAppearance };
  if (form.effectId === "intangibilidade" && (form.rank === 1 || form.rank === 2) && Object.keys(form).length === 4)
    return { powerId, maintainedRound, effectId: "intangibilidade", rank: form.rank };
  throw new Error("Registro de forma pessoal inválido.");
}

export function canSustainPersonalForm(session: SessionState, id: string, powerId: string, suppressions?: readonly NullifySuppression[]) {
  return isSessionDevicePowerAvailable(session, id, powerId) &&
    !hasSuppressedActivePower(suppressions, id, powerId) && protectionCanTakeFreeAction(session, id);
}

export function getSessionPersonalForm(session: SessionState | undefined, id: string): ActivePersonalForm | undefined {
  const row = session && Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
  if (!session || row?.kind !== "character" || !row.activePersonalForm || !canSustainPersonalForm(session, id, row.activePersonalForm.powerId)) return;
  return row.activePersonalForm;
}

export function setPersonalForm(session: SessionState, id: string, form?: ActivePersonalForm, switchRound?: number): SessionState {
  const row = Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
  if (row?.kind !== "character") throw new Error("A forma exige uma ficha em combate.");
  const next = { ...row };
  if (form) next.activePersonalForm = cloneActivePersonalForm(form);
  else delete next.activePersonalForm;
  if (switchRound !== undefined) {
    if (!Number.isSafeInteger(switchRound) || switchRound < 1) throw new Error("Rodada de troca inválida.");
    next.lastInsubstantialSwitchRound = switchRound;
  }
  return { ...session, participants: { ...session.participants, [id]: next } };
}

export function reconcileSessionPersonalForms(session: SessionState, opts: {
  currentRound: number; completedOwnTurn?: { participantId: string; round: number }; suppressions?: readonly NullifySuppression[];
}) {
  let next = session;
  for (const [id, actor] of Object.entries(session.participants)) {
    const form = actor.activePersonalForm;
    if (actor.kind !== "character" || !form) continue;
    if (form.maintainedRound > opts.currentRound || form.maintainedRound + 1 < opts.currentRound ||
        (opts.completedOwnTurn?.participantId === id && opts.completedOwnTurn.round > form.maintainedRound) ||
        !canSustainPersonalForm(session, id, form.powerId, opts.suppressions)) next = setPersonalForm(next, id);
  }
  return next;
}

/** Morph grants +20 only to the exact assumed disguise, not to other Deception checks (p.170). */
export function getMorphDisguiseBonus(session: SessionState | undefined, id: string, appearance: string): number {
  const form = getSessionPersonalForm(session, id);
  return form?.effectId === "morfar" && form.alternateAppearance === appearance ? 20 : 0;
}
