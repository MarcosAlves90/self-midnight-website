import type { CharacterDocument } from "@/lib/types/character";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { hasPositiveAdvantage } from "@/modules/advantages";
import {
  applyInventionProjectAction,
  renewInventionUse,
  startInventionProject,
  type InventionProject,
} from "@/modules/advantages/domain/invention-project";
import type { InventionMethod } from "@/modules/advantages/domain/invention-work-plan";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { Power } from "@/modules/powers/domain/types";
import { calculatePowerCostDomain } from "@/modules/powers/domain/power-cost";
import {
  getPowerLimitEvaluations,
  getPowerReactionActionViolations,
  getPowerReactionTriggerViolations,
} from "@/modules/powers/domain/power-validation";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import {
  resolveCharacterRoutineSkillCheckOutcome,
  resolveCharacterSkillCheckOutcome,
  type CharacterSkillCheckRequest,
} from "@/modules/skill-resolution";

export interface InventionContext {
  encounter: EncounterState;
  session: SessionState;
  actorId: string;
  sheet: CharacterDocument;
  gmId: string;
  actorUid: string;
  /** Derived from the server's current scene, not the request body. */
  sceneId: string;
  /** Optional GM-library build loaded and bound by the server, never raw input. */
  recipeTemplate?: Power;
}

export type InventionApplicationAction =
  | {
      action: "design";
      id: string;
      powerId: string;
      method: InventionMethod;
      clock: number;
      timeRankReduction?: number;
      approvedAttackBonuses?: Readonly<Record<string, number>>;
    }
  | {
      action: "approve-rush";
      id: string;
      powerId: string;
      method: InventionMethod;
      clock: number;
      approvedAttackBonuses?: Readonly<Record<string, number>>;
    }
  | { action: "accept-rush" }
  | { action: "complete"; clock: number; rollMode: "routine" | "rolled" }
  | { action: "prepare-execution"; clock: number; timeRankReduction?: number }
  | { action: "use" }
  | { action: "approve-renew" }
  | { action: "accept-renew" };

export type InventionLedger = {
  actorId: string;
  sheetId: string;
  sceneId: string;
  /** Approved effects frozen at project creation; no image or free-text notes. */
  build: Pick<
    Power,
    | "id"
    | "name"
    | "effects"
    | "modifiers"
    | "effectOptions"
    | "rank"
    | "descriptors"
  >;
} & (
  | { status: "rush-offer"; project: InventionProject }
  | { status: "active"; project: InventionProject; nextSceneApproval?: string }
);

function gmOnly(ctx: InventionContext) {
  if (!ctx.gmId || ctx.actorUid !== ctx.gmId)
    throw new Error("Esta etapa pertence ao mestre.");
}

function ownerOnly(ctx: InventionContext) {
  if (ctx.actorUid !== ctx.sheet.userId)
    throw new Error("Apenas o dono da ficha pode autorizar o gasto.");
}

function assertLiveActor(ctx: InventionContext) {
  const { encounter, session, actorId, sheet } = ctx;
  const actor = Object.hasOwn(encounter.participants, actorId)
    ? encounter.participants[actorId]
    : undefined;
  if (
    !ctx.gmId ||
    !ctx.sceneId ||
    !actor?.characterId ||
    actor.kind === "object" ||
    actor.characterId !== sheet.id ||
    getEncounterParticipantUserId(actor) !== sheet.userId ||
    session.participants[actorId]?.kind !== "character"
  )
    throw new Error("Invenção exige a ficha real do participante.");
}

function skillFor(sheet: CharacterDocument, method: InventionMethod) {
  if (method === "inventor")
    return (
      sheet.skills.find(({ id }) => id === "TECNOLOGIA") ??
      INITIAL_SKILLS.find(({ id }) => id === "TECNOLOGIA")
    );
  return sheet.skills.find(
    ({ parentId, specialization }) =>
      parentId === "ESPECIALIDADE" &&
      (specialization?.trim().toLowerCase() === "magia" ||
        specialization?.trim().toLowerCase() === "magic"),
  );
}

/** The GM supplies only the attack-side values the normal build validator
 * cannot derive. Costs are never supplied by clients.
 */
