import type { CharacterDocument } from "@/lib/types/character";
import {
  getPurchasedUltimateEffortFocuses,
  ultimateEffortFocusKey,
  type UltimateEffortFocus,
} from "@/modules/advantages/domain/fortune-advantage-profile";
import { projectCharacterDefenses, projectCharacterToughness } from "@/modules/character-defense";
import { resolveUltimateEffortCheck } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import {
  buildCharacterSkillCheckRequest,
  getCharacterSkillCheckAutomaticFailureDetails,
} from "@/modules/skill-resolution/domain/resolve-character-skill";
import { applySessionEvent, collectTemporaryModifiers, getSessionCheckRestriction, type SessionState } from "@/modules/session-state";

const defenseLabels = { esquiva: "Esquiva", aparar: "Aparar", fortitude: "Fortitude", resistencia: "Resistência", vontade: "Vontade" };
const defenseTraits = { esquiva: "AGI", aparar: "LUT", fortitude: "VIG", resistencia: "VIG", vontade: "PRO" } as const;

function hasFocus(sheet: CharacterDocument, focus: UltimateEffortFocus) {
  return getPurchasedUltimateEffortFocuses(sheet.advantages).some((entry) =>
    ultimateEffortFocusKey(entry) === ultimateEffortFocusKey(focus),
  );
}

export function executeUltimateEffort(
  encounter: EncounterState, session: SessionState, actorId: string, sheet: CharacterDocument,
  check: { focus: { kind: "aim" } } | { focus: Exclude<UltimateEffortFocus, { kind: "aim" }>; difficulty: number },
): SessionState {
  if (!hasFocus(sheet, check.focus)) throw new Error("A ficha não possui Esforço Supremo para este teste.");
  if (check.focus.kind === "aim") {
    const aim = encounter.participants[actorId]?.aimManeuver;
    if (encounter.activeParticipantId !== actorId || aim?.maintainedRound !== encounter.round || aim.startedRound >= encounter.round)
      throw new Error("Mantenha a Mira no turno após iniciá-la para aprovar este uso.");
    if ((session.participants[actorId]?.heroPoints ?? 0) < 1)
      throw new Error("O personagem não possui Ponto Heroico.");
    const current = session.fortuneScene?.ultimateAim ?? [];
    if (current.some((entry) => entry.actorId === actorId && entry.round === encounter.round))
      throw new Error("Este uso já foi aprovado para o ataque.");
    return { ...session, fortuneScene: {
      ...session.fortuneScene, ultimateAim: [...current, { actorId, round: encounter.round }],
    } };
  }
  if (!("difficulty" in check) || !Number.isSafeInteger(check.difficulty) || check.difficulty < 1 || check.difficulty > 100)
    throw new Error("Informe uma dificuldade inteira entre 1 e 100.");
  const target = { kind: "cd" as const, label: "CD", value: check.difficulty };
  const focus = check.focus;
  let result;
  if (focus.kind === "skill") {
    const request = {
      skillId: focus.skillId, skills: sheet.skills, attributes: sheet.attributes,
      target, session, participantId: actorId,
    };
    if (getCharacterSkillCheckAutomaticFailureDetails(request))
      throw new Error("A habilidade exigida está ausente; o teste não pode ser realizado.");
    const projected = buildCharacterSkillCheckRequest(request);
    result = resolveUltimateEffortCheck({ kind: "pericia", modifiers: projected.modifiers, target });
  } else {
    if (getSessionCheckRestriction(session, actorId, defenseTraits[focus.defense]) === "automatic-failure")
      throw new Error("A defesa escolhida não pode ser usada neste teste.");
    const profile = { attributes: sheet.attributes, defenses: sheet.defenses, session, participantId: actorId };
    const defense = focus.defense === "resistencia" ? projectCharacterToughness({
      ...profile, powers: sheet.powers, advantages: sheet.advantages, powerLevel: sheet.status?.powerLevel,
    }) : projectCharacterDefenses(profile)[focus.defense];
    result = resolveUltimateEffortCheck({
      kind: "salvamento", target,
      modifiers: [{ label: defenseLabels[focus.defense], value: defense.total }, ...collectTemporaryModifiers(session, actorId, "salvamento")],
    });
  }
  const paid = applySessionEvent(session, { type: "spend-hero-point", participantId: actorId, purpose: "ultimate-effort" }).state;
  return { ...paid, fortuneScene: {
    ...paid.fortuneScene,
    lastUltimateCheck: { actorId, focus, total: result.total, difficulty: check.difficulty, outcome: result.outcome },
  } };
}

export function consumeUltimateAim(
  session: SessionState, encounter: EncounterState, actorId: string, sheet: CharacterDocument,
): SessionState | undefined {
  const scene = session.fortuneScene;
  if (!scene?.ultimateAim?.some((entry) => entry.actorId === actorId && entry.round === encounter.round) ||
    !hasFocus(sheet, { kind: "aim" }) ||
    (session.participants[actorId]?.heroPoints ?? 0) < 1) return undefined;
  const paid = applySessionEvent(session, {
    type: "spend-hero-point", participantId: actorId, purpose: "ultimate-effort",
  }).state;
  return { ...paid, fortuneScene: {
    ...scene, ultimateAim: scene.ultimateAim.filter((entry) => entry.actorId !== actorId),
  } };
}
