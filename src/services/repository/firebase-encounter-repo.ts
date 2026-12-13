"use client";

import { tabletopGmTurnVersionHeader } from "@/lib/tabletop-gm-turn-request";
import type { EncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import type { SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import type { SensoryReceiptView } from "@/modules/encounter-session-state/application/sensory-private-receipt";

import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import type { EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";

import type { FortuneCommand, FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import type { EncounterArrayInput, EncounterArrayOptions } from "@/modules/power-uses/domain/encounter-array-selection";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import type { DemoralizeInput } from "@/modules/encounter-session-state";

import type {
  ComplicationProposal,
  ComplicationProposalCommand,
  ComplicationProposalInbox,
} from "@/modules/encounter-session-state/application/complication-proposals";
import { doc, onSnapshot } from "firebase/firestore";
import { watchDiscoveredTables } from "./discovered-tables-watch";
import { getAuth } from "firebase/auth";
import { db } from "@/lib/firebase";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { StandUpCheckSummary } from "@/modules/encounter-session-state";
import {
  getCharacterAssetOperationalProfileViolations,
  type EquipmentVehicleProfile,
} from "@/modules/character-assets";
import {
  type CreateEncounterInput,
  type DuplicateEncounterInput,
  type EncounterCureExecution,
  type EncounterCureOptions,
  type EncounterAfflictionAttackExecution,
  type EncounterAfflictionAttackOptions,
  type EncounterCharacterOption,
  type EncounterVehicleOption,
  type EncounterComplicationExecution,
  type EncounterComplicationOptions,
  type EncounterHeroPointGrantExecution,
  type EncounterDamageAttackOptions,
  type EncounterDamageExecution,
  type EncounterDocument,
  type EncounterNaturalDamageRecoveryExecution,
  type EncounterNaturalDamageRecoveryOptions,
  type EncounterStandUpExecution,
  type EncounterRepository,
  type EncounterNullifyAttackExecution,
  type EncounterNullifyAttackOptions,
  type EncounterNullifyAreaExecution,
  type EncounterNullifyAreaOptions,
  type EncounterNullifySimultaneousExecution,
  type EncounterNullifySimultaneousOptions,
  type EncounterUnsubscribe,
  type ExecuteEncounterAfflictionInput,
  type ExecuteEncounterCureInput,
  type ExecuteEncounterDamageInput,
  type ExecuteEncounterNaturalDamageRecoveryInput,
  type ExecuteEncounterComplicationInput,
  type ExecuteEncounterHeroPointGrantInput,
  type ExecuteEncounterNullifyInput,
  type ExecuteEncounterNullifyAreaInput,
  type ExecuteEncounterNullifySimultaneousInput,
  type EncounterTeamAfflictionAttackExecution,
  type EncounterTeamAfflictionAttackOptions,
  type ExecuteEncounterTeamAfflictionInput,
  type EncounterTeamDamageAttackExecution,
  type EncounterTeamDamageAttackOptions,
  type ExecuteEncounterTeamDamageInput,
  type EncounterTeamWeakenAttackExecution,
  type EncounterTeamWeakenAttackOptions,
  type ExecuteEncounterTeamWeakenInput,
  type EncounterWeakenAttackExecution,
  type EncounterWeakenAttackOptions,
  type ExecuteEncounterWeakenInput,
} from "./encounter-repo";
import type { ComplicationOccurrence } from "@/modules/session-state";
import type { HeroPointGrantOccurrence } from "@/modules/session-state/domain/types";

const ENCOUNTERS_COLLECTION = "encounters";

function parseVehicleOption(value: unknown): EncounterVehicleOption {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Veículo disponível inválido");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    candidate.id.trim() === "" ||
    typeof candidate.label !== "string" ||
    candidate.label.trim() === "" ||
    !candidate.profile ||
    typeof candidate.profile !== "object" ||
    Array.isArray(candidate.profile)
  ) {
    throw new Error("Veículo disponível inválido");
  }
  const profile = candidate.profile as EquipmentVehicleProfile;
  if (profile.kind !== "vehicle") {
    throw new Error("Veículo disponível inválido");
  }
  const violation = getCharacterAssetOperationalProfileViolations(
    { kind: "equipment", profile },
    "vehicle",
  ).find((item) => item.severity === "error");
  if (violation) throw new Error("Veículo disponível inválido");
  return {
    id: candidate.id,
    label: candidate.label,
    profile,
  };
}

function mapDocument(
  id: string,
  data: Record<string, unknown>,
): EncounterDocument {
  const createdAt = data.createdAt;
  const updatedAt = data.updatedAt;
  return {
    id,
    adminId: String(data.adminId ?? ""),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value): value is string => typeof value === "string",
        )
      : [],
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
    ...(data.tabletop === true && data.hiddenFromOtherAdmins === true ? { hiddenFromOtherAdmins: true as const } : {}),
    state: data.state as EncounterDocument["state"],
    ...(data.session === undefined
      ? {}
      : { session: data.session as EncounterDocument["session"] }),
    status: data.status === "ended" ? "ended" : "active",
    ...(data.vehicleCollisionLedger &&
    typeof data.vehicleCollisionLedger === "object" &&
    !Array.isArray(data.vehicleCollisionLedger)
      ? {
          vehicleCollisionLedger:
            data.vehicleCollisionLedger as EncounterDocument["vehicleCollisionLedger"],
        }
      : {}),
    version: Number(data.version ?? 1),
    createdAt:
      createdAt && typeof createdAt === "object" && "toDate" in createdAt
        ? (createdAt as { toDate: () => Date }).toDate()
        : new Date(String(createdAt ?? Date.now())),
    updatedAt:
      updatedAt && typeof updatedAt === "object" && "toDate" in updatedAt
        ? (updatedAt as { toDate: () => Date }).toDate()
        : new Date(String(updatedAt ?? Date.now())),
  };
}

function mapResponse(value: unknown): EncounterDocument {
  if (!value || typeof value !== "object") {
    throw new Error("resposta de encontro inválida");
  }
  const document = value as Record<string, unknown>;
  return mapDocument(String(document.id ?? ""), document);
}

function parseStandUpCheck(value: unknown): StandUpCheckSummary | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("resultado do teste para ficar de pé é inválido");
  }
  const result = value as Record<string, unknown>;
  if (
    (result.outcome !== "success" && result.outcome !== "failure") ||
    result.difficultyClass !== 20 ||
    typeof result.explanation !== "string"
  ) {
    throw new Error("resultado do teste para ficar de pé é inválido");
  }
  if (result.automaticFailure === true) {
    if (
      result.outcome !== "failure" ||
      result.d20 !== undefined ||
      result.modifierTotal !== undefined ||
      result.total !== undefined
    ) {
      throw new Error("falha automática de Acrobacia é inválida");
    }
    return {
      outcome: "failure",
      difficultyClass: 20,
      automaticFailure: true,
      explanation: result.explanation,
    };
  }
  if (
    result.automaticFailure !== undefined ||
    typeof result.d20 !== "number" ||
    !Number.isInteger(result.d20) ||
    (result.d20 as number) < 1 ||
    (result.d20 as number) > 20 ||
    typeof result.modifierTotal !== "number" ||
    !Number.isInteger(result.modifierTotal) ||
    typeof result.total !== "number" ||
    !Number.isInteger(result.total)
  ) {
    throw new Error("resultado do teste para ficar de pé é inválido");
  }
  const d20 = result.d20 as number;
  const modifierTotal = result.modifierTotal as number;
  const total = result.total as number;
  const expectedOutcome = total >= 20 ? "success" : "failure";
  if (d20 + modifierTotal !== total || result.outcome !== expectedOutcome) {
    throw new Error("resultado do teste para ficar de pé é inválido");
  }
  return {
    outcome: result.outcome,
    difficultyClass: 20,
    d20,
    modifierTotal,
    total,
    explanation: result.explanation,
  };
}