function auditRecipe(
  ctx: InventionContext,
  powerId: string,
  approvedAttackBonuses: Readonly<Record<string, number>>,
) {
  const power =
    ctx.recipeTemplate?.id === powerId
      ? ctx.recipeTemplate
      : ctx.sheet.powers.find(({ id }) => id === powerId);
  const level = ctx.sheet.status.powerLevel;
  if (
    !power ||
    !Number.isSafeInteger(level) ||
    level < 1 ||
    !power.effects.length ||
    power.alternatives?.length ||
    getPowerReactionActionViolations(power).length ||
    getPowerReactionTriggerViolations(power).length
  )
    throw new Error(
      "Escolha uma configuração de poder válida, sem arranjos alternativos.",
    );
  const evaluations = getPowerLimitEvaluations(power, level);
  for (const item of evaluations) {
    if (!Number.isSafeInteger(item.rank) || item.rank < 1)
      throw new Error("A graduação auditada do efeito não é válida.");
    if (item.status === "exceeded")
      throw new Error("O efeito excede o limite de nível da série.");
    const area = power.modifiers.some((modifier) => {
      const targets = modifier.appliesTo ?? modifier.modifier.appliesTo;
      return (
        modifier.modifierId === "area" &&
        (!targets?.length || targets.includes(item.effectId))
      );
    });
    if (item.status === "not-evaluable" && area && item.rank > level) {
      throw new Error("O efeito de Área excede o limite de nível da série.");
    }
    if (item.status === "not-evaluable" && !area) {
      const bonus = Object.hasOwn(approvedAttackBonuses, item.effectId)
        ? approvedAttackBonuses[item.effectId]
        : undefined;
      if (
        !Number.isSafeInteger(bonus) ||
        bonus === undefined ||
        item.rank + bonus > 2 * level
      )
        throw new Error(
          "O mestre deve validar o bônus de ataque mais a graduação no limite de NP.",
        );
    }
  }
  const cost = calculatePowerCostDomain(
    power.effects,
    power.modifiers,
    power.effectOptions ?? {},
    power.rank,
    false,
  );
  if (!Number.isSafeInteger(cost) || cost < 1)
    throw new Error("O custo em pontos de poder não pôde ser auditado.");
  const { id, name, effects, modifiers, effectOptions, rank, descriptors } =
    power;
  const build = structuredClone({
    id,
    name,
    effects,
    modifiers,
    ...(effectOptions === undefined ? {} : { effectOptions }),
    rank,
    descriptors,
  });
  return { recipe: { id, label: name, auditedPowerPointCost: cost }, build };
}

function complete(
  ctx: InventionContext,
  project: InventionProject,
  action: Extract<InventionApplicationAction, { action: "complete" }>,
  rollD20: D20Roller,
) {
  if (
    project.phase !== "working" ||
    !Number.isSafeInteger(action.clock) ||
    action.clock - project.clock < project.plan.work.amount
  )
    throw new Error("O tempo de trabalho ainda não foi confirmado.");
  const routine = action.rollMode === "routine";
  if (routine && !project.plan.routineAllowed)
    throw new Error("Ação improvisada não admite teste de rotina.");
  const skill = skillFor(ctx.sheet, project.method);
  if (!skill)
    throw new Error("Treine Especialidade: Magia para realizar este projeto.");
  const request: CharacterSkillCheckRequest = {
    skillId: skill.id,
    skills: [skill],
    attributes: ctx.sheet.attributes,
    advantages: ctx.sheet.advantages,
    target: {
      kind: "cd",
      label: "CD de criação",
      value: project.plan.difficulty,
    },
    participantId: ctx.actorId,
    session: ctx.session,
    modifiers:
      project.plan.circumstancePenalty === 0
        ? []
        : [
            {
              label: "Redução do tempo de trabalho",
              value: project.plan.circumstancePenalty,
            },
          ],
  };
  const resolved = routine
    ? resolveCharacterRoutineSkillCheckOutcome(request)
    : resolveCharacterSkillCheckOutcome(request, rollD20);
  if (resolved.kind !== "resolved")
    throw new Error("O personagem não pode realizar este teste.");
  const { check } = resolved.result.skill;
  if (routine && check.outcome !== "success")
    throw new Error("O bônus de rotina não atinge a CD. Faça o teste rolado.");
  return applyInventionProjectAction(project, ctx.gmId, {
    kind: "complete",
    clock: action.clock,
    total: check.total,
    ...(routine ? {} : { natural: check.request.d20 }),
  });
}

