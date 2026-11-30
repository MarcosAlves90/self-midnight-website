"use client";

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

export interface EncounterNullifyAreaActionProps {
  encounter: EncounterDocument;
  currentUserId: string;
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
} satisfies Record<EncounterNullifyAreaSummary["targets"][number]["outcome"], string>;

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

function parseShapeableCells(value: string): EncounterShapeableCell[] | null {
  const rows = value
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);
  if (rows.length === 0 || rows.length > 30) return null;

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
  const [areaMode, setAreaMode] = useState<
    | "manual"
    | "burst"
    | "line"
    | "cone"
    | "cylinder"
    | "cloud"
    | "perception"
    | "shapeable"
  >("manual");
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [perceptionUnavailable, setPerceptionUnavailable] = useState<Record<string, boolean>>({});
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
  const [originX, setOriginX] = useState("");
  const [originY, setOriginY] = useState("");
  const [directionX, setDirectionX] = useState("1");
  const [directionY, setDirectionY] = useState("0");
  const [shapeableCells, setShapeableCells] = useState("");
  const [selectedEffects, setSelectedEffects] = useState<
    Record<string, SelectedTargetEffect>
  >({});
  const [lastSummary, setLastSummary] =
    useState<EncounterNullifyAreaSummary | null>(null);

  const actorParticipantId = getEncounterActorParticipantId(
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
      setSelectedEffects({});
      setAreaMode("manual");
      setOriginX(actorPositionX === undefined ? "" : String(actorPositionX));
      setOriginY(actorPositionY === undefined ? "" : String(actorPositionY));
      setDirectionX("1");
      setDirectionY("0");
      setShapeableCells(`${actorPositionX ?? 0},${actorPositionY ?? 0},0`);
      setLastSummary(null);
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
      setLastSummary(null);
      return;
    }
    void load();
    // `onLoadOptions` is the repository boundary supplied by the page. Encounter
    // identity/version is the observable invalidation contract for this view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNullifyArea, encounter.id, encounter.version, currentUserId]);

  const selectedAttack = options?.attacks.find(
    (attack) =>
      attackKey(attack.powerId, attack.effectId) === selectedAttackKey,
  );
  const isRangePerception = selectedAttack?.range === "perception";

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
  const burstOrigin = {
    x: safeInteger(originX),
    y: safeInteger(originY),
  };
  const lineDirection = {
    x: safeInteger(directionX),
    y: safeInteger(directionY),
  };
  const lineDirectionReady =
    lineDirection.x !== null &&
    lineDirection.y !== null &&
    (lineDirection.x !== 0 || lineDirection.y !== 0);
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
      validateShapeableArea(
        { x: burstOrigin.x!, y: burstOrigin.y! },
        parsedShapeableCells,
      );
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

  useEffect(() => {
    if (
      (areaMode === "burst" && !burstAvailable) ||
      (areaMode === "line" && !lineAvailable) ||
      (areaMode === "cone" && !coneAvailable) ||
      (areaMode === "cylinder" && !cylinderAvailable) ||
      (areaMode === "cloud" && !cloudAvailable) ||
      (areaMode === "perception" && !perceptionAvailable) ||
      (areaMode === "shapeable" && !shapeableAvailable)
    ) {
      setAreaMode("manual");
    }
  }, [
    areaMode,
    burstAvailable,
    coneAvailable,
    cylinderAvailable,
    cloudAvailable,
    lineAvailable,
    perceptionAvailable,
    shapeableAvailable,
  ]);

  const resolvedTargetIds = useMemo(
    () =>
      (areaMode === "burst" && burstAvailable) ||
      (areaMode === "line" && lineAvailable) ||
      (areaMode === "cone" && coneAvailable) ||
      (areaMode === "cylinder" && cylinderAvailable) ||
      (areaMode === "cloud" && cloudAvailable) ||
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
  const elevatedArea =
    (isElevatableAreaShape(areaMode) || isElevatedDirectedShape(areaMode)) &&
    useElevation &&
    currentUserId === encounter.adminId &&
    !isRangePerception;
  const hasHeights =
    !elevatedArea ||
    (elevationVersion === encounter.version &&
      safeInteger(actorZ) !== null &&
      safeInteger(originZ) !== null &&
      selectedTargets.length <= 100 &&
      selectedTargets.every(
        (target) =>
          safeInteger(targetHeights[target.participantId] ?? "") !== null,
      ));
  const actorElevation = safeInteger(actorZ);
  const originElevation = safeInteger(originZ);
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
  const canSubmit =
    canNullifyArea &&
    loadState === "ready" &&
    selectedAttack !== undefined &&
    selectedTargets.length > 0 &&
    selectedEffectsReady &&
    hasHeights &&
    !outsideElevatedRange &&
    (areaMode === "manual" ||
      (burstAvailable && burstOrigin.x !== null && burstOrigin.y !== null) ||
      (lineAvailable &&
        lineDirectionReady &&
        burstOrigin.x !== null &&
        burstOrigin.y !== null) ||
      (coneAvailable &&
        lineDirectionReady &&
        burstOrigin.x !== null &&
        burstOrigin.y !== null) ||
      (cylinderAvailable && burstOrigin.x !== null && burstOrigin.y !== null) ||
      (cloudAvailable && burstOrigin.x !== null && burstOrigin.y !== null) ||
      (perceptionAvailable &&
        burstOrigin.x !== null &&
        burstOrigin.y !== null) ||
      shapeableCellsReady) &&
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
      const elevation = elevatedArea
        ? {
            mode: "elevated-v1" as const,
            expectedVersion: elevationVersion!,
            actorZ: safeInteger(actorZ)!,
            originZ: safeInteger(originZ)!,
            ...(areaMode === "cylinder" || areaMode === "line" ? {} : { groundSurface }),
            targets: selectedTargets.map(({ participantId }) => ({
              participantId,
              z: safeInteger(targetHeights[participantId] ?? "")!,
              solidBarrier: solidBarriers[participantId] === true,
            })),
          }
        : undefined;
      const summary = await onExecute({
        powerId: selectedAttack.powerId,
        effectId: selectedAttack.effectId,
        targets,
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
                    origin: {
                      x: burstOrigin.x!,
                      y: burstOrigin.y!,
                    },
                    evidence: targets.map((target) => ({
                      targetId: target.targetId,
                      sense: selectedAttack.perceptionSense ?? "",
                      targetPointPerceived: perceptionUnavailable[target.targetId] !== true,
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
          Selecione uma Nulificar com o extra Área, use a forma configurada
          quando as posições estiverem disponíveis ou mantenha a seleção manual.
          O servidor compartilha o teste de poder e resolve a oposição
          individualmente.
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
                <select
                  id="encounter-nullify-area-attack"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={selectedAttackKey}
                  disabled={isExecuting}
                  onChange={(event) => {
                    setSelectedAttackKey(event.target.value);
                    setPerceptionUnavailable({});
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
                </select>
                {selectedAttack && (
                  <p className="text-xs text-muted-foreground">
                    {selectedAttack.areaShape === "line"
                      ? "Line: largura " +
                        selectedAttack.areaWidthFeet +
                        " pés; comprimento " +
                        selectedAttack.areaLengthFeet +
                        " pés; "
                      : selectedAttack.areaShape === "cone"
                        ? "Cone planar: largura " +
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
                                  " cubic feet; projeção dos participantes em ground-level; "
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
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "burst" ? "default" : "outline"}
                    disabled={isExecuting || !burstAvailable}
                    onClick={() => {
                      setAreaMode("burst");
                      setActionError(null);
                    }}
                  >
                    Burst
                    {selectedAttack
                      ? selectedAttack.areaShape === "burst"
                        ? " (" + selectedAttack.areaRadiusFeet + " pés)"
                        : ""
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "line" ? "default" : "outline"}
                    disabled={isExecuting || !lineAvailable}
                    onClick={() => {
                      setAreaMode("line");
                      setActionError(null);
                    }}
                  >
                    Line
                    {selectedAttack?.areaShape === "line"
                      ? " (" + selectedAttack.areaLengthFeet + " pés)"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "cone" ? "default" : "outline"}
                    disabled={isExecuting || !coneAvailable}
                    onClick={() => {
                      setAreaMode("cone");
                      setActionError(null);
                    }}
                  >
                    Cone
                    {selectedAttack?.areaShape === "cone"
                      ? " (" + selectedAttack.areaLengthFeet + " pés)"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "cylinder" ? "default" : "outline"}
                    disabled={isExecuting || !cylinderAvailable}
                    onClick={() => {
                      setAreaMode("cylinder");
                      setActionError(null);
                    }}
                  >
                    Cylinder
                    {selectedAttack?.areaShape === "cylinder"
                      ? " (" + selectedAttack.areaRadiusFeet + " pés)"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "cloud" ? "default" : "outline"}
                    disabled={isExecuting || !cloudAvailable}
                    onClick={() => {
                      setAreaMode("cloud");
                      setActionError(null);
                    }}
                  >
                    Cloud
                    {selectedAttack?.areaShape === "cloud"
                      ? " (" + selectedAttack.areaRadiusFeet + " pés)"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "perception" ? "default" : "outline"}
                    disabled={isExecuting || !perceptionAvailable}
                    onClick={() => {
                      setAreaMode("perception");
                      setActionError(null);
                    }}
                  >
                    Perception
                    {selectedAttack?.areaShape === "perception"
                      ? " (" + selectedAttack.perceptionSense + ")"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "shapeable" ? "default" : "outline"}
                    disabled={isExecuting || !shapeableAvailable}
                    onClick={() => {
                      setAreaMode("shapeable");
                      setActionError(null);
                    }}
                  >
                    Shapeable
                    {selectedAttack?.areaShape === "shapeable"
                      ? " (30 cubic feet)"
                      : ""}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={areaMode === "manual" ? "default" : "outline"}
                    disabled={isExecuting}
                    onClick={() => {
                      setAreaMode("manual");
                      setActionError(null);
                    }}
                  >
                    Seleção manual
                  </Button>
                </div>
                {(areaMode === "burst" ||
                  areaMode === "line" ||
                  areaMode === "cone" ||
                  areaMode === "cylinder" ||
                  areaMode === "cloud" ||
                  areaMode === "perception" ||
                  areaMode === "shapeable") && (
                  <div className="space-y-3">
                    {(isElevatableAreaShape(areaMode) || isElevatedDirectedShape(areaMode)) &&
                      currentUserId === encounter.adminId &&
                      !isRangePerception && (
                        <fieldset
                          className="space-y-2 rounded-md border p-3"
                          disabled={isExecuting}
                        >
                          <legend className="px-1">
                            Alturas da área (mestre)
                          </legend>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={useElevation}
                              onChange={(event) => {
                                setUseElevation(event.target.checked);
                                setElevationVersion(
                                  event.target.checked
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
                                      : "Fora do chão, a área forma uma esfera. No chão nivelado, só vale a metade de cima."}{" "}
                                Marque só barreiras sólidas que bloqueiam
                                totalmente o efeito; fumaça e cobertura parcial
                                não contam.
                              </p>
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
                              {areaMode !== "cylinder" && areaMode !== "line" && (
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={groundSurface}
                                    onChange={(event) =>
                                      setGroundSurface(event.target.checked)
                                    }
                                  />
                                  A origem está no chão nivelado
                                </label>
                              )}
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
                              {selectedTargets.map((target) => {
                                const id = target.participantId;
                                const pos =
                                  encounter.state.participants[id]?.position;
                                const height = safeInteger(
                                  targetHeights[id] ?? "",
                                );
                                const base = safeInteger(originZ);
                                const inside =
                                  pos &&
                                  height !== null &&
                                  base !== null &&
                                  burstOrigin.x !== null &&
                                  burstOrigin.y !== null &&
                                  (isElevatedDirectedShape(areaMode)
                                    ? lineDirection.x !== null && lineDirection.y !== null &&
                                      (lineDirection.x !== 0 || lineDirection.y !== 0) &&
                                      isWithinElevatedDirectedArea(
                                        areaMode, { x: burstOrigin.x, y: burstOrigin.y },
                                        { x: lineDirection.x, y: lineDirection.y },
                                        { originZ: base, groundSurface }, pos, height,
                                        selectedAttack?.areaLengthFeet ?? (areaMode === "cone" ? 60 : 30),
                                        selectedAttack?.areaWidthFeet ?? (areaMode === "cone" ? 60 : 6),
                                      )
                                    : isElevatableAreaShape(areaMode) && isWithinElevatedArea(
                                    areaMode,
                                    { x: burstOrigin.x, y: burstOrigin.y },
                                    base,
                                    pos,
                                    height,
                                    selectedAttack?.areaRadiusFeet ??
                                      (areaMode === "cloud" ? 15 : 30),
                                    groundSurface,
                                  ));
                                return (
                                  <div
                                    className="space-y-2 rounded-md border border-border/60 p-2"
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
                                      <input
                                        type="checkbox"
                                        checked={solidBarriers[id] === true}
                                        onChange={(event) => {
                                          const value = event.target.checked;
                                          setSolidBarriers((previous) => ({
                                            ...previous,
                                            [id]: value,
                                          }));
                                        }}
                                      />{" "}
                                      Barreira sólida completa
                                    </label>
                                    {height !== null && base !== null && (
                                      <p>
                                        {inside && !solidBarriers[id]
                                          ? "Dentro do volume, sem barreira marcada"
                                          : "Fora do volume ou bloqueado"}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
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
                              ? (elevatedArea ? "Cone elevado: " : "Cone planar usa um triângulo de ") +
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
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-x">
                          Origem X (pés)
                        </Label>
                        <input
                          id="encounter-nullify-area-origin-x"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originX}
                          disabled={isExecuting}
                          onChange={(event) => { setOriginX(event.target.value); setPerceptionUnavailable({}); }}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-origin-y">
                          Origem Y (pés)
                        </Label>
                        <input
                          id="encounter-nullify-area-origin-y"
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          inputMode="numeric"
                          type="number"
                          step="1"
                          value={originY}
                          disabled={isExecuting}
                          onChange={(event) => { setOriginY(event.target.value); setPerceptionUnavailable({}); }}
                        />
                      </div>
                    </div>
                    {areaMode === "shapeable" && (
                      <div className="space-y-1">
                        <Label htmlFor="encounter-nullify-area-shapeable-cells">
                          Células Shapeable (x,y,z)
                        </Label>
                        <textarea
                          id="encounter-nullify-area-shapeable-cells"
                          aria-label="Células Shapeable"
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
                              ? `${parsedShapeableCells.length} célula(s) válida(s); a origem precisa estar ancorada em z=0.`
                              : "As células precisam ser únicas, contíguas, conter a origem em z=0 e ter no máximo 30 unidades cúbicas."}
                        </p>
                      </div>
                    )}
                    {(areaMode === "line" || areaMode === "cone") && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="encounter-nullify-area-direction-x">
                            Direção X
                          </Label>
                          <input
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
                          <input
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
                    {areaMode === "perception" && perceptionAvailable && selectedTargets.length > 0 && (
                      <fieldset className="space-y-2 rounded-md border p-3">
                        <legend className="px-1 font-medium">Quem percebe o ponto?</legend>
                        <p className="text-muted-foreground">
                          Desmarque quem não percebe o ponto pelo sentido configurado.
                          Os bloqueios da cena também se aplicam. Se um alvo perceber e passar em Esquiva, fica ileso.
                        </p>
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {selectedTargets.map((target) => (
                            <li key={target.participantId} className="min-w-0">
                              <label className="flex items-start gap-2">
                                <input type="checkbox" className="mt-0.5"
                                  checked={perceptionUnavailable[target.participantId] !== true}
                                  disabled={isExecuting}
                                  onChange={(event) => {
                                    const unavailable = !event.target.checked;
                                    setPerceptionUnavailable((old) => ({ ...old, [target.participantId]: unavailable }));
                                  }} />
                                <span className="break-words">{target.label}</span>
                              </label>
                            </li>
                          ))}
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

              {(areaMode === "manual" || areaMode === "perception") && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">
                    {areaMode === "perception"
                      ? "Alvos a avaliar"
                      : "Alvos"}
                  </legend>
                  <div className="space-y-2 rounded-lg border border-border/60 px-3 py-3">
                    {options.targets.map((target) => {
                      const checked = selectedTargetIds.includes(
                        target.participantId,
                      );
                      const perceptionBlocked =
                        areaMode === "perception" &&
                        selectedAttack?.perceptionSense !== undefined &&
                        isEncounterPerceptionBlocked(
                          encounter.state,
                          target.participantId,
                          selectedAttack.perceptionSense,
                        );
                      return (
                        <label
                          key={target.participantId}
                          className="flex items-start gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={checked}
                            disabled={isExecuting || perceptionBlocked}
                            onChange={(event) => {
                              setSelectedTargetIds((current) =>
                                event.target.checked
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
                            {perceptionBlocked
                              ? " · ocultado para " +
                                selectedAttack?.perceptionSense
                              : ""}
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
                        <select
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
                        </select>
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
                    {lastSummary.geometry.elevation ? "Linha elevada" : "Linha"}: origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) · direção (
                    {lastSummary.geometry.direction.x},{" "}
                    {lastSummary.geometry.direction.y}) · largura{" "}
                    {lastSummary.geometry.widthFeet} pés · comprimento{" "}
                    {lastSummary.geometry.lengthFeet} pés
                  </>
                ) : lastSummary.geometry.shape === "cone" ? (
                  <>
                    {lastSummary.geometry.elevation ? "Cone elevado" : "Cone planar"}: origem ({lastSummary.geometry.origin.x},{" "}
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
                    Shapeable: origem ({lastSummary.geometry.origin.x},{" "}
                    {lastSummary.geometry.origin.y}) ·{" "}
                    {lastSummary.geometry.cellCount} célula(s) · volume{" "}
                    {lastSummary.geometry.volumeCubicFeet} cubic feet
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
                  {target.label}: {TARGET_OUTCOMES[target.outcome]} · resistência{" "}
                  {target.targetResistance ?? "—"}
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
