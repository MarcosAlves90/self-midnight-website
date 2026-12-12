"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { isWithinDistance } from "@/modules/encounter-state/domain/area-geometry";
import { EncounterAreaOriginBoard } from "./encounter-area-origin-board";
import { getEncounterActorParticipantId } from "./encounter-ui";
import { useEffect, useMemo, useState } from "react";
import type {
  EncounterDocument,
  EncounterNullifyAreaOptions,
  ExecuteEncounterNullifyAreaInput,
} from "@/services/repository/encounter-repo";
import { isEncounterPerceptionBlocked } from "@/modules/encounter-state";
import {
  getRangedShortRangeFeet,
  validateShapeableArea,
  type EncounterShapeableCell,
} from "@/modules/encounter-state";
import type { EncounterNullifyAreaSummary } from "@/modules/encounter-session-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  isElevatableAreaShape,
  isElevatedDirectedShape,
  isWithinElevatedDirectedArea,
  isWithinElevatedArea,
  isWithinElevatedNullifyRange,
} from "@/modules/encounter-session-state/application/elevated-nullify-cylinder";

import {
  normalizeConfirmedShapeableVolume,
  parseConfirmedShapeableElevation,
  selectConfirmedShapeableTarget,
  type ConfirmedShapeableElevation,
} from "@/modules/encounter-session-state/application/confirmed-shapeable-nullify";

export interface EncounterNullifyAreaActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
  scopedParticipantId?: string;
  isExecuting?: boolean;
  onLoadOptions: () => Promise<EncounterNullifyAreaOptions>;
  onExecute: (
    input: ExecuteEncounterNullifyAreaInput,
  ) => Promise<EncounterNullifyAreaSummary>;
}

const TARGET_OUTCOMES = {
  unaffected: "Sem efeito",
  "not-selected": "Não atingido",
  "not-nullified": "Resistiu a Nulificar",
  nullified: "Efeito nulificado",
  randomized: "Efeito randomizado",
} satisfies Record<
  EncounterNullifyAreaSummary["targets"][number]["outcome"],
  string
>;

type LoadState = "idle" | "loading" | "ready" | "error";

interface SelectedTargetEffect {
  powerId: string;
  effectId: string;
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível carregar as ações de Nulificar em Área.";
}

function attackKey(powerId: string, effectId: string): string {
  return `${powerId}:${effectId}`;
}

function effectKey(powerId: string, effectId: string): string {
  return `${powerId}:${effectId}`;
}

function safeInteger(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function parseShapeableCells(
  value: string,
  maxCells = 30,
): EncounterShapeableCell[] | null {
  const rows = value
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);
  if (rows.length === 0 || rows.length > maxCells) return null;

  const cells: EncounterShapeableCell[] = [];
  for (const row of rows) {
    const coordinates = row.split(",").map((coordinate) => coordinate.trim());
    if (coordinates.length !== 3) return null;
    const [x, y, z] = coordinates.map(safeInteger);
    if (x === null || y === null || z === null) return null;
    cells.push({ x, y, z });
  }
  return cells;
}

function outcomeLabel(summary: EncounterNullifyAreaSummary): string {
  const nullified = summary.targets.filter(
    (target) => target.outcome === "nullified",
  ).length;
  return `Nulificar em Área resolveu ${nullified} de ${summary.targets.length} alvo(s).`;
}