export function applyInventionCommand(
  ctx: InventionContext,
  row: InventionLedger | null,
  command: InventionApplicationAction,
  rollD20: D20Roller,
): { ledger: InventionLedger; session: SessionState } {
  assertLiveActor(ctx);
  assertEncounterMutationAllowed(ctx.encounter);
  if (command.action === "accept-rush" || command.action === "accept-renew")
    ownerOnly(ctx);
  else gmOnly(ctx);

  if (command.action === "design" || command.action === "approve-rush") {
    if (row) throw new Error("Este personagem já tem um projeto registrado.");
    if (!hasPositiveAdvantage(ctx.sheet.advantages, command.method))
      throw new Error("A ficha não possui a vantagem de criação escolhida.");
    const rush = command.action === "approve-rush";
    if (rush && !ctx.encounter.started)
      throw new Error("Improvisação exige um encontro iniciado.");
    const { recipe, build } = auditRecipe(
      ctx,
      command.powerId,
      command.approvedAttackBonuses ?? {},
    );
    const { project } = startInventionProject({
      id: command.id,
      ownerId: ctx.sheet.userId,
      gmId: ctx.gmId,
      recipe,
      method: command.method,
      rush,
      clock: command.clock,
      ...(!rush && command.timeRankReduction !== undefined
        ? { timeRankReduction: command.timeRankReduction }
        : {}),
    });
    return {
      ledger: {
        actorId: ctx.actorId,
        sheetId: ctx.sheet.id,
        build,
        sceneId: ctx.sceneId,
        status: rush ? "rush-offer" : "active",
        project,
      },
      session: ctx.session,
    };
  }

  if (
    !row ||
    row.actorId !== ctx.actorId ||
    row.sheetId !== ctx.sheet.id ||
    row.project.ownerId !== ctx.sheet.userId ||
    row.project.gmId !== ctx.gmId
  )
    throw new Error("Projeto indisponível para esta ficha.");
  if (!hasPositiveAdvantage(ctx.sheet.advantages, row.project.method))
    throw new Error("A ficha perdeu a vantagem necessária para este projeto.");
  if (command.action === "accept-rush") {
    if (
      row.sceneId !== ctx.sceneId ||
      row.project.plan.step !== "jury-rig" ||
      (row.status === "active" && row.project.plan.heroPointCost !== 1)
    )
      throw new Error("Não há improvisação aprovada nesta cena.");
    if (row.status === "active") return { ledger: row, session: ctx.session };
    const session = applySessionEvent(ctx.session, {
      type: "spend-hero-point",
      participantId: ctx.actorId,
      purpose: "invention",
    }).state;
    return {
      ledger: {
        ...row,
        status: "active",
        project: { ...row.project, clock: ctx.encounter.round },
      },
      session,
    };
  }
  if (row.status !== "active")
    throw new Error("O projeto aguarda autorização do dono.");
  let project = row.project;
  let session = ctx.session;
  if (command.action === "complete") {
    if (
      project.plan.work.unit === "rounds" &&
      (row.sceneId !== ctx.sceneId || command.clock !== ctx.encounter.round)
    )
      throw new Error(
        "A improvisação usa as rodadas do encontro em andamento.",
      );
    project = complete(ctx, project, command, rollD20);
  } else if (command.action === "prepare-execution") {
    project = applyInventionProjectAction(project, ctx.gmId, {
      kind: "prepare-execution",
      clock: command.clock,
      timeRankReduction: command.timeRankReduction,
    });
  } else if (command.action === "use") {
    project = applyInventionProjectAction(project, ctx.gmId, {
      kind: "use",
      sceneId: ctx.sceneId,
    });
  } else if (command.action === "approve-renew") {
    const proposal = renewInventionUse(project, {
      ownerId: ctx.sheet.userId,
      gmId: ctx.gmId,
      approvedSceneId: ctx.sceneId,
    });
    if (proposal.heroPointDebit !== 1)
      throw new Error("O dispositivo já foi usado nesta cena.");
    return { ledger: { ...row, nextSceneApproval: ctx.sceneId }, session };
  } else if (command.action === "accept-renew") {
    if (
      row.nextSceneApproval !== ctx.sceneId &&
      project.usedInScene !== ctx.sceneId
    )
      throw new Error("O mestre não aprovou o novo uso nesta cena.");
    const renewed = renewInventionUse(project, {
      ownerId: ctx.sheet.userId,
      gmId: ctx.gmId,
      approvedSceneId: ctx.sceneId,
    });
    if (renewed.heroPointDebit === 0) return { ledger: row, session };
    session = applySessionEvent(ctx.session, {
      type: "spend-hero-point",
      participantId: ctx.actorId,
      purpose: "invention",
    }).state;
    const { nextSceneApproval: _approval, ...rest } = row;
    return { ledger: { ...rest, project: renewed.project }, session };
  }
  return { ledger: { ...row, project }, session };
}
