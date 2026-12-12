"use client";

import { getSessionActionRestriction } from "@/modules/session-state";
import { canUseEncounterMinionRoutine } from "@/modules/encounter-state/domain/takedown";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { EncounterRicochetPlanner, type RicochetDraft } from "./encounter-ricochet-planner";
import { assessRicochetSpatialTarget } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import { isCounteringDeclarationCurrent } from "@/modules/encounter-countering/countering-declaration";
import { areaTargetStatus } from "./spatial-result-label";
import type { AttackTradeoffChoice } from "@/modules/advantages/domain/attack-tradeoff";
import { ATTACK_TRADEOFF_UNSUPPORTED_PROFILE, getAttackTradeoffStance } from "@/modules/session-state/domain/attack-tradeoff-stance";
import { EncounterAttackTradeoffControls } from "./encounter-attack-tradeoff-controls";
import { getActiveElongation } from "@/modules/encounter-session-state/application/active-elongation";
import { checkDirectDamageRange } from "@/modules/encounter-session-state/application/check-direct-damage-range";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useRef, useState } from "react";
import type {
  EncounterDamageAttackOptions,
  EncounterDocument,
  ExecuteEncounterDamageInput,
} from "@/services/repository/encounter-repo";
import type { InanimateObjectDamageIntent } from "@/modules/session-state";
import {
  getDamageResistancePenalty,
  type EncounterDamageAreaSummary,
  type EncounterDamageCloseConeAreaSummary,
  type EncounterDamageCloseLineAreaSummary,
  type EncounterDamageAttackSummary,
  type EncounterDamageRangedAreaSummary,
  type EncounterDamageRangedLineAreaSummary,
  type EncounterDamagePerceptionAreaSummary,
  type EncounterDamagePerceptionLineAreaSummary,
  type EncounterDamageSummary,
  type EncounterObjectAttackMode,
  type EncounterObjectDamageAttackSummary,
  type EncounterVehicleDamageAttackSummary,
} from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

import { canUseDamageExtraEffort } from "@/modules/encounter-session-state/application/resolve-encounter-damage-extra-effort";

export interface EncounterDamageActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  preferredTargetId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterDamageAttackOptions>;
  onExecute: (
    input: ExecuteEncounterDamageInput,
  ) => Promise<EncounterDamageSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar os ataques de Dano.";
}

function attackRangeLabel(range: "close" | "ranged"): string {
  return range === "close" ? "Corpo a corpo" : "À distância";
}

function vehicleTargetKey(target: {
  participantId: string;
  vehicleAssetId: string;
}): string {
  return `${target.participantId}:${target.vehicleAssetId}`;
}

function outcomeLabel(
  summary: EncounterDamageAttackSummary,
  openWindowId?: string,
): string {
  if (summary.interposeWindowId)
    return summary.interposeWindowId === openWindowId
      ? "Acerto pendente de Interposição; nenhuma resistência foi rolada ainda."
      : "Acerto encaminhado pela janela de Interposição.";
  if (summary.outcome === "miss") return "O ataque errou o alvo.";
  if (summary.immuneBy === "immunity") return "O alvo é imune a este Dano.";
  if (summary.immuneBy === "intangibility") return "A forma gasosa é imune a este Dano físico.";
  if (!summary.resistance) return "O ataque acertou sem exigir resistência.";
  return summary.resistance.outcome === "resisted"
    ? "O alvo resistiu ao Dano."
    : "O alvo sofreu as consequências do Dano.";
}

function isMultiattackSummary(
  summary: EncounterDamageSummary,
): summary is Extract<EncounterDamageSummary, { mode: "multiattack" }> {
  return "mode" in summary && summary.mode === "multiattack";
}

function isSplitSummary(
  summary: EncounterDamageSummary,
): summary is Extract<EncounterDamageSummary, { mode: "split" }> {
  return "mode" in summary && summary.mode === "split";
}

type MultiTargetEncounterDamageSummary = Extract<
  EncounterDamageSummary,
  { mode: "multiattack" | "split" }
>;

function isMultiTargetEncounterDamageSummary(
  summary: EncounterDamageSummary,
): summary is MultiTargetEncounterDamageSummary {
  return isMultiattackSummary(summary) || isSplitSummary(summary);
}

function isSecondarySummary(
  summary: EncounterDamageSummary,
): summary is Extract<EncounterDamageSummary, { mode: "secondary" }> {
  return "mode" in summary && summary.mode === "secondary";
}

function isAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamageAreaSummary {
  return "mode" in summary && summary.mode === "area-burst";
}

function isCloseConeAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamageCloseConeAreaSummary {
  return "mode" in summary && summary.mode === "area-close-cone";
}

function isCloseLineAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamageCloseLineAreaSummary {
  return "mode" in summary && summary.mode === "area-close-line";
}

function isRangedAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamageRangedAreaSummary {
  return "mode" in summary && summary.mode === "area-ranged-burst";
}

function isRangedLineAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamageRangedLineAreaSummary {
  return "mode" in summary && summary.mode === "area-ranged-line";
}

function isPerceptionAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamagePerceptionAreaSummary {
  return "mode" in summary && summary.mode === "area-perception";
}

function isPerceptionLineAreaSummary(
  summary: EncounterDamageSummary,
): summary is EncounterDamagePerceptionLineAreaSummary {
  return "mode" in summary && summary.mode === "area-perception-line";
}

function isObjectSummary(
  summary: EncounterDamageSummary,
): summary is EncounterObjectDamageAttackSummary {
  return "object" in summary;
}

function isVehicleSummary(
  summary: EncounterDamageSummary,
): summary is EncounterVehicleDamageAttackSummary {
  return "vehicle" in summary;
}

function objectAttackModeLabel(
  mode: EncounterObjectAttackMode,
  holderLabel?: string,
  objectAttachment?: "held" | "worn",
): string {
  if (mode === "finishing-routine") return "Finishing Attack · rotina";
  if (mode === "finishing-normal") return "Finishing Attack · normal";
  return holderLabel
    ? `Smash · ${objectAttachment === "worn" ? "vestido por" : "segurado por"}: ${holderLabel}`
    : "Smash";
}

function splitRanksFor(rank: number, targetCount: number): number[] {
  if (targetCount < 1) return [];
  const base = Math.floor(rank / targetCount);
  const remainder = rank % targetCount;
  return Array.from(
    { length: targetCount },
    (_, index) => base + (index < remainder ? 1 : 0),
  );
}