export function EncounterNullifyAreaAction({
  encounter,
  currentUserId,
  scopedParticipantId,
  isExecuting = false,
  onLoadOptions,
  onExecute,
}: EncounterNullifyAreaActionProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<EncounterNullifyAreaOptions | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedAttackKey, setSelectedAttackKey] = useState("");
  const [manualSelection, setManualSelection] = useState<string>();
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [perceptionConfirmation, setPerceptionConfirmation] = useState<{
    scene: string;
    answers: Record<string, boolean>;
  }>();
  const perceptionScene = JSON.stringify([encounter.id, encounter.version]);
  const perceptionWitness =
    perceptionConfirmation?.scene === perceptionScene
      ? perceptionConfirmation.answers
      : {};
  const [useElevation, setUseElevation] = useState(false);
  const [groundSurface, setGroundSurface] = useState(false);
  const [elevationVersion, setElevationVersion] = useState<
    number | undefined
  >();
  const [actorZ, setActorZ] = useState("");
  const [originZ, setOriginZ] = useState("");
  const [targetHeights, setTargetHeights] = useState<Record<string, string>>(
    {},
  );
  const [solidBarriers, setSolidBarriers] = useState<Record<string, boolean>>(
    {},
  );
  const [boardSelection, setBoardSelection] = useState<{ key: string; point: { x: number; y: number } }>();
  const [originX, setOriginX] = useState("");
  const [originY, setOriginY] = useState("");
  const [directionX, setDirectionX] = useState("1");
  const [directionY, setDirectionY] = useState("0");
  const [shapeableCells, setShapeableCells] = useState("");
  const [targetOccupiedCells, setTargetOccupiedCells] = useState<
    Record<string, string>
  >({});
  const [targetMinimumVolume, setTargetMinimumVolume] = useState<
    Record<string, string>
  >({});
  const [selectedEffects, setSelectedEffects] = useState<
    Record<string, SelectedTargetEffect>
  >({});
  const [lastSummary, setLastSummary] =
    useState<EncounterNullifyAreaSummary | null>(null);

  const actorParticipantId = scopedParticipantId ?? getEncounterActorParticipantId(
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
  const canNullifyArea =
    encounter.session !== undefined && isActiveUser && standardActions > 0;
  const actorPosition =
    encounter.state.participants[actorParticipantId ?? ""]?.position;
  const actorPositionX = actorPosition?.x;
  const actorPositionY = actorPosition?.y;

  const load = async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    try {
      const next = await onLoadOptions();
      if (scopedParticipantId && next.actorId !== scopedParticipantId) {
        throw new Error("As ações desta ficha não estão disponíveis.");
      }
      setOptions(next);
      setSelectedAttackKey((current) =>
        current &&
        next.attacks.some(
          (attack) => attackKey(attack.powerId, attack.effectId) === current,
        )
          ? current
          : next.attacks.length === 1
            ? attackKey(next.attacks[0].powerId, next.attacks[0].effectId)
            : "",
      );
      setSelectedTargetIds((current) => {
        const available = current.filter((id) =>
          next.targets.some((target) => target.participantId === id),
        );
        return available.length > 0
          ? available
          : next.targets.length === 1
            ? [next.targets[0].participantId]
            : [];
      });
      setManualSelection(undefined);
      setOriginX(actorPositionX === undefined ? "" : String(actorPositionX));
      setOriginY(actorPositionY === undefined ? "" : String(actorPositionY));
      setDirectionX("1");
      setDirectionY("0");
      setShapeableCells(`${actorPositionX ?? 0},${actorPositionY ?? 0},0`);
      setLoadState("ready");
    } catch (cause) {
      setOptions(null);
      setLoadError(errorMessage(cause));
      setLoadState("error");
    }
  };

  useEffect(() => {
    if (!canNullifyArea) {
      setLoadState("idle");
      setOptions(null);
      setSelectedAttackKey("");
      setSelectedTargetIds([]);
      setSelectedEffects({});
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNullifyArea, encounter.id, encounter.version, currentUserId, scopedParticipantId]);

  useEffect(() => {
    setLastSummary(null);
  }, [encounter.id, encounter.state.round, actorParticipantId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      attackKey(attack.powerId, attack.effectId) === selectedAttackKey,
  );
  const isRangePerception = selectedAttack?.range === "perception";
  const manualAvailable =
    selectedAttack !== undefined &&
    !isRangePerception &&
    selectedAttack.areaShape !== "cloud" &&
    selectedAttack.areaShape !== "perception";

  const geometryTargetIds = useMemo(
    () =>
      options?.targets
        .filter((target) =>
          target.effects.some((effect) =>
            effect.compatiblePowerIds.includes(selectedAttack?.powerId ?? ""),
          ),
        )
        .map((target) => target.participantId) ?? [],
    [options, selectedAttack],
  );
  const targetPositionsAvailable = geometryTargetIds.every(
    (participantId) =>
      encounter.state.participants[participantId]?.position !== undefined,
  );
  const positionsAvailable =
    targetPositionsAvailable &&
    (isRangePerception ||
      (actorPositionX !== undefined && actorPositionY !== undefined));
  const burstAvailable =
    selectedAttack?.areaShape === "burst" && positionsAvailable;
  const lineAvailable =
    selectedAttack?.areaShape === "line" && positionsAvailable;
  const coneAvailable =
    selectedAttack?.areaShape === "cone" && positionsAvailable;
  const cylinderAvailable =
    selectedAttack?.areaShape === "cylinder" && positionsAvailable;
  const cloudAvailable =
    selectedAttack?.areaShape === "cloud" && positionsAvailable;
  const shapeableAvailable =
    selectedAttack?.areaShape === "shapeable" && positionsAvailable;
  const perceptionAvailable =
    selectedAttack?.areaShape === "perception" &&
    actorPositionX !== undefined &&
    actorPositionY !== undefined;
  const availableGeometry = {
    burst: burstAvailable,
    line: lineAvailable,
    cone: coneAvailable,
    cylinder: cylinderAvailable,
    cloud: cloudAvailable,
    perception: perceptionAvailable,
    shapeable: shapeableAvailable,
  };
  const shape = selectedAttack?.areaShape;
  const geometryAvailable = shape !== undefined && availableGeometry[shape];
  const areaMode = shape && geometryAvailable && manualSelection !== selectedAttackKey ? shape : "manual";
  const modeLabels = {
    burst: "Explosão",
    line: "Linha",
    cone: "Cone",
    cylinder: "Cilindro",
    cloud: "Nuvem",
    perception: "Área de Percepção",
    shapeable: "Área moldável",
  };
  const lineDirection = {
    x: safeInteger(directionX),
    y: safeInteger(directionY),
  };
  const lineDirectionReady =
    lineDirection.x !== null &&
    lineDirection.y !== null &&
    (lineDirection.x !== 0 || lineDirection.y !== 0);
  const showElevation =
    (isElevatableAreaShape(areaMode) ||
      isElevatedDirectedShape(areaMode) ||
      areaMode === "shapeable") &&
    (currentUserId === encounter.adminId || scopedParticipantId !== undefined) &&
    !isRangePerception;
  const elevatedArea = showElevation && useElevation;
  const boardCenter =
    !isRangePerception && !elevatedArea && isElevatableAreaShape(areaMode)
      ? actorPosition
      : undefined;
  const boardKey = JSON.stringify([encounter.id, encounter.version, selectedAttackKey, areaMode]);
  const boardOrigin = boardSelection?.key === boardKey ? boardSelection.point : undefined;
  const burstOrigin = boardCenter
    ? { x: boardOrigin?.x ?? null, y: boardOrigin?.y ?? null }
    : { x: safeInteger(originX), y: safeInteger(originY) };
  const boardOriginAllowed = (point: { x: number; y: number }) =>
    boardCenter !== undefined && selectedAttack !== undefined &&
    isWithinDistance(boardCenter, point, getRangedShortRangeFeet(selectedAttack.rank));
  const shapeableElevated = areaMode === "shapeable" && elevatedArea;
  const actorElevation = safeInteger(actorZ);
  const originElevation = safeInteger(originZ);
  const parsedShapeableCells = parseShapeableCells(shapeableCells);
  const shapeableCellsReady = (() => {
    if (
      !shapeableAvailable ||
      parsedShapeableCells === null ||
      burstOrigin.x === null ||
      burstOrigin.y === null
    ) {
      return false;
    }
    try {
      const origin = { x: burstOrigin.x, y: burstOrigin.y };
      if (shapeableElevated) {
        if (originElevation === null) return false;
        normalizeConfirmedShapeableVolume(
          { ...origin, z: originElevation },
          parsedShapeableCells,
        );
      } else {
        validateShapeableArea(origin, parsedShapeableCells);
      }
      return true;
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    if (actorPositionX === undefined || actorPositionY === undefined) return;
    setOriginX((current) => (current ? current : String(actorPositionX)));
    setOriginY((current) => (current ? current : String(actorPositionY)));
  }, [actorPositionX, actorPositionY]);

  const resolvedTargetIds = useMemo(
    () =>
      (areaMode === "burst" && burstAvailable) ||
      (areaMode === "line" && lineAvailable) ||
      (areaMode === "cone" && coneAvailable) ||
      (areaMode === "cylinder" && cylinderAvailable) ||
      (areaMode === "cloud" && cloudAvailable) ||
      (areaMode === "perception" && perceptionAvailable) ||
      (areaMode === "shapeable" && shapeableAvailable)
        ? geometryTargetIds
        : selectedTargetIds,
    [
      areaMode,
      burstAvailable,
      coneAvailable,
      cylinderAvailable,
      cloudAvailable,
      geometryTargetIds,
      lineAvailable,
      perceptionAvailable,
      selectedTargetIds,
      shapeableAvailable,
    ],
  );
  const selectedTargets = useMemo(
    () =>
      resolvedTargetIds.flatMap((participantId) => {
        const target = options?.targets.find(
          (candidate) => candidate.participantId === participantId,
        );
        return target === undefined ? [] : [target];
      }),
    [options, resolvedTargetIds],
  );

  const effectsForTarget = (participantId: string) => {
    const target = options?.targets.find(
      (candidate) => candidate.participantId === participantId,
    );
    if (!target || !selectedAttack) return [];
    return target.effects.filter((effect) =>
      effect.compatiblePowerIds.includes(selectedAttack.powerId),
    );
  };

  useEffect(() => {
    setSelectedEffects((current) => {
      const next: Record<string, SelectedTargetEffect> = {};
      for (const target of selectedTargets) {
        const effects = effectsForTarget(target.participantId);
        const selected = current[target.participantId];
        if (
          selected &&
          effects.some(
            (effect) =>
              effect.powerId === selected.powerId &&
              effect.effectId === selected.effectId,
          )
        ) {
          next[target.participantId] = selected;
        } else if (effects.length === 1) {
          const [{ powerId, effectId }] = effects;
          next[target.participantId] = { powerId, effectId };
        }
      }
      return next;
    });
    // The derived target list and selected attack are the invalidation contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAttackKey, selectedTargets, options]);

  const selectedEffectsReady = selectedTargets.every((target) => {
    const selected = selectedEffects[target.participantId];
    return (
      selected !== undefined &&
      effectsForTarget(target.participantId).some(
        (effect) =>
          effect.powerId === selected.powerId &&
          effect.effectId === selected.effectId,
      )
    );
  });
  const elevationPayload = elevatedArea
    ? {
        mode: "elevated-v1" as const,
        expectedVersion: elevationVersion,
        actorZ: actorElevation,
        originZ: originElevation,
        ...(areaMode === "burst" || areaMode === "cloud" || areaMode === "cone"
          ? { groundSurface }
          : {}),
        targets: selectedTargets.map(({ participantId }) => ({
          participantId,
          z: safeInteger(targetHeights[participantId] ?? ""),
          solidBarrier: solidBarriers[participantId] === true,
        })),
      }
    : undefined;
  const shapeableEvidence = (() => {
    const selected = new Map<string, boolean>();
    if (!shapeableElevated || !shapeableCellsReady || !elevationPayload)
      return { selected };
    try {
      const elevation: ConfirmedShapeableElevation =
        parseConfirmedShapeableElevation({
          ...elevationPayload,
          targets: elevationPayload.targets.map((row) => {
            const rawMinimum = targetMinimumVolume[row.participantId]?.trim();
            return {
              ...row,
              occupiedCells: parseShapeableCells(
                targetOccupiedCells[row.participantId] ?? "",
                512,
              ),
              ...(rawMinimum
                ? {
                    size: "adjudicated",
                    minimumCubicFeet: safeInteger(rawMinimum),
                  }
                : { size: "average" }),
            };
          }),
        });
      for (const row of elevation.targets) {
        const position =
          encounter.state.participants[row.participantId]?.position;
        if (!position) return { selected };
        selected.set(
          row.participantId,
          selectConfirmedShapeableTarget(
            { x: burstOrigin.x!, y: burstOrigin.y! },
            parsedShapeableCells!,
            elevation,
            position,
            row.participantId,
          ),
        );
      }
      return { selected, elevation };
    } catch {
      return { selected };
    }
  })();
  const hasHeights =
    !elevationPayload ||
    (elevationVersion === encounter.version &&
      actorElevation !== null &&
      originElevation !== null &&
      selectedTargets.length <= 100 &&
      elevationPayload.targets.every(({ z }) => z !== null) &&
      (!shapeableElevated || shapeableEvidence.elevation !== undefined));
  const outsideElevatedRange =
    elevatedArea &&
    selectedAttack !== undefined &&
    actorPosition !== undefined &&
    actorElevation !== null &&
    originElevation !== null &&
    burstOrigin.x !== null &&
    burstOrigin.y !== null &&
    !isWithinElevatedNullifyRange(
      actorPosition,
      actorElevation,
      { x: burstOrigin.x, y: burstOrigin.y },
      originElevation,
      getRangedShortRangeFeet(selectedAttack.rank),
    );
  const isPerceptionBlocked = (id: string) =>
    selectedAttack?.perceptionSense !== undefined &&
    isEncounterPerceptionBlocked(
      encounter.state,
      id,
      selectedAttack.perceptionSense,
    );
  const perceptionEvidenceReady =
    areaMode !== "perception" ||
    selectedTargets.every(
      ({ participantId }) =>
        isPerceptionBlocked(participantId) ||
        perceptionWitness[participantId] !== undefined,
    );
  const hasGeometryOrigin = burstOrigin.x !== null && burstOrigin.y !== null;
  const geometryReady =
    areaMode === "manual"
      ? manualAvailable
      : availableGeometry[areaMode] &&
        hasGeometryOrigin &&
        (!boardCenter || (boardOrigin !== undefined && boardOriginAllowed(boardOrigin))) &&
        ((areaMode !== "line" && areaMode !== "cone") || lineDirectionReady) &&
        (areaMode !== "shapeable" || shapeableCellsReady);
  const canSubmit =
    canNullifyArea &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTargets.length > 0 &&
    selectedEffectsReady &&
    perceptionEvidenceReady &&
    hasHeights &&
    !outsideElevatedRange &&
    geometryReady &&
    !isExecuting;

  const execute = async () => {
    if (!canSubmit || !selectedAttack) return;
    setActionError(null);
    try {
      const targets = selectedTargets.map((target) => ({
        targetId: target.participantId,
        targetPowerId: selectedEffects[target.participantId]!.powerId,
        targetEffectId: selectedEffects[target.participantId]!.effectId,
      }));
      const rangePerception =
        selectedAttack.range === "perception"
          ? {
              sense: selectedAttack.perceptionSense ?? "",
              originPerceived: true as const,
              targetEvidence: targets.map((target) => ({
                targetId: target.targetId,
                sense: selectedAttack.perceptionSense ?? "",
                targetPointPerceived: true as const,
              })),
            }
          : undefined;
      const elevation = elevationPayload
        ? {
            ...elevationPayload,
            expectedVersion: elevationVersion!,
            actorZ: actorElevation!,
            originZ: originElevation!,
            targets: elevationPayload.targets.map((row) => ({
              ...row,
              z: row.z!,
            })),
          }
        : undefined;
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targets,
        ...(boardCenter ? { expectedVersion: encounter.version } : {}),
        ...(rangePerception === undefined
          ? {}
          : { perception: rangePerception }),
        ...(isElevatableAreaShape(areaMode)
          ? {
              geometry: {
                shape: areaMode,
                origin: {
                  x: burstOrigin.x!,
                  y: burstOrigin.y!,
                },
                ...(elevation ? { elevation } : {}),
              },
            }
          : areaMode === "line" || areaMode === "cone"
            ? {
                geometry: {
                  shape: areaMode,
                  origin: {
                    x: burstOrigin.x!,
                    y: burstOrigin.y!,
                  },
                  direction: {
                    x: lineDirection.x!,
                    y: lineDirection.y!,
                  },
                  ...(elevation ? { elevation } : {}),
                },
              }
            : areaMode === "perception"
              ? {
                  geometry: {
                    shape: "perception" as const,
                    expectedVersion: encounter.version,
                    origin: {
                      x: burstOrigin.x!,
                      y: burstOrigin.y!,
                    },
                    evidence: targets.map((target) => ({
                      targetId: target.targetId,
                      sense: selectedAttack.perceptionSense ?? "",
                      targetPointPerceived:
                        !isPerceptionBlocked(target.targetId) &&
                        perceptionWitness[target.targetId] === true,
                    })),
                  },
                }
              : areaMode === "shapeable"
                ? {
                    geometry: {
                      shape: "shapeable" as const,
                      origin: {
                        x: burstOrigin.x!,
                        y: burstOrigin.y!,
                      },
                      cells: parsedShapeableCells!,
                      ...(shapeableEvidence.elevation
                        ? { elevation: shapeableEvidence.elevation }
                        : {}),
                    },
                  }
                : {}),
      });
      setLastSummary(summary);
    } catch (cause) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Não foi possível executar Nulificar em Área.",
      );
    }
  };

  return (
    <Card aria-labelledby="encounter-nullify-area-title">
      <CardHeader className="space-y-1">
        <CardTitle id="encounter-nullify-area-title" className="text-base">
          Nulificar em Área
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Escolha um poder e use a forma de área da ficha. O teste do poder é
          compartilhado, mas cada alvo resiste separadamente.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {encounter.session && !isActiveUser && (
          <p className="text-sm text-muted-foreground">
            Aguardando seu turno para usar Nulificar em Área.
          </p>
        )}

        {encounter.session && isActiveUser && standardActions <= 0 && (
          <p className="text-sm text-muted-foreground">
            Ação padrão já utilizada neste turno.
          </p>
        )}

        {canNullifyArea && loadState === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando ações de Nulificar em Área
          </p>
        )}

        {canNullifyArea && loadState === "error" && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {loadError}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              Tentar novamente
            </Button>
          </div>
        )}

        {canNullifyArea &&
          loadState === "ready" &&
          options?.attacks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma ação de Nulificar em Área compatível
            </p>
          )}

        {canNullifyArea &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum alvo com efeito compatível disponível.
            </p>
          )}

        {canNullifyArea &&
          loadState === "ready" &&
          options &&
          options.attacks.length > 0 &&
          options.targets.length > 0 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="encounter-nullify-area-attack">
                  Nulificar em Área
                </Label>
                <NativeSelect
                  id="encounter-nullify-area-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedAttackKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedAttackKey(event.target.value);
                    setPerceptionConfirmation(undefined);
                    setUseElevation(false);
                    setElevationVersion(undefined);
                    setSelectedEffects({});
                    setActionError(null);
                  }}
                >
                  <option value="">Selecione uma ação</option>
                  {options.attacks.map((attack) => (
                    <option
                      key={attackKey(attack.powerId, attack.effectId)}
                      value={attackKey(attack.powerId, attack.effectId)}
                    >
                      {attack.label} · graduação {attack.rank} ·{" "}
                      {attack.resistance === "fortitude"
                        ? "Fortitude"
                        : "Vontade"}
                    </option>
                  ))}
                </NativeSelect>
                {selectedAttack && (
                  <p className="text-xs text-muted-foreground">
                    {selectedAttack.areaShape === "line"
                      ? "Line: largura " +
                        selectedAttack.areaWidthFeet +
                        " pés; comprimento " +
                        selectedAttack.areaLengthFeet +
                        " pés; "
                      : selectedAttack.areaShape === "cone"
                        ? "Cone: largura " +
                          selectedAttack.areaWidthFeet +
                          " pés; comprimento " +
                          selectedAttack.areaLengthFeet +
                          " pés; "
                        : selectedAttack.areaShape === "cylinder"
                          ? "Cylinder planar: raio " +
                            selectedAttack.areaRadiusFeet +
                            " pés; "
                          : selectedAttack.areaShape === "cloud"
                            ? "Cloud planar: raio " +
                              selectedAttack.areaRadiusFeet +
                              " pés; uma rodada adicional; "
                            : selectedAttack.areaShape === "perception"
                              ? "Perception: sentido configurado " +
                                selectedAttack.perceptionSense +
                                "; Dodge bem-sucedido evita o efeito; "
                              : selectedAttack.areaShape === "shapeable"
                                ? "Shapeable: volume base de " +
                                  selectedAttack.volumeCubicFeet +
                                  " pés³; no plano, considera alvos no nível zero; "
                                : "Burst: raio " +
                                  selectedAttack.areaRadiusFeet +
                                  " pés; "}
                    {selectedAttack.range === "perception" ? (
                      <>
                        alcance Perception pelo sentido acurado{" "}
                        {selectedAttack.perceptionSense}; bloqueio por{" "}
                        {selectedAttack.perceptionBlockMode === "cover"
                          ? "Cobertura total"
                          : "ocultação"}
                        ; sem Dodge.
                      </>
                    ) : selectedAttack.areaShape === "perception" ||
                      selectedAttack.areaShape === "shapeable" ? (
                      <>
                        alcance curto do efeito {selectedAttack.rangeFeet} pés.
                      </>
                    ) : (
                      <>
                        distância da Área rank {selectedAttack.areaDistanceRank}{" "}
                        ({selectedAttack.areaDistanceFeet} pés); alcance curto
                        do efeito {selectedAttack.rangeFeet} pés.
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-lg border border-border/60 px-3 py-3 text-sm">
                <p className="font-medium">Modo de área</p>
                <div
                  role="group"
                  aria-label="Modo de seleção de área"
                  className="flex flex-wrap gap-2"
                >
                  {selectedAttack && (
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        areaMode === selectedAttack.areaShape
                          ? "default"
                          : "outline"
                      }
                      aria-pressed={areaMode === selectedAttack.areaShape}
                      disabled={
                        isExecuting ||
                        !availableGeometry[selectedAttack.areaShape]
                      }
                      onClick={() => {
                        setManualSelection(undefined);
                        setActionError(null);
                      }}
                    >
                      {modeLabels[selectedAttack.areaShape]}
                    </Button>
                  )}
                  {manualAvailable && (
                    <Button
                      type="button"
                      size="sm"
                      variant={areaMode === "manual" ? "default" : "outline"}
                      aria-pressed={areaMode === "manual"}
                      disabled={isExecuting}
                      onClick={() => {
                        setManualSelection(selectedAttackKey);
                        setActionError(null);
                      }}
                    >
                      Seleção manual
                    </Button>
                  )}
                </div>
                {selectedAttack &&
                  !availableGeometry[selectedAttack.areaShape] && (
                    <p className="text-muted-foreground">
                      {selectedAttack.areaShape === "perception"
                        ? "Inclua a posição do personagem ativo para definir o ponto da área."
                        : "Inclua as posições necessárias no mapa para usar a forma da Área."}
                    </p>
                  )}
                {(areaMode === "burst" ||
                  areaMode === "line" ||
                  areaMode === "cone" ||
                  areaMode === "cylinder" ||
                  areaMode === "cloud" ||
                  areaMode === "perception" ||
                  areaMode === "shapeable") && (
                  <div className="space-y-3">
                    {showElevation && (
                      <fieldset
                        className="space-y-2 rounded-md border p-3"
                        disabled={isExecuting}
                      >
                        <legend className="px-1">
                          Alturas da área (mestre)
                        </legend>
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={useElevation}
                            onCheckedChange={(state) => {
                              setUseElevation((state === true));
                              setElevationVersion(
                                (state === true)
                                  ? encounter.version
                                  : undefined,
                              );
                            }}
                          />
                          Adotar alturas neste lançamento
                        </label>
                        {elevatedArea && (
                          <>
                            {elevationVersion !== encounter.version && (
                              <p>
                                O encontro mudou. Desative e volte a confirmar
                                as alturas antes de lançar.
                              </p>
                            )}
                            {outsideElevatedRange && (
                              <p role="status">
                                A origem está fora do alcance curto em 3D.
                              </p>
                            )}
                            <p className="text-muted-foreground">
                              Use pés inteiros, inclusive negativos.{" "}
                              {areaMode === "cylinder"
                                ? "O cilindro sobe a partir da base."
                                : areaMode === "cone"
                                  ? "O cone segue o rumo no mapa. No chão nivelado, só vale a metade de cima."
                                  : areaMode === "line"
                                    ? "A linha segue o rumo no mapa e usa sua largura como diâmetro."
                                    : areaMode === "shapeable"
                                      ? "Informe as células ocupadas por cada alvo para calcular quanto do volume o atingiu."
                                      : "Fora do chão, a área forma uma esfera. No chão nivelado, só vale a metade de cima."}{" "}
                              Marque só barreiras sólidas que bloqueiam
                              totalmente o efeito; fumaça e cobertura parcial
                              não contam.
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="grid gap-1 text-sm">
                                Altura do personagem ativo{" "}
                                <Input
                                  type="number"
                                  step="1"
                                  value={actorZ}
                                  onChange={(event) =>
                                    setActorZ(event.target.value)
                                  }
                                />
                              </label>
                              <label className="grid gap-1 text-sm">
                                {areaMode === "cylinder"
                                  ? "Altura da base do cilindro"
                                  : "Altura do centro da área"}{" "}
                                <Input
                                  type="number"
                                  step="1"
                                  value={originZ}
                                  onChange={(event) =>
                                    setOriginZ(event.target.value)
                                  }
                                />
                              </label>
                            </div>
                            {(areaMode === "burst" ||
                              areaMode === "cloud" ||
                              areaMode === "cone") && (
                              <label className="flex items-center gap-2">
                                <Checkbox
                                  checked={groundSurface}
                                  onCheckedChange={(state) => setGroundSurface((state === true))
                                  }
                                />
                                A origem está no chão nivelado
                              </label>
                            )}
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {selectedTargets.map((target) => {
                                const id = target.participantId;
                                const pos =
                                  encounter.state.participants[id]?.position;
                                const height = safeInteger(
                                  targetHeights[id] ?? "",
                                );
                                const base = safeInteger(originZ);
                                const inside =
                                  areaMode === "shapeable"
                                    ? shapeableEvidence.selected.get(id)
                                    : pos &&
                                      height !== null &&
                                      base !== null &&
                                      burstOrigin.x !== null &&
                                      burstOrigin.y !== null &&
                                      (isElevatedDirectedShape(areaMode)
                                        ? lineDirection.x !== null &&
                                          lineDirection.y !== null &&
                                          (lineDirection.x !== 0 ||
                                            lineDirection.y !== 0) &&
                                          isWithinElevatedDirectedArea(
                                            areaMode,
                                            {
                                              x: burstOrigin.x,
                                              y: burstOrigin.y,
                                            },
                                            {
                                              x: lineDirection.x,
                                              y: lineDirection.y,
                                            },
                                            { originZ: base, groundSurface },
                                            pos,
                                            height,
                                            selectedAttack?.areaLengthFeet ??
                                              (areaMode === "cone" ? 60 : 30),
                                            selectedAttack?.areaWidthFeet ??
                                              (areaMode === "cone" ? 60 : 6),
                                          )
                                        : isElevatableAreaShape(areaMode) &&
                                          isWithinElevatedArea(
                                            areaMode,
                                            {
                                              x: burstOrigin.x,
                                              y: burstOrigin.y,
                                            },
                                            base,
                                            pos,
                                            height,
                                            selectedAttack?.areaRadiusFeet ??
                                              (areaMode === "cloud" ? 15 : 30),
                                            groundSurface,
                                          ));
                                return (
                                  <div
                                    className="min-w-0 space-y-2 rounded-md border border-border/60 p-2"
                                    key={id}
                                  >
                                    <label className="grid gap-1 text-sm">
                                      Altura de {target.label}{" "}
                                      <Input
                                        type="number"
                                        step="1"
                                        value={targetHeights[id] ?? ""}
                                        onChange={(event) => {
                                          const value = event.target.value;
                                          setTargetHeights((previous) => ({
                                            ...previous,
                                            [id]: value,
                                          }));
                                        }}
                                      />
                                    </label>
                                    <label className="flex items-center gap-2">
                                      <Checkbox
                                        checked={solidBarriers[id] === true}
                                        onCheckedChange={(state) => {
                                          const value = (state === true);
                                          setSolidBarriers((previous) => ({
                                            ...previous,
                                            [id]: value,
                                          }));
                                        }}
                                      />{" "}
                                      Barreira sólida completa
                                    </label>
                                    {areaMode === "shapeable" && (
                                      <div className="grid min-w-0 gap-2">
                                        <label className="grid min-w-0 gap-1 text-sm">
                                          Células ocupadas por {target.label}
                                          <Textarea
                                            className="min-h-20 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                                            placeholder={
                                              pos && height !== null
                                                ? `${pos.x},${pos.y},${height}`
                                                : "x,y,z"
                                            }
                                            value={
                                              targetOccupiedCells[id] ?? ""
                                            }
                                            onChange={(event) => {
                                              const value = event.target.value;
                                              setTargetOccupiedCells(
                                                (previous) => ({
                                                  ...previous,
                                                  [id]: value,
                                                }),
                                              );
                                            }}
                                          />
                                          <span className="text-xs text-muted-foreground">
                                            Uma por linha. Inclua a posição
                                            atual do alvo.
                                          </span>
                                        </label>
                                        <label className="grid gap-1 text-sm">
                                          Volume mínimo (pés³, opcional)
                                          <Input
                                            type="number"
                                            min="1"
                                            max="512"
                                            step="1"
                                            placeholder="4"
                                            value={
                                              targetMinimumVolume[id] ?? ""
                                            }
                                            onChange={(event) => {
                                              const value = event.target.value;
                                              setTargetMinimumVolume(
                                                (previous) => ({
                                                  ...previous,
                                                  [id]: value,
                                                }),
                                              );
                                            }}
                                          />
                                          <span className="text-xs text-muted-foreground">
                                            Vazio: 4 pés³ (tamanho médio).
                                          </span>
                                        </label>
                                      </div>
                                    )}
                                    {height !== null &&
                                      base !== null &&
                                      typeof inside === "boolean" && (
                                        <p className="text-xs text-muted-foreground">
                                          {solidBarriers[id]
                                            ? "Fora do efeito: barreira sólida"
                                            : inside
                                              ? "Dentro do volume"
                                              : "Fora do volume"}
                                        </p>
                                      )}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </fieldset>
                    )}
                    <p className="text-muted-foreground">
                      {elevatedArea && areaMode === "cloud"
                        ? "A Nuvem mantém a origem e exige que o mestre confirme a altura atual no turno da próxima rodada."
                        : elevatedArea && areaMode === "burst"
                          ? "Explosão usa o volume acima; sua distância inclui a altura."
                          : areaMode === "line"
                            ? "Line usa um caminho de " +
                              (selectedAttack?.areaWidthFeet ?? 6) +
                              " pés de largura por " +
                              (selectedAttack?.areaLengthFeet ?? 30) +
                              " pés de comprimento, orientado pelo vetor informado."
                            : areaMode === "cone"
                              ? (elevatedArea
                                  ? "Cone elevado: "
                                  : "Cone planar usa um triângulo de ") +
                                (selectedAttack?.areaWidthFeet ?? 60) +
                                " pés de largura na extremidade por " +
                                (selectedAttack?.areaLengthFeet ?? 60) +
                                " pés de comprimento, orientado pelo vetor informado."
                              : areaMode === "cylinder"
                                ? elevatedArea
                                  ? "Cylinder elevado: o raio horizontal e a altura têm a dimensão derivada da ficha."
                                  : "Cylinder planar usa um disco de raio " +
                                    (selectedAttack?.areaRadiusFeet ?? 30) +
                                    " pés; a altura canônica não é representada no plano 2D."
                                : areaMode === "cloud"
                                  ? "Cloud planar usa um disco de raio " +
                                    (selectedAttack?.areaRadiusFeet ?? 15) +
                                    " pés e permanece ativa por uma rodada adicional após a duração; a esfera/hemisfério canônicos não são representados no plano 2D."
                                  : areaMode === "perception"
                                    ? "Perception usa o sentido configurado e a evidência explícita dos alvos; Dodge bem-sucedido evita o efeito."
                                    : areaMode === "shapeable"
                                      ? "Shapeable usa células cúbicas contíguas configuradas livremente, com volume base de 30 cubic feet; participantes são projetados em ground-level."
                                      : selectedAttack?.range === "perception"
                                        ? "Range Perception usa um Burst cujo raio é derivado da única aplicação de Área (" +
                                          (selectedAttack.areaRadiusFeet ??
                                            30) +
                                          " pés)."
                                        : "Burst usa uma esfera cujo raio é derivado da ficha (" +
                                          (selectedAttack?.areaRadiusFeet ??
                                            30) +
                                          " pés)."}{" "}
                      {areaMode === "perception"
                        ? "O servidor valida a origem no alcance curto e a evidência do sentido configurado; posições dos alvos não são usadas."
                        : selectedAttack?.range === "perception"
                          ? "O servidor valida a origem percebida e o sentido configurado em qualquer distância; calcula os alvos pelas posições persistidas e pelos bloqueios de ocultação explícitos."
                          : "O servidor valida se a origem está no alcance curto do efeito e calcula os alvos pelas posições persistidas."}
                    </p>
                    {boardCenter ? (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                          As casas fora do alcance curto ficam indisponíveis.
                        </p>
                        <EncounterAreaOriginBoard
                          key={boardKey}
                          center={boardCenter}
                          origin={boardOrigin}
                          radiusFeet={selectedAttack?.areaRadiusFeet ?? (areaMode === "cloud" ? 15 : 30)}
                          pieces={selectedTargets.flatMap(({ participantId, label }) => {
                            const position = encounter.state.participants[participantId]?.position;
                            return position ? [{ id: participantId, label, position }] : [];
                          })}
                          disabled={isExecuting}
                          isSelectable={boardOriginAllowed}
                          onSelect={(point) => {
                            setBoardSelection({ key: boardKey, point });
                            setActionError(null);
                          }}
                        />
                      </div>
                    ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-x">
                          Origem X (pés)
                        </Label>
                        <Input
                          id="encounter-nullify-area-origin-x"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originX}
                          disabled={isExecuting}
                          onChange={(event) => {
                            setOriginX(event.target.value);
                            setPerceptionConfirmation(undefined);
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-y">
                          Origem Y (pés)
                        </Label>
                        <Input
                          id="encounter-nullify-area-origin-y"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originY}
                          disabled={isExecuting}
                          onChange={(event) => {
                            setOriginY(event.target.value);
                            setPerceptionConfirmation(undefined);
                          }}
                        />
                      </div>
                    </div>
                    )}
                    {areaMode === "shapeable" && (
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-shapeable-cells">
                          Células da área moldável (x,y,z)
                        </Label>
                        <Textarea
                          id="encounter-nullify-area-shapeable-cells"
                          aria-label="Células da área moldável"
                          className="flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                          value={shapeableCells}
                          disabled={isExecuting}
                          placeholder="x,y,z"
                          onChange={(event) => {
                            setShapeableCells(event.target.value);
                            setActionError(null);
                          }}
                        />
                        <p className="text-xs text-muted-foreground">
                          {parsedShapeableCells === null
                            ? "Informe de 1 a 30 células, uma por linha, com três inteiros no formato x,y,z."
                            : shapeableCellsReady
                              ? `${parsedShapeableCells.length} de 30 pés³ usados.`
                              : shapeableElevated
                                ? "Use células únicas e contíguas e inclua a origem com a altura confirmada."
                                : "Use células únicas e contíguas e inclua a origem em z=0."}
                        </p>
                      </div>
                    )}
                    {(areaMode === "line" || areaMode === "cone") && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="encounter-nullify-area-direction-x">
                            Direção X
                          </Label>
                          <Input
                            id="encounter-nullify-area-direction-x"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            inputMode="numeric"
                            type="number"
                            step="1"
                            value={directionX}
                            disabled={isExecuting}
                            onChange={(event) =>
                              setDirectionX(event.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="encounter-nullify-area-direction-y">
                            Direção Y
                          </Label>
                          <Input
                            id="encounter-nullify-area-direction-y"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            inputMode="numeric"
                            type="number"
                            step="1"
                            value={directionY}
                            disabled={isExecuting}
                            onChange={(event) =>
                              setDirectionY(event.target.value)
                            }
                          />
                        </div>
                      </div>
                    )}
                    {(areaMode === "line" || areaMode === "cone") &&
                      !lineDirectionReady && (
                        <p className="text-muted-foreground">
                          A direção precisa conter pelo menos um componente
                          inteiro diferente de zero.
                        </p>
                      )}
                    {areaMode === "burst" && !burstAvailable && (
                      <p className="text-muted-foreground">
                        {isRangePerception
                          ? "Range Perception Burst exige as posições persistidas de todos os alvos compatíveis; a posição do ator não é necessária."
                          : "Burst exige a posição do ator e de todos os alvos compatíveis."}{" "}
                        Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {areaMode === "line" && !lineAvailable && (
                      <p className="text-muted-foreground">
                        Line exige a posição do ator e de todos os alvos
                        compatíveis. Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {areaMode === "cone" && !coneAvailable && (
                      <p className="text-muted-foreground">
                        Cone exige a posição do ator e de todos os alvos
                        compatíveis. Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {areaMode === "cylinder" && !cylinderAvailable && (
                      <p className="text-muted-foreground">
                        Cylinder exige a posição do ator e de todos os alvos
                        compatíveis. Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {areaMode === "cloud" && !cloudAvailable && (
                      <p className="text-muted-foreground">
                        Cloud exige a posição do ator e de todos os alvos
                        compatíveis. Defina as posições ou use a seleção manual.
                      </p>
                    )}
                    {areaMode === "perception" && !perceptionAvailable && (
                      <p className="text-muted-foreground">
                        Perception exige a posição do ator para colocar o ponto
                        dentro do alcance curto do efeito.
                      </p>
                    )}
                    {areaMode === "shapeable" && !shapeableAvailable && (
                      <p className="text-muted-foreground">
                        Shapeable exige a posição do ator e de todos os alvos
                        compatíveis para projetá-los em ground-level.
                      </p>
                    )}
                    {areaMode === "perception" &&
                      perceptionAvailable &&
                      selectedTargets.length > 0 && (
                        <fieldset className="space-y-2 rounded-md border p-3">
                          <legend className="px-1 font-medium">
                            Quem percebe o ponto?
                          </legend>
                          <p className="text-muted-foreground">
                            Confirme, para cada alvo compatível, se ele percebe
                            a origem pelo sentido configurado. Quem percebe e
                            passa em Esquiva evita todo o efeito.
                          </p>
                          <ul className="grid gap-2 sm:grid-cols-2">
                            {selectedTargets.map(({ participantId, label }) => {
                              const blocked =
                                isPerceptionBlocked(participantId);
                              const witness = perceptionWitness[participantId];
                              return (
                                <li key={participantId} className="min-w-0">
                                  <label className="grid min-w-0 gap-1 text-sm">
                                    <span className="break-words">{label}</span>
                                    <NativeSelect
                                      className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm"
                                      aria-label={`Percepção de ${label}`}
                                      value={
                                        blocked
                                          ? "blocked"
                                          : witness === undefined
                                            ? ""
                                            : witness
                                              ? "yes"
                                              : "no"
                                      }
                                      disabled={isExecuting || blocked}
                                      onChange={(event) => {
                                        const value = event.target.value;
                                        setPerceptionConfirmation(
                                          (previous) => {
                                            const next =
                                              previous?.scene ===
                                              perceptionScene
                                                ? { ...previous.answers }
                                                : {};
                                            if (value === "")
                                              delete next[participantId];
                                            else
                                              next[participantId] =
                                                value === "yes";
                                            return {
                                              scene: perceptionScene,
                                              answers: next,
                                            };
                                          },
                                        );
                                      }}
                                    >
                                      {blocked ? (
                                        <option value="blocked">
                                          Bloqueado pela cena
                                        </option>
                                      ) : (
                                        <>
                                          <option value="">
                                            Confirmar percepção…
                                          </option>
                                          <option value="yes">
                                            Percebe o ponto
                                          </option>
                                          <option value="no">
                                            Não percebe o ponto
                                          </option>
                                        </>
                                      )}
                                    </NativeSelect>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        </fieldset>
                      )}
                    {((areaMode === "burst" && burstAvailable) ||
                      (areaMode === "line" && lineAvailable) ||
                      (areaMode === "cone" && coneAvailable) ||
                      (areaMode === "cylinder" && cylinderAvailable) ||
                      (areaMode === "cloud" && cloudAvailable) ||
                      (areaMode === "shapeable" && shapeableAvailable)) && (
                      <p className="text-muted-foreground">
                        {geometryTargetIds.length} alvo(s) compatível(is) serão
                        enviados; a inclusão na forma e a percepção são
                        calculadas pelo servidor.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {areaMode === "manual" && manualAvailable && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Alvos</legend>
                  <div className="space-y-2 rounded-lg border border-border/60 px-3 py-3">
                    {options.targets.map((target) => {
                      const checked = selectedTargetIds.includes(
                        target.participantId,
                      );
                      return (
                        <label
                          key={target.participantId}
                          className="flex items-start gap-2 text-sm"
                        >
                          <Checkbox
                            className="mt-1"
                            checked={checked}
                            disabled={isExecuting}
                            onCheckedChange={(state) => {
                              setSelectedTargetIds((current) =>
                                (state === true)
                                  ? current.includes(target.participantId)
                                    ? current
                                    : [...current, target.participantId]
                                  : current.filter(
                                      (id) => id !== target.participantId,
                                    ),
                              );
                              setActionError(null);
                            }}
                          />
                          <span>
                            {target.label} · {target.effects.length} efeito(s)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {selectedTargets.length > 0 && (
                <div className="space-y-3 rounded-lg border border-border/60 px-3 py-3 text-sm">
                  <p className="font-medium">
                    Efeito alvo de cada participante
                  </p>
                  {selectedTargets.map((target) => {
                    const effects = effectsForTarget(target.participantId);
                    const selected = selectedEffects[target.participantId];
                    const selectedKey = selected
                      ? effectKey(selected.powerId, selected.effectId)
                      : "";
                    return (
                      <div key={target.participantId} className="space-y-1">
                        <Label
                          htmlFor={`encounter-nullify-area-effect-${target.participantId}`}
                        >
                          {target.label}
                        </Label>
                        <NativeSelect
                          id={`encounter-nullify-area-effect-${target.participantId}`}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={selectedKey}
                          disabled={isExecuting || effects.length === 0}
                          onChange={(event) => {
                            const next = effects.find(
                              (effect) =>
                                effectKey(effect.powerId, effect.effectId) ===
                                event.target.value,
                            );
                            setSelectedEffects((current) => {
                              if (!next) {
                                const { [target.participantId]: _, ...rest } =
                                  current;
                                return rest;
                              }
                              return {
                                ...current,
                                [target.participantId]: {
                                  powerId: next.powerId,
                                  effectId: next.effectId,
                                },
                              };
                            });
                            setActionError(null);
                          }}
                        >
                          <option value="">Selecione um efeito</option>
                          {effects.map((effect) => (
                            <option
                              key={effectKey(effect.powerId, effect.effectId)}
                              value={effectKey(effect.powerId, effect.effectId)}
                            >
                              {effect.label} · graduação {effect.rank}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    );
                  })}
                </div>
              )}

              <Button type="button" disabled={!canSubmit} onClick={execute}>
                {isExecuting
                  ? "Resolvendo Nulificar em Área…"
                  : "Usar Nulificar em Área"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Esta integração aceita apenas Nulificar padrão, à distância e
                instantânea com Área isolada; Cloud mantém a reavaliação por uma
                rodada. Resistências, oposição, rolagens e dados das fichas são
                derivados no servidor.
              </p>
            </div>
          )}

        {actionError && (
          <p role="alert" className="text-sm text-destructive">
            {actionError}
          </p>
        )}

        {lastSummary && (
          <div
            role="status"
            className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm"
          >
            <p className="font-medium">{outcomeLabel(lastSummary)}</p>
            <p className="text-muted-foreground">
              Teste compartilhado: {lastSummary.powerCheck.total} (d20{" "}
              {lastSummary.powerCheck.d20}).
            </p>
            {lastSummary.geometry && (
              <p className="text-muted-foreground">
                {lastSummary.geometry.shape === "line" ? (
                  <>
                    {lastSummary.geometry.elevation ? "Linha elevada" : "Linha"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) · direção (
                    {lastSummary.geometry.direction.x},{" "}
                    {lastSummary.geometry.direction.y}) · largura{" "}
                    {lastSummary.geometry.widthFeet} pés · comprimento{" "}
                    {lastSummary.geometry.lengthFeet} pés
                  </>
                ) : lastSummary.geometry.shape === "cone" ? (
                  <>
                    {lastSummary.geometry.elevation
                      ? "Cone elevado"
                      : "Cone planar"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) · direção (
                    {lastSummary.geometry.direction.x},{" "}
                    {lastSummary.geometry.direction.y}) · largura{" "}
                    {lastSummary.geometry.widthFeet} pés · comprimento{" "}
                    {lastSummary.geometry.lengthFeet} pés
                  </>
                ) : lastSummary.geometry.shape === "cylinder" ? (
                  <>
                    {lastSummary.geometry.elevation
                      ? "Cylinder elevado"
                      : "Cylinder planar"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}
                    {lastSummary.geometry.elevation
                      ? ", " + lastSummary.geometry.elevation.originZ
                      : ""}
                    ) · raio {lastSummary.geometry.radiusFeet} pés
                    {lastSummary.geometry.heightFeet === undefined
                      ? ""
                      : " · altura " + lastSummary.geometry.heightFeet + " pés"}
                  </>
                ) : lastSummary.geometry.shape === "cloud" ? (
                  <>
                    {lastSummary.geometry.elevation
                      ? "Nuvem elevada"
                      : "Cloud planar"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}
                    {lastSummary.geometry.elevation
                      ? ", " + lastSummary.geometry.elevation.originZ
                      : ""}
                    ) · raio {lastSummary.geometry.radiusFeet} pés · uma rodada
                    adicional
                  </>
                ) : lastSummary.geometry.shape === "perception" ? (
                  <>
                    Perception: origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) · sentido{" "}
                    {lastSummary.geometry.sense} · Dodge bem-sucedido evita o
                    efeito
                  </>
                ) : lastSummary.geometry.shape === "shapeable" ? (
                  <>
                    {lastSummary.geometry.elevation
                      ? "Área moldável em 3D"
                      : "Área moldável"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}
                    {lastSummary.geometry.elevation
                      ? ", " + lastSummary.geometry.elevation.originZ
                      : ""}
                    ) · {lastSummary.geometry.cellCount} de{" "}
                    {lastSummary.geometry.volumeCubicFeet} pés³
                  </>
                ) : lastSummary.geometry.shape === "burst" &&
                  "range" in lastSummary.geometry &&
                  lastSummary.geometry.range === "perception" ? (
                  <>
                    Range Perception Burst: origem (
                    {lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) · raio{" "}
                    {lastSummary.geometry.radiusFeet} pés · sentido{" "}
                    {lastSummary.geometry.perceptionSense} · bloqueio por{" "}
                    {lastSummary.geometry.perceptionBlockMode === "cover"
                      ? "Cobertura total"
                      : "ocultação"}{" "}
                    · sem Dodge
                  </>
                ) : (
                  <>
                    {"elevation" in lastSummary.geometry &&
                    lastSummary.geometry.elevation
                      ? "Explosão elevada"
                      : "Burst"}
                    : origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}
                    {"elevation" in lastSummary.geometry &&
                    lastSummary.geometry.elevation
                      ? ", " + lastSummary.geometry.elevation.originZ
                      : ""}
                    ) · raio {lastSummary.geometry.radiusFeet} pés
                  </>
                )}{" "}
                {lastSummary.geometry.shape === "burst" &&
                "range" in lastSummary.geometry &&
                lastSummary.geometry.range === "perception" ? (
                  <>· alcance Perception; origem percebida.</>
                ) : "rangeFeet" in lastSummary.geometry ? (
                  lastSummary.geometry.shape === "perception" ||
                  lastSummary.geometry.shape === "shapeable" ? (
                    <>· alcance curto {lastSummary.geometry.rangeFeet} pés.</>
                  ) : (
                    <>
                      · distância da Área rank{" "}
                      {lastSummary.geometry.areaDistanceRank} (
                      {lastSummary.geometry.areaDistanceFeet} pés) · alcance
                      curto {lastSummary.geometry.rangeFeet} pés.
                    </>
                  )
                ) : null}
              </p>
            )}
            <ul className="space-y-1 text-muted-foreground">
              {lastSummary.targets.map((target) => (
                <li key={target.targetId}>
                  {target.label}: {TARGET_OUTCOMES[target.outcome]} ·
                  resistência {target.targetResistance ?? "—"}
                  {target.dodge && (
                    <>
                      {" "}
                      · Esquiva {target.dodge.outcome} (total{" "}
                      {target.dodge.total} / CD {target.dodge.dc}) · rank
                      efetivo {target.dodge.effectiveEffectRank}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