function parseComplicationOccurrence(value: unknown): ComplicationOccurrence {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Ocorrência de complicação inválida");
  }
  const occurrence = value as Record<string, unknown>;
  const textFields = [
    "id",
    "sceneId",
    "participantId",
    "complicationId",
    "complicationName",
    "complicationDescription",
    "description",
  ] as const;
  if (
    textFields.some(
      (field) =>
        typeof occurrence[field] !== "string" ||
        (occurrence[field] as string).trim() === "",
    ) ||
    typeof occurrence.heroPointAwarded !== "boolean" ||
    (occurrence.heroPointAwardReason !== undefined &&
      (typeof occurrence.heroPointAwardReason !== "string" ||
        occurrence.heroPointAwardReason.trim() === "" ||
        occurrence.heroPointAwarded !== true))
  ) {
    throw new Error("Ocorrência de complicação inválida");
  }
  return {
    id: occurrence.id as string,
    sceneId: occurrence.sceneId as string,
    participantId: occurrence.participantId as string,
    complicationId: occurrence.complicationId as string,
    complicationName: occurrence.complicationName as string,
    complicationDescription: occurrence.complicationDescription as string,
    description: occurrence.description as string,
    heroPointAwarded: occurrence.heroPointAwarded as boolean,
    ...(occurrence.heroPointAwardReason === undefined
      ? {}
      : { heroPointAwardReason: occurrence.heroPointAwardReason as string }),
  };
}