export function EncounterDamageAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  preferredTargetId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterDamageActionProps) {
  const [advanced, setAdvanced] = useState(false);
  const [isRolling, setIsRolling] = useState(false);
  const rollingRef = useRef(false);
  const quick = preferredTargetId !== undefined && !advanced;
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterDamageAttackOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [ricochetRows, setRicochetRows] = useState<RicochetDraft[]>([]);
  const [attackTradeoff, setAttackTradeoff] = useState<AttackTradeoffChoice>();
  const activeTradeoff = getAttackTradeoffStance(encounter.session, encounter.state.activeParticipantId ?? undefined);
  const [selectedPowerAttackPenalty, setSelectedPowerAttackPenalty] =
    useState(0);
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedVehicleTargetKey, setSelectedVehicleTargetKey] = useState("");
  const [selectedVehicleDamageMode, setSelectedVehicleDamageMode] = useState<
    "feature-loss" | "circumstance-penalty"
  >("circumstance-penalty");
  const [selectedObjectTargetId, setSelectedObjectTargetId] = useState("");
  const [selectedObjectAttackMode, setSelectedObjectAttackMode] =
    useState<EncounterObjectAttackMode>("finishing-routine");
  const [selectedObjectIntent, setSelectedObjectIntent] =
    useState<InanimateObjectDamageIntent>("damage");
  const [selectedMultiattackKey, setSelectedMultiattackKey] = useState("");
  const [
    selectedMultiattackPowerAttackPenalty,
    setSelectedMultiattackPowerAttackPenalty,
  ] = useState(0);
  const [selectedMultiattackTargetIds, setSelectedMultiattackTargetIds] =
    useState<string[]>([]);
  const [selectedSplitKey, setSelectedSplitKey] = useState("");
  const [selectedSplitPowerAttackPenalty, setSelectedSplitPowerAttackPenalty] =
    useState(0);
  const [selectedSplitTargetIds, setSelectedSplitTargetIds] = useState<
    string[]
  >([]);
  const [selectedSplitTargetRanks, setSelectedSplitTargetRanks] = useState<
    number[]
  >([]);
  const [selectedSecondaryKey, setSelectedSecondaryKey] = useState("");
  const [selectedAreaKey, setSelectedAreaKey] = useState("");
  const [selectedCloseConeAreaKey, setSelectedCloseConeAreaKey] = useState("");
  const [selectedCloseLineAreaKey, setSelectedCloseLineAreaKey] = useState("");
  const [selectedRangedAreaKey, setSelectedRangedAreaKey] = useState("");
  const [selectedRangedLineAreaKey, setSelectedRangedLineAreaKey] =
    useState("");
  const [selectedPerceptionAreaKey, setSelectedPerceptionAreaKey] =
    useState("");
  const [selectedPerceptionAreaTargetIds, setSelectedPerceptionAreaTargetIds] =
    useState<string[]>([]);
  const [selectedPerceptionLineAreaKey, setSelectedPerceptionLineAreaKey] =
    useState("");
  const [
    selectedPerceptionLineAreaTargetIds,
    setSelectedPerceptionLineAreaTargetIds,
  ] = useState<string[]>([]);
  const [rangedAreaOriginX, setRangedAreaOriginX] = useState(0);
  const [rangedAreaOriginY, setRangedAreaOriginY] = useState(0);
  const [rangedLineAreaOriginX, setRangedLineAreaOriginX] = useState(0);
  const [rangedLineAreaOriginY, setRangedLineAreaOriginY] = useState(0);
  const [rangedLineDirectionX, setRangedLineDirectionX] = useState(1);
  const [rangedLineDirectionY, setRangedLineDirectionY] = useState(0);
  const [perceptionOriginX, setPerceptionOriginX] = useState(0);
  const [perceptionOriginY, setPerceptionOriginY] = useState(0);
  const [perceptionLineAreaOriginX, setPerceptionLineAreaOriginX] = useState(0);
  const [perceptionLineAreaOriginY, setPerceptionLineAreaOriginY] = useState(0);
  const [perceptionLineDirectionX, setPerceptionLineDirectionX] = useState(1);
  const [perceptionLineDirectionY, setPerceptionLineDirectionY] = useState(0);
  const [closeConeDirectionX, setCloseConeDirectionX] = useState(1);
  const [closeConeDirectionY, setCloseConeDirectionY] = useState(0);
  const [closeLineDirectionX, setCloseLineDirectionX] = useState(1);
  const [closeLineDirectionY, setCloseLineDirectionY] = useState(0);
  const [chargeSelected, setChargeSelected] = useState(false);
  const [chargeMode, setChargeMode] = useState<"ground" | "flight">("ground");
  const [chargeX, setChargeX] = useState("");
  const [chargeY, setChargeY] = useState("");
  const [lastSummary, setLastSummary] = useState<EncounterDamageSummary | null>(
    null,
  );

  const actorParticipantId = scopedParticipantId === encounter.state.activeParticipantId && scopedParticipantId
    ? scopedParticipantId : getEncounterActorParticipantId(
    encounter.state,
    currentUserId,
  );
  const isActiveUser =
    actorParticipantId !== null && encounter.status === "active";
  const standardActions =
    actorParticipantId === null
      ? 0
      : (encounter.state.actionsByParticipant[actorParticipantId]?.standard ??
        0);
  const mustSkipAction = !!encounter.session && actorParticipantId !== null &&
    getSessionActionRestriction(encounter.session, actorParticipantId) === "stunned";
  const canAttack =
    encounter.session !== undefined && isActiveUser && standardActions > 0 && !mustSkipAction;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedPowerAttackPenalty(next.activePowerAttackPenalty ?? 0);
      setSelectedMultiattackPowerAttackPenalty(
        next.activePowerAttackPenalty ?? 0,
      );
      setSelectedSplitPowerAttackPenalty(next.activePowerAttackPenalty ?? 0);
      setSelectedAttackKey((current) => {
        if (
          current &&
          next.attacks.some(
            (attack) => `${attack.powerId}:${attack.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.attacks.length === 1
          ? `${next.attacks[0].powerId}:${next.attacks[0].effectId}`
          : "";
      });
      setSelectedTargetId((current) => {
        if (quick) {
          return next.targets.some(({ participantId }) => participantId === preferredTargetId)
            ? preferredTargetId : "";
        }
        if (
          current &&
          next.targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return next.targets.length === 1 ? next.targets[0].participantId : "";
      });
      setSelectedVehicleTargetKey((current) => {
        if (
          current &&
          next.vehicleTargets.some(
            (target) => vehicleTargetKey(target) === current,
          )
        ) {
          return current;
        }
        return next.vehicleTargets.length === 1
          ? vehicleTargetKey(next.vehicleTargets[0])
          : "";
      });
      setSelectedObjectTargetId((current) => {
        if (
          current &&
          next.objectTargets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return next.objectTargets.length === 1
          ? next.objectTargets[0].participantId
          : "";
      });
      setSelectedObjectAttackMode((current) => {
        const objectTarget = next.objectTargets.find(
          (target) => target.participantId === selectedObjectTargetId,
        );
        return objectTarget?.objectAttackModes.includes(current)
          ? current
          : (objectTarget?.objectAttackModes[0] ?? "finishing-routine");
      });
      setSelectedMultiattackKey((current) => {
        if (
          current &&
          next.multiattacks.some(
            (attack) => `${attack.powerId}:${attack.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.multiattacks.length === 1
          ? `${next.multiattacks[0].powerId}:${next.multiattacks[0].effectId}`
          : "";
      });
      setSelectedMultiattackTargetIds((current) => {
        const valid = current.filter((targetId) =>
          next.targets.some((target) => target.participantId === targetId),
        );
        if (valid.length >= 2) return valid;
        return next.targets.slice(0, 2).map((target) => target.participantId);
      });
      setSelectedSplitKey((current) => {
        if (
          current &&
          next.splits.some(
            (attack) => `${attack.powerId}:${attack.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.splits.length === 1
          ? `${next.splits[0].powerId}:${next.splits[0].effectId}`
          : "";
      });
      setSelectedSplitTargetIds((current) => {
        const valid = current.filter((targetId) =>
          next.targets.some((target) => target.participantId === targetId),
        );
        if (valid.length >= 2) return valid;
        return next.targets.slice(0, 2).map((target) => target.participantId);
      });
      setSelectedSplitTargetRanks([]);
      setSelectedSecondaryKey((current) => {
        if (
          current &&
          next.secondaries.some(
            (attack) => `${attack.powerId}:${attack.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.secondaries.length === 1
          ? `${next.secondaries[0].powerId}:${next.secondaries[0].effectId}`
          : "";
      });
      setSelectedAreaKey((current) => {
        if (
          current &&
          next.areaBursts.some(
            (area) => `${area.powerId}:${area.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaBursts.length === 1
          ? `${next.areaBursts[0].powerId}:${next.areaBursts[0].effectId}`
          : "";
      });
      setSelectedCloseConeAreaKey((current) => {
        if (
          current &&
          next.areaCloseCones.some(
            (area) => `${area.powerId}:${area.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaCloseCones.length === 1
          ? `${next.areaCloseCones[0].powerId}:${next.areaCloseCones[0].effectId}`
          : "";
      });
      setSelectedCloseLineAreaKey((current) => {
        if (
          current &&
          next.areaCloseLines.some(
            (area) => area.powerId + ":" + area.effectId === current,
          )
        ) {
          return current;
        }
        return next.areaCloseLines.length === 1
          ? next.areaCloseLines[0].powerId +
              ":" +
              next.areaCloseLines[0].effectId
          : "";
      });
      setSelectedPerceptionAreaKey((current) => {
        if (
          current &&
          next.areaPerceptions.some(
            (area) => `${area.powerId}:${area.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaPerceptions.length === 1
          ? `${next.areaPerceptions[0].powerId}:${next.areaPerceptions[0].effectId}`
          : "";
      });
      setSelectedPerceptionAreaTargetIds(
        next.areaPerceptions.length === 1 && next.areaPerceptions[0].selective
          ? next.areaPerceptionTargets.map((target) => target.participantId)
          : [],
      );
      setSelectedPerceptionLineAreaKey((current) => {
        if (
          current &&
          next.areaPerceptionLines.some(
            (area) => `${area.powerId}:${area.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaPerceptionLines.length === 1
          ? `${next.areaPerceptionLines[0].powerId}:${next.areaPerceptionLines[0].effectId}`
          : "";
      });
      setSelectedPerceptionLineAreaTargetIds(
        next.areaPerceptionLines.length === 1 &&
          next.areaPerceptionLines[0].selective
          ? next.areaPerceptionTargets.map((target) => target.participantId)
          : [],
      );
      const actorPosition =
        encounter.state.participants[actorParticipantId ?? ""]?.position;
      setSelectedRangedAreaKey((current) => {
        if (
          current &&
          next.areaRangedBursts.some(
            (area) => `${area.powerId}:${area.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaRangedBursts.length === 1
          ? `${next.areaRangedBursts[0].powerId}:${next.areaRangedBursts[0].effectId}`
          : "";
      });
      setSelectedRangedLineAreaKey((current) => {
        if (
          current &&
          next.areaRangedLines.some(
            (area) => area.powerId + ":" + area.effectId === current,
          )
        ) {
          return current;
        }
        return next.areaRangedLines.length === 1
          ? next.areaRangedLines[0].powerId +
              ":" +
              next.areaRangedLines[0].effectId
          : "";
      });
      setRangedAreaOriginX(actorPosition?.x ?? 0);
      setRangedAreaOriginY(actorPosition?.y ?? 0);
      setRangedLineAreaOriginX(actorPosition?.x ?? 0);
      setRangedLineAreaOriginY(actorPosition?.y ?? 0);
      setRangedLineDirectionX(1);
      setRangedLineDirectionY(0);
      setPerceptionOriginX(actorPosition?.x ?? 0);
      setPerceptionOriginY(actorPosition?.y ?? 0);
      setPerceptionLineAreaOriginX(actorPosition?.x ?? 0);
      setPerceptionLineAreaOriginY(actorPosition?.y ?? 0);
      setPerceptionLineDirectionX(1);
      setPerceptionLineDirectionY(0);
      setCloseConeDirectionX(1);
      setCloseConeDirectionY(0);
      setCloseLineDirectionX(1);
      setCloseLineDirectionY(0);
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canAttack) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setRicochetRows([]);
      setSelectedTargetId("");
      setSelectedVehicleTargetKey("");
      setSelectedVehicleDamageMode("circumstance-penalty");
      setSelectedObjectTargetId("");
      setSelectedObjectAttackMode("finishing-routine");
      setSelectedObjectIntent("damage");
      setSelectedMultiattackKey("");
      setSelectedMultiattackTargetIds([]);
      setSelectedSplitKey("");
      setSelectedSplitTargetIds([]);
      setSelectedSplitTargetRanks([]);
      setSelectedSecondaryKey("");
      setSelectedAreaKey("");
      setSelectedCloseConeAreaKey("");
      setSelectedCloseLineAreaKey("");
      setSelectedRangedAreaKey("");
      setSelectedRangedLineAreaKey("");
      setSelectedPerceptionAreaKey("");
      setSelectedPerceptionAreaTargetIds([]);
      setSelectedPerceptionLineAreaKey("");
      setSelectedPerceptionLineAreaTargetIds([]);
      setRangedAreaOriginX(0);
      setRangedAreaOriginY(0);
      setRangedLineAreaOriginX(0);
      setRangedLineAreaOriginY(0);
      setRangedLineDirectionX(1);
      setRangedLineDirectionY(0);
      setPerceptionOriginX(0);
      setPerceptionOriginY(0);
      setPerceptionLineAreaOriginX(0);
      setPerceptionLineAreaOriginY(0);
      setPerceptionLineDirectionX(1);
      setPerceptionLineDirectionY(0);
      setCloseConeDirectionX(1);
      setCloseConeDirectionY(0);
      setCloseLineDirectionX(1);
      setCloseLineDirectionY(0);
      return;
    }
    void load();
    // `onLoadOptions` is a repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAttack, encounter.id, encounter.version, currentUserId, preferredTargetId, scopedParticipantId]);

  const selectedAttack = options?.attacks.find(
    (attack) => `${attack.powerId}:${attack.effectId}` === selectedAttackKey,
  );
  const chargeEnabled = chargeSelected && selectedAttack?.range === "close";
  const activeChargeMode = chargeMode === "flight" && options?.chargeModes?.some(({mode}) => mode === "flight") ? "flight" : "ground";
  const chargeDestination =
    chargeEnabled &&
    chargeX.trim() &&
    chargeY.trim() &&
    Number.isSafeInteger(Number(chargeX)) &&
    Number.isSafeInteger(Number(chargeY))
      ? { x: Number(chargeX), y: Number(chargeY) }
      : undefined;
  const ricochetsBought = selectedAttack?.ricochetBounces ?? 0;
  const ricochetEnabled = ricochetsBought > 0 && ricochetRows.length > 0;
  const ricochetWaypoints = ricochetRows.every(({ surfaceId, x, y }) =>
    surfaceId && x.trim() && y.trim() && Number.isSafeInteger(Number(x)) && Number.isSafeInteger(Number(y)),
  ) ? ricochetRows.map(({ surfaceId, x, y }) => ({ surfaceId, point: { x: Number(x), y: Number(y) } })) : undefined;
  const getDirectTargetRange = (targetId: string) => {
    if (!selectedAttack || !options || !targetId) return null;
    if (ricochetEnabled) {
      if (!ricochetWaypoints) return { eligible: false as const, message: "Preencha todos os pontos do caminho." };
      const path = assessRicochetSpatialTarget(encounter.state, options.actorId, targetId, selectedAttack,
        ricochetsBought, ricochetWaypoints, undefined);
      return path.status === "verified" ? { eligible: true as const, attackPenalty: path.attackPenalty }
        : { eligible: false as const, message: path.message };
    }
    const elongated = !chargeDestination && selectedAttack.range === "close" && encounter.session
      ? getActiveElongation(encounter.state, encounter.session, options.actorId) : undefined;
    return checkDirectDamageRange(chargeDestination ?? encounter.state.participants[options.actorId]?.position,
      encounter.state.participants[targetId]?.position,
      elongated ? { ...selectedAttack, closeReachFeet: elongated.reachFeet } : selectedAttack);
  };
  const selectedTargetRange = getDirectTargetRange(selectedTargetId);
  // This options field projects the server-stored EncounterParticipant.powerAttackManeuver.
  const activePowerAttackPenalty = options?.activePowerAttackPenalty;
  const hasActivePowerAttack = activePowerAttackPenalty !== undefined;
  const maxPowerAttackPenalty = Math.max(
    Math.min(options?.maxPowerAttackPenalty ?? 2, selectedAttack?.rank ?? 0),
    activePowerAttackPenalty ?? 0,
  );
  const selectedObjectTarget = options?.objectTargets.find(
    (target) => target.participantId === selectedObjectTargetId,
  );
  const selectedVehicleTarget = options?.vehicleTargets.find(
    (target) => vehicleTargetKey(target) === selectedVehicleTargetKey,
  );
  const selectedObjectAttackModes =
    selectedObjectTarget?.objectAttackModes.filter(
      (mode) => mode === "smash" || selectedAttack?.range === "close",
    ) ?? [];
  const selectedMultiattack = options?.multiattacks.find(
    (attack) =>
      `${attack.powerId}:${attack.effectId}` === selectedMultiattackKey,
  );
  const multiattackPowerAttackPenalty =
    activePowerAttackPenalty ?? selectedMultiattackPowerAttackPenalty;
  const maxMultiattackPowerAttackPenalty = Math.max(
    Math.min(
      options?.maxPowerAttackPenalty ?? 2,
      selectedMultiattack?.rank ?? 0,
    ),
    activePowerAttackPenalty ?? 0,
  );
  const selectedSplit = options?.splits.find(
    (attack) => `${attack.powerId}:${attack.effectId}` === selectedSplitKey,
  );
  const splitPowerAttackPenalty =
    activePowerAttackPenalty ?? selectedSplitPowerAttackPenalty;
  const splitRankBudget = (selectedSplit?.rank ?? 0) + splitPowerAttackPenalty;
  const maxSplitPowerAttackPenalty = Math.max(
    Math.min(options?.maxPowerAttackPenalty ?? 2, selectedSplit?.rank ?? 0),
    activePowerAttackPenalty ?? 0,
  );
  const selectedSecondary = options?.secondaries.find(
    (attack) => `${attack.powerId}:${attack.effectId}` === selectedSecondaryKey,
  );
  const selectedArea = options?.areaBursts.find(
    (area) => `${area.powerId}:${area.effectId}` === selectedAreaKey,
  );
  const selectedCloseConeArea = options?.areaCloseCones.find(
    (area) => `${area.powerId}:${area.effectId}` === selectedCloseConeAreaKey,
  );
  const selectedCloseLineArea = options?.areaCloseLines.find(
    (area) => area.powerId + ":" + area.effectId === selectedCloseLineAreaKey,
  );
  const selectedRangedArea = options?.areaRangedBursts.find(
    (area) => `${area.powerId}:${area.effectId}` === selectedRangedAreaKey,
  );
  const selectedRangedLineArea = options?.areaRangedLines.find(
    (area) => area.powerId + ":" + area.effectId === selectedRangedLineAreaKey,
  );
  const selectedPerceptionArea = options?.areaPerceptions.find(
    (area) => `${area.powerId}:${area.effectId}` === selectedPerceptionAreaKey,
  );
  const selectedPerceptionLineArea = options?.areaPerceptionLines.find(
    (area) =>
      `${area.powerId}:${area.effectId}` === selectedPerceptionLineAreaKey,
  );
  const orderedSplitTargetIds = selectedSplitTargetIds.filter((targetId) =>
    options?.targets.some((target) => target.participantId === targetId),
  );
  const selectedSplitRanks = selectedSplit
    ? orderedSplitTargetIds.map(
        (_, index) =>
          selectedSplitTargetRanks[index] ??
          splitRanksFor(splitRankBudget, orderedSplitTargetIds.length)[index],
      )
    : [];
  const selectedSplitRanksValid =
    selectedSplit !== undefined &&
    orderedSplitTargetIds.length >= 2 &&
    orderedSplitTargetIds.length <= selectedSplit.maxTargets &&
    selectedSplitRanks.every((rank) => Number.isInteger(rank) && rank >= 1) &&
    selectedSplitRanks.reduce((total, rank) => total + rank, 0) ===
      splitRankBudget;
  const orderedMultiattackTargetIds =
    options?.targets
      .filter((target) =>
        selectedMultiattackTargetIds.includes(target.participantId),
      )
      .map((target) => target.participantId) ?? [];
  const canSubmit =
    canAttack &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTargetRange?.eligible === true &&
    (!chargeEnabled || chargeDestination !== undefined) &&
    (!hasActivePowerAttack ||
      activePowerAttackPenalty! <= selectedAttack.rank) &&
    !isExecuting;
  const canSubmitObject =
    canAttack &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedObjectTarget !== undefined &&
    selectedObjectAttackModes.includes(selectedObjectAttackMode) &&
    !isExecuting;
  const canSubmitVehicle =
    canAttack &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedVehicleTarget !== undefined &&
    !isExecuting;
  const canSubmitMultiattack =
    canAttack &&
    !activeTradeoff &&
    loadState === "ready" &&
    selectedMultiattack !== undefined &&
    orderedMultiattackTargetIds.length >= 2 &&
    (!hasActivePowerAttack ||
      activePowerAttackPenalty! <= selectedMultiattack.rank) &&
    !isExecuting;
  const canSubmitSplit =
    canAttack &&
    !activeTradeoff &&
    loadState === "ready" &&
    selectedSplit !== undefined &&
    selectedSplitRanksValid &&
    (!hasActivePowerAttack ||
      activePowerAttackPenalty! <= selectedSplit.rank) &&
    !isExecuting;
  const canSubmitSecondary =
    canAttack &&
    !activeTradeoff &&
    loadState === "ready" &&
    selectedSecondary !== undefined &&
    selectedTargetId !== "" &&
    !isExecuting;
  const canSubmitArea =
    canAttack &&
    loadState === "ready" &&
    selectedArea !== undefined &&
    !isExecuting;
  const canSubmitCloseConeArea =
    canAttack &&
    loadState === "ready" &&
    selectedCloseConeArea !== undefined &&
    Number.isSafeInteger(closeConeDirectionX) &&
    Number.isSafeInteger(closeConeDirectionY) &&
    (closeConeDirectionX !== 0 || closeConeDirectionY !== 0) &&
    !isExecuting;
  const canSubmitCloseLineArea =
    canAttack &&
    loadState === "ready" &&
    selectedCloseLineArea !== undefined &&
    Number.isSafeInteger(closeLineDirectionX) &&
    Number.isSafeInteger(closeLineDirectionY) &&
    (closeLineDirectionX !== 0 || closeLineDirectionY !== 0) &&
    !isExecuting;
  const canSubmitRangedArea =
    canAttack &&
    loadState === "ready" &&
    selectedRangedArea !== undefined &&
    Number.isSafeInteger(rangedAreaOriginX) &&
    Number.isSafeInteger(rangedAreaOriginY) &&
    !isExecuting;
  const canSubmitRangedLineArea =
    canAttack &&
    loadState === "ready" &&
    selectedRangedLineArea !== undefined &&
    Number.isSafeInteger(rangedLineAreaOriginX) &&
    Number.isSafeInteger(rangedLineAreaOriginY) &&
    Number.isSafeInteger(rangedLineDirectionX) &&
    Number.isSafeInteger(rangedLineDirectionY) &&
    (rangedLineDirectionX !== 0 || rangedLineDirectionY !== 0) &&
    !isExecuting;
  const canSubmitPerceptionArea =
    canAttack &&
    loadState === "ready" &&
    selectedPerceptionArea !== undefined &&
    options !== null &&
    options.areaPerceptionTargets.length > 0 &&
    Number.isSafeInteger(perceptionOriginX) &&
    Number.isSafeInteger(perceptionOriginY) &&
    !isExecuting;
  const canSubmitPerceptionLineArea =
    canAttack &&
    loadState === "ready" &&
    selectedPerceptionLineArea !== undefined &&
    options !== null &&
    options.areaPerceptionTargets.length > 0 &&
    Number.isSafeInteger(perceptionLineAreaOriginX) &&
    Number.isSafeInteger(perceptionLineAreaOriginY) &&
    Number.isSafeInteger(perceptionLineDirectionX) &&
    Number.isSafeInteger(perceptionLineDirectionY) &&
    (perceptionLineDirectionX !== 0 || perceptionLineDirectionY !== 0) &&
    !isExecuting;

  const canDeclareExtraEffort = !chargeEnabled && !ricochetEnabled && canUseDamageExtraEffort(
    encounter.state,
    encounter.session,
    encounter.state.activeParticipantId ?? "",
  );
  const announcedDamage = encounter.session?.counteringDeclarations?.find((declaration) =>
    isCounteringDeclarationCurrent(encounter.state, declaration) &&
    (scopedParticipantId !== undefined || declaration.ownerId === currentUserId) &&
    declaration.incoming.participantId === actorParticipantId &&
    declaration.incoming.powerId === selectedAttack?.powerId &&
    declaration.incoming.effectId === selectedAttack?.effectId &&
    declaration.subjectId === selectedTargetId,
  );
  const canUseMinionRoutine = canSubmit && !chargeEnabled && !ricochetEnabled && !announcedDamage &&
    !!actorParticipantId && canUseEncounterMinionRoutine(encounter.state, actorParticipantId, selectedTargetId);
  const execute = async (extraEffort = false, minionRoutine = false) => {
    if (
      !canSubmit ||
      !selectedAttack ||
      (extraEffort && !canDeclareExtraEffort) ||
      (minionRoutine && !canUseMinionRoutine) ||
      (ricochetEnabled && (announcedDamage || !ricochetWaypoints))
    )
      return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedTargetId,
        powerAttackPenalty: selectedPowerAttackPenalty,
              ...(attackTradeoff && !activeTradeoff ? { attackTradeoff, attackTradeoffVersion: encounter.version } : {}),
        ...(ricochetEnabled && ricochetWaypoints ? { ricochet: { expectedVersion: encounter.version, waypoints: ricochetWaypoints } } : {}),
        ...(announcedDamage && !ricochetEnabled && !extraEffort && !chargeEnabled
          ? { counteringDeclarationId: announcedDamage.id } : {}),
        ...(extraEffort ? { extraEffortBonusVersion: encounter.version } : {}),
        ...(minionRoutine ? { minionRoutineVersion: encounter.version } : {}),
        ...(chargeDestination ? { chargeDestination, ...(activeChargeMode === "flight" ? { chargeMode: activeChargeMode } : {}) } : {}),
      });
      setLastSummary(summary);
      await load();
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o ataque de Dano.",
      );
    }
  };

  const executeObject = async () => {
    if (!canSubmitObject || !selectedAttack) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedObjectTargetId,
        mode: "object",
        objectAttackMode: selectedObjectAttackMode,
        intent: selectedObjectIntent,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o ataque contra o objeto.",
      );
    }
  };

  const executeVehicle = async () => {
    if (!canSubmitVehicle || !selectedAttack || !selectedVehicleTarget) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targetId: selectedVehicleTarget.participantId,
        vehicleAssetId: selectedVehicleTarget.vehicleAssetId,
        mode: "vehicle",
        damageMode: selectedVehicleDamageMode,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o ataque contra veículo.",
      );
    }
  };

  const executeMultiattack = async () => {
    if (!canSubmitMultiattack || !selectedMultiattack) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedMultiattack.powerId,
        effectId: selectedMultiattack.effectId,
        targetIds: orderedMultiattackTargetIds,
        mode: "multiattack",
        powerAttackPenalty: multiattackPowerAttackPenalty,
      });
      setLastSummary(summary);
      await load();
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Multiataque de Dano.",
      );
    }
  };

  const executeSplit = async () => {
    if (!canSubmitSplit || !selectedSplit) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedSplit.powerId,
        effectId: selectedSplit.effectId,
        targetIds: orderedSplitTargetIds,
        targetRanks: selectedSplitRanks,
        mode: "split",
        powerAttackPenalty: splitPowerAttackPenalty,
      });
      setLastSummary(summary);
      await load();
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano Dividido.",
      );
    }
  };

  const executeSecondary = async () => {
    if (!canSubmitSecondary || !selectedSecondary) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedSecondary.powerId,
        effectId: selectedSecondary.effectId,
        targetId: selectedTargetId,
        mode: "secondary",
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano com Efeito Secundário.",
      );
    }
  };

  const executeArea = async () => {
    if (!canSubmitArea || !selectedArea) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedArea.powerId,
        effectId: selectedArea.effectId,
        mode: "area-burst",
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área.",
      );
    }
  };

  const executeCloseConeArea = async () => {
    if (!canSubmitCloseConeArea || !selectedCloseConeArea) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedCloseConeArea.powerId,
        effectId: selectedCloseConeArea.effectId,
        mode: "area-close-cone",
        geometry: {
          shape: "cone",
          direction: { x: closeConeDirectionX, y: closeConeDirectionY },
        },
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área Cone.",
      );
    }
  };

  const executeCloseLineArea = async () => {
    if (!canSubmitCloseLineArea || !selectedCloseLineArea) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedCloseLineArea.powerId,
        effectId: selectedCloseLineArea.effectId,
        mode: "area-close-line",
        geometry: {
          shape: "line",
          direction: { x: closeLineDirectionX, y: closeLineDirectionY },
        },
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área Line.",
      );
    }
  };

  const executeRangedArea = async () => {
    if (!canSubmitRangedArea || !selectedRangedArea) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedRangedArea.powerId,
        effectId: selectedRangedArea.effectId,
        mode: "area-ranged-burst",
        geometry: {
          shape: "burst",
          origin: { x: rangedAreaOriginX, y: rangedAreaOriginY },
        },
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área à distância.",
      );
    }
  };

  const executeRangedLineArea = async () => {
    if (!canSubmitRangedLineArea || !selectedRangedLineArea) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedRangedLineArea.powerId,
        effectId: selectedRangedLineArea.effectId,
        mode: "area-ranged-line",
        geometry: {
          shape: "line",
          origin: {
            x: rangedLineAreaOriginX,
            y: rangedLineAreaOriginY,
          },
          direction: {
            x: rangedLineDirectionX,
            y: rangedLineDirectionY,
          },
        },
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área Line à distância.",
      );
    }
  };

  const executePerceptionArea = async () => {
    if (!canSubmitPerceptionArea || !selectedPerceptionArea || !options) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedPerceptionArea.powerId,
        effectId: selectedPerceptionArea.effectId,
        mode: "area-perception",
        geometry: {
          shape: "burst",
          origin: { x: perceptionOriginX, y: perceptionOriginY },
        },
        perception: {
          sense: selectedPerceptionArea.perceptionSense,
          originPerceived: true,
          targetEvidence: options.areaPerceptionTargets.map((target) => ({
            targetId: target.participantId,
            sense: selectedPerceptionArea.perceptionSense,
            targetPointPerceived: true as const,
          })),
        },
        ...(selectedPerceptionArea.selective
          ? {
              selection: {
                mode: "selective" as const,
                targetIds: selectedPerceptionAreaTargetIds,
              },
            }
          : {}),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área por Percepção.",
      );
    }
  };

  const executePerceptionLineArea = async () => {
    if (!canSubmitPerceptionLineArea || !selectedPerceptionLineArea || !options)
      return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedPerceptionLineArea.powerId,
        effectId: selectedPerceptionLineArea.effectId,
        mode: "area-perception-line",
        geometry: {
          shape: "line",
          origin: {
            x: perceptionLineAreaOriginX,
            y: perceptionLineAreaOriginY,
          },
          direction: {
            x: perceptionLineDirectionX,
            y: perceptionLineDirectionY,
          },
        },
        perception: {
          sense: selectedPerceptionLineArea.perceptionSense,
          originPerceived: true,
          targetEvidence: options.areaPerceptionTargets.map((target) => ({
            targetId: target.participantId,
            sense: selectedPerceptionLineArea.perceptionSense,
            targetPointPerceived: true as const,
          })),
        },
        ...(selectedPerceptionLineArea.selective
          ? {
              selection: {
                mode: "selective" as const,
                targetIds: selectedPerceptionLineAreaTargetIds,
              },
            }
          : {}),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar o Dano em Área Line por Percepção.",
      );
    }
  };

  if (quick) {
    const targetName = encounter.state.participants[preferredTargetId]?.label;
    const legalTarget = options?.targets.find(({ participantId }) => participantId === preferredTargetId);
    const result = lastSummary && !("mode" in lastSummary) && !isVehicleSummary(lastSummary)
      ? lastSummary : null;
    const roll = async () => {
      if (rollingRef.current || !legalTarget || selectedTargetId !== preferredTargetId || !canSubmit) return;
      rollingRef.current = true;
      setIsRolling(true);
      try { await execute(); }
      finally { rollingRef.current = false; setIsRolling(false); }
    };
    return (
      <section aria-label="Ataque pelo mapa" className="grid gap-4">
        <p className="min-w-0 break-words rounded-md border bg-muted/40 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Alvo</span>{" "}
          <span className="font-semibold">{targetName ?? "não está mais no mapa"}</span>
        </p>
        {canAttack && (loadState === "idle" || loadState === "loading") && !result && (
          <p role="status" className="text-sm text-muted-foreground">Carregando ataques da ficha…</p>
        )}
        {canAttack && loadState === "error" && (
          <div className="grid gap-2">
            <p role="alert" className="text-sm text-destructive">{loadError}</p>
            <Button type="button" variant="outline" onClick={() => void load()}>Tentar novamente</Button>
          </div>
        )}
        {canAttack && loadState === "ready" && !legalTarget && (
          <p role="status" className="text-sm text-muted-foreground">Esse personagem não está disponível para um ataque direto.</p>
        )}
        {canAttack && loadState === "ready" && legalTarget && (options?.attacks.length ? (
          <div className="grid gap-2">
            {options.attacks.length === 1 && selectedAttack ? (
              <div className="grid gap-1 text-sm">
                <span className="text-muted-foreground">Ataque da ficha</span>
                <span className="font-medium">{selectedAttack.label} · {attackRangeLabel(selectedAttack.range)}</span>
              </div>
            ) : (
              <>
                <label htmlFor="map-damage-attack" className="text-sm font-medium">Ataque da ficha</label>
                <NativeSelect id="map-damage-attack" className="w-full" value={selectedAttackKey}
                  onChange={(event) => setSelectedAttackKey(event.target.value)} disabled={isRolling || isExecuting}>
                  <option value="" disabled>Escolha um ataque</option>
                  {options.attacks.map((attack) => (
                    <option key={attack.powerId + ":" + attack.effectId} value={attack.powerId + ":" + attack.effectId}>
                      {attack.label} · {attackRangeLabel(attack.range)}
                    </option>
                  ))}
                </NativeSelect>
              </>
            )}
            {selectedTargetRange?.eligible === false && (
              <p role="status" className="text-sm text-muted-foreground">{selectedTargetRange.message}</p>
            )}
            <Button type="button" className="min-h-11" disabled={isRolling || !canSubmit || selectedTargetId !== preferredTargetId}
              onClick={() => void roll()}>{isRolling ? "Resolvendo ataque…" : "Rolar ataque"}</Button>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Sua ficha não tem um ataque de Dano direto disponível.</p>
        ))}
        {!canAttack && !lastSummary && (
          <p role="status" className="text-sm text-muted-foreground">{mustSkipAction ? "Uma condição impede esta ficha de agir." : "Você precisa estar no seu turno e ter uma ação padrão disponível."}</p>
        )}
        {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
        {result && (
          <div role="status" className="grid gap-1 rounded-md border bg-primary/5 p-3 text-sm">
            <p className="font-medium">{outcomeLabel(result, encounter.state.interposeWindow?.id)}</p>
            <p className="text-muted-foreground">
              Ataque {result.attackTotal} contra defesa {result.defenseClass}{result.criticalHit ? " · crítico" : ""}.
            </p>
            {result.resistance && <p className="text-muted-foreground">
              Resistência {result.resistance.total} contra CD {result.resistance.difficultyClass}.
            </p>}
            {result.target.conditions.length > 0 && <p>Condições: {result.target.conditions.join(", ")}.</p>}
          </div>
        )}
        {lastSummary && "mode" in lastSummary && lastSummary.mode === "countered" && (
          <p role="status" className="text-sm font-medium">Ataque interrompido por contraposição.</p>
        )}
        {canAttack && (
          <Button type="button" variant="ghost" className="min-h-11 justify-start" disabled={isRolling || isExecuting} onClick={() => {
            if (!rollingRef.current && !isExecuting) setAdvanced(true);
          }}>
            Ver outras formas de causar Dano
          </Button>
        )}
      </section>
    );
  }

  return (
    <Card aria-labelledby="encounter-damage-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-damage-title" className="text-base">
          Dano e condições
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          O ataque, a defesa e a resistência são resolvidos a partir das fichas
          vinculadas e do estado persistido do encontro.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {encounter.state.initiativeOrder.map((participantId) => {
              const participant = encounter.state.participants[participantId];
              const sessionParticipant =
                encounter.session?.participants[participantId];
              if (!participant || !sessionParticipant) return null;
              return (
                <div
                  key={participantId}
                  className="rounded-lg border bg-muted/20 px-3 py-2"
                >
                  <p className="font-medium">{participant.label}</p>
                  <p className="text-xs text-muted-foreground">
                    Penalidade em Resistência a Dano:{" "}
                    {getDamageResistancePenalty(sessionParticipant)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {sessionParticipant.conditions.length > 0
                      ? `Condições: ${sessionParticipant.conditions
                          .map((condition) => condition.label)
                          .join(", ")}`
                      : "Sem condições"}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Este encontro legado não possui estado de combate persistido.
          </p>
        )}

        {encounter.state.lastCharge && (
          <p
            className="text-sm text-muted-foreground"
            aria-label="Última Investida"
          >
            Última Investida{encounter.state.lastCharge.movementMode === "flight" ? " em voo" : ""} (rodada {encounter.state.lastCharge.round}):{" "}
            {encounter.state.participants[encounter.state.lastCharge.actorId]
              ?.label ?? encounter.state.lastCharge.actorId}
            {" → "}
            {encounter.state.participants[encounter.state.lastCharge.targetId]
              ?.label ?? encounter.state.lastCharge.targetId}
            {" · "}
            {encounter.state.lastCharge.outcome === "hit" ? "acertou" : "errou"}
            {" · "}
            {encounter.state.lastCharge.from.x},{" "}
            {encounter.state.lastCharge.from.y}
            {" → "}
            {encounter.state.lastCharge.to.x}, {encounter.state.lastCharge.to.y}
            .
          </p>
        )}

        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para atacar.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canAttack && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ataques
          </p>
        )}

        {canAttack && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canAttack &&
          loadState === "ready" &&
          options?.attacks.length === 0 &&
          options.areaBursts.length === 0 &&
          options.areaCloseCones.length === 0 &&
          options.areaCloseLines.length === 0 &&
          options.areaRangedBursts.length === 0 &&
          options.areaRangedLines.length === 0 &&
          options.areaPerceptions.length === 0 &&
          options.areaPerceptionLines.length === 0 &&
          options.multiattacks.length === 0 &&
          options.splits.length === 0 &&
          options.secondaries.length === 0 &&
          options.vehicleTargets.length === 0 &&
          options.objectTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum ataque de Dano compatível
            </p>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.objectTargets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Atacar objeto</h3>
                <p className="text-xs text-muted-foreground">
                  Finishing Attack usa um objeto inanimado indefeso; Smash ataca
                  a defesa do personagem que o segura. A rolagem, a CD de
                  Toughness e as consequências são resolvidas no servidor.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-object-damage-attack">Ataque</Label>
                  <NativeSelect
                    id="encounter-object-damage-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAttackKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um ataque</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Dano {attack.rank} ·{" "}
                        {attackRangeLabel(attack.range)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-object-damage-target">Objeto</Label>
                  <NativeSelect
                    id="encounter-object-damage-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedObjectTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      const targetId = event.target.value;
                      setSelectedObjectTargetId(targetId);
                      const target = options.objectTargets.find(
                        (candidate) => candidate.participantId === targetId,
                      );
                      setSelectedObjectAttackMode(
                        target?.objectAttackModes[0] ?? "finishing-routine",
                      );
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um objeto</option>
                    {options.objectTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.holderLabel
                          ? ` · portador: ${target.holderLabel}`
                          : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              {selectedObjectTarget && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-damage-mode">Modo</Label>
                    <NativeSelect
                      id="encounter-object-damage-mode"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedObjectAttackMode}
                      disabled={
                        isExecuting || selectedObjectAttackModes.length === 0
                      }
                      onChange={(event) =>
                        setSelectedObjectAttackMode(
                          event.target.value as EncounterObjectAttackMode,
                        )
                      }
                    >
                      <option value="">Selecione um modo</option>
                      {selectedObjectAttackModes.map((mode) => (
                        <option key={mode} value={mode}>
                          {objectAttackModeLabel(
                            mode,
                            selectedObjectTarget.holderLabel,
                            selectedObjectTarget.objectAttachment,
                          )}
                        </option>
                      ))}
                    </NativeSelect>
                    {selectedObjectAttackModes.length === 0 && (
                      <p className="text-xs text-destructive">
                        Este ataque à distância não pode usar Finishing Attack;
                        selecione um Dano corpo a corpo para este objeto.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-damage-intent">
                      Intenção contra o objeto
                    </Label>
                    <NativeSelect
                      id="encounter-object-damage-intent"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedObjectIntent}
                      disabled={isExecuting}
                      onChange={(event) =>
                        setSelectedObjectIntent(
                          event.target.value as InanimateObjectDamageIntent,
                        )
                      }
                    >
                      <option value="damage">Causar Dano</option>
                      <option value="bend-break-destroy">
                        Dobrar, quebrar ou destruir
                      </option>
                    </NativeSelect>
                  </div>
                </>
              )}
              <Button
                type="button"
                disabled={!canSubmitObject}
                onClick={executeObject}
              >
                {isExecuting
                  ? "Resolvendo ataque contra objeto…"
                  : "Atacar objeto"}
              </Button>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaPerceptionLines.length > 0 &&
          options.areaPerceptionTargets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área Line por Percepção</h3>
                <p className="text-xs text-muted-foreground">
                  Line de Perception Range. Declare a origem e a direção de um
                  ponto percebido; o servidor deriva comprimento, largura,
                  seleção e bloqueios; sem teste de ataque ou Dodge, somente
                  Toughness normal.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-perception-line">
                  Efeito
                </Label>
                <NativeSelect
                  id="encounter-damage-area-perception-line"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedPerceptionLineAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    const key = event.target.value;
                    setSelectedPerceptionLineAreaKey(key);
                    const area = options.areaPerceptionLines.find(
                      (candidate) =>
                        `${candidate.powerId}:${candidate.effectId}` === key,
                    );
                    setSelectedPerceptionLineAreaTargetIds(
                      area?.selective
                        ? options.areaPerceptionTargets.map(
                            (target) => target.participantId,
                          )
                        : [],
                    );
                    setActionError(null);
                  }}
                >
                  <option value="">
                    Selecione um Dano em Área Line por Percepção
                  </option>
                  {options.areaPerceptionLines.map((area) => (
                    <option
                      key={area.powerId + ":" + area.effectId}
                      value={area.powerId + ":" + area.effectId}
                    >
                      {area.label} · Dano {area.rank} · Line {area.lengthFeet} ×{" "}
                      {area.widthFeet} pés · Range Perception
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedPerceptionLineArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-line-origin-x">
                        Origem X
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-line-origin-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionLineAreaOriginX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionLineAreaOriginX(
                            Number(event.target.value),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-line-origin-y">
                        Origem Y
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-line-origin-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionLineAreaOriginY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionLineAreaOriginY(
                            Number(event.target.value),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-line-direction-x">
                        Direção X
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-line-direction-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionLineDirectionX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionLineDirectionX(
                            Number(event.target.value),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-line-direction-y">
                        Direção Y
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-line-direction-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionLineDirectionY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionLineDirectionY(
                            Number(event.target.value),
                          )
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sentido: {selectedPerceptionLineArea.perceptionSense}.{" "}
                    {selectedPerceptionLineArea.perceptionBlockMode === "cover"
                      ? "Cobertura total"
                      : "Ocultação"}{" "}
                    · {selectedPerceptionLineArea.areaApplications} graduações
                    de Área · comprimento G{" "}
                    {selectedPerceptionLineArea.lengthRank} (
                    {selectedPerceptionLineArea.lengthFeet} pés) · largura G{" "}
                    {selectedPerceptionLineArea.widthRank} (
                    {selectedPerceptionLineArea.widthFeet} pés). A origem e a
                    direção são declaradas pelo usuário; a seleção e os
                    resultados são resolvidos no servidor.
                  </p>
                  {selectedPerceptionLineArea.selective && (
                    <div className="space-y-2 rounded border border-dashed p-3">
                      <p className="text-xs font-medium">
                        Seletivo: escolha os alvos percebidos que serão afetados
                      </p>
                      {options.areaPerceptionTargets.map((target) => (
                        <label
                          key={target.participantId}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={selectedPerceptionLineAreaTargetIds.includes(
                              target.participantId,
                            )}
                            disabled={isExecuting}
                            onCheckedChange={(state) => setSelectedPerceptionLineAreaTargetIds(
                                (current) =>
                                  (state === true)
                                    ? current.includes(target.participantId)
                                      ? current
                                      : [...current, target.participantId]
                                    : current.filter(
                                        (targetId) =>
                                          targetId !== target.participantId,
                                      ),
                              )
                            }
                          />
                          {target.label}
                        </label>
                      ))}
                    </div>
                  )}
                  <Button
                    type="button"
                    disabled={!canSubmitPerceptionLineArea}
                    onClick={executePerceptionLineArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano em Área Line por Percepção…"
                      : "Usar Dano em Área Line por Percepção"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaCloseLines.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área Line</h3>
                <p className="text-xs text-muted-foreground">
                  Line Corpo a corpo planar com dimensões derivadas das
                  graduações de Área. A origem é derivada da posição do ator;
                  somente a direção é declarada. Cada alvo faz Dodge e, depois,
                  Toughness. Não há teste de ataque nem seleção de alvos no
                  cliente.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-close-line">Efeito</Label>
                <NativeSelect
                  id="encounter-damage-area-close-line"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedCloseLineAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedCloseLineAreaKey(event.target.value);
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione um Dano em Área Line</option>
                  {options.areaCloseLines.map((area) => (
                    <option
                      key={area.powerId + ":" + area.effectId}
                      value={area.powerId + ":" + area.effectId}
                    >
                      {area.label} · Dano {area.rank} · Área{" "}
                      {area.areaApplications} graduações · Line{" "}
                      {area.lengthFeet} × {area.widthFeet} pés
                      {area.includeSelf ? " · Afeta Usuário" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedCloseLineArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="damage-area-close-line-direction-x">
                        Direção X
                      </Label>
                      <Input
                        id="damage-area-close-line-direction-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={closeLineDirectionX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setCloseLineDirectionX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="damage-area-close-line-direction-y">
                        Direção Y
                      </Label>
                      <Input
                        id="damage-area-close-line-direction-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={closeLineDirectionY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setCloseLineDirectionY(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selectedCloseLineArea.areaApplications} graduações de Área
                    · comprimento G {selectedCloseLineArea.lengthRank} (
                    {selectedCloseLineArea.lengthFeet} pés) · largura G{" "}
                    {selectedCloseLineArea.widthRank} (
                    {selectedCloseLineArea.widthFeet} pés). A origem, seleção
                    dos personagens e resultados são resolvidos no servidor.
                  </p>
                  <Button
                    type="button"
                    disabled={!canSubmitCloseLineArea}
                    onClick={executeCloseLineArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano em Área Line…"
                      : "Usar Dano em Área Line"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaRangedBursts.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área à distância</h3>
                <p className="text-xs text-muted-foreground">
                  Burst de 30 pés com origem escolhida dentro do alcance curto
                  do poder. O servidor deriva todos os personagens na área,
                  incluindo o usuário; cada alvo faz Dodge e, depois, Toughness.
                  Não há teste de ataque nem IDs de alvo enviados pelo cliente.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-ranged">Efeito</Label>
                <NativeSelect
                  id="encounter-damage-area-ranged"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedRangedAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedRangedAreaKey(event.target.value);
                    setActionError(null);
                  }}
                >
                  <option value="">
                    Selecione um Dano em Área à distância
                  </option>
                  {options.areaRangedBursts.map((area) => (
                    <option
                      key={`${area.powerId}:${area.effectId}`}
                      value={`${area.powerId}:${area.effectId}`}
                    >
                      {area.label} · Dano {area.rank} · Burst {area.radiusFeet}{" "}
                      pés · alcance {area.rangeFeet} pés
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedRangedArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-origin-x">
                        Origem X
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-origin-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedAreaOriginX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedAreaOriginX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-origin-y">
                        Origem Y
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-origin-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedAreaOriginY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedAreaOriginY(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Raio: {selectedRangedArea.radiusFeet} pés. Alcance curto:{" "}
                    {selectedRangedArea.rangeFeet} pés. A origem é validada e a
                    seleção é derivada pelo servidor.
                  </p>
                  <Button
                    type="button"
                    disabled={!canSubmitRangedArea}
                    onClick={executeRangedArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano em Área à distância…"
                      : "Usar Dano em Área à distância"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          (options.attacks.length > 0 ||
            options.areaBursts.length > 0 ||
            options.areaCloseCones.length > 0 ||
            options.areaCloseLines.length > 0 ||
            options.areaRangedBursts.length > 0 ||
            options.areaRangedLines.length > 0 ||
            options.areaPerceptions.length > 0 ||
            options.multiattacks.length > 0 ||
            options.splits.length > 0 ||
            options.secondaries.length > 0 ||
            options.vehicleTargets.length > 0) &&
          options.targets.length === 0 &&
          (options.areaPerceptions.length === 0 ||
            options.areaPerceptionTargets.length === 0) &&
          options.vehicleTargets.length === 0 &&
          options.areaRangedBursts.length === 0 &&
          options.areaRangedLines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com ficha disponível.
            </p>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaRangedLines.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área Line à distância</h3>
                <p className="text-xs text-muted-foreground">
                  Line com origem escolhida dentro do alcance curto do poder. O
                  servidor deriva comprimento, largura e personagens na área,
                  incluindo o usuário; cada alvo faz Dodge e, depois, Toughness.
                  Não há teste de ataque nem IDs, dimensões ou graduações de
                  alvo enviados pelo cliente.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-ranged-line">
                  Efeito
                </Label>
                <NativeSelect
                  id="encounter-damage-area-ranged-line"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedRangedLineAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedRangedLineAreaKey(event.target.value);
                    setActionError(null);
                  }}
                >
                  <option value="">
                    Selecione um Dano em Área Line à distância
                  </option>
                  {options.areaRangedLines.map((area) => (
                    <option
                      key={area.powerId + ":" + area.effectId}
                      value={area.powerId + ":" + area.effectId}
                    >
                      {area.label} · Dano {area.rank} · Line {area.lengthFeet} ×{" "}
                      {area.widthFeet} pés · alcance {area.rangeFeet} pés
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedRangedLineArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-line-origin-x">
                        Origem X
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-line-origin-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedLineAreaOriginX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedLineAreaOriginX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-line-origin-y">
                        Origem Y
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-line-origin-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedLineAreaOriginY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedLineAreaOriginY(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-line-direction-x">
                        Direção X
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-line-direction-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedLineDirectionX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedLineDirectionX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-ranged-line-direction-y">
                        Direção Y
                      </Label>
                      <Input
                        id="encounter-damage-area-ranged-line-direction-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={rangedLineDirectionY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setRangedLineDirectionY(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selectedRangedLineArea.areaApplications} graduações de Área
                    · comprimento G {selectedRangedLineArea.lengthRank} (
                    {selectedRangedLineArea.lengthFeet} pés) · largura G{" "}
                    {selectedRangedLineArea.widthRank} (
                    {selectedRangedLineArea.widthFeet} pés) · alcance curto{" "}
                    {selectedRangedLineArea.rangeFeet} pés. A origem e a direção
                    são validadas; a seleção dos personagens e os resultados são
                    resolvidos no servidor.
                  </p>
                  <Button
                    type="button"
                    disabled={!canSubmitRangedLineArea}
                    onClick={executeRangedLineArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano em Área Line à distância…"
                      : "Usar Dano em Área Line à distância"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaPerceptions.length > 0 &&
          options.areaPerceptionTargets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área por Percepção</h3>
                <p className="text-xs text-muted-foreground">
                  Burst de Range Perception com raio de 30 pés. Declare um ponto
                  percebido e o servidor deriva a seleção e os bloqueios; sem
                  teste de ataque ou Dodge, somente Toughness normal.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-perception">Efeito</Label>
                <NativeSelect
                  id="encounter-damage-area-perception"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedPerceptionAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    const key = event.target.value;
                    setSelectedPerceptionAreaKey(key);
                    const area = options.areaPerceptions.find(
                      (candidate) =>
                        `${candidate.powerId}:${candidate.effectId}` === key,
                    );
                    setSelectedPerceptionAreaTargetIds(
                      area?.selective
                        ? options.areaPerceptionTargets.map(
                            (target) => target.participantId,
                          )
                        : [],
                    );
                    setActionError(null);
                  }}
                >
                  <option value="">
                    Selecione um Dano em Área por Percepção
                  </option>
                  {options.areaPerceptions.map((area) => (
                    <option
                      key={`${area.powerId}:${area.effectId}`}
                      value={`${area.powerId}:${area.effectId}`}
                    >
                      {area.label} · Dano {area.rank} · Burst {area.radiusFeet}{" "}
                      pés · Range Perception
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedPerceptionArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-origin-x">
                        Origem X
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-origin-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionOriginX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionOriginX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="encounter-damage-area-perception-origin-y">
                        Origem Y
                      </Label>
                      <Input
                        id="encounter-damage-area-perception-origin-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={perceptionOriginY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setPerceptionOriginY(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sentido: {selectedPerceptionArea.perceptionSense}.{" "}
                    {selectedPerceptionArea.perceptionBlockMode === "cover"
                      ? "Cobertura total"
                      : "Ocultação"}{" "}
                    é avaliada pelo servidor para cada participante com ficha.
                  </p>
                  {selectedPerceptionArea.selective && (
                    <div className="space-y-2 rounded border border-dashed p-3">
                      <p className="text-xs font-medium">
                        Seletivo: escolha os alvos percebidos que serão afetados
                      </p>
                      {options.areaPerceptionTargets.map((target) => (
                        <label
                          key={target.participantId}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={selectedPerceptionAreaTargetIds.includes(
                              target.participantId,
                            )}
                            disabled={isExecuting}
                            onCheckedChange={(state) => setSelectedPerceptionAreaTargetIds((current) =>
                                (state === true)
                                  ? current.includes(target.participantId)
                                    ? current
                                    : [...current, target.participantId]
                                  : current.filter(
                                      (targetId) =>
                                        targetId !== target.participantId,
                                    ),
                              )
                            }
                          />
                          {target.label}
                        </label>
                      ))}
                    </div>
                  )}
                  <Button
                    type="button"
                    disabled={!canSubmitPerceptionArea}
                    onClick={executePerceptionArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano por Percepção…"
                      : "Usar Dano por Percepção"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaBursts.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área</h3>
                <p className="text-xs text-muted-foreground">
                  Burst Corpo a corpo de 30 pés. O servidor deriva a origem e os
                  alvos pelas posições persistidas; cada alvo faz Dodge e,
                  depois, Toughness. Não há teste de ataque.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area">Efeito</Label>
                <NativeSelect
                  id="encounter-damage-area"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedAreaKey(event.target.value);
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione um Dano em Área</option>
                  {options.areaBursts.map((area) => (
                    <option
                      key={`${area.powerId}:${area.effectId}`}
                      value={`${area.powerId}:${area.effectId}`}
                    >
                      {area.label} · Dano {area.rank} · Burst {area.radiusFeet}{" "}
                      pés{area.includeSelf ? " · Afeta Usuário" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <Button
                type="button"
                disabled={!canSubmitArea}
                onClick={executeArea}
              >
                {isExecuting ? "Resolvendo Dano em Área…" : "Usar Dano em Área"}
              </Button>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.areaCloseCones.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano em Área Cone</h3>
                <p className="text-xs text-muted-foreground">
                  Cone Corpo a corpo planar. O cone tem comprimento e largura
                  derivados pelo servidor;{" "}
                  {"A origem é derivada da posição do ator; "}somente a direção
                  é declarada. Cada alvo faz Dodge e, depois, Toughness. Não há
                  teste de ataque nem seleção de alvos no cliente.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-area-close-cone">Efeito</Label>
                <NativeSelect
                  id="encounter-damage-area-close-cone"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedCloseConeAreaKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedCloseConeAreaKey(event.target.value);
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione um Dano em Área Cone</option>
                  {options.areaCloseCones.map((area) => (
                    <option
                      key={area.powerId + ":" + area.effectId}
                      value={area.powerId + ":" + area.effectId}
                    >
                      {area.label} · Dano {area.rank} · Cone {area.lengthFeet} ×{" "}
                      {area.widthFeet} pés
                      {area.includeSelf ? " · Afeta Usuário" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {selectedCloseConeArea && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="damage-area-close-cone-direction-x">
                        Direção X
                      </Label>
                      <Input
                        id="damage-area-close-cone-direction-x"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={closeConeDirectionX}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setCloseConeDirectionX(Number(event.target.value))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="damage-area-close-cone-direction-y">
                        Direção Y
                      </Label>
                      <Input
                        id="damage-area-close-cone-direction-y"
                        type="number"
                        step={1}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={closeConeDirectionY}
                        disabled={isExecuting}
                        onChange={(event) =>
                          setCloseConeDirectionY(Number(event.target.value))
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Comprimento: {selectedCloseConeArea.lengthFeet} pés ·
                    largura: {selectedCloseConeArea.widthFeet} pés. A origem,
                    seleção dos personagens e resultados são resolvidos no
                    servidor.
                  </p>
                  <Button
                    type="button"
                    disabled={!canSubmitCloseConeArea}
                    onClick={executeCloseConeArea}
                  >
                    {isExecuting
                      ? "Resolvendo Dano em Área Cone…"
                      : "Usar Dano em Área Cone"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.secondaries.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano com Efeito Secundário</h3>
                <p className="text-xs text-muted-foreground">
                  O Dano ocorre agora e, se o ataque acertar, repete-se no fim
                  do seu próximo turno. Efeitos Secundários do mesmo poder não
                  se acumulam: um novo acerto substitui o efeito pendente.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-damage-secondary">Ataque</Label>
                  <NativeSelect
                    id="encounter-damage-secondary"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedSecondaryKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedSecondaryKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um Efeito Secundário</option>
                    {options.secondaries.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Dano {attack.rank} ·{" "}
                        {attackRangeLabel(attack.range)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  {activeTradeoff && (
                  <p role="status" className="text-xs text-muted-foreground">
                    {ATTACK_TRADEOFF_UNSUPPORTED_PROFILE}
                  </p>
                )}
                <Label htmlFor="encounter-damage-secondary-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-damage-secondary-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                disabled={!canSubmitSecondary}
                onClick={executeSecondary}
              >
                {isExecuting
                  ? "Resolvendo Efeito Secundário…"
                  : "Usar Efeito Secundário"}
              </Button>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-damage-attack">Ataque</Label>
                  <NativeSelect
                    id="encounter-damage-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAttackKey(event.target.value);
                      setRicochetRows([]);
                      setSelectedPowerAttackPenalty(
                        activePowerAttackPenalty ?? 0,
                      );
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um ataque</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Dano {attack.rank} ·{" "}
                        {attackRangeLabel(attack.range)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-damage-target">Alvo</Label>
                  <NativeSelect
                    id="encounter-damage-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.targets.map((target) => {
                      const targetRange = getDirectTargetRange(
                        target.participantId,
                      );
                      return (
                        <option
                          key={target.participantId}
                          value={target.participantId}
                        >
                          {target.label}
                          {targetRange?.eligible === false
                            ? ` · ${targetRange.message}`
                            : ""}
                        </option>
                      );
                    })}
                  </NativeSelect>
                  {selectedTargetRange?.eligible === false && (
                    <p className="text-xs text-muted-foreground" role="status">
                      {selectedTargetRange.message}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                {selectedAttack && (
                  <EncounterAttackTradeoffControls
                    value={attackTradeoff}
                    active={activeTradeoff}
                  caps={options.attackTradeoffCaps}
                    onChange={setAttackTradeoff}
                    disabled={isExecuting || activePowerAttackPenalty !== undefined || selectedPowerAttackPenalty > 0}
                  />
                )}
                <Label htmlFor="encounter-damage-power-attack">
                  Ataque Poderoso · penalidade no ataque e bônus no Dano
                </Label>
                <NativeSelect
                  id="encounter-damage-power-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={activePowerAttackPenalty ?? selectedPowerAttackPenalty}
                  disabled={
                    (Boolean(selectedAttack) && Boolean(attackTradeoff || activeTradeoff)) || isExecuting || !selectedAttack || hasActivePowerAttack
                  }
                  onChange={(event) => {
                    setSelectedPowerAttackPenalty(Number(event.target.value));
                    setActionError(null);
                  }}
                >
                  {Array.from(
                    { length: maxPowerAttackPenalty + 1 },
                    (_, penalty) => penalty,
                  ).map((penalty) => (
                    <option key={penalty} value={penalty}>
                      {penalty === 0
                        ? "Sem Ataque Poderoso"
                        : `−${penalty} ataque / +${penalty} Dano`}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  {hasActivePowerAttack
                    ? `Ataque Poderoso −${activePowerAttackPenalty}/+${activePowerAttackPenalty}; a escolha se mantém até seu próximo turno.`
                    : "O máximo é calculado pela vantagem do personagem e pela graduação do efeito; o servidor também verifica o bônus de ataque disponível antes de rolar."}
                </p>
              </div>
              {ricochetsBought > 0 && <EncounterRicochetPlanner rows={ricochetRows}
                maximum={ricochetsBought} walls={encounter.state.lineOfEffectBlockers ?? []}
                disabled={isExecuting} onChange={setRicochetRows} />}
              {ricochetEnabled && announcedDamage && <p role="status" className="text-xs text-muted-foreground">
                Retire ou resolva o anúncio antes do ataque com ricochete.
              </p>}
              {selectedAttack?.range === "close" && (
                <div className="space-y-2 rounded-md border p-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={chargeEnabled}
                      disabled={isExecuting}
                      onCheckedChange={(state) => setChargeSelected((state === true))
                      }
                    />
                    Investida
                  </label>
                  {chargeEnabled && (
                    <>
                      <p className="text-xs text-muted-foreground">
                        Avance em linha reta até o alcance corpo a corpo. A ação
                        padrão inclui deslocamento e ataque com −2.
                      </p>
                      {(options?.chargeModes?.length ?? 0) > 1 && (
                        <label className="grid gap-1 text-sm">
                          Como se deslocar
                          <NativeSelect value={activeChargeMode} onChange={(event) => setChargeMode(event.target.value === "flight" ? "flight" : "ground")}
                            className="min-h-11 rounded-md border bg-background px-2" disabled={isExecuting}>
                            {options?.chargeModes?.map(({mode, label}) => <option key={mode} value={mode}>{label}</option>)}
                          </NativeSelect>
                        </label>
                      )}
                      <div className="grid min-w-0 grid-cols-2 gap-2">
                        <label className="block text-sm">
                          Destino X (pés)
                          <Input
                            type="number"
                            step={1}
                            value={chargeX}
                            disabled={isExecuting}
                            onChange={(event) => setChargeX(event.target.value)}
                            className="block w-full min-w-0 rounded border bg-background p-2"
                          />
                        </label>
                        <label className="block text-sm">
                          Destino Y (pés)
                          <Input
                            type="number"
                            step={1}
                            value={chargeY}
                            disabled={isExecuting}
                            onChange={(event) => setChargeY(event.target.value)}
                            className="block w-full min-w-0 rounded border bg-background p-2"
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}
              {canUseMinionRoutine && (
                <Button type="button" variant="outline" onClick={() => void execute(false, true)}>
                  Ataque de rotina (10 + bônus)
                </Button>
              )}
              <Button type="button" disabled={!canSubmit || (ricochetEnabled && Boolean(announcedDamage))} onClick={() => void execute()}>
                {isExecuting
                  ? "Resolvendo ataque…"
                  : ricochetEnabled ? "Atacar com ricochete"
                  : chargeEnabled
                    ? "Executar Investida"
                    : "Atacar"}
              </Button>
              {canDeclareExtraEffort && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canSubmit}
                  onClick={() => void execute(true)}
                >
                  Atacar com Esforço Extra
                </Button>
              )}
              {canDeclareExtraEffort && (
                <p className="text-xs text-muted-foreground">
                  Usa o Bônus neste ataque e causa fadiga no início do seu
                  próximo turno.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Esta primeira integração aceita Dano padrão instantâneo, corpo a
                corpo ou à distância. Variantes que exigem outro fluxo de alvo
                permanecem indisponíveis; o Dano Dividido possui seleção própria
                para preservar a alocação por alvo.
              </p>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.vehicleTargets.length > 0 && (
            <div
              className="space-y-4 rounded-lg border border-amber-400/30 p-4"
              aria-label="Ataque contra veículo"
            >
              <div className="space-y-1">
                <h3 className="font-medium">Atacar veículo</h3>
                <p className="text-xs text-muted-foreground">
                  O veículo usa a Defesa e a Toughness do perfil congelado. Ele
                  compartilha a iniciativa do participante vinculado; uma falha
                  de Toughness aplica um dano de Equipment escolhido abaixo.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-vehicle-damage-attack">
                    Ataque
                  </Label>
                  <NativeSelect
                    id="encounter-vehicle-damage-attack"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAttackKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAttackKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um ataque</option>
                    {options.attacks.map((attack) => (
                      <option
                        key={`${attack.powerId}:${attack.effectId}`}
                        value={`${attack.powerId}:${attack.effectId}`}
                      >
                        {attack.label} · Dano {attack.rank} ·{" "}
                        {attackRangeLabel(attack.range)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-vehicle-damage-target">
                    Veículo
                  </Label>
                  <NativeSelect
                    id="encounter-vehicle-damage-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedVehicleTargetKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedVehicleTargetKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um veículo</option>
                    {options.vehicleTargets.map((target) => (
                      <option
                        key={vehicleTargetKey(target)}
                        value={vehicleTargetKey(target)}
                      >
                        {target.label} · Defesa {target.defenseClass} ·
                        Toughness {target.toughness}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              {selectedVehicleTarget && (
                <div className="space-y-2">
                  <Label htmlFor="encounter-vehicle-damage-mode">
                    Dano de Equipment em falha
                  </Label>
                  <NativeSelect
                    id="encounter-vehicle-damage-mode"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedVehicleDamageMode}
                    disabled={isExecuting}
                    onChange={(event) =>
                      setSelectedVehicleDamageMode(
                        event.target.value as
                          | "feature-loss"
                          | "circumstance-penalty",
                      )
                    }
                  >
                    <option value="feature-loss">Perder uma Feature</option>
                    <option value="circumstance-penalty">
                      Penalidade circunstancial −1
                    </option>
                  </NativeSelect>
                  <p className="text-xs text-muted-foreground">
                    Estado persistido: {selectedVehicleTarget.condition} ·
                    Feature perdida{" "}
                    {selectedVehicleTarget.damage.lostFeatureCount} · penalidade
                    circunstancial{" "}
                    {selectedVehicleTarget.damage.circumstancePenalty}.
                  </p>
                </div>
              )}
              <Button
                type="button"
                disabled={!canSubmitVehicle}
                onClick={executeVehicle}
              >
                {isExecuting
                  ? "Resolvendo ataque contra veículo…"
                  : "Atacar veículo"}
              </Button>
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.splits.length > 0 &&
          options.targets.length >= 2 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Dano Dividido</h3>
                <p className="text-xs text-muted-foreground">
                  Distribua o orçamento total entre pelo menos dois alvos. Há
                  uma única jogada de ataque, comparada com a defesa de cada
                  alvo; as resistências são resolvidas na ordem selecionada.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-split">Ataque</Label>
                <NativeSelect
                  id="encounter-damage-split"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedSplitKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    const nextKey = event.target.value;
                    const nextSplit = options.splits.find(
                      (attack) =>
                        `${attack.powerId}:${attack.effectId}` === nextKey,
                    );
                    setSelectedSplitKey(nextKey);
                    setSelectedSplitPowerAttackPenalty(
                      activePowerAttackPenalty ?? 0,
                    );
                    if (nextSplit) {
                      const nextSplitBudget =
                        nextSplit.rank + (activePowerAttackPenalty ?? 0);
                      const maxTargets = Math.min(
                        nextSplit.maxTargets,
                        nextSplitBudget,
                      );
                      const nextTargetIds =
                        selectedSplitTargetIds.length >= 2
                          ? selectedSplitTargetIds.slice(0, maxTargets)
                          : options.targets
                              .slice(0, maxTargets)
                              .map((target) => target.participantId);
                      setSelectedSplitTargetIds(nextTargetIds);
                      setSelectedSplitTargetRanks(
                        splitRanksFor(nextSplitBudget, nextTargetIds.length),
                      );
                    } else {
                      setSelectedSplitTargetRanks([]);
                    }
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione um Dano Dividido</option>
                  {options.splits.map((attack) => (
                    <option
                      key={`${attack.powerId}:${attack.effectId}`}
                      value={`${attack.powerId}:${attack.effectId}`}
                    >
                      {attack.label} · Dano {attack.rank} · Dividido{" "}
                      {attack.splitRank} · {attackRangeLabel(attack.range)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                {activeTradeoff && (
                  <p role="status" className="text-xs text-muted-foreground">
                    {ATTACK_TRADEOFF_UNSUPPORTED_PROFILE}
                  </p>
                )}
                <Label htmlFor="encounter-damage-split-power-attack">
                  Ataque Poderoso
                </Label>
                <NativeSelect
                  id="encounter-damage-split-power-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={splitPowerAttackPenalty}
                  disabled={
                    isExecuting || !selectedSplit || hasActivePowerAttack || Boolean(activeTradeoff)
                  }
                  onChange={(event) => {
                    setSelectedSplitPowerAttackPenalty(
                      Number(event.target.value),
                    );
                    setSelectedSplitTargetRanks([]);
                    setActionError(null);
                  }}
                >
                  {Array.from(
                    { length: maxSplitPowerAttackPenalty + 1 },
                    (_, penalty) => (
                      <option key={penalty} value={penalty}>
                        {penalty === 0
                          ? "Sem Ataque Poderoso"
                          : `−${penalty} no ataque / +${penalty} no orçamento total`}
                      </option>
                    ),
                  )}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  {hasActivePowerAttack
                    ? `A penalidade ${activePowerAttackPenalty} se mantém até seu próximo turno.`
                    : "O servidor valida os limites; o bônus aumenta o total antes da divisão, não cada parcela."}
                </p>
              </div>
              {selectedSplit && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">
                      Alvos (selecione 2 ou mais)
                    </legend>
                    <select
                      id="encounter-damage-split-targets"
                      multiple
                      size={Math.min(
                        Math.max(
                          Math.min(selectedSplit.maxTargets, splitRankBudget),
                          2,
                        ),
                        6,
                      )}
                      className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedSplitTargetIds}
                      disabled={isExecuting}
                      onChange={(event) => {
                        const selectedIds = Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        );
                        const maxTargets = Math.min(
                          selectedSplit.maxTargets,
                          splitRankBudget,
                        );
                        setSelectedSplitTargetIds(
                          selectedIds.slice(0, maxTargets),
                        );
                        setSelectedSplitTargetRanks(
                          splitRanksFor(
                            splitRankBudget,
                            Math.min(selectedIds.length, maxTargets),
                          ),
                        );
                        setActionError(
                          selectedIds.length > maxTargets
                            ? `Este poder pode atingir no máximo ${maxTargets} alvos com Dividido.`
                            : null,
                        );
                      }}
                    >
                      {options.targets.map((target) => (
                        <option
                          key={target.participantId}
                          value={target.participantId}
                        >
                          {target.label}
                        </option>
                      ))}
                    </select>
                  </fieldset>
                  <div className="space-y-2 rounded-md border border-dashed p-3">
                    <p className="text-xs text-muted-foreground">
                      Distribua as {splitRankBudget} graduações entre os alvos.
                      Cada alvo precisa receber pelo menos 1.
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {orderedSplitTargetIds.map((targetId, index) => (
                        <div key={targetId} className="space-y-1">
                          <Label
                            htmlFor={`encounter-damage-split-rank-${targetId}`}
                          >
                            {options.targets.find(
                              (target) => target.participantId === targetId,
                            )?.label ?? targetId}
                          </Label>
                          <Input
                            id={`encounter-damage-split-rank-${targetId}`}
                            type="number"
                            min={1}
                            max={splitRankBudget}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={selectedSplitRanks[index] ?? ""}
                            disabled={isExecuting}
                            onChange={(event) => {
                              const nextRanks = [...selectedSplitRanks];
                              nextRanks[index] = Number(event.target.value);
                              setSelectedSplitTargetRanks(nextRanks);
                              setActionError(null);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Total distribuído:{" "}
                      {selectedSplitRanks.reduce(
                        (total, rank) =>
                          total + (Number.isFinite(rank) ? rank : 0),
                        0,
                      )}{" "}
                      / {splitRankBudget}
                    </p>
                  </div>
                  <Button
                    type="button"
                    disabled={!canSubmitSplit}
                    onClick={executeSplit}
                  >
                    {isExecuting
                      ? "Resolvendo Dano Dividido…"
                      : "Usar Dano Dividido"}
                  </Button>
                </>
              )}
            </div>
          )}

        {canAttack &&
          loadState === "ready" &&
          options &&
          options.multiattacks.length > 0 &&
          options.targets.length >= 2 && (
            <div className="space-y-4 rounded-lg border border-primary/20 p-4">
              <div className="space-y-1">
                <h3 className="font-medium">Multiataque de Dano</h3>
                <p className="text-xs text-muted-foreground">
                  Escolha pelo menos dois alvos. Cada ataque e a resistência são
                  resolvidos pelo servidor na ordem exibida.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="encounter-damage-multiattack">Ataque</Label>
                <NativeSelect
                  id="encounter-damage-multiattack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedMultiattackKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedMultiattackKey(event.target.value);
                    if (activePowerAttackPenalty === undefined) {
                      const nextAttack = options.multiattacks.find(
                        (attack) =>
                          `${attack.powerId}:${attack.effectId}` ===
                          event.target.value,
                      );
                      setSelectedMultiattackPowerAttackPenalty((current) =>
                        Math.min(current, nextAttack?.rank ?? 0),
                      );
                    }
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione um Multiataque</option>
                  {options.multiattacks.map((attack) => (
                    <option
                      key={`${attack.powerId}:${attack.effectId}`}
                      value={`${attack.powerId}:${attack.effectId}`}
                    >
                      {attack.label} · Dano {attack.rank} ·{" "}
                      {attackRangeLabel(attack.range)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Alvos</legend>
                {options.targets.map((target) => (
                  <label
                    key={target.participantId}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={selectedMultiattackTargetIds.includes(
                        target.participantId,
                      )}
                      disabled={isExecuting}
                      onCheckedChange={() => {
                        setSelectedMultiattackTargetIds((current) =>
                          current.includes(target.participantId)
                            ? current.filter(
                                (candidate) =>
                                  candidate !== target.participantId,
                              )
                            : [...current, target.participantId],
                        );
                        setActionError(null);
                      }}
                    />
                    {target.label}
                  </label>
                ))}
              </fieldset>
              <div className="space-y-2">
                {activeTradeoff && (
                  <p role="status" className="text-xs text-muted-foreground">
                    {ATTACK_TRADEOFF_UNSUPPORTED_PROFILE}
                  </p>
                )}
                <Label htmlFor="encounter-damage-multiattack-power-attack">
                  Ataque Poderoso · penalidade no ataque e bônus no Dano
                </Label>
                <NativeSelect
                  id="encounter-damage-multiattack-power-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={multiattackPowerAttackPenalty}
                  disabled={
                    isExecuting || !selectedMultiattack || hasActivePowerAttack || Boolean(activeTradeoff)
                  }
                  onChange={(event) => {
                    setSelectedMultiattackPowerAttackPenalty(
                      Number(event.target.value),
                    );
                    setActionError(null);
                  }}
                >
                  {Array.from(
                    { length: maxMultiattackPowerAttackPenalty + 1 },
                    (_, penalty) => penalty,
                  ).map((penalty) => (
                    <option key={penalty} value={penalty}>
                      {penalty === 0
                        ? "Sem Ataque Poderoso"
                        : `−${penalty} ataque / +${penalty} Dano`}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  {hasActivePowerAttack
                    ? `Ataque Poderoso −${activePowerAttackPenalty}/+${activePowerAttackPenalty}; a escolha se mantém até seu próximo turno.`
                    : "O máximo é calculado pela vantagem do personagem e pela graduação do efeito; o servidor também verifica o bônus de ataque disponível antes de rolar."}
                </p>
              </div>
              <Button
                type="button"
                disabled={!canSubmitMultiattack}
                onClick={executeMultiattack}
              >
                {isExecuting
                  ? "Resolvendo Multiataque…"
                  : "Executar Multiataque"}
              </Button>
            </div>
          )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastSummary &&
          !("mode" in lastSummary && lastSummary.mode === "countered") &&
          !isPerceptionAreaSummary(lastSummary) &&
          !isPerceptionLineAreaSummary(lastSummary) &&
          !isAreaSummary(lastSummary) &&
          !isCloseConeAreaSummary(lastSummary) &&
          !isCloseLineAreaSummary(lastSummary) &&
          !isRangedAreaSummary(lastSummary) &&
          !isRangedLineAreaSummary(lastSummary) &&
          !isMultiTargetEncounterDamageSummary(lastSummary) &&
          !isSecondarySummary(lastSummary) &&
          !isObjectSummary(lastSummary) &&
          !isVehicleSummary(lastSummary) && (
            <div
              role="status"
              className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
            >
              <p className="font-medium">
                {outcomeLabel(lastSummary, encounter.state.interposeWindow?.id)}
              </p>
              <p className="text-muted-foreground">
                {lastSummary.minionRoutine ? "Ataque de rotina" : "Ataque"} {lastSummary.attackTotal} contra defesa{" "}
                {lastSummary.defenseClass}
                {lastSummary.criticalHit ? " · crítico" : ""}.
              </p>
              {"extraEffortBonus" in lastSummary &&
                typeof lastSummary.extraEffortBonus === "number" && (
                  <p className="text-muted-foreground">
                    Esforço Extra: +{lastSummary.extraEffortBonus} na rolagem de
                    ataque.
                  </p>
                )}
              {lastSummary.powerAttackPenalty !== undefined &&
                lastSummary.powerAttackPenalty > 0 && (
                  <p className="text-muted-foreground">
                    Ataque Poderoso: −{lastSummary.powerAttackPenalty} no
                    ataque, +{lastSummary.powerAttackPenalty} no Dano (graduação{" "}
                    {lastSummary.effectiveDamageRank}).
                  </p>
                )}
              {lastSummary.resistance && (
                <p className="text-muted-foreground">
                  Resistência {lastSummary.resistance.total} contra CD{" "}
                  {lastSummary.resistance.difficultyClass}.
                </p>
              )}
              <p className="text-muted-foreground">
                Penalidade em Resistência a Dano do alvo:{" "}
                {lastSummary.target.damageResistancePenalty}.{" "}
                {lastSummary.target.conditions.length > 0
                  ? `Condições: ${lastSummary.target.conditions.join(", ")}.`
                  : "Sem condições."}
              </p>
            </div>
          )}
        {lastSummary && "mode" in lastSummary && lastSummary.mode === "countered" && (
          <div role="status" className="space-y-1 rounded-lg border border-border px-3 py-3 text-sm">
            <p className="font-medium">Ataque interrompido por contraposição</p>
            {lastSummary.receipt.result && (
              <p className="text-muted-foreground">
                Contrapartida {lastSummary.receipt.result.firstTotal} × ataque {lastSummary.receipt.result.secondTotal}.
                O alvo não recebeu Dano.
              </p>
            )}
          </div>
        )}
        {lastSummary && isVehicleSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Ataque contra veículo resolvido</p>
            <p className="text-muted-foreground">
              {lastSummary.outcome === "hit" ? "Acerto" : "Erro"} · ataque{" "}
              {lastSummary.attackTotal} contra Defesa {lastSummary.defenseClass}
              {lastSummary.criticalHit ? " · crítico" : ""}. Veículo{" "}
              {lastSummary.vehicle.label} usa Toughness{" "}
              {lastSummary.vehicle.toughness}.
            </p>
            {lastSummary.resistance && (
              <p className="text-muted-foreground">
                Toughness {lastSummary.resistance.total} contra CD{" "}
                {lastSummary.resistance.difficultyClass}:{" "}
                {lastSummary.resistance.outcome === "resisted"
                  ? "resistiu"
                  : `falhou (${lastSummary.vehicle.damageMode})`}
                .
              </p>
            )}
            <p className="text-muted-foreground">
              Estado persistido: {lastSummary.vehicle.condition} · Feature
              perdida {lastSummary.vehicle.damage.lostFeatureCount} · penalidade
              circunstancial {lastSummary.vehicle.damage.circumstancePenalty}.
            </p>
          </div>
        )}
        {lastSummary && isObjectSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Ataque contra objeto resolvido</p>
            <p className="text-muted-foreground">
              {objectAttackModeLabel(lastSummary.object.attackMode)} · ataque{" "}
              {lastSummary.attackTotal} contra defesa {lastSummary.defenseClass}
              {lastSummary.criticalHit ? " · crítico" : ""}.
            </p>
            {lastSummary.resistance && (
              <p className="text-muted-foreground">
                Toughness {lastSummary.object.effectiveToughness} contra CD{" "}
                {lastSummary.resistance.difficultyClass}; resultado{" "}
                {lastSummary.resistance.total}.
              </p>
            )}
            <p className="text-muted-foreground">
              Intenção: {lastSummary.object.intent}; estado do objeto:{" "}
              {lastSummary.object.structuralState}. Penalidade em Resistência a
              Dano: {lastSummary.target.damageResistancePenalty}.
            </p>
          </div>
        )}
        {lastSummary && isAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano em Área resolvido</p>
            <p className="text-muted-foreground">
              Burst de {lastSummary.radiusFeet} pés na origem (
              {lastSummary.origin.x}, {lastSummary.origin.y}); uma ação padrão
              foi consumida e não houve teste de ataque.{" "}
              {lastSummary.includeSelf
                ? "O efeito inclui o usuário."
                : "O efeito não inclui o usuário."}
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                {target.selected && target.dodge && (
                  <p className="text-muted-foreground">
                    Dodge {target.dodge.total} contra CD{" "}
                    {target.dodge.difficultyClass} (
                    {target.dodge.outcome === "dodged"
                      ? `Dano reduzido para ${target.dodge.effectiveDamageRank}`
                      : `Dano integral ${target.dodge.effectiveDamageRank}`}
                    ).
                  </p>
                )}
                {target.selected && target.resistance && (
                  <p className="text-muted-foreground">
                    Toughness {target.resistance.total} contra CD{" "}
                    {target.resistance.difficultyClass}:{" "}
                    {target.resistance.outcome === "resisted"
                      ? "resistiu"
                      : "sofreu as consequências"}
                    .
                  </p>
                )}
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? `Condições: ${target.target.conditions.join(", ")}.`
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isCloseConeAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano em Área Cone resolvido</p>
            <p className="text-muted-foreground">
              Cone de {lastSummary.lengthFeet} × {lastSummary.widthFeet} pés na
              origem ({lastSummary.origin.x}, {lastSummary.origin.y}), direção (
              {lastSummary.direction.x}, {lastSummary.direction.y}); uma ação
              padrão foi consumida e não houve teste de ataque.{" "}
              {lastSummary.includeSelf
                ? "O efeito inclui o usuário."
                : "O efeito não inclui o usuário."}
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                {target.selected && target.dodge && (
                  <p className="text-muted-foreground">
                    Dodge {target.dodge.total} contra CD{" "}
                    {target.dodge.difficultyClass} (
                    {target.dodge.outcome === "dodged"
                      ? "Dano reduzido para " + target.dodge.effectiveDamageRank
                      : "Dano integral " + target.dodge.effectiveDamageRank}
                    ).
                  </p>
                )}
                {target.selected && target.resistance && (
                  <p className="text-muted-foreground">
                    Toughness {target.resistance.total} contra CD{" "}
                    {target.resistance.difficultyClass}:{" "}
                    {target.resistance.outcome === "resisted"
                      ? "resistiu"
                      : "sofreu as consequências"}
                    .
                  </p>
                )}
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? "Condições: " + target.target.conditions.join(", ") + "."
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isCloseLineAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano em Área Line resolvido</p>
            <p className="text-muted-foreground">
              Line de {lastSummary.lengthFeet} × {lastSummary.widthFeet} pés na
              origem ({lastSummary.origin.x}, {lastSummary.origin.y}), direção (
              {lastSummary.direction.x}, {lastSummary.direction.y}); Área{" "}
              {lastSummary.areaApplications} graduações, comprimento G{" "}
              {lastSummary.lengthRank}, largura G {lastSummary.widthRank}; uma
              ação padrão foi consumida e não houve teste de ataque.{" "}
              {lastSummary.includeSelf
                ? "O efeito inclui o usuário."
                : "O efeito não inclui o usuário."}
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                {target.selected && target.dodge && (
                  <p className="text-muted-foreground">
                    Dodge {target.dodge.total} contra CD{" "}
                    {target.dodge.difficultyClass} (
                    {target.dodge.outcome === "dodged"
                      ? "Dano reduzido para " + target.dodge.effectiveDamageRank
                      : "Dano integral " + target.dodge.effectiveDamageRank}
                    ).
                  </p>
                )}
                {target.selected && target.resistance && (
                  <p className="text-muted-foreground">
                    Toughness {target.resistance.total} contra CD{" "}
                    {target.resistance.difficultyClass}:{" "}
                    {target.resistance.outcome === "resisted"
                      ? "resistiu"
                      : "sofreu as consequências"}
                    .
                  </p>
                )}
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? "Condições: " + target.target.conditions.join(", ") + "."
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isRangedAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano em Área à distância resolvido</p>
            <p className="text-muted-foreground">
              Burst de {lastSummary.radiusFeet} pés na origem (
              {lastSummary.origin.x}, {lastSummary.origin.y}), dentro do alcance
              curto de {lastSummary.rangeFeet} pés; uma ação padrão foi
              consumida e não houve teste de ataque.
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                {target.selected && target.dodge && (
                  <p className="text-muted-foreground">
                    Dodge {target.dodge.total} contra CD{" "}
                    {target.dodge.difficultyClass} (
                    {target.dodge.outcome === "dodged"
                      ? "Dano reduzido para " + target.dodge.effectiveDamageRank
                      : "Dano integral " + target.dodge.effectiveDamageRank}
                    ).
                  </p>
                )}
                {target.selected && target.resistance && (
                  <p className="text-muted-foreground">
                    Toughness {target.resistance.total} contra CD{" "}
                    {target.resistance.difficultyClass}:{" "}
                    {target.resistance.outcome === "resisted"
                      ? "resistiu"
                      : "sofreu as consequências"}
                    .
                  </p>
                )}
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? "Condições: " + target.target.conditions.join(", ") + "."
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isRangedLineAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">
              Dano em Área Line à distância resolvido
            </p>
            <p className="text-muted-foreground">
              Line de {lastSummary.lengthFeet} × {lastSummary.widthFeet} pés na
              origem ({lastSummary.origin.x}, {lastSummary.origin.y}), direção (
              {lastSummary.direction.x}, {lastSummary.direction.y}), dentro do
              alcance curto de {lastSummary.rangeFeet} pés; Área{" "}
              {lastSummary.areaApplications} graduações, comprimento G{" "}
              {lastSummary.lengthRank}, largura G {lastSummary.widthRank}; uma
              ação padrão foi consumida e não houve teste de ataque.
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                {target.selected && target.dodge && (
                  <p className="text-muted-foreground">
                    Dodge {target.dodge.total} contra CD{" "}
                    {target.dodge.difficultyClass} (
                    {target.dodge.outcome === "dodged"
                      ? "Dano reduzido para " + target.dodge.effectiveDamageRank
                      : "Dano integral " + target.dodge.effectiveDamageRank}
                    ).
                  </p>
                )}
                {target.selected && target.resistance && (
                  <p className="text-muted-foreground">
                    Toughness {target.resistance.total} contra CD{" "}
                    {target.resistance.difficultyClass}:{" "}
                    {target.resistance.outcome === "resisted"
                      ? "resistiu"
                      : "sofreu as consequências"}
                    .
                  </p>
                )}
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? "Condições: " + target.target.conditions.join(", ") + "."
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isPerceptionAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano em Área por Percepção resolvido</p>
            <p className="text-muted-foreground">
              Burst de {lastSummary.radiusFeet} pés na origem (
              {lastSummary.origin.x}, {lastSummary.origin.y}), sentido{" "}
              {lastSummary.perceptionSense} e{" "}
              {lastSummary.perceptionBlockMode === "cover"
                ? "Cobertura total"
                : "Ocultação"}
              ; {lastSummary.selective ? "efeito Seletivo; " : ""}sem teste de
              ataque ou Dodge. Uma ação padrão foi consumida.
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                <p className="text-muted-foreground">
                  {target.outcome === "not-selected"
                    ? "Nenhuma resistência foi rolada."
                    : target.outcome === "impervious"
                      ? "Impervious: nenhuma resistência foi rolada."
                      : target.outcome === "resisted"
                        ? "Resistiu ao Dano."
                        : "Sofreu as consequências do Dano."}{" "}
                  {target.resistance && (
                    <>
                      Toughness {target.resistance.total} contra CD{" "}
                      {target.resistance.difficultyClass}.{" "}
                    </>
                  )}
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? `Condições: ${target.target.conditions.join(", ")}.`
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isPerceptionLineAreaSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">
              Dano em Área Line por Percepção resolvido
            </p>
            <p className="text-muted-foreground">
              Line de {lastSummary.lengthFeet} × {lastSummary.widthFeet} pés na
              origem ({lastSummary.origin.x}, {lastSummary.origin.y}), direção (
              {lastSummary.direction.x}, {lastSummary.direction.y}), sentido{" "}
              {lastSummary.perceptionSense} e{" "}
              {lastSummary.perceptionBlockMode === "cover"
                ? "Cobertura total"
                : "Ocultação"}
              ; {lastSummary.selective ? "efeito Seletivo; " : ""}Área{" "}
              {lastSummary.areaApplications} graduações, comprimento G{" "}
              {lastSummary.lengthRank}, largura G {lastSummary.widthRank}; sem
              teste de ataque ou Dodge. Uma ação padrão foi consumida.
            </p>
            {lastSummary.targets.map((target) => (
              <div key={target.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {target.target.label}:{" "}
                  {areaTargetStatus(target)}
                </p>
                <p className="text-muted-foreground">
                  {target.outcome === "not-selected"
                    ? "Nenhuma resistência foi rolada."
                    : target.outcome === "impervious"
                      ? "Impervious: nenhuma resistência foi rolada."
                      : target.outcome === "resisted"
                        ? "Resistiu ao Dano."
                        : "Sofreu as consequências do Dano."}{" "}
                  {target.resistance && (
                    <>
                      Toughness {target.resistance.total} contra CD{" "}
                      {target.resistance.difficultyClass}.{" "}
                    </>
                  )}
                  Penalidade em Resistência a Dano:{" "}
                  {target.target.damageResistancePenalty}.{" "}
                  {target.target.conditions.length > 0
                    ? "Condições: " + target.target.conditions.join(", ") + "."
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isSecondarySummary(lastSummary) && (
          <div
            role="status"
            className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano com Efeito Secundário resolvido</p>
            <p className="text-muted-foreground">
              {lastSummary.outcome === "hit"
                ? `Ataque ${lastSummary.attackTotal} contra defesa ${lastSummary.defenseClass}; o Dano inicial acertou.`
                : `Ataque ${lastSummary.attackTotal} contra defesa ${lastSummary.defenseClass}; o Dano inicial errou.`}
              {lastSummary.criticalHit ? " Crítico." : ""}
            </p>
            {lastSummary.resistance && (
              <p className="text-muted-foreground">
                Resistência inicial {lastSummary.resistance.total} contra CD{" "}
                {lastSummary.resistance.difficultyClass}.
              </p>
            )}
            {lastSummary.secondaryEffect && (
              <p className="text-muted-foreground">
                Segunda ocorrência agendada para o fim do turno{" "}
                {lastSummary.secondaryEffect.dueTurnKey}.
              </p>
            )}
            <p className="text-muted-foreground">
              Penalidade em Resistência a Dano do alvo:{" "}
              {lastSummary.target.damageResistancePenalty}.{" "}
              {lastSummary.target.conditions.length > 0
                ? `Condições: ${lastSummary.target.conditions.join(", ")}.`
                : "Sem condições."}
            </p>
          </div>
        )}
        {lastSummary && isMultiattackSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Multiataque resolvido</p>
            <p className="text-muted-foreground">
              {lastSummary.attacks.length} ataques na ordem selecionada; uma
              ação padrão foi consumida.
            </p>
            {lastSummary.powerAttackPenalty > 0 && (
              <p className="text-muted-foreground">
                Ataque Poderoso: −{lastSummary.powerAttackPenalty} no ataque e +
                {lastSummary.powerAttackPenalty} no Dano (graduação{" "}
                {lastSummary.effectiveDamageRank}); postura ativa até seu
                próximo turno.
              </p>
            )}
            {lastSummary.attacks.map((attack) => (
              <div key={attack.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {attack.targetId}:{" "}
                  {attack.outcome === "hit" ? "acertou" : "errou"}
                  {attack.criticalHit ? " · crítico" : ""}
                </p>
                <p className="text-muted-foreground">
                  Ataque {attack.attackTotal} contra defesa{" "}
                  {attack.defenseClass}.
                  {attack.resistance
                    ? ` Resistência ${attack.resistance.total} contra CD ${attack.resistance.difficultyClass}.`
                    : " Sem resistência."}
                </p>
              </div>
            ))}
          </div>
        )}
        {lastSummary && isSplitSummary(lastSummary) && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">Dano Dividido resolvido</p>
            {lastSummary.powerAttackPenalty !== undefined &&
              lastSummary.powerAttackPenalty > 0 && (
                <p className="text-muted-foreground">
                  Ataque Poderoso: −{lastSummary.powerAttackPenalty} no ataque;
                  orçamento total {lastSummary.effectiveDamageRank} antes da
                  divisão.
                </p>
              )}
            <p className="text-muted-foreground">
              {lastSummary.attacks.length} alvos na ordem selecionada; uma ação
              padrão foi consumida.
            </p>
            {lastSummary.attacks.map((attack) => (
              <div key={attack.targetId} className="rounded border px-2 py-2">
                <p className="font-medium">
                  {attack.targetId}:{" "}
                  {attack.outcome === "hit" ? "acertou" : "errou"}
                  {attack.criticalHit ? " · crítico" : ""} · {attack.rank}{" "}
                  graduação(ões)
                </p>
                <p className="text-muted-foreground">
                  Ataque {attack.attackTotal} contra defesa{" "}
                  {attack.defenseClass}.
                  {attack.resistance
                    ? ` Resistência ${attack.resistance.total} contra CD ${attack.resistance.difficultyClass}.`
                    : " Sem resistência."}
                </p>
                <p className="text-muted-foreground">
                  Penalidade em Resistência a Dano:{" "}
                  {attack.target.damageResistancePenalty}.{" "}
                  {attack.target.conditions.length > 0
                    ? `Condições: ${attack.target.conditions.join(", ")}.`
                    : "Sem condições."}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
