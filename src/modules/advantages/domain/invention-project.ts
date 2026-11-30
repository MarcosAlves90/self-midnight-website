import {
  createInventionWorkPlan,
  type InventionMethod,
  type InventionWorkPlan,
} from "./invention-work-plan";

export interface InventionProject {
  id: string;
  ownerId: string;
  gmId: string;
  recipe: { id: string; label: string; auditedPowerPointCost: number };
  method: InventionMethod;
  phase: "working" | "appears-designed" | "ready" | "failed" | "spent";
  plan: InventionWorkPlan;
  clock: number;
  flawedDesign: boolean;
  mishapCandidate: boolean;
  usedInScene?: string;
  usedSceneIds?: readonly string[];
}
type ProjectAction =
  | { kind: "complete"; clock: number; total: number; natural?: number }
  | { kind: "prepare-execution"; clock: number; timeRankReduction?: number }
  | { kind: "use"; sceneId: string };

export function startInventionProject(input: {
  id: string;
  ownerId: string;
  gmId: string;
  recipe: InventionProject["recipe"];
  method: InventionMethod;
  rush: boolean;
  clock: number;
  timeRankReduction?: number;
}): { project: InventionProject; heroPointDebit: 0 | 1 } {
  if (
    [
      input.id,
      input.ownerId,
      input.gmId,
      input.recipe.id,
      input.recipe.label,
    ].some((value) => !value.trim()) ||
    !Number.isSafeInteger(input.clock) ||
    input.clock < 0
  )
    throw new Error("Projeto ou relógio inválido.");
  const plan = createInventionWorkPlan({
    method: input.method,
    step: input.rush ? "jury-rig" : "design",
    auditedPowerPointCost: input.recipe.auditedPowerPointCost,
    timeRankReduction: input.timeRankReduction,
  });
  return {
    project: {
      id: input.id,
      ownerId: input.ownerId,
      gmId: input.gmId,
      recipe: { ...input.recipe },
      method: input.method,
      phase: "working",
      plan,
      clock: input.clock,
      flawedDesign: false,
      mishapCandidate: false,
    },
    heroPointDebit: plan.heroPointCost,
  };
}

/** The caller supplies a trusted game clock and server-resolved check. Store only in a private ledger. */
export function applyInventionProjectAction(
  project: InventionProject,
  gmId: string,
  action: ProjectAction,
): InventionProject {
  if (project.gmId !== gmId)
    throw new Error("Só o mestre do projeto pode registrar esta etapa.");
  if (action.kind === "use") {
    if (!action.sceneId.trim()) throw new Error("Cena inválida.");
    if (project.usedInScene === action.sceneId) return project;
    if (project.phase !== "ready")
      throw new Error("O projeto não tem um uso disponível.");
    return {
      ...project,
      phase: project.flawedDesign ? "failed" : "spent",
      usedInScene: action.sceneId,
      usedSceneIds: [action.sceneId],
    };
  }
  if (!Number.isSafeInteger(action.clock) || action.clock < project.clock)
    throw new Error("Relógio do projeto inválido.");
  if (action.kind === "prepare-execution") {
    if (project.phase !== "appears-designed")
      throw new Error("O projeto ainda não foi preparado.");
    return {
      ...project,
      phase: "working",
      clock: action.clock,
      plan: createInventionWorkPlan({
        method: project.method,
        step: "execute",
        auditedPowerPointCost: project.recipe.auditedPowerPointCost,
        timeRankReduction: action.timeRankReduction,
      }),
    };
  }
  if (
    project.phase !== "working" ||
    action.clock - project.clock < project.plan.work.amount
  )
    throw new Error("O tempo de trabalho ainda não foi confirmado.");
  if (
    !Number.isSafeInteger(action.total) ||
    (action.natural !== undefined &&
      (!Number.isSafeInteger(action.natural) ||
        action.natural < 1 ||
        action.natural > 20)) ||
    (!project.plan.routineAllowed && action.natural === undefined)
  )
    throw new Error("Resultado de perícia inválido.");
  const margin = action.total - project.plan.difficulty;
  if (!Number.isSafeInteger(margin))
    throw new Error("Margem de perícia inválida.");
  const seriousFailure = margin <= -11;
  const mishapCandidate =
    project.mishapCandidate || seriousFailure || action.natural === 1;
  if (project.plan.step === "design") {
    // A failed ritual's research is not usable. A badly failed invention can appear correct.
    const hidesFailure = project.method !== "ritualista" && seriousFailure;
    return {
      ...project,
      phase: margin >= 0 || hidesFailure ? "appears-designed" : "failed",
      clock: action.clock,
      flawedDesign: hidesFailure,
      mishapCandidate,
    };
  }
  return {
    ...project,
    phase: margin >= 0 ? "ready" : "failed",
    clock: action.clock,
    mishapCandidate,
  };
}

/** A working device normally burns out after its scene. An additional point
 * restores one more scene, not a retry of a failed design and not a new roll.
 * The caller must bind this to the GM-approved actual scene, obtain the owner's
 * explicit consent, and atomically persist the debit and scene grant.
 */
export function renewInventionUse(
  project: InventionProject,
  input: { ownerId: string; gmId: string; approvedSceneId: string },
): { project: InventionProject; heroPointDebit: 0 | 1 } {
  if (input.ownerId !== project.ownerId || input.gmId !== project.gmId)
    throw new Error(
      "O mestre e o dono do dispositivo devem confirmar o novo uso.",
    );
  const scene = input.approvedSceneId;
  if (!scene || scene.length > 128 || scene !== scene.trim())
    throw new Error("Cena aprovada inválida.");
  if (
    project.method === "ritualista" ||
    project.flawedDesign ||
    project.phase !== "spent"
  )
    throw new Error(
      "Apenas um dispositivo que funcionou pode ganhar um novo uso desta maneira.",
    );
  // An HTTP replay of the currently active grant is inert.
  if (project.usedInScene === scene) return { project, heroPointDebit: 0 };
  const history =
    project.usedSceneIds ?? (project.usedInScene ? [project.usedInScene] : []);
  if (history.includes(scene))
    throw new Error("Esse uso já pertence a uma cena anterior.");
  if (history.length >= 128)
    throw new Error("O registro de cenas deste dispositivo atingiu o limite.");
  return {
    heroPointDebit: 1,
    project: {
      ...project,
      usedInScene: scene,
      usedSceneIds: [...history, scene],
    },
  };
}

export function projectInventionForOwner(
  project: InventionProject,
  viewerId: string,
) {
  if (viewerId !== project.ownerId && viewerId !== project.gmId)
    throw new Error("Projeto não disponível.");
  return {
    id: project.id,
    recipe: { ...project.recipe },
    method: project.method,
    phase: project.phase,
    work: { ...project.plan.work },
    step: project.plan.step,
    ...(project.usedInScene === undefined
      ? {}
      : { usedInScene: project.usedInScene }),
  };
}