function parseHeroPointGrantOccurrence(
  value: unknown,
): HeroPointGrantOccurrence {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Concessão de Hero Point inválida");
  }
  const grant = value as Record<string, unknown>;
  if (
    typeof grant.id !== "string" ||
    grant.id.trim() === "" ||
    typeof grant.participantId !== "string" ||
    grant.participantId.trim() === "" ||
    (grant.source !== "act-of-heroism" && grant.source !== "roleplaying") ||
    typeof grant.reason !== "string" ||
    grant.reason.trim() === ""
  ) {
    throw new Error("Concessão de Hero Point inválida");
  }
  return {
    id: grant.id,
    participantId: grant.participantId,
    source: grant.source,
    reason: grant.reason,
  };
}

export class FirebaseEncounterRepository implements EncounterRepository {
  constructor(
    public readonly userId: string,
    public readonly isAdministrator: boolean,
  ) {}

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const token = await getAuth().currentUser?.getIdToken();
    if (!token) throw new Error("Usuário não autenticado");

    const auditedCommand = init.method === "POST" &&
      /\/(damage|affliction|weaken|team-damage|team-affliction|team-weaken|nullify|nullify-area|nullify-simultaneous|cure|demoralize|linked-offense|interpose|recover-damage|map-art|layer-order|canvas-groups|dynamic-arrays|devices|fortune|complications|countering|sensory|environmental-hazards|information-opportunities|hero-point-grants|hero-point-adjudications|assessments|complication-proposals|gm-prep|inventions|tabletop\/accounts)$/.test(path);
    const commandId = auditedCommand ? globalThis.crypto?.randomUUID?.() : undefined;
    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(commandId ? { "x-midnight-command-id": commandId } : {}),
        ...(init.headers ?? {}),
      },
    });
    const body = (await response.json()) as Record<string, unknown> & {
      message?: string;
    };
    if (!response.ok) {
      throw new Error(body.message || "Falha ao atualizar o encontro");
    }
    return body as T;
  }

  async createEncounter(
    input: CreateEncounterInput,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>("/api/encounters", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return mapResponse(body.encounter);
  }

  async updateTabletop(encounterId: string, command: import("./encounter-repo").TabletopCommand): Promise<EncounterDocument> {
    const commandId = globalThis.crypto?.randomUUID?.();
    const { encounter } = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/tabletop`,
      { method: "POST", body: JSON.stringify(command), ...(commandId ? { headers: { "x-midnight-command-id": commandId } } : {}) },
    );
    return mapResponse(encounter);
  }

  async listTabletopGuests(encounterId: string): Promise<import("./encounter-repo").TabletopGuest[]> {
    const { guests } = await this.request<{ guests: import("./encounter-repo").TabletopGuest[] }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/tabletop`,
      { method: "GET", cache: "no-store" },
    );
    return guests;
  }

  async listTabletopSheetOffers(encounterId: string): Promise<import("./encounter-repo").TabletopSheetOffer[]> {
    const { offers } = await this.request<{ offers: import("./encounter-repo").TabletopSheetOffer[] }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/tabletop?sheets=1`,
      { method: "GET", cache: "no-store" },
    );
    return offers;
  }

  async duplicateEncounter(
    encounterId: string,
    input: DuplicateEncounterInput,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/duplicate`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
    return mapResponse(body.encounter);
  }

  async listAvailableCharacters(
    userId: string,
  ): Promise<EncounterCharacterOption[]> {
    if (!this.isAdministrator && userId !== this.userId) {
      throw new Error(
        "Somente administradores podem consultar fichas do encontro",
      );
    }
    if (!userId.trim()) {
      throw new Error("Usuário do participante é obrigatório");
    }

    const body = await this.request<{ characters: unknown }>(
      `/api/encounters?userId=${encodeURIComponent(userId)}`,
      { method: "GET" },
    );
    if (!Array.isArray(body.characters)) {
      throw new Error("Resposta de fichas do encontro inválida");
    }

    return body.characters.map((value) => {
      if (!value || typeof value !== "object") {
        throw new Error("Ficha disponível inválida");
      }
      const candidate = value as Record<string, unknown>;
      if (
        typeof candidate.id !== "string" ||
        candidate.id.trim() === "" ||
        typeof candidate.userId !== "string" ||
        candidate.userId !== userId ||
        typeof candidate.label !== "string" ||
        candidate.label.trim() === ""
      ) {
        throw new Error("Ficha disponível inválida");
      }
      const vehicles = candidate.vehicles;
      if (vehicles !== undefined && !Array.isArray(vehicles)) {
        throw new Error("Veículos disponíveis inválidos");
      }
      const npcCampaigns = candidate.npcCampaigns;
      if (npcCampaigns !== undefined && !Array.isArray(npcCampaigns)) {
        throw new Error("Campanhas disponíveis para NPC inválidas");
      }
      const parsedNpcCampaigns = (npcCampaigns ?? []).map((value: unknown) => {
        if (value === null || typeof value !== "object") {
          throw new Error("Campanha disponível para NPC inválida");
        }
        const campaign = value as Record<string, unknown>;
        if (
          typeof campaign.id !== "string" ||
          !campaign.id.trim() ||
          typeof campaign.name !== "string" ||
          !campaign.name.trim()
        ) {
          throw new Error("Campanha disponível para NPC inválida");
        }
        return { id: campaign.id, name: campaign.name };
      });
      return {
        id: candidate.id,
        userId: candidate.userId,
        label: candidate.label,
        ...(typeof candidate.portrait === "string" ? { portrait: candidate.portrait } : {}),
        ...(parsedNpcCampaigns.length === 0
          ? {}
          : { npcCampaigns: parsedNpcCampaigns }),
        vehicles: (vehicles ?? []).map(parseVehicleOption),
      };
    });
  }

  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    onError?: (error: Error) => void,
  ): EncounterUnsubscribe {
    let generation = 0;
    let lastVisible: EncounterDocument[] = [];
    const unsubscribe = watchDiscoveredTables<EncounterDocument>({
      discover: async (signal) => {
        const result = await this.request<{ tableIds: unknown }>("/api/encounters/discovery", {
          method: "GET", cache: "no-store", signal,
        });
        if (!Array.isArray(result.tableIds) ||
            result.tableIds.some(id => typeof id !== "string" || !id || id.includes("/"))) {
          throw new Error("Não foi possível listar as mesas.");
        }
        return result.tableIds;
      },
      watch: (id, change, unavailable) => onSnapshot(
        doc(db, ENCOUNTERS_COLLECTION, id),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          if (!snapshot.exists()) { unavailable(); return; }
          const document = mapDocument(snapshot.id, snapshot.data());
          if (document.tabletop && document.hiddenFromOtherAdmins && this.isAdministrator &&
              document.adminId !== this.userId) {
            unavailable();
            return;
          }
          change(document.status === "active" ? document : null);
        },
        unavailable,
      ),
      update: (documents) => {
        documents = documents.toSorted((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());
        const id = ++generation;
        const hasActiveTraits = (document: EncounterDocument) => Object.values(document.session?.participants ?? {})
          .some((participant) => participant.activeEnhancedTraits?.length);
        if (!documents.some(hasActiveTraits)) {
          lastVisible = documents;
          callback(documents);
          return;
        }
        const previous = new Map(lastVisible.map(document => [document.id, document]));
        // Keep validated content for retained tables while the new revision
        // validates, but never retain a table removed by the access snapshot.
        lastVisible = documents.flatMap(document => {
          if (!hasActiveTraits(document)) return [document];
          const safe = previous.get(document.id);
          return safe ? [safe] : [];
        });
        callback(lastVisible);
        void Promise.all(documents.map(async (document) => {
          if (!hasActiveTraits(document)) return document;
          try {
            const response = await this.request<{ encounter: unknown }>(
              `/api/encounters/${encodeURIComponent(document.id)}/events`, { method: "GET", cache: "no-store" },
            );
            return mapResponse(response.encounter);
          } catch {
            return null;
          }
        })).then((validated) => {
          if (generation !== id) return;
          lastVisible = validated.filter(
            (document): document is EncounterDocument => document !== null && document.status === "active",
          );
          callback(lastVisible);
        });
      },
      error: onError,
    });
    return () => { generation += 1; unsubscribe(); };
  }
  async applyEvent(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterDocument> {
    const result = await this.applyEventWithResult(encounterId, event);
    return result.check === undefined
      ? result.encounter
      : { ...result.encounter, standUpCheck: result.check };
  }

  private async applyEventWithResult(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterStandUpExecution> {
    const commandId = globalThis.crypto?.randomUUID?.();
    const body = await this.request<{
      encounter: unknown;
      standUpCheck?: unknown;
      equipmentRepairAttempt?: import("@/modules/equipment-repair/application/attempt-equipment-repair").EquipmentRepairAttemptSummary;
    }>(`/api/encounters/${encodeURIComponent(encounterId)}/events`, {
      method: "POST",
      ...(commandId ? { headers: { "x-midnight-command-id": commandId } } : {}),
      body: JSON.stringify({ event }),
    });
    const response: EncounterStandUpExecution = {
      encounter: mapResponse(body.encounter),
    };
    if (event.type === "attempt-equipment-repair" && body.equipmentRepairAttempt)
      response.encounter.equipmentRepairAttempt = body.equipmentRepairAttempt;
    const check = parseStandUpCheck(body.standUpCheck);
    return check === undefined ? response : { ...response, check };
  }

  async listNaturalDamageRecoveryOptions(
    encounterId: string,
  ): Promise<EncounterNaturalDamageRecoveryOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/recover-damage`,
      { method: "GET" },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de recuperação natural de Dano inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (!Array.isArray(options.targets)) {
      throw new Error("Resposta de recuperação natural de Dano inválida");
    }
    return options as unknown as EncounterNaturalDamageRecoveryOptions;
  }

  async executeNaturalDamageRecovery(
    encounterId: string,
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ): Promise<EncounterNaturalDamageRecoveryExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/recover-damage`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de recuperação natural de Dano inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary:
        body.summary as EncounterNaturalDamageRecoveryExecution["summary"],
    };
  }

  async listComplicationProposals(
    encounterId: string,
  ): Promise<ComplicationProposalInbox> {
    const { inbox } = await this.request<{ inbox: ComplicationProposalInbox }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/complication-proposals`,
      { method: "GET" },
    );
    if (
      !inbox ||
      typeof inbox.canReview !== "boolean" ||
      !Array.isArray(inbox.targets) ||
      !Array.isArray(inbox.proposals)
    ) {
      throw new Error("Resposta de sugestões inválida.");
    }
    return inbox;
  }

  async applyComplicationProposal(
    encounterId: string,
    input: ComplicationProposalCommand,
  ): Promise<ComplicationProposal> {
    const { proposal } = await this.request<{ proposal: ComplicationProposal }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/complication-proposals`,
      { method: "POST", body: JSON.stringify(input) },
    );
    if (!proposal || proposal.id !== input.id)
      throw new Error("Resposta de sugestão inválida.");
    return proposal;
  }

  async listComplicationOptions(
    encounterId: string,
  ): Promise<EncounterComplicationOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/complications`,
      { method: "GET" },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de complicações do encontro inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (!Array.isArray(options.targets)) {
      throw new Error("Resposta de complicações do encontro inválida");
    }
    const targets = options.targets.map((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Alvo de complicação inválido");
      }
      const target = value as Record<string, unknown>;
      if (
        typeof target.participantId !== "string" ||
        target.participantId.trim() === "" ||
        typeof target.label !== "string" ||
        target.label.trim() === "" ||
        !Array.isArray(target.complications)
      ) {
        throw new Error("Alvo de complicação inválido");
      }
      const complications = target.complications.map((candidate) => {
        if (
          !candidate ||
          typeof candidate !== "object" ||
          Array.isArray(candidate)
        ) {
          throw new Error("Definição de complicação inválida");
        }
        const complication = candidate as Record<string, unknown>;
        if (
          typeof complication.id !== "string" ||
          complication.id.trim() === "" ||
          typeof complication.name !== "string" ||
          complication.name.trim() === "" ||
          typeof complication.description !== "string" ||
          complication.description.trim() === ""
        ) {
          throw new Error("Definição de complicação inválida");
        }
        return {
          id: complication.id,
          name: complication.name,
          description: complication.description,
        };
      });
      return {
        participantId: target.participantId,
        label: target.label,
        complications,
      };
    });
    return { targets };
  }

  async listFortuneOptions(encounterId: string, actorId: string): Promise<FortuneOptions> {
    const body = await this.request<{ options: FortuneOptions }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/fortune?actorId=${encodeURIComponent(actorId)}`,
      { method: "GET" },
    );
    return body.options;
  }

  async applyFortuneCommand(encounterId: string, command: FortuneCommand): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/fortune`,
      { method: "POST", body: JSON.stringify(command) },
    );
    return mapResponse(body.encounter);
  }

  async executeDemoralize(
    encounterId: string,
    input: DemoralizeInput,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/demoralize`,
      { method: "POST", body: JSON.stringify(input) },
    );
    return mapResponse(body.encounter);
  }

  async executeComplication(
    encounterId: string,
    input: ExecuteEncounterComplicationInput,
  ): Promise<EncounterComplicationExecution> {
    const body = await this.request<{
      encounter: unknown;
      occurrence: unknown;
      duplicate: unknown;
    }>(`/api/encounters/${encodeURIComponent(encounterId)}/complications`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (typeof body.duplicate !== "boolean") {
      throw new Error("Resultado de complicação do encontro inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      occurrence: parseComplicationOccurrence(body.occurrence),
      duplicate: body.duplicate,
    };
  }

  async executeHeroPointGrant(
    encounterId: string,
    input: ExecuteEncounterHeroPointGrantInput,
  ): Promise<EncounterHeroPointGrantExecution> {
    const body = await this.request<{
      encounter: unknown;
      grant: unknown;
      duplicate: unknown;
    }>(`/api/encounters/${encodeURIComponent(encounterId)}/hero-point-grants`, {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (typeof body.duplicate !== "boolean") {
      throw new Error("Resultado da concessão de Hero Point inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      grant: parseHeroPointGrantOccurrence(body.grant),
      duplicate: body.duplicate,
    };
  }

  async applyInterposeCommand(
    encounterId: string,
    command: InterposeCommand,
  ): Promise<EncounterDocument> {
    const response = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/interpose`,
      { method: "POST", body: JSON.stringify(command) },
    );
    return mapResponse(response.encounter);
  }

  async listDynamicArrayOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterArrayOptions> {
    return this.request(
      `/api/encounters/${encodeURIComponent(encounterId)}/dynamic-arrays`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
  }

  async allocateDynamicArray(
    encounterId: string,
    input: EncounterArrayInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/dynamic-arrays`,
      { method: "POST", body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    return mapResponse(body.encounter);
  }

  async listSensoryActionOptions(encounterId: string, actorId: string): Promise<EncounterSensoryOptions> {
    return this.request<EncounterSensoryOptions>(
      `/api/encounters/${encodeURIComponent(encounterId)}/sensory?ator=${encodeURIComponent(actorId)}`, { method: "GET" },
    );
  }

  async listSensoryReceipts(encounterId: string, versions: readonly number[]): Promise<readonly SensoryReceiptView[]> {
    if (!versions.length) return [];
    const result = await this.request<{ views: readonly SensoryReceiptView[] }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/sensory?versoes=${encodeURIComponent(versions.join(","))}`, { method: "GET" },
    );
    return result.views;
  }

  async executeSensoryAction(encounterId: string, command: SensoryEncounterCommand): Promise<SensoryReceiptView> {
    const result = await this.request<{ view: SensoryReceiptView }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/sensory`, { method: "POST", body: JSON.stringify(command) },
    );
    return result.view;
  }

  async listPersonalPowerOptions(encounterId: string, chosenActorId?: string): Promise<EncounterPersonalPowerOptions> {
    return this.request<EncounterPersonalPowerOptions>(`/api/encounters/${encodeURIComponent(encounterId)}/personal-powers${chosenActorId ? "?actor=" + encodeURIComponent(chosenActorId) : ""}`, { method: "GET" });
  }

  async listObjectPowerOptions(encounterId: string): Promise<EncounterObjectPowerOptions> {
    return this.request<EncounterObjectPowerOptions>(`/api/encounters/${encodeURIComponent(encounterId)}/object-powers`, { method: "GET" });
  }

  async listDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/damage`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Dano inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.areaBursts) ||
      !Array.isArray(options.areaCloseCones) ||
      !Array.isArray(options.areaCloseLines) ||
      !Array.isArray(options.areaRangedBursts) ||
      !Array.isArray(options.areaRangedLines) ||
      !Array.isArray(options.areaPerceptions) ||
      !Array.isArray(options.areaPerceptionLines) ||
      !Array.isArray(options.secondaries) ||
      !Array.isArray(options.multiattacks) ||
      !Array.isArray(options.splits) ||
      !Array.isArray(options.targets) ||
      !Array.isArray(options.vehicleTargets) ||
      !Array.isArray(options.objectTargets) ||
      !Array.isArray(options.areaPerceptionTargets)
    ) {
      throw new Error("Resposta de ataques de Dano inválida");
    }
    return options as unknown as EncounterDamageAttackOptions;
  }

  async executeDamageAttack(
    encounterId: string,
    input: ExecuteEncounterDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/damage`,
      {
        method: "POST",
        body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado do ataque de Dano inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterDamageExecution["summary"],
    };
  }

  async listCureOptions(encounterId: string, gmTurnVersion?: number): Promise<EncounterCureOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/cure`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ações de Cura inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.cures) ||
      !Array.isArray(options.empatheticCures) ||
      !Array.isArray(options.energizingCures) ||
      !Array.isArray(options.diseasePoisonCures) ||
      !Array.isArray(options.diseasePoisonAreaCures) ||
      !Array.isArray(options.areaCures) ||
      !Array.isArray(options.stabilizeAreaCures) ||
      !Array.isArray(options.afflictionRecoveryCures) ||
      !Array.isArray(options.resurrections) ||
      !Array.isArray(options.distanceCures) ||
      !Array.isArray(options.perceptionCures) ||
      !Array.isArray(options.stabilizations) ||
      !Array.isArray(options.restorations) ||
      !Array.isArray(options.persistentRestorations) ||
      !Array.isArray(options.targets) ||
      !Array.isArray(options.empatheticTargets) ||
      !Array.isArray(options.energizingTargets) ||
      !Array.isArray(options.diseasePoisonTargets) ||
      !Array.isArray(options.diseasePoisonAreaTargets) ||
      !Array.isArray(options.areaTargets) ||
      !Array.isArray(options.stabilizeAreaTargets) ||
      !Array.isArray(options.distanceTargets) ||
      !Array.isArray(options.perceptionTargets) ||
      !Array.isArray(options.stabilizationTargets) ||
      !Array.isArray(options.resurrectionTargets)
    ) {
      throw new Error("Resposta de ações de Cura inválida");
    }
    return options as unknown as EncounterCureOptions;
  }

  async executeCure(
    encounterId: string,
    input: ExecuteEncounterCureInput,
    gmTurnVersion?: number,
  ): Promise<EncounterCureExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/cure`,
      {
        method: "POST",
        body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de Cura inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterCureExecution["summary"],
    };
  }

  async listNullifyAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Nulificar inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.secondaries) ||
      !Array.isArray(options.multiattacks) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de ataques de Nulificar inválida");
    }
    return options as unknown as EncounterNullifyAttackOptions;
  }

  async executeNullifyAttack(
    encounterId: string,
    input: ExecuteEncounterNullifyInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify`,
      {
        method: "POST",
        body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado do ataque de Nulificar inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterNullifyAttackExecution["summary"],
    };
  }

  async listNullifyAreaOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify-area`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Nulificar em Área inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de ataques de Nulificar em Área inválida");
    }
    return options as unknown as EncounterNullifyAreaOptions;
  }

  async executeNullifyArea(
    encounterId: string,
    input: ExecuteEncounterNullifyAreaInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify-area`,
      {
        method: "POST",
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de Nulificar em Área inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterNullifyAreaExecution["summary"],
    };
  }

  async listNullifySimultaneousOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify-simultaneous`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Nulificar Simultâneo inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de ataques de Nulificar Simultâneo inválida");
    }
    return options as unknown as EncounterNullifySimultaneousOptions;
  }

  async executeNullifySimultaneous(
    encounterId: string,
    input: ExecuteEncounterNullifySimultaneousInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/nullify-simultaneous`,
      {
        method: "POST",
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado do ataque de Nulificar Simultâneo inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterNullifySimultaneousExecution["summary"],
    };
  }

  async listAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/affliction`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Aflição inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.multiattacks) ||
      !Array.isArray(options.splits) ||
      !Array.isArray(options.targets) ||
      !Array.isArray(options.areaPerceptions) ||
      !Array.isArray(options.areaTargets)
    ) {
      throw new Error("Resposta de ataques de Aflição inválida");
    }
    return options as unknown as EncounterAfflictionAttackOptions;
  }

  async executeAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/affliction`,
      {
        method: "POST",
        body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado do ataque de Aflição inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterAfflictionAttackExecution["summary"],
    };
  }

  async listTeamDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-damage`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de Team Attack com Dano inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.participants) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de Team Attack com Dano inválida");
    }
    return options as unknown as EncounterTeamDamageAttackOptions;
  }

  async executeTeamDamageAttack(
    encounterId: string,
    input: ExecuteEncounterTeamDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-damage`,
      {
        method: "POST",
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de Team Attack com Dano inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterTeamDamageAttackExecution["summary"],
    };
  }

  async listTeamWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-weaken`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de Team Attack com Enfraquecer inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.participants) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de Team Attack com Enfraquecer inválida");
    }
    return options as unknown as EncounterTeamWeakenAttackOptions;
  }

  async executeTeamWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterTeamWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-weaken`,
      {
        method: "POST",
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de Team Attack com Enfraquecer inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterTeamWeakenAttackExecution["summary"],
    };
  }

  async listTeamAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-affliction`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de Team Attack com Aflição inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.participants) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de Team Attack com Aflição inválida");
    }
    return options as unknown as EncounterTeamAfflictionAttackOptions;
  }

  async executeTeamAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterTeamAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/team-affliction`,
      {
        method: "POST",
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
        body: JSON.stringify(input),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado de Team Attack com Aflição inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary:
        body.summary as EncounterTeamAfflictionAttackExecution["summary"],
    };
  }

  async listWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackOptions> {
    const body = await this.request<{ options: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/weaken`,
      { method: "GET", ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }) },
    );
    if (!body.options || typeof body.options !== "object") {
      throw new Error("Resposta de ataques de Enfraquecer inválida");
    }
    const options = body.options as Record<string, unknown>;
    if (
      typeof options.actorId !== "string" ||
      !Array.isArray(options.attacks) ||
      !Array.isArray(options.targets)
    ) {
      throw new Error("Resposta de ataques de Enfraquecer inválida");
    }
    return options as unknown as EncounterWeakenAttackOptions;
  }

  async executeWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackExecution> {
    const body = await this.request<{ encounter: unknown; summary: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/weaken`,
      {
        method: "POST",
        body: JSON.stringify(input),
        ...(gmTurnVersion === undefined ? {} : { headers: { [tabletopGmTurnVersionHeader]: String(gmTurnVersion) } }),
      },
    );
    if (!body.summary || typeof body.summary !== "object") {
      throw new Error("Resultado do ataque de Enfraquecer inválido");
    }
    return {
      encounter: mapResponse(body.encounter),
      summary: body.summary as EncounterWeakenAttackExecution["summary"],
    };
  }
}
