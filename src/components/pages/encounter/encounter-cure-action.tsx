"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useState } from "react";
import type {
  EncounterCureOptions,
  EncounterDocument,
  ExecuteEncounterCureInput,
} from "@/services/repository/encounter-repo";
import type { EncounterCureSummary } from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export interface EncounterCureActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterCureOptions>;
  onExecute: (
    input: ExecuteEncounterCureInput,
  ) => Promise<EncounterCureSummary>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Cura.";
}

function outcomeLabel(summary: EncounterCureSummary): string {
  if ("mode" in summary && summary.mode === "energizing") {
    return summary.outcome === "success"
      ? `Cura Energizante bem-sucedida: ${summary.healed} condição(ões) recuperada(s).`
      : "A Cura Energizante falhou; nenhuma condição foi recuperada.";
  }
  if ("mode" in summary && summary.mode === "empathetic") {
    return summary.outcome === "success"
      ? `Cura Empática bem-sucedida: ${summary.healed} condição(ões) recuperada(s).`
      : "A Cura Empática falhou; nenhuma condição foi recuperada.";
  }
  if ("mode" in summary && summary.mode === "at-distance") {
    if (summary.touch.outcome === "miss") {
      return "Cura à distância falhou ao tocar o alvo.";
    }
    return summary.cure?.outcome === "success"
      ? `Cura à distância bem-sucedida: ${summary.cure.healed} condição(ões) recuperada(s).`
      : "O toque acertou, mas a checagem de Cura falhou.";
  }
  if ("mode" in summary && summary.mode === "at-perception") {
    return summary.outcome === "success"
      ? `Cura por Percepção bem-sucedida: ${summary.healed} condição(ões) recuperada(s).`
      : "A Cura por Percepção falhou; nenhuma condição foi recuperada.";
  }
  if ("mode" in summary && summary.mode === "disease-poison") {
    return `Proteção contra doença/veneno aplicada: bônus +${summary.bonus} no próximo salvamento.`;
  }
  if ("mode" in summary && summary.mode === "disease-poison-area") {
    return `Proteção contra doença/veneno aplicada a ${summary.targetIds.length} alvo(s): bônus +${summary.bonus} para cada próximo salvamento.`;
  }
  if ("mode" in summary && summary.mode === "area") {
    return summary.outcome === "success"
      ? `Cura em Área bem-sucedida: ${summary.healed} condição(ões) recuperada(s) em ${summary.targetIds.length} alvo(s).`
      : "A checagem de Cura em Área falhou; nenhuma condição foi recuperada.";
  }
  if ("mode" in summary && summary.mode === "stabilize-area") {
    return `Estabilizar em Área concluiu automaticamente para ${summary.stabilized} alvo(s).`;
  }
  if ("mode" in summary && summary.mode === "affliction-recovery") {
    return summary.outcome === "success"
      ? "Recuperação de Aflição bem-sucedida; a fonte de terceiro grau foi encerrada."
      : "A recuperação de Aflição falhou; a condição da fonte foi mantida.";
  }
  if ("mode" in summary && summary.mode === "resurrection") {
    return summary.outcome === "success"
      ? "Ressurreição bem-sucedida; o alvo voltou como Incapacitado."
      : summary.retryRequiresExtraEffort
        ? "A Ressurreição falhou; o alvo continua Morto e nova tentativa exige Esforço Extra."
        : "A Ressurreição falhou; o alvo continua Morto.";
  }
  if ("outcome" in summary) {
    return summary.outcome === "success"
      ? `Cura bem-sucedida: ${summary.healed} condição(ões) recuperada(s).`
      : "A checagem de Cura falhou; nenhuma condição foi recuperada.";
  }
  if (summary.mode === "stabilize") {
    return "Cura estabilizou Moribundo automaticamente.";
  }
  if (!("restoredPoints" in summary)) {
    return "Cura à distância não produziu uma recuperação.";
  }
  return `Cura restaurou ${summary.restoredPoints} ponto(s) de Enfraquecer.`;
}

