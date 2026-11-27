import type { CharacterDocument } from "@/lib/types/character";
import { canUseCampaignNpcSheet } from "@/modules/campaigns/domain/campaign-npcs";
import type { Campaign } from "@/modules/campaigns";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { getPowerEffectProfile } from "@/modules/powers";
import {
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";

export const THREAT_ROLES = ["villain", "minion", "animal"] as const;
export type ThreatRole = (typeof THREAT_ROLES)[number];
export const OBSTACLE_KINDS = ["challenge", "hazard"] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

export interface NpcTemplateDraft {
  sheetId: string;
  role: ThreatRole;
  animalMinion: boolean;
  estimatedPowerLevel: number | null;
  context: string;
}
export interface NpcTemplate extends NpcTemplateDraft {
  campaignId: string;
  ownerId: string;
  label: string;
  sheetVersion: number;
  usesMinionRules: boolean;
  abilities: readonly { id: string; value: number }[];
  defenses: readonly { id: string; value: number }[];
  powers: readonly string[];
  effects: readonly {
    powerId: string;
    effectId: string;
    label: string;
    rank: number;
  }[];
}
export interface PrepObstacle {
  id: string;
  kind: ObstacleKind;
  label: string;
  check: string;
  difficulty: number;
  trigger: string;
  effect: string;
}
export interface EncounterPrep {
  campaignId: string;
  npcs: readonly { participantId: string; template: NpcTemplate }[];
  obstacles: readonly PrepObstacle[];
}
export type PrepCommand =
  | { action: "save-npc"; campaignId: string; draft: NpcTemplateDraft }
  | {
      action: "link-npc";
      campaignId: string;
      sheetId: string;
      participantId: string;
    }
  | { action: "save-obstacle"; campaignId: string; obstacle: PrepObstacle };

export function canBindPrepToEncounter(
  campaign: Campaign,
  state: EncounterState,
) {
  const roster = Object.values(state.participants).filter(
    (entry) => entry.kind !== "object",
  );
  if (
    roster.some(
      (entry) =>
        entry.npcCampaignId !== undefined &&
        entry.npcCampaignId !== campaign.id,
    )
  )
    return false;
  return roster.some(
    (entry) =>
      entry.characterId &&
      campaign.members.some(
        (member) =>
          member.userId === getEncounterParticipantUserId(entry) &&
          member.characterIds.includes(entry.characterId!),
      ),
  );
}

export function createNpcTemplate(
  campaign: Campaign,
  actorId: string,
  draft: NpcTemplateDraft,
  sheet: CharacterDocument,
): NpcTemplate {
  if (
    sheet.id !== draft.sheetId ||
    !canUseCampaignNpcSheet(campaign, actorId, sheet.userId, sheet.id)
  ) {
    throw new Error(
      "Selecione uma ficha própria e vinculada à campanha que você administra.",
    );
  }
  const defenses = projectCharacterDefenses({
    attributes: sheet.attributes,
    defenses: sheet.defenses,
  });
  return {
    ...draft,
    campaignId: campaign.id,
    ownerId: actorId,
    label: (sheet.identity.heroName || sheet.identity.name || sheet.id).slice(
      0,
      120,
    ),
    sheetVersion: sheet.version,
    usesMinionRules:
      draft.role === "minion" ||
      (draft.role === "animal" && draft.animalMinion),
    abilities: sheet.attributes
      .filter(({ id }) =>
        ["FOR", "VIG", "AGI", "DES", "LUT", "INT", "PRO", "PRE"].includes(id),
      )
      .slice(0, 8)
      .map(({ id, value }) => ({ id, value })),
    defenses: Object.entries(defenses).map(([id, { total }]) => ({
      id,
      value: total,
    })),
    powers: sheet.powers.slice(0, 24).map(({ name }) => name.slice(0, 120)),
    effects: sheet.powers
      .flatMap((power) =>
        (power.effects ?? []).flatMap((effect) => {
          try {
            const profile = getPowerEffectProfile(power, effect.id);
            return [
              {
                powerId: power.id,
                effectId: effect.id,
                label: `${power.name} · ${effect.name}`.slice(0, 120),
                rank: profile.rank,
              },
            ];
          } catch {
            // Legacy/incomplete powers still appear by name, but never claim a rank.
            return [];
          }
        }),
      )
      .slice(0, 20),
  };
}

function upsert<T>(
  entries: readonly T[],
  entry: T,
  same: (value: T) => boolean,
  limit: number,
): readonly T[] {
  if (entries.some(same))
    return entries.map((value) => (same(value) ? entry : value));
  if (entries.length >= limit)
    throw new Error("Limite de itens de preparação do encontro atingido.");
  return [...entries, entry];
}

export function prepareEncounter(
  current: EncounterPrep | undefined,
  campaign: Campaign,
  state: EncounterState,
) {
  if (current && current.campaignId !== campaign.id)
    throw new Error(
      "Este encontro já está vinculado à preparação de outra campanha.",
    );
  if (!canBindPrepToEncounter(campaign, state))
    throw new Error(
      "O encontro precisa ter ficha vinculada à campanha e não pode misturar NPCs de outras campanhas.",
    );
  return current ?? { campaignId: campaign.id, npcs: [], obstacles: [] };
}

export function attachNpcToPrep(
  prep: EncounterPrep,
  campaign: Campaign,
  state: EncounterState,
  actorId: string,
  participantId: string,
  template: NpcTemplate,
) {
  const participant = Object.hasOwn(state.participants, participantId)
    ? state.participants[participantId]
    : undefined;
  if (
    !participant ||
    participant.kind === "object" ||
    participant.npcCampaignId !== prep.campaignId ||
    template.campaignId !== prep.campaignId ||
    participant.characterId !== template.sheetId ||
    getEncounterParticipantUserId(participant) !== actorId ||
    !canUseCampaignNpcSheet(
      campaign,
      actorId,
      template.ownerId,
      template.sheetId,
    )
  ) {
    throw new Error(
      "O alvo precisa ser o NPC desta ficha e campanha, já incluído pelo fluxo de NPC do Encontro.",
    );
  }
  return {
    ...prep,
    npcs: upsert(
      prep.npcs,
      { participantId, template },
      (entry) => entry.participantId === participantId,
      16,
    ),
  };
}

export function saveObstacleToPrep(
  prep: EncounterPrep,
  obstacle: PrepObstacle,
) {
  return {
    ...prep,
    obstacles: upsert(
      prep.obstacles,
      obstacle,
      (entry) => entry.id === obstacle.id,
      24,
    ),
  };
}

function fields(value: unknown, keys: readonly string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Entrada de preparação inválida.");
  const entry = value as Record<string, unknown>;
  if (
    Object.keys(entry).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(entry, key))
  )
    throw new Error("A preparação contém campos não permitidos.");
  return entry;
}
function text(value: unknown, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.length > limit)
    throw new Error("Informe um texto válido para a preparação.");
  return value.trim();
}
function identifier(value: unknown) {
  const id = text(value, 250);
  if (id.includes("/") || id === "." || id === "..")
    throw new Error("Identificador inválido.");
  return id;
}
function numberIn(value: unknown, max: number) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > max
  )
    throw new Error("Graduação ou dificuldade inválida.");
  return value;
}
export function parsePrepCommand(value: unknown): PrepCommand {
  const action =
    value && typeof value === "object" && "action" in value
      ? value.action
      : null;
  if (action === "save-npc") {
    const input = fields(value, ["action", "campaignId", "draft"]);
    const draft = fields(input.draft, [
      "sheetId",
      "role",
      "estimatedPowerLevel",
      "animalMinion",
      "context",
    ]);
    const role = THREAT_ROLES.find((entry) => entry === draft.role);
    if (
      !role ||
      typeof draft.animalMinion !== "boolean" ||
      (role !== "animal" && draft.animalMinion)
    )
      throw new Error("Papel do NPC inválido.");
    return {
      action,
      campaignId: identifier(input.campaignId),
      draft: {
        sheetId: identifier(draft.sheetId),
        role,
        context: text(draft.context, 2000),
        estimatedPowerLevel:
          draft.estimatedPowerLevel === null
            ? null
            : numberIn(draft.estimatedPowerLevel, 50),
        animalMinion: draft.animalMinion,
      },
    };
  }
  if (action === "link-npc") {
    const input = fields(value, [
      "action",
      "campaignId",
      "sheetId",
      "participantId",
    ]);
    return {
      action,
      campaignId: identifier(input.campaignId),
      sheetId: identifier(input.sheetId),
      participantId: identifier(input.participantId),
    };
  }
  if (action === "save-obstacle") {
    const input = fields(value, ["action", "campaignId", "obstacle"]);
    const obstacle = fields(input.obstacle, [
      "id",
      "kind",
      "label",
      "check",
      "difficulty",
      "trigger",
      "effect",
    ]);
    const kind = OBSTACLE_KINDS.find((entry) => entry === obstacle.kind);
    if (!kind) throw new Error("Tipo de obstáculo inválido.");
    return {
      action,
      campaignId: identifier(input.campaignId),
      obstacle: {
        id: identifier(obstacle.id),
        kind,
        label: text(obstacle.label, 100),
        check: text(obstacle.check, 120),
        difficulty: numberIn(obstacle.difficulty, 100),
        trigger: text(obstacle.trigger, 1200),
        effect: text(obstacle.effect, 2000),
      },
    };
  }
  throw new Error("Comando de preparação desconhecido.");
}