export function EncounterCureAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterCureActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterCureOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedCureKey, setSelectedCureKey] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [selectedEmpatheticCureKey, setSelectedEmpatheticCureKey] =
    useState("");
  const [selectedEmpatheticTargetId, setSelectedEmpatheticTargetId] =
    useState("");
  const [selectedEnergizingCureKey, setSelectedEnergizingCureKey] =
    useState("");
  const [selectedEnergizingTargetId, setSelectedEnergizingTargetId] =
    useState("");
  const [selectedDiseasePoisonCureKey, setSelectedDiseasePoisonCureKey] =
    useState("");
  const [selectedDiseasePoisonTargetId, setSelectedDiseasePoisonTargetId] =
    useState("");
  const [
    selectedDiseasePoisonAreaCureKey,
    setSelectedDiseasePoisonAreaCureKey,
  ] = useState("");
  const [
    selectedDiseasePoisonAreaTargetIds,
    setSelectedDiseasePoisonAreaTargetIds,
  ] = useState<string[]>([]);
  const [selectedAreaCureKey, setSelectedAreaCureKey] = useState("");
  const [selectedAreaTargetIds, setSelectedAreaTargetIds] = useState<string[]>(
    [],
  );
  const [
    selectedAfflictionRecoveryCureKey,
    setSelectedAfflictionRecoveryCureKey,
  ] = useState("");
  const [
    selectedAfflictionRecoveryTargetId,
    setSelectedAfflictionRecoveryTargetId,
  ] = useState("");
  const [
    selectedAfflictionRecoverySourceKey,
    setSelectedAfflictionRecoverySourceKey,
  ] = useState("");
  const [selectedResurrectionCureKey, setSelectedResurrectionCureKey] =
    useState("");
  const [selectedResurrectionTargetId, setSelectedResurrectionTargetId] =
    useState("");
  const [minutesSinceDeath, setMinutesSinceDeath] = useState("0");
  const [selectedStabilizeAreaCureKey, setSelectedStabilizeAreaCureKey] =
    useState("");
  const [selectedStabilizeAreaTargetIds, setSelectedStabilizeAreaTargetIds] =
    useState<string[]>([]);
  const [selectedDistanceCureKey, setSelectedDistanceCureKey] = useState("");
  const [selectedDistanceTargetId, setSelectedDistanceTargetId] = useState("");
  const [selectedPerceptionCureKey, setSelectedPerceptionCureKey] =
    useState("");
  const [selectedPerceptionTargetId, setSelectedPerceptionTargetId] =
    useState("");
  const [selectedStabilizationKey, setSelectedStabilizationKey] = useState("");
  const [selectedStabilizationTargetId, setSelectedStabilizationTargetId] =
    useState("");
  const [selectedRestorationKey, setSelectedRestorationKey] = useState("");
  const [selectedRestorationTargetId, setSelectedRestorationTargetId] =
    useState("");
  const [selectedRestorationTraitId, setSelectedRestorationTraitId] =
    useState("");
  const [
    selectedPersistentRestorationKey,
    setSelectedPersistentRestorationKey,
  ] = useState("");
  const [
    selectedPersistentRestorationTargetId,
    setSelectedPersistentRestorationTargetId,
  ] = useState("");
  const [
    selectedPersistentRestorationTraitId,
    setSelectedPersistentRestorationTraitId,
  ] = useState("");
  const [lastSummary, setLastSummary] = useState<EncounterCureSummary | null>(
    null,
  );

  const actorParticipantId = scopedParticipantId && scopedParticipantId === encounter.state.activeParticipantId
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
  const canCure =
    encounter.session !== undefined && isActiveUser && standardActions > 0;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      setOptions(next);
      setSelectedCureKey((current) => {
        if (
          current &&
          next.cures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.cures.length === 1
          ? `${next.cures[0].powerId}:${next.cures[0].effectId}`
          : "";
      });
      setSelectedTargetId((current) => {
        if (
          current &&
          next.targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return next.targets.length === 1 ? next.targets[0].participantId : "";
      });
      setSelectedEmpatheticCureKey((current) => {
        if (
          current &&
          next.empatheticCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.empatheticCures.length === 1
          ? `${next.empatheticCures[0].powerId}:${next.empatheticCures[0].effectId}`
          : "";
      });
      setSelectedEmpatheticTargetId((current) => {
        if (
          current &&
          next.empatheticTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.empatheticTargets.length === 1
          ? next.empatheticTargets[0].participantId
          : "";
      });
      setSelectedEnergizingCureKey((current) => {
        if (
          current &&
          next.energizingCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.energizingCures.length === 1
          ? `${next.energizingCures[0].powerId}:${next.energizingCures[0].effectId}`
          : "";
      });
      setSelectedEnergizingTargetId((current) => {
        if (
          current &&
          next.energizingTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.energizingTargets.length === 1
          ? next.energizingTargets[0].participantId
          : "";
      });
      setSelectedDiseasePoisonCureKey((current) => {
        if (
          current &&
          next.diseasePoisonCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.diseasePoisonCures.length === 1
          ? `${next.diseasePoisonCures[0].powerId}:${next.diseasePoisonCures[0].effectId}`
          : "";
      });
      setSelectedDiseasePoisonTargetId((current) => {
        if (
          current &&
          next.diseasePoisonTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.diseasePoisonTargets.length === 1
          ? next.diseasePoisonTargets[0].participantId
          : "";
      });
      setSelectedDiseasePoisonAreaCureKey((current) => {
        if (
          current &&
          next.diseasePoisonAreaCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.diseasePoisonAreaCures.length === 1
          ? `${next.diseasePoisonAreaCures[0].powerId}:${next.diseasePoisonAreaCures[0].effectId}`
          : "";
      });
      setSelectedDiseasePoisonAreaTargetIds((current) => {
        const available = new Set(
          next.diseasePoisonAreaTargets.map((target) => target.participantId),
        );
        const preserved = current.filter((targetId) => available.has(targetId));
        if (preserved.length > 0) return preserved;
        return next.diseasePoisonAreaTargets.length === 1
          ? [next.diseasePoisonAreaTargets[0].participantId]
          : [];
      });
      setSelectedAreaCureKey((current) => {
        if (
          current &&
          next.areaCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.areaCures.length === 1
          ? `${next.areaCures[0].powerId}:${next.areaCures[0].effectId}`
          : "";
      });
      setSelectedAreaTargetIds((current) => {
        const available = new Set(
          next.areaTargets.map((target) => target.participantId),
        );
        const preserved = current.filter((targetId) => available.has(targetId));
        if (preserved.length > 0) return preserved;
        return next.areaTargets.length === 1
          ? [next.areaTargets[0].participantId]
          : [];
      });
      setSelectedAfflictionRecoveryCureKey((current) => {
        if (
          current &&
          next.afflictionRecoveryCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.afflictionRecoveryCures.length === 1
          ? `${next.afflictionRecoveryCures[0].powerId}:${next.afflictionRecoveryCures[0].effectId}`
          : "";
      });
      setSelectedAfflictionRecoveryTargetId((current) => {
        const cure = next.afflictionRecoveryCures.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            (next.afflictionRecoveryCures.some(
              (candidate) =>
                `${candidate.powerId}:${candidate.effectId}` ===
                selectedAfflictionRecoveryCureKey,
            )
              ? selectedAfflictionRecoveryCureKey
              : next.afflictionRecoveryCures.length === 1
                ? `${next.afflictionRecoveryCures[0].powerId}:${next.afflictionRecoveryCures[0].effectId}`
                : ""),
        );
        const targets = cure?.targets ?? [];
        if (
          current &&
          targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return targets.length === 1 ? targets[0].participantId : "";
      });
      setSelectedAfflictionRecoverySourceKey((current) => {
        const cureKey = next.afflictionRecoveryCures.some(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            selectedAfflictionRecoveryCureKey,
        )
          ? selectedAfflictionRecoveryCureKey
          : next.afflictionRecoveryCures.length === 1
            ? `${next.afflictionRecoveryCures[0].powerId}:${next.afflictionRecoveryCures[0].effectId}`
            : "";
        const cure = next.afflictionRecoveryCures.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` === cureKey,
        );
        const target =
          cure?.targets.find(
            (candidate) =>
              candidate.participantId === selectedAfflictionRecoveryTargetId,
          ) ?? (cure?.targets.length === 1 ? cure.targets[0] : undefined);
        const sources = target?.sources ?? [];
        if (
          current &&
          sources.some(
            (source) =>
              `${source.sourceParticipantId}:${source.afflictionPowerId}:${source.afflictionEffectId}` ===
              current,
          )
        ) {
          return current;
        }
        return sources.length === 1
          ? `${sources[0].sourceParticipantId}:${sources[0].afflictionPowerId}:${sources[0].afflictionEffectId}`
          : "";
      });
      setSelectedResurrectionCureKey((current) => {
        if (
          current &&
          next.resurrections.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.resurrections.length === 1
          ? `${next.resurrections[0].powerId}:${next.resurrections[0].effectId}`
          : "";
      });
      setSelectedResurrectionTargetId((current) => {
        const cure = next.resurrections.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            (next.resurrections.some(
              (candidate) =>
                `${candidate.powerId}:${candidate.effectId}` ===
                selectedResurrectionCureKey,
            )
              ? selectedResurrectionCureKey
              : next.resurrections.length === 1
                ? `${next.resurrections[0].powerId}:${next.resurrections[0].effectId}`
                : ""),
        );
        const targets = cure?.targets ?? [];
        if (
          current &&
          targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return targets.length === 1 ? targets[0].participantId : "";
      });
      setMinutesSinceDeath((current) =>
        /^\d+$/.test(current) ? current : "0",
      );
      setSelectedStabilizeAreaCureKey((current) => {
        if (
          current &&
          next.stabilizeAreaCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.stabilizeAreaCures.length === 1
          ? `${next.stabilizeAreaCures[0].powerId}:${next.stabilizeAreaCures[0].effectId}`
          : "";
      });
      setSelectedStabilizeAreaTargetIds((current) => {
        const available = new Set(
          next.stabilizeAreaTargets.map((target) => target.participantId),
        );
        const preserved = current.filter((targetId) => available.has(targetId));
        if (preserved.length > 0) return preserved;
        return next.stabilizeAreaTargets.length === 1
          ? [next.stabilizeAreaTargets[0].participantId]
          : [];
      });
      setSelectedDistanceCureKey((current) => {
        if (
          current &&
          next.distanceCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.distanceCures.length === 1
          ? `${next.distanceCures[0].powerId}:${next.distanceCures[0].effectId}`
          : "";
      });
      setSelectedDistanceTargetId((current) => {
        if (
          current &&
          next.distanceTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.distanceTargets.length === 1
          ? next.distanceTargets[0].participantId
          : "";
      });
      setSelectedPerceptionCureKey((current) => {
        if (
          current &&
          next.perceptionCures.some(
            (cure) => `${cure.powerId}:${cure.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.perceptionCures.length === 1
          ? `${next.perceptionCures[0].powerId}:${next.perceptionCures[0].effectId}`
          : "";
      });
      setSelectedPerceptionTargetId((current) => {
        if (
          current &&
          next.perceptionTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.perceptionTargets.length === 1
          ? next.perceptionTargets[0].participantId
          : "";
      });
      setSelectedStabilizationKey((current) => {
        if (
          current &&
          next.stabilizations.some(
            (stabilization) =>
              `${stabilization.powerId}:${stabilization.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.stabilizations.length === 1
          ? `${next.stabilizations[0].powerId}:${next.stabilizations[0].effectId}`
          : "";
      });
      setSelectedStabilizationTargetId((current) => {
        if (
          current &&
          next.stabilizationTargets.some(
            (target) => target.participantId === current,
          )
        ) {
          return current;
        }
        return next.stabilizationTargets.length === 1
          ? next.stabilizationTargets[0].participantId
          : "";
      });
      setSelectedRestorationKey((current) => {
        if (
          current &&
          next.restorations.some(
            (restoration) =>
              `${restoration.powerId}:${restoration.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.restorations.length === 1
          ? `${next.restorations[0].powerId}:${next.restorations[0].effectId}`
          : "";
      });
      setSelectedRestorationTargetId((current) => {
        const restoration = next.restorations.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            (next.restorations.some(
              (candidate) =>
                `${candidate.powerId}:${candidate.effectId}` ===
                selectedRestorationKey,
            )
              ? selectedRestorationKey
              : next.restorations.length === 1
                ? `${next.restorations[0].powerId}:${next.restorations[0].effectId}`
                : ""),
        );
        const targets = restoration?.targets ?? [];
        if (
          current &&
          targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return targets.length === 1 ? targets[0].participantId : "";
      });
      setSelectedRestorationTraitId((current) => {
        const restorationKey = next.restorations.some(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            selectedRestorationKey,
        )
          ? selectedRestorationKey
          : next.restorations.length === 1
            ? `${next.restorations[0].powerId}:${next.restorations[0].effectId}`
            : "";
        const restoration = next.restorations.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` === restorationKey,
        );
        const target =
          restoration?.targets.find(
            (candidate) =>
              candidate.participantId === selectedRestorationTargetId,
          ) ??
          (restoration?.targets.length === 1
            ? restoration.targets[0]
            : undefined);
        const traits = target?.traits ?? [];
        if (current && traits.some((trait) => trait.traitId === current)) {
          return current;
        }
        return traits.length === 1 ? traits[0].traitId : "";
      });
      setSelectedPersistentRestorationKey((current) => {
        if (
          current &&
          next.persistentRestorations.some(
            (restoration) =>
              `${restoration.powerId}:${restoration.effectId}` === current,
          )
        ) {
          return current;
        }
        return next.persistentRestorations.length === 1
          ? `${next.persistentRestorations[0].powerId}:${next.persistentRestorations[0].effectId}`
          : "";
      });
      setSelectedPersistentRestorationTargetId((current) => {
        const restoration = next.persistentRestorations.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            (next.persistentRestorations.some(
              (candidate) =>
                `${candidate.powerId}:${candidate.effectId}` ===
                selectedPersistentRestorationKey,
            )
              ? selectedPersistentRestorationKey
              : next.persistentRestorations.length === 1
                ? `${next.persistentRestorations[0].powerId}:${next.persistentRestorations[0].effectId}`
                : ""),
        );
        const targets = restoration?.targets ?? [];
        if (
          current &&
          targets.some((target) => target.participantId === current)
        ) {
          return current;
        }
        return targets.length === 1 ? targets[0].participantId : "";
      });
      setSelectedPersistentRestorationTraitId((current) => {
        const restorationKey = next.persistentRestorations.some(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` ===
            selectedPersistentRestorationKey,
        )
          ? selectedPersistentRestorationKey
          : next.persistentRestorations.length === 1
            ? `${next.persistentRestorations[0].powerId}:${next.persistentRestorations[0].effectId}`
            : "";
        const restoration = next.persistentRestorations.find(
          (candidate) =>
            `${candidate.powerId}:${candidate.effectId}` === restorationKey,
        );
        const target =
          restoration?.targets.find(
            (candidate) =>
              candidate.participantId === selectedPersistentRestorationTargetId,
          ) ??
          (restoration?.targets.length === 1
            ? restoration.targets[0]
            : undefined);
        const traits = target?.traits ?? [];
        if (current && traits.some((trait) => trait.traitId === current)) {
          return current;
        }
        return traits.length === 1 ? traits[0].traitId : "";
      });
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canCure) {
      setLoadState("idle");
      setOptions(null);
      setSelectedCureKey("");
      setSelectedTargetId("");
      setSelectedEmpatheticCureKey("");
      setSelectedEmpatheticTargetId("");
      setSelectedEnergizingCureKey("");
      setSelectedEnergizingTargetId("");
      setSelectedDiseasePoisonCureKey("");
      setSelectedDiseasePoisonTargetId("");
      setSelectedDiseasePoisonAreaCureKey("");
      setSelectedDiseasePoisonAreaTargetIds([]);
      setSelectedAreaCureKey("");
      setSelectedAreaTargetIds([]);
      setSelectedAfflictionRecoveryCureKey("");
      setSelectedAfflictionRecoveryTargetId("");
      setSelectedAfflictionRecoverySourceKey("");
      setSelectedResurrectionCureKey("");
      setSelectedResurrectionTargetId("");
      setMinutesSinceDeath("0");
      setSelectedStabilizeAreaCureKey("");
      setSelectedStabilizeAreaTargetIds([]);
      setSelectedDistanceCureKey("");
      setSelectedDistanceTargetId("");
      setSelectedPerceptionCureKey("");
      setSelectedPerceptionTargetId("");
      setSelectedStabilizationKey("");
      setSelectedStabilizationTargetId("");
      setSelectedRestorationKey("");
      setSelectedRestorationTargetId("");
      setSelectedRestorationTraitId("");
      setSelectedPersistentRestorationKey("");
      setSelectedPersistentRestorationTargetId("");
      setSelectedPersistentRestorationTraitId("");
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCure, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  const selectedCure = options?.cures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedCureKey,
  );
  const selectedTarget = options?.targets.find(
    (target) => target.participantId === selectedTargetId,
  );
  const selectedEmpatheticCure = options?.empatheticCures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedEmpatheticCureKey,
  );
  const selectedEmpatheticTarget = options?.empatheticTargets.find(
    (target) => target.participantId === selectedEmpatheticTargetId,
  );
  const selectedEnergizingCure = options?.energizingCures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedEnergizingCureKey,
  );
  const selectedEnergizingTarget = options?.energizingTargets.find(
    (target) => target.participantId === selectedEnergizingTargetId,
  );
  const selectedDiseasePoisonCure = options?.diseasePoisonCures.find(
    (cure) =>
      `${cure.powerId}:${cure.effectId}` === selectedDiseasePoisonCureKey,
  );
  const selectedDiseasePoisonTarget = options?.diseasePoisonTargets.find(
    (target) => target.participantId === selectedDiseasePoisonTargetId,
  );
  const selectedDiseasePoisonAreaCure = options?.diseasePoisonAreaCures.find(
    (cure) =>
      `${cure.powerId}:${cure.effectId}` === selectedDiseasePoisonAreaCureKey,
  );
  const selectedDiseasePoisonAreaTargets =
    options?.diseasePoisonAreaTargets.filter((target) =>
      selectedDiseasePoisonAreaTargetIds.includes(target.participantId),
    ) ?? [];
  const selectedAreaCure = options?.areaCures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedAreaCureKey,
  );
  const selectedAreaTargets =
    options?.areaTargets.filter((target) =>
      selectedAreaTargetIds.includes(target.participantId),
    ) ?? [];
  const selectedAfflictionRecoveryCure = options?.afflictionRecoveryCures.find(
    (cure) =>
      `${cure.powerId}:${cure.effectId}` === selectedAfflictionRecoveryCureKey,
  );
  const selectedAfflictionRecoveryTarget =
    selectedAfflictionRecoveryCure?.targets.find(
      (target) => target.participantId === selectedAfflictionRecoveryTargetId,
    );
  const selectedAfflictionRecoverySource =
    selectedAfflictionRecoveryTarget?.sources.find(
      (source) =>
        `${source.sourceParticipantId}:${source.afflictionPowerId}:${source.afflictionEffectId}` ===
        selectedAfflictionRecoverySourceKey,
    );
  const selectedResurrectionCure = options?.resurrections.find(
    (cure) =>
      `${cure.powerId}:${cure.effectId}` === selectedResurrectionCureKey,
  );
  const selectedResurrectionTarget = selectedResurrectionCure?.targets.find(
    (target) => target.participantId === selectedResurrectionTargetId,
  );
  const parsedMinutesSinceDeath = /^\d+$/.test(minutesSinceDeath)
    ? Number(minutesSinceDeath)
    : Number.NaN;
  const selectedStabilizeAreaCure = options?.stabilizeAreaCures.find(
    (cure) =>
      `${cure.powerId}:${cure.effectId}` === selectedStabilizeAreaCureKey,
  );
  const selectedStabilizeAreaTargets =
    options?.stabilizeAreaTargets.filter((target) =>
      selectedStabilizeAreaTargetIds.includes(target.participantId),
    ) ?? [];
  const selectedDistanceCure = options?.distanceCures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedDistanceCureKey,
  );
  const selectedDistanceTarget = options?.distanceTargets.find(
    (target) => target.participantId === selectedDistanceTargetId,
  );
  const selectedPerceptionCure = options?.perceptionCures.find(
    (cure) => `${cure.powerId}:${cure.effectId}` === selectedPerceptionCureKey,
  );
  const selectedPerceptionTarget = options?.perceptionTargets.find(
    (target) => target.participantId === selectedPerceptionTargetId,
  );
  const selectedStabilization = options?.stabilizations.find(
    (stabilization) =>
      `${stabilization.powerId}:${stabilization.effectId}` ===
      selectedStabilizationKey,
  );
  const selectedStabilizationTarget = options?.stabilizationTargets.find(
    (target) => target.participantId === selectedStabilizationTargetId,
  );
  const selectedRestoration = options?.restorations.find(
    (restoration) =>
      `${restoration.powerId}:${restoration.effectId}` ===
      selectedRestorationKey,
  );
  const selectedRestorationTarget = selectedRestoration?.targets.find(
    (target) => target.participantId === selectedRestorationTargetId,
  );
  const selectedRestorationTrait = selectedRestorationTarget?.traits.find(
    (trait) => trait.traitId === selectedRestorationTraitId,
  );
  const selectedPersistentRestoration = options?.persistentRestorations.find(
    (restoration) =>
      `${restoration.powerId}:${restoration.effectId}` ===
      selectedPersistentRestorationKey,
  );
  const selectedPersistentRestorationTarget =
    selectedPersistentRestoration?.targets.find(
      (target) =>
        target.participantId === selectedPersistentRestorationTargetId,
    );
  const selectedPersistentRestorationTrait =
    selectedPersistentRestorationTarget?.traits.find(
      (trait) => trait.traitId === selectedPersistentRestorationTraitId,
    );
  const canSubmit =
    canCure &&
    loadState === "ready" &&
    selectedCure !== undefined &&
    selectedTarget !== undefined &&
    !isExecuting;
  const canSubmitEmpathetic =
    canCure &&
    loadState === "ready" &&
    selectedEmpatheticCure !== undefined &&
    selectedEmpatheticTarget !== undefined &&
    !isExecuting;
  const canSubmitEnergizing =
    canCure &&
    loadState === "ready" &&
    selectedEnergizingCure !== undefined &&
    selectedEnergizingTarget !== undefined &&
    !isExecuting;
  const canSubmitDiseasePoison =
    canCure &&
    loadState === "ready" &&
    selectedDiseasePoisonCure !== undefined &&
    selectedDiseasePoisonTarget !== undefined &&
    !isExecuting;
  const canSubmitDiseasePoisonArea =
    canCure &&
    loadState === "ready" &&
    selectedDiseasePoisonAreaCure !== undefined &&
    selectedDiseasePoisonAreaTargetIds.length > 0 &&
    selectedDiseasePoisonAreaTargets.length ===
      selectedDiseasePoisonAreaTargetIds.length &&
    !isExecuting;
  const canSubmitArea =
    canCure &&
    loadState === "ready" &&
    selectedAreaCure !== undefined &&
    selectedAreaTargetIds.length > 0 &&
    selectedAreaTargets.length === selectedAreaTargetIds.length &&
    !isExecuting;
  const canSubmitAfflictionRecovery =
    canCure &&
    loadState === "ready" &&
    selectedAfflictionRecoveryCure !== undefined &&
    selectedAfflictionRecoveryTarget !== undefined &&
    selectedAfflictionRecoverySource !== undefined &&
    !isExecuting;
  const canSubmitResurrection =
    canCure &&
    loadState === "ready" &&
    selectedResurrectionCure !== undefined &&
    selectedResurrectionTarget !== undefined &&
    Number.isInteger(parsedMinutesSinceDeath) &&
    parsedMinutesSinceDeath >= 0 &&
    !isExecuting;
  const canSubmitStabilizeArea =
    canCure &&
    loadState === "ready" &&
    selectedStabilizeAreaCure !== undefined &&
    selectedStabilizeAreaTargetIds.length > 0 &&
    selectedStabilizeAreaTargets.length ===
      selectedStabilizeAreaTargetIds.length &&
    !isExecuting;
  const canSubmitDistance =
    canCure &&
    loadState === "ready" &&
    selectedDistanceCure !== undefined &&
    selectedDistanceTarget !== undefined &&
    !isExecuting;
  const canSubmitPerception =
    canCure &&
    loadState === "ready" &&
    selectedPerceptionCure !== undefined &&
    selectedPerceptionTarget !== undefined &&
    !isExecuting;
  const canSubmitStabilization =
    canCure &&
    loadState === "ready" &&
    selectedStabilization !== undefined &&
    selectedStabilizationTarget !== undefined &&
    !isExecuting;
  const canSubmitRestoration =
    canCure &&
    loadState === "ready" &&
    selectedRestoration !== undefined &&
    selectedRestorationTarget !== undefined &&
    selectedRestorationTrait !== undefined &&
    !isExecuting;
  const canSubmitPersistentRestoration =
    canCure &&
    loadState === "ready" &&
    selectedPersistentRestoration !== undefined &&
    selectedPersistentRestorationTarget !== undefined &&
    selectedPersistentRestorationTrait !== undefined &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedCure || !selectedTarget) return;
    setActionError(null);
    try {
      const summary = await onExecute({
        powerId: selectedCure.powerId,
        effectId: selectedCure.effectId,
        targetId: selectedTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura.",
      );
    }
  };

  const executeEmpathetic = async () => {
    if (
      !canSubmitEmpathetic ||
      !selectedEmpatheticCure ||
      !selectedEmpatheticTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "empathetic",
        powerId: selectedEmpatheticCure.powerId,
        effectId: selectedEmpatheticCure.effectId,
        targetId: selectedEmpatheticTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura Empática.",
      );
    }
  };

  const executeEnergizing = async () => {
    if (
      !canSubmitEnergizing ||
      !selectedEnergizingCure ||
      !selectedEnergizingTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "energizing",
        powerId: selectedEnergizingCure.powerId,
        effectId: selectedEnergizingCure.effectId,
        targetId: selectedEnergizingTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura Energizante.",
      );
    }
  };

  const executeDiseasePoison = async () => {
    if (
      !canSubmitDiseasePoison ||
      !selectedDiseasePoisonCure ||
      !selectedDiseasePoisonTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "disease-poison",
        powerId: selectedDiseasePoisonCure.powerId,
        effectId: selectedDiseasePoisonCure.effectId,
        targetId: selectedDiseasePoisonTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura contra doença e veneno.",
      );
    }
  };

  const executeDiseasePoisonArea = async () => {
    if (
      !canSubmitDiseasePoisonArea ||
      !selectedDiseasePoisonAreaCure ||
      selectedDiseasePoisonAreaTargetIds.length === 0
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "disease-poison-area",
        powerId: selectedDiseasePoisonAreaCure.powerId,
        effectId: selectedDiseasePoisonAreaCure.effectId,
        targetIds: selectedDiseasePoisonAreaTargetIds,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura em Área contra doença e veneno.",
      );
    }
  };

  const executeArea = async () => {
    if (
      !canSubmitArea ||
      !selectedAreaCure ||
      selectedAreaTargetIds.length === 0
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "area",
        powerId: selectedAreaCure.powerId,
        effectId: selectedAreaCure.effectId,
        targetIds: selectedAreaTargetIds,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura em Área.",
      );
    }
  };

  const executeAfflictionRecovery = async () => {
    if (
      !canSubmitAfflictionRecovery ||
      !selectedAfflictionRecoveryCure ||
      !selectedAfflictionRecoveryTarget ||
      !selectedAfflictionRecoverySource
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "affliction-recovery",
        powerId: selectedAfflictionRecoveryCure.powerId,
        effectId: selectedAfflictionRecoveryCure.effectId,
        targetId: selectedAfflictionRecoveryTarget.participantId,
        afflictionSourceParticipantId:
          selectedAfflictionRecoverySource.sourceParticipantId,
        afflictionPowerId: selectedAfflictionRecoverySource.afflictionPowerId,
        afflictionEffectId: selectedAfflictionRecoverySource.afflictionEffectId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível recuperar a Aflição.",
      );
    }
  };

  const executeResurrection = async () => {
    if (
      !canSubmitResurrection ||
      !selectedResurrectionCure ||
      !selectedResurrectionTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "resurrection",
        powerId: selectedResurrectionCure.powerId,
        effectId: selectedResurrectionCure.effectId,
        targetId: selectedResurrectionTarget.participantId,
        minutesSinceDeath: parsedMinutesSinceDeath,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Ressurreição.",
      );
    }
  };

  const executeStabilizeArea = async () => {
    if (
      !canSubmitStabilizeArea ||
      !selectedStabilizeAreaCure ||
      selectedStabilizeAreaTargetIds.length === 0
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "stabilize-area",
        powerId: selectedStabilizeAreaCure.powerId,
        effectId: selectedStabilizeAreaCure.effectId,
        targetIds: selectedStabilizeAreaTargetIds,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível estabilizar os alvos.",
      );
    }
  };

  const executeDistance = async () => {
    if (
      !canSubmitDistance ||
      !selectedDistanceCure ||
      !selectedDistanceTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "at-distance",
        powerId: selectedDistanceCure.powerId,
        effectId: selectedDistanceCure.effectId,
        targetId: selectedDistanceTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura à distância.",
      );
    }
  };

  const executePerception = async () => {
    if (
      !canSubmitPerception ||
      !selectedPerceptionCure ||
      !selectedPerceptionTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "at-perception",
        powerId: selectedPerceptionCure.powerId,
        effectId: selectedPerceptionCure.effectId,
        targetId: selectedPerceptionTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Cura por Percepção.",
      );
    }
  };

  const executeStabilization = async () => {
    if (
      !canSubmitStabilization ||
      !selectedStabilization ||
      !selectedStabilizationTarget
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "stabilize",
        powerId: selectedStabilization.powerId,
        effectId: selectedStabilization.effectId,
        targetId: selectedStabilizationTarget.participantId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível estabilizar o alvo.",
      );
    }
  };

  const executeRestoration = async () => {
    if (
      !canSubmitRestoration ||
      !selectedRestoration ||
      !selectedRestorationTarget ||
      !selectedRestorationTrait
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "restorative",
        powerId: selectedRestoration.powerId,
        effectId: selectedRestoration.effectId,
        targetId: selectedRestorationTarget.participantId,
        traitId: selectedRestorationTrait.traitId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível restaurar a trait.",
      );
    }
  };

  const executePersistentRestoration = async () => {
    if (
      !canSubmitPersistentRestoration ||
      !selectedPersistentRestoration ||
      !selectedPersistentRestorationTarget ||
      !selectedPersistentRestorationTrait
    ) {
      return;
    }
    setActionError(null);
    try {
      const summary = await onExecute({
        mode: "restorative-persistent",
        powerId: selectedPersistentRestoration.powerId,
        effectId: selectedPersistentRestoration.effectId,
        targetId: selectedPersistentRestorationTarget.participantId,
        traitId: selectedPersistentRestorationTrait.traitId,
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível restaurar a trait incurável.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-cure-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-cure-title" className="text-base">
          Cura
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Escolha uma Cura ordinária, para recuperar Aflição, Ressurreição,
          Empática, Energizante, contra doença e veneno, em Área contra doença e
          veneno, em Área para estabilizar, à distância, por Percepção,
          Restaurativa, Restaurativa Persistente ou com Estabilizar. A perícia,
          o toque, a ação e as condições são resolvidos no encontro.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Cura.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canCure && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Cura
          </p>
        )}

        {canCure && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.areaCures.length > 0 &&
          options.areaTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Cura em Área</h3>
                <p className="text-xs text-muted-foreground">
                  Faz uma única checagem de Cura e aplica o grau de recuperação
                  independentemente a cada personagem selecionado.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-area-power">Poder</Label>
                  <NativeSelect
                    id="encounter-cure-area-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAreaCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAreaCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.areaCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Área
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-area-targets">Alvos</Label>
                  <select
                    id="encounter-cure-area-targets"
                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    multiple
                    value={selectedAreaTargetIds}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAreaTargetIds(
                        Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        ),
                      );
                      setActionError(null);
                    }}
                  >
                    {options.areaTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitArea}
                onClick={executeArea}
              >
                {isExecuting ? "Aplicando Cura em Área…" : "Usar Cura em Área"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Apenas Cura padrão, de perto e instantânea com Área como único
                modificador; escolha um ou mais personagens vinculados.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.resurrections.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Ressurreição</h3>
                <p className="text-xs text-muted-foreground">
                  Faz uma checagem de Tratamento contra CD 20 para restaurar um
                  personagem Morto como Incapacitado. O alvo deve estar morto há
                  menos minutos que o rank da Cura; a ação é consumida mesmo
                  quando a checagem falha.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-resurrection-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-resurrection-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedResurrectionCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedResurrectionCureKey(event.target.value);
                      setSelectedResurrectionTargetId("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.resurrections.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Ressurreição
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-resurrection-target">
                    Morto
                  </Label>
                  <NativeSelect
                    id="encounter-cure-resurrection-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedResurrectionTargetId}
                    disabled={
                      isExecuting || selectedResurrectionCure === undefined
                    }
                    onChange={(event) => {
                      setSelectedResurrectionTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {selectedResurrectionCure?.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-resurrection-minutes">
                    Minutos desde a morte
                  </Label>
                  <Input
                    id="encounter-cure-resurrection-minutes"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    type="number"
                    min={0}
                    max={
                      selectedResurrectionCure === undefined
                        ? undefined
                        : Math.max(0, selectedResurrectionCure.rank - 1)
                    }
                    step={1}
                    value={minutesSinceDeath}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setMinutesSinceDeath(event.target.value);
                      setActionError(null);
                    }}
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitResurrection}
                onClick={executeResurrection}
              >
                {isExecuting ? "Ressuscitando…" : "Usar Ressurreição"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Apenas Cura padrão, de perto e instantânea com Ressurreição como
                único modificador; o tempo informado é validado no servidor.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.stabilizeAreaCures.length > 0 &&
          options.stabilizeAreaTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">
                  Cura em Área para estabilizar
                </h3>
                <p className="text-xs text-muted-foreground">
                  Remove Moribundo automaticamente de todos os personagens
                  selecionados e consome uma ação padrão; nenhuma rolagem é
                  necessária.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-stabilize-area-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-stabilize-area-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedStabilizeAreaCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedStabilizeAreaCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.stabilizeAreaCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Área · Estabilizar
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-stabilize-area-targets">
                    Moribundos
                  </Label>
                  <select
                    id="encounter-cure-stabilize-area-targets"
                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    multiple
                    value={selectedStabilizeAreaTargetIds}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedStabilizeAreaTargetIds(
                        Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        ),
                      );
                      setActionError(null);
                    }}
                  >
                    {options.stabilizeAreaTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitStabilizeArea}
                onClick={executeStabilizeArea}
              >
                {isExecuting ? "Estabilizando em Área…" : "Estabilizar em Área"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Área e Estabilizar como únicos modificadores;
                escolha um ou mais personagens Moribundos vinculados.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.afflictionRecoveryCures.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">
                  Cura para recuperar Aflição
                </h3>
                <p className="text-xs text-muted-foreground">
                  Faz uma checagem de Cura contra CD 10 mais o rank da Aflição e
                  remove somente a fonte de terceiro grau selecionada. Consome
                  uma ação padrão mesmo quando falha.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-affliction-recovery-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-affliction-recovery-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAfflictionRecoveryCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedAfflictionRecoveryCureKey(event.target.value);
                      setSelectedAfflictionRecoveryTargetId("");
                      setSelectedAfflictionRecoverySourceKey("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.afflictionRecoveryCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Recuperação de Aflição
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-affliction-recovery-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-affliction-recovery-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAfflictionRecoveryTargetId}
                    disabled={
                      isExecuting ||
                      selectedAfflictionRecoveryCure === undefined
                    }
                    onChange={(event) => {
                      setSelectedAfflictionRecoveryTargetId(event.target.value);
                      setSelectedAfflictionRecoverySourceKey("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {selectedAfflictionRecoveryCure?.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-affliction-recovery-source">
                    Fonte da Aflição
                  </Label>
                  <NativeSelect
                    id="encounter-cure-affliction-recovery-source"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedAfflictionRecoverySourceKey}
                    disabled={
                      isExecuting ||
                      selectedAfflictionRecoveryTarget === undefined
                    }
                    onChange={(event) => {
                      setSelectedAfflictionRecoverySourceKey(
                        event.target.value,
                      );
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione a fonte</option>
                    {selectedAfflictionRecoveryTarget?.sources.map((source) => (
                      <option
                        key={`${source.sourceParticipantId}:${source.afflictionPowerId}:${source.afflictionEffectId}`}
                        value={`${source.sourceParticipantId}:${source.afflictionPowerId}:${source.afflictionEffectId}`}
                      >
                        {source.label} · rank {source.rank} ·{" "}
                        {source.conditions.join(", ")}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitAfflictionRecovery}
                onClick={executeAfflictionRecovery}
              >
                {isExecuting ? "Recuperando Aflição…" : "Recuperar Aflição"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Apenas Cura padrão, de perto e instantânea sem modificadores;
                escolha um alvo personagem e a fonte vinculada de terceiro grau.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.diseasePoisonAreaCures.length > 0 &&
          options.diseasePoisonAreaTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">
                  Cura em Área contra doença/veneno
                </h3>
                <p className="text-xs text-muted-foreground">
                  Concede o mesmo bônus igual ao rank a todos os alvos
                  selecionados no próximo salvamento contra doença ou veneno.
                  Não remove a condição nem rola d20.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-disease-poison-area-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-disease-poison-area-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedDiseasePoisonAreaCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDiseasePoisonAreaCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.diseasePoisonAreaCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Área · Doença/veneno
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-disease-poison-area-targets">
                    Alvos
                  </Label>
                  <select
                    id="encounter-cure-disease-poison-area-targets"
                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    multiple
                    value={selectedDiseasePoisonAreaTargetIds}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDiseasePoisonAreaTargetIds(
                        Array.from(
                          event.target.selectedOptions,
                          (option) => option.value,
                        ),
                      );
                      setActionError(null);
                    }}
                  >
                    {options.diseasePoisonAreaTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitDiseasePoisonArea}
                onClick={executeDiseasePoisonArea}
              >
                {isExecuting
                  ? "Aplicando proteção em Área…"
                  : "Usar Cura em Área contra doença/veneno"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Área como único modificador; escolha um ou mais
                personagens vinculados.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options?.cures.length === 0 &&
          options.empatheticCures.length === 0 &&
          options.energizingCures.length === 0 &&
          options.diseasePoisonCures.length === 0 &&
          options.diseasePoisonAreaCures.length === 0 &&
          options.areaCures.length === 0 &&
          options.stabilizeAreaCures.length === 0 &&
          options.afflictionRecoveryCures.length === 0 &&
          options.distanceCures.length === 0 &&
          options.perceptionCures.length === 0 &&
          options.stabilizations.length === 0 &&
          options.restorations.length === 0 &&
          options.persistentRestorations.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma ação de Cura compatível
            </p>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.energizingCures.length > 0 &&
          options.energizingTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Cura Energizante</h3>
                <p className="text-xs text-muted-foreground">
                  Também recupera Fatigado e Exausto; as condições removidas
                  passam ao curador, mas a própria Fadiga não pode ser removida.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-energizing-power">Poder</Label>
                  <NativeSelect
                    id="encounter-cure-energizing-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedEnergizingCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedEnergizingCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.energizingCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Energizante
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-energizing-target">Alvo</Label>
                  <NativeSelect
                    id="encounter-cure-energizing-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedEnergizingTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedEnergizingTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.energizingTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitEnergizing}
                onClick={executeEnergizing}
              >
                {isExecuting
                  ? "Resolvendo Cura Energizante…"
                  : "Usar Cura Energizante"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Energizante como único modificador.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.diseasePoisonCures.length > 0 &&
          options.diseasePoisonTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">
                  Cura contra doença/veneno
                </h3>
                <p className="text-xs text-muted-foreground">
                  Concede ao alvo um bônus igual ao rank no próximo salvamento
                  contra doença ou veneno. Não remove a condição nem rola d20.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-disease-poison-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-disease-poison-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedDiseasePoisonCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDiseasePoisonCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.diseasePoisonCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Doença/veneno
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-disease-poison-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-disease-poison-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedDiseasePoisonTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDiseasePoisonTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.diseasePoisonTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitDiseasePoison}
                onClick={executeDiseasePoison}
              >
                {isExecuting
                  ? "Aplicando proteção…"
                  : "Usar Cura contra doença/veneno"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea, sem modificadores aplicados.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.empatheticCures.length > 0 &&
          options.empatheticTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Cura Empática</h3>
                <p className="text-xs text-muted-foreground">
                  Cura outra pessoa e reaplica no curador as condições de Dano
                  removidas. Em si mesmo, não há reação adicional.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-empathetic-power">Poder</Label>
                  <NativeSelect
                    id="encounter-cure-empathetic-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedEmpatheticCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedEmpatheticCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.empatheticCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Empática
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-empathetic-target">Alvo</Label>
                  <NativeSelect
                    id="encounter-cure-empathetic-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedEmpatheticTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedEmpatheticTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.empatheticTargets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                        {target.participantId === actorParticipantId
                          ? " (você)"
                          : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitEmpathetic}
                onClick={executeEmpathetic}
              >
                {isExecuting
                  ? "Resolvendo Cura Empática…"
                  : "Usar Cura Empática"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Empático como único modificador.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.distanceCures.length > 0 &&
          options.distanceTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Cura à distância</h3>
                <p className="text-xs text-muted-foreground">
                  Faz um ataque de toque com Destreza contra Esquiva antes de
                  rolar Tratamento. A tentativa consome uma ação padrão.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-at-distance-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-at-distance-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedDistanceCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDistanceCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.distanceCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · à distância
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-at-distance-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-at-distance-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedDistanceTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedDistanceTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.distanceTargets.map((target) => (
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
                variant="outline"
                disabled={!canSubmitDistance}
                onClick={executeDistance}
              >
                {isExecuting ? "Resolvendo toque…" : "Usar Cura à distância"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, à distância e
                instantânea, sem modificadores aplicados ao efeito.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.perceptionCures.length > 0 &&
          options.perceptionTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Cura por Percepção</h3>
                <p className="text-xs text-muted-foreground">
                  Alcança um alvo que o curador percebe com precisão, sem ataque
                  de toque. A tentativa consome uma ação padrão e rola
                  Tratamento.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-at-perception-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-at-perception-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPerceptionCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedPerceptionCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.perceptionCures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · Percepção
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-at-perception-target">
                    Alvo percebido
                  </Label>
                  <NativeSelect
                    id="encounter-cure-at-perception-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPerceptionTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedPerceptionTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.perceptionTargets.map((target) => (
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
                variant="outline"
                disabled={!canSubmitPerception}
                onClick={executePerception}
              >
                {isExecuting
                  ? "Resolvendo Cura por Percepção…"
                  : "Usar Cura por Percepção"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, à distância e
                instantânea com Percepção como único modificador. A validação de
                percepção física permanece fora do modelo atual.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.restorations.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Restaurativo</h3>
                <p className="text-xs text-muted-foreground">
                  Recupera pontos de Enfraquecer compatíveis, até o rank da
                  Cura, sem rolagem.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedRestorationKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedRestorationKey(event.target.value);
                      setSelectedRestorationTargetId("");
                      setSelectedRestorationTraitId("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.restorations.map((restoration) => (
                      <option
                        key={`${restoration.powerId}:${restoration.effectId}`}
                        value={`${restoration.powerId}:${restoration.effectId}`}
                      >
                        {restoration.label} · Cura {restoration.rank} · perto
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedRestorationTargetId}
                    disabled={isExecuting || selectedRestoration === undefined}
                    onChange={(event) => {
                      setSelectedRestorationTargetId(event.target.value);
                      setSelectedRestorationTraitId("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {selectedRestoration?.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-trait">
                    Trait
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-trait"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedRestorationTraitId}
                    disabled={
                      isExecuting || selectedRestorationTarget === undefined
                    }
                    onChange={(event) => {
                      setSelectedRestorationTraitId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma trait</option>
                    {selectedRestorationTarget?.traits.map((trait) => (
                      <option key={trait.traitId} value={trait.traitId}>
                        {trait.label} · {trait.points} ponto(s)
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitRestoration}
                onClick={executeRestoration}
              >
                {isExecuting ? "Restaurando…" : "Restaurar"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Restaurativo como único modificador.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.persistentRestorations.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">
                  Restaurativo Persistente
                </h3>
                <p className="text-xs text-muted-foreground">
                  Recupera pontos de Enfraquecer, inclusive perdas Incuráveis,
                  até o rank da Cura, sem rolagem.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-persistent-power">
                    Poder
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-persistent-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPersistentRestorationKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedPersistentRestorationKey(event.target.value);
                      setSelectedPersistentRestorationTargetId("");
                      setSelectedPersistentRestorationTraitId("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.persistentRestorations.map((restoration) => (
                      <option
                        key={`${restoration.powerId}:${restoration.effectId}`}
                        value={`${restoration.powerId}:${restoration.effectId}`}
                      >
                        {restoration.label} · Cura {restoration.rank} · perto
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-persistent-target">
                    Alvo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-persistent-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPersistentRestorationTargetId}
                    disabled={
                      isExecuting || selectedPersistentRestoration === undefined
                    }
                    onChange={(event) => {
                      setSelectedPersistentRestorationTargetId(
                        event.target.value,
                      );
                      setSelectedPersistentRestorationTraitId("");
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {selectedPersistentRestoration?.targets.map((target) => (
                      <option
                        key={target.participantId}
                        value={target.participantId}
                      >
                        {target.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-restorative-persistent-trait">
                    Trait
                  </Label>
                  <NativeSelect
                    id="encounter-cure-restorative-persistent-trait"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedPersistentRestorationTraitId}
                    disabled={
                      isExecuting ||
                      selectedPersistentRestorationTarget === undefined
                    }
                    onChange={(event) => {
                      setSelectedPersistentRestorationTraitId(
                        event.target.value,
                      );
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma trait</option>
                    {selectedPersistentRestorationTarget?.traits.map(
                      (trait) => (
                        <option key={trait.traitId} value={trait.traitId}>
                          {trait.label} · {trait.points} ponto(s)
                        </option>
                      ),
                    )}
                  </NativeSelect>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!canSubmitPersistentRestoration}
                onClick={executePersistentRestoration}
              >
                {isExecuting ? "Restaurando…" : "Restaurar Incurável"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração exige Cura padrão, de perto e instantânea com
                Restaurativo e Persistente aplicados ao mesmo efeito.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          (options.cures.length > 0 ||
            options.empatheticCures.length > 0 ||
            options.energizingCures.length > 0 ||
            options.areaCures.length > 0 ||
            options.stabilizeAreaCures.length > 0 ||
            options.distanceCures.length > 0 ||
            options.perceptionCures.length > 0 ||
            options.stabilizations.length > 0) &&
          options.targets.length === 0 &&
          options.empatheticTargets.length === 0 &&
          options.energizingTargets.length === 0 &&
          options.areaTargets.length === 0 &&
          options.stabilizeAreaTargets.length === 0 &&
          options.distanceTargets.length === 0 &&
          options.perceptionTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com ficha disponível.
            </p>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.cures.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-power">Poder</Label>
                  <NativeSelect
                    id="encounter-cure-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedCureKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedCureKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.cures.map((cure) => (
                      <option
                        key={`${cure.powerId}:${cure.effectId}`}
                        value={`${cure.powerId}:${cure.effectId}`}
                      >
                        {cure.label} · Cura {cure.rank} · perto
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-target">Alvo</Label>
                  <NativeSelect
                    id="encounter-cure-target"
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

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting ? "Resolvendo Cura…" : "Usar Cura"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea, sem modificadores aplicados ao efeito.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.stabilizations.length > 0 &&
          options.stabilizationTargets.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <h3 className="text-sm font-medium">Estabilizar</h3>
                <p className="text-xs text-muted-foreground">
                  Remove Moribundo automaticamente e consome uma ação padrão.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-stabilize-power">Poder</Label>
                  <NativeSelect
                    id="encounter-cure-stabilize-power"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedStabilizationKey}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedStabilizationKey(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione uma Cura</option>
                    {options.stabilizations.map((stabilization) => (
                      <option
                        key={`${stabilization.powerId}:${stabilization.effectId}`}
                        value={`${stabilization.powerId}:${stabilization.effectId}`}
                      >
                        {stabilization.label} · Cura {stabilization.rank} ·
                        perto
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="encounter-cure-stabilize-target">
                    Moribundo
                  </Label>
                  <NativeSelect
                    id="encounter-cure-stabilize-target"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={selectedStabilizationTargetId}
                    disabled={isExecuting}
                    onChange={(event) => {
                      setSelectedStabilizationTargetId(event.target.value);
                      setActionError(null);
                    }}
                  >
                    <option value="">Selecione um alvo</option>
                    {options.stabilizationTargets.map((target) => (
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
                variant="outline"
                disabled={!canSubmitStabilization}
                onClick={executeStabilization}
              >
                {isExecuting ? "Estabilizando…" : "Estabilizar"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Cura padrão, de perto e
                instantânea com Estabilizar como único modificador.
              </p>
            </div>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.stabilizations.length > 0 &&
          options.stabilizationTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum participante Moribundo com ficha disponível.
            </p>
          )}

        {canCure &&
          loadState === "ready" &&
          options &&
          options.stabilizeAreaCures.length > 0 &&
          options.stabilizeAreaTargets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum participante Moribundo com ficha disponível para
              Estabilizar em Área.
            </p>
          )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastSummary && (
          <div
            role="status"
            className="space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">{outcomeLabel(lastSummary)}</p>
            {"mode" in lastSummary &&
            (lastSummary.mode === "empathetic" ||
              lastSummary.mode === "energizing") ? (
              <p className="text-muted-foreground">
                Total {lastSummary.checkTotal} contra CD{" "}
                {lastSummary.difficultyClass} · grau {lastSummary.degree}.<br />
                Condições do curador:{" "}
                {lastSummary.actor.conditions.length > 0
                  ? lastSummary.actor.conditions.join(", ")
                  : "nenhuma"}
              </p>
            ) : "mode" in lastSummary &&
              lastSummary.mode === "disease-poison" ? (
              <p className="text-muted-foreground">
                Bônus +{lastSummary.bonus} reservado para o próximo salvamento
                de doença/veneno; a proteção é consumida após essa tentativa.
              </p>
            ) : "mode" in lastSummary &&
              lastSummary.mode === "disease-poison-area" ? (
              <p className="text-muted-foreground">
                Bônus +{lastSummary.bonus} reservado para cada um dos{" "}
                {lastSummary.targetIds.length} alvos; as proteções são
                consumidas após seus próximos salvamentos de doença/veneno.
              </p>
            ) : "mode" in lastSummary &&
              lastSummary.mode === "stabilize-area" ? (
              <p className="text-muted-foreground">
                {lastSummary.stabilized} alvo(s) estabilizado(s) sem rolagem;
                uma ação padrão foi consumida.
              </p>
            ) : "mode" in lastSummary &&
              lastSummary.mode === "affliction-recovery" ? (
              <p className="text-muted-foreground">
                Total {lastSummary.checkTotal} contra CD{" "}
                {lastSummary.difficultyClass} · grau {lastSummary.degree}; fonte{" "}
                {lastSummary.afflictionPowerId}/{lastSummary.afflictionEffectId}{" "}
                · {lastSummary.status}.
              </p>
            ) : "mode" in lastSummary && lastSummary.mode === "area" ? (
              <p className="text-muted-foreground">
                Total {lastSummary.checkTotal} contra CD{" "}
                {lastSummary.difficultyClass} · grau {lastSummary.degree}.
              </p>
            ) : "outcome" in lastSummary ? (
              <p className="text-muted-foreground">
                Total {lastSummary.checkTotal} contra CD{" "}
                {lastSummary.difficultyClass} · grau {lastSummary.degree}.
              </p>
            ) : lastSummary.mode === "at-distance" ? (
              <p className="text-muted-foreground">
                Toque: total {lastSummary.touch.attackTotal} contra Esquiva{" "}
                {lastSummary.touch.defenseClass};{" "}
                {lastSummary.cure === null
                  ? "o toque falhou e Tratamento não foi rolado."
                  : `Cura: total ${lastSummary.cure.checkTotal} contra CD ${lastSummary.cure.difficultyClass} · grau ${lastSummary.cure.degree}.`}
              </p>
            ) : "restoredPoints" in lastSummary ? (
              <p className="text-muted-foreground">
                {lastSummary.restoredPoints} ponto(s) restaurado(s);{" "}
                {lastSummary.remainingPoints} restante(s) na trait.
              </p>
            ) : (
              <p className="text-muted-foreground">
                Nenhuma rolagem foi necessária para estabilizar o alvo.
              </p>
            )}
            {"mode" in lastSummary &&
            (lastSummary.mode === "disease-poison-area" ||
              lastSummary.mode === "area" ||
              lastSummary.mode === "stabilize-area") ? (
              <p className="text-muted-foreground">
                Alvos afetados:{" "}
                {lastSummary.targetIds
                  .map((targetId) =>
                    lastSummary.targets[targetId]?.conditions.length
                      ? `${targetId} (${lastSummary.targets[targetId].conditions.join(", ")})`
                      : `${targetId} (nenhuma)`,
                  )
                  .join(", ")}
              </p>
            ) : (
              <p className="text-muted-foreground">
                Condições do alvo:{" "}
                {lastSummary.target.conditions.length > 0
                  ? lastSummary.target.conditions.join(", ")
                  : "nenhuma"}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
