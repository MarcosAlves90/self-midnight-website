"use client";

import { useState, type FormEvent } from "react";
import { Ban, HeartPulse, Swords, Users, WandSparkles } from "lucide-react";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type {
  EncounterEvent,
  EncounterLineOfEffectBlocker,
  EncounterParticipant,
  EncounterPosition,
} from "@/modules/encounter-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CharacterImage } from "@/components/ui/custom/character-image";
import {
  CardActionsButton,
  CardActionsMenu,
  type CardAction,
} from "@/components/ui/custom/card-actions-menu";

export type EncounterActionPanel =
  | "damage"
  | "cure"
  | "nullify"
  | "nullify-area"
  | "nullify-simultaneous"
  | "team-damage"
  | "team-affliction"
  | "team-weaken"
  | "affliction"
  | "weaken";

export const ENCOUNTER_ACTION_PANEL_LABELS: Readonly<
  Record<EncounterActionPanel, string>
> = {
  damage: "Dano",
  cure: "Cura",
  nullify: "Nulificar",
  "nullify-area": "Nulificar em Área",
  "nullify-simultaneous": "Nulificar Simultâneo",
  "team-damage": "Team Attack · Dano",
  "team-affliction": "Team Attack · Aflição",
  "team-weaken": "Team Attack · Enfraquecer",
  affliction: "Aflição",
  weaken: "Enfraquecer",
};

export interface EncounterSpatialPositionProps {
  encounter: EncounterDocument;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEvent) => Promise<void>;
  onSelectParticipant?: (participantId: string) => void;
  onOpenAction?: (action: EncounterActionPanel) => void;
}

interface PositionDraft {
  x: string;
  y: string;
}

interface LineOfEffectBlockerDraft {
  id: string;
  startX: string;
  startY: string;
  endX: string;
  endY: string;
}

interface PerceptionBlockerDraft {
  participantId: string;
  sense: string;
}

const EMPTY_BLOCKER_DRAFT: LineOfEffectBlockerDraft = {
  id: "",
  startX: "",
  startY: "",
  endX: "",
  endY: "",
};

const EMPTY_PERCEPTION_BLOCKER_DRAFT: PerceptionBlockerDraft = {
  participantId: "",
  sense: "",
};

const MAP_CELL_FEET = 5;
const MAP_COLUMNS = 13;
const MAP_ROWS = 9;
const MAP_MIN_X = -30;
const MAP_MIN_Y = -20;
const HEX_CLIP_PATH =
  "polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%)";

function draftsFromEncounter(
  encounter: EncounterDocument,
): Record<string, PositionDraft> {
  return Object.fromEntries(
    encounter.state.initiativeOrder.map((participantId) => {
      const position = encounter.state.participants[participantId]?.position;
      return [
        participantId,
        position === undefined
          ? { x: "", y: "" }
          : { x: String(position.x), y: String(position.y) },
      ];
    }),
  );
}

function formatPosition(position: EncounterPosition | undefined): string {
  return position === undefined
    ? "posição não definida"
    : "x: " + position.x + " pés · y: " + position.y + " pés";
}

function isSafeCoordinate(value: number): boolean {
  return Number.isSafeInteger(value);
}

function parseSafeCoordinate(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return isSafeCoordinate(parsed) ? parsed : null;
}

function formatBlocker(blocker: EncounterLineOfEffectBlocker): string {
  return (
    "(" +
    blocker.start.x +
    ", " +
    blocker.start.y +
    ") → (" +
    blocker.end.x +
    ", " +
    blocker.end.y +
    ")"
  );
}

function getInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function getSafeProfileImageSource(
  profileImage: string | undefined,
): string | undefined {
  if (!profileImage) return undefined;
  try {
    const url = new URL(profileImage);
    return url.protocol === "http:" || url.protocol === "https:"
      ? profileImage
      : undefined;
  } catch {
    return undefined;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getMapPoint(position: EncounterPosition): {
  left: string;
  top: string;
  outside: boolean;
} {
  const rawColumn = (position.x - MAP_MIN_X) / MAP_CELL_FEET;
  const rawRow = (position.y - MAP_MIN_Y) / MAP_CELL_FEET;
  const column = Math.round(rawColumn);
  const row = Math.round(rawRow);
  const clampedColumn = clamp(column, 0, MAP_COLUMNS - 1);
  const clampedRow = clamp(row, 0, MAP_ROWS - 1);

  return {
    left: ((clampedColumn + 0.5) / MAP_COLUMNS) * 100 + "%",
    top: ((clampedRow + 0.5) / MAP_ROWS) * 100 + "%",
    outside:
      column !== clampedColumn ||
      row !== clampedRow ||
      Math.abs(position.x - (MAP_MIN_X + column * MAP_CELL_FEET)) >
        MAP_CELL_FEET / 2 ||
      Math.abs(position.y - (MAP_MIN_Y + row * MAP_CELL_FEET)) >
        MAP_CELL_FEET / 2,
  };
}

function createTokenActions(
  onOpenAction: (action: EncounterActionPanel) => void,
): CardAction[] {
  const nullifyActions: CardAction[] = [
    {
      id: "nullify",
      label: ENCOUNTER_ACTION_PANEL_LABELS.nullify,
      icon: Ban,
      onSelect: () => onOpenAction("nullify"),
    },
    {
      id: "nullify-area",
      label: ENCOUNTER_ACTION_PANEL_LABELS["nullify-area"],
      icon: Ban,
      onSelect: () => onOpenAction("nullify-area"),
    },
    {
      id: "nullify-simultaneous",
      label: ENCOUNTER_ACTION_PANEL_LABELS["nullify-simultaneous"],
      icon: Ban,
      onSelect: () => onOpenAction("nullify-simultaneous"),
    },
  ];
  const teamAttackActions: CardAction[] = [
    {
      id: "team-damage",
      label: ENCOUNTER_ACTION_PANEL_LABELS["team-damage"],
      icon: Users,
      onSelect: () => onOpenAction("team-damage"),
    },
    {
      id: "team-affliction",
      label: ENCOUNTER_ACTION_PANEL_LABELS["team-affliction"],
      icon: Users,
      onSelect: () => onOpenAction("team-affliction"),
    },
    {
      id: "team-weaken",
      label: ENCOUNTER_ACTION_PANEL_LABELS["team-weaken"],
      icon: Users,
      onSelect: () => onOpenAction("team-weaken"),
    },
  ];

  return [
    {
      id: "damage",
      label: ENCOUNTER_ACTION_PANEL_LABELS.damage,
      icon: Swords,
      onSelect: () => onOpenAction("damage"),
    },
    {
      id: "cure",
      label: ENCOUNTER_ACTION_PANEL_LABELS.cure,
      icon: HeartPulse,
      onSelect: () => onOpenAction("cure"),
    },
    {
      id: "affliction",
      label: ENCOUNTER_ACTION_PANEL_LABELS.affliction,
      icon: WandSparkles,
      onSelect: () => onOpenAction("affliction"),
      separatorBefore: true,
    },
    {
      id: "weaken",
      label: ENCOUNTER_ACTION_PANEL_LABELS.weaken,
      icon: WandSparkles,
      onSelect: () => onOpenAction("weaken"),
    },
    {
      id: "nullify-group",
      label: "Nulificar",
      icon: Ban,
      submenu: nullifyActions,
      separatorBefore: true,
    },
    {
      id: "team-attack-group",
      label: "Team Attack",
      icon: Users,
      submenu: teamAttackActions,
      separatorBefore: true,
    },
  ];
}

function EncounterToken({
  participant,
  isSelected,
  isApplying,
  onSelect,
  onOpenAction,
}: {
  participant: EncounterParticipant;
  isSelected: boolean;
  isApplying: boolean;
  onSelect: () => void;
  onOpenAction: (action: EncounterActionPanel) => void;
}) {
  const openAction = (action: EncounterActionPanel) => {
    onSelect();
    onOpenAction(action);
  };

  return (
    <CardActionsMenu
      title={"Ações de " + participant.label}
      actions={createTokenActions(openAction)}
    >
      <div className="group flex max-w-[10rem] items-center gap-1 rounded-lg">
        <button
          type="button"
          className={
            "flex min-w-0 items-center gap-2 rounded-lg border bg-background/95 px-1.5 py-1 pr-2 text-left shadow-lg backdrop-blur transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary " +
            (isSelected
              ? "border-primary ring-2 ring-primary/30"
              : "border-border/80 hover:border-primary/60")
          }
          aria-label={"Selecionar " + participant.label}
          aria-pressed={isSelected}
          onClick={onSelect}
        >
          <span
            className="relative size-11 shrink-0 overflow-hidden border border-primary/30 bg-muted"
            style={{ clipPath: HEX_CLIP_PATH }}
          >
            <CharacterImage
              src={getSafeProfileImageSource(participant.profileImage)}
              alt=""
              fill
              sizes="44px"
              className="object-cover"
              fallback={
                <span className="flex size-full items-center justify-center bg-primary/10 text-xs font-semibold text-primary">
                  {getInitials(participant.label)}
                </span>
              }
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold">
              {participant.label}
            </span>
            <span className="block truncate text-[10px] text-muted-foreground">
              Iniciativa {participant.initiative}
              {participant.characterId ? " · ficha vinculada" : ""}
            </span>
          </span>
        </button>
        <CardActionsButton
          menuTitle="Ações contextuais"
          ariaLabel={"Abrir ações de " + participant.label}
          actions={createTokenActions(openAction)}
          isBusy={isApplying}
        />
      </div>
    </CardActionsMenu>
  );
}

export function EncounterSpatialPosition({
  encounter,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
  onSelectParticipant,
  onOpenAction,
}: EncounterSpatialPositionProps) {
  const participantIds =
    encounter.state.initiativeOrder.length > 0
      ? encounter.state.initiativeOrder
      : Object.keys(encounter.state.participants);
  const [drafts, setDrafts] = useState(() => draftsFromEncounter(encounter));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [blockerDraft, setBlockerDraft] =
    useState<LineOfEffectBlockerDraft>(EMPTY_BLOCKER_DRAFT);
  const [perceptionBlockerDraft, setPerceptionBlockerDraft] =
    useState<PerceptionBlockerDraft>(EMPTY_PERCEPTION_BLOCKER_DRAFT);
  const [selectedParticipantId, setSelectedParticipantId] = useState<
    string | null
  >(() => encounter.state.activeParticipantId ?? participantIds[0] ?? null);
  const lineOfEffectBlockers = encounter.state.lineOfEffectBlockers ?? [];
  const perceptionBlockers = encounter.state.perceptionBlockers ?? [];
  const selectedId =
    selectedParticipantId && participantIds.includes(selectedParticipantId)
      ? selectedParticipantId
      : (participantIds[0] ?? null);
  const selectedParticipant = selectedId
    ? encounter.state.participants[selectedId]
    : undefined;
  const positionedParticipants = participantIds.filter(
    (participantId) =>
      encounter.state.participants[participantId]?.position !== undefined,
  );
  const unpositionedParticipants = participantIds.filter(
    (participantId) =>
      encounter.state.participants[participantId]?.position === undefined,
  );

  const selectParticipant = (participantId: string) => {
    setSelectedParticipantId(participantId);
    onSelectParticipant?.(participantId);
  };

  const updateDraft = (
    participantId: string,
    field: keyof PositionDraft,
    value: string,
  ) => {
    setDrafts((current) => ({
      ...current,
      [participantId]: {
        ...(current[participantId] ?? { x: "", y: "" }),
        [field]: value,
      },
    }));
  };

  const moveSelectedParticipant = (x: number, y: number) => {
    if (!isAdministrator || isApplying || !selectedId) return;
    updateDraft(selectedId, "x", String(x));
    updateDraft(selectedId, "y", String(y));
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId: selectedId,
      position: { x, y },
    });
  };

  const savePosition = (
    event: FormEvent<HTMLFormElement>,
    participantId: string,
  ) => {
    event.preventDefault();
    const draft = drafts[participantId] ?? { x: "", y: "" };
    const x = Number(draft.x);
    const y = Number(draft.y);
    if (!isSafeCoordinate(x) || !isSafeCoordinate(y)) {
      setValidationError(
        "Informe coordenadas inteiras e seguras para salvar a posição.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: { x, y },
    });
  };

  const clearPosition = (participantId: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: null,
    });
  };

  const updateBlockerDraft = (
    field: keyof LineOfEffectBlockerDraft,
    value: string,
  ) => {
    setBlockerDraft((current) => ({ ...current, [field]: value }));
  };

  const saveBlocker = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = blockerDraft.id.trim();
    const startX = parseSafeCoordinate(blockerDraft.startX);
    const startY = parseSafeCoordinate(blockerDraft.startY);
    const endX = parseSafeCoordinate(blockerDraft.endX);
    const endY = parseSafeCoordinate(blockerDraft.endY);
    if (
      !id ||
      startX === null ||
      startY === null ||
      endX === null ||
      endY === null
    ) {
      setValidationError(
        "Informe um identificador e quatro coordenadas inteiras e seguras para salvar a barreira.",
      );
      return;
    }
    if (startX === endX && startY === endY) {
      setValidationError(
        "Os pontos inicial e final da barreira precisam ser diferentes.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "add-line-of-effect-blocker",
      blocker: {
        id,
        start: { x: startX, y: startY },
        end: { x: endX, y: endY },
      },
    });
    setBlockerDraft(EMPTY_BLOCKER_DRAFT);
  };

  const clearBlocker = (blockerId: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "remove-line-of-effect-blocker",
      blockerId,
    });
  };

  const updatePerceptionBlockerDraft = (
    field: keyof PerceptionBlockerDraft,
    value: string,
  ) => {
    setPerceptionBlockerDraft((current) => ({ ...current, [field]: value }));
  };

  const savePerceptionBlocker = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const participantId = perceptionBlockerDraft.participantId.trim();
    const sense = perceptionBlockerDraft.sense.trim();
    if (!participantId || !sense) {
      setValidationError(
        "Selecione um participante e informe um sentido não vazio para bloquear a percepção.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "add-perception-blocker",
      participantId,
      sense,
    });
    setPerceptionBlockerDraft(EMPTY_PERCEPTION_BLOCKER_DRAFT);
  };

  const clearPerceptionBlocker = (participantId: string, sense: string) => {
    setValidationError(null);
    void onApplyEvent({
      type: "remove-perception-blocker",
      participantId,
      sense,
    });
  };

  return (
    <Card aria-labelledby="encounter-spatial-position-title">
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle id="encounter-spatial-position-title">
              Coordenadas espaciais
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Posições persistidas em coordenadas em pés para cada participante.
            </p>
          </div>
          <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[10px] font-mono uppercase tracking-[0.16em] text-primary">
            mapa hexagonal
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {validationError && (
          <p role="alert" className="text-sm text-destructive">
            {validationError}
          </p>
        )}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-3">
            <div
              className="relative isolate aspect-[16/10] min-h-[24rem] overflow-hidden rounded-xl border border-primary/20 bg-slate-950/90 shadow-inner"
              aria-label="Mapa hexagonal do encontro"
            >
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.16),transparent_68%)]" />
              <div className="pointer-events-none absolute inset-x-4 top-3 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400">
                <span>grade de {MAP_CELL_FEET} pés</span>
                <span>seleção visual · regras no motor</span>
              </div>
              <div
                className="absolute inset-x-3 bottom-3 top-9"
                role="grid"
                aria-label="Células hexagonais do mapa"
              >
                {Array.from({ length: MAP_COLUMNS * MAP_ROWS }, (_, index) => {
                  const column = index % MAP_COLUMNS;
                  const row = Math.floor(index / MAP_COLUMNS);
                  const x = MAP_MIN_X + column * MAP_CELL_FEET;
                  const y = MAP_MIN_Y + row * MAP_CELL_FEET;
                  return (
                    <button
                      key={x + ":" + y}
                      type="button"
                      role="gridcell"
                      className="absolute border border-slate-700/70 bg-slate-900/45 transition hover:bg-primary/15 focus-visible:z-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default disabled:hover:bg-slate-900/45"
                      style={{
                        left: column * (100 / MAP_COLUMNS) + "%",
                        top: row * (100 / MAP_ROWS) + "%",
                        width: 100 / MAP_COLUMNS + 0.8 + "%",
                        height: 100 / MAP_ROWS + 0.8 + "%",
                        clipPath: HEX_CLIP_PATH,
                      }}
                      aria-label={"Célula " + x + " pés por " + y + " pés"}
                      disabled={
                        !isAdministrator || isApplying || selectedId === null
                      }
                      onClick={() => moveSelectedParticipant(x, y)}
                    />
                  );
                })}

                {positionedParticipants.map((participantId) => {
                  const participant =
                    encounter.state.participants[participantId];
                  if (!participant?.position) return null;
                  const point = getMapPoint(participant.position);
                  return (
                    <div
                      key={participant.id}
                      className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                      style={{ left: point.left, top: point.top }}
                    >
                      <EncounterToken
                        participant={participant}
                        isSelected={selectedId === participant.id}
                        isApplying={isApplying}
                        onSelect={() => selectParticipant(participant.id)}
                        onOpenAction={(action) => {
                          selectParticipant(participant.id);
                          onOpenAction?.(action);
                        }}
                      />
                      {point.outside && (
                        <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] text-amber-300">
                          fora do recorte
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="pointer-events-none absolute bottom-2 left-3 text-[10px] font-mono text-slate-500">
                X →
              </p>
              <p className="pointer-events-none absolute bottom-2 right-3 text-[10px] font-mono text-slate-500">
                Y ↓
              </p>
            </div>

            {unpositionedParticipants.length > 0 && (
              <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em]">
                    Fichas em espera
                  </p>
                  <p className="text-xs text-muted-foreground">
                    posição não definida · selecione e use uma célula para
                    posicionar
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {unpositionedParticipants.map((participantId) => {
                    const participant =
                      encounter.state.participants[participantId];
                    if (!participant) return null;
                    return (
                      <EncounterToken
                        key={participant.id}
                        participant={participant}
                        isSelected={selectedId === participant.id}
                        isApplying={isApplying}
                        onSelect={() => selectParticipant(participant.id)}
                        onOpenAction={(action) => {
                          selectParticipant(participant.id);
                          onOpenAction?.(action);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <aside className="rounded-xl border border-border/70 bg-muted/15 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Inspetor do token
            </p>
            {selectedParticipant ? (
              <div className="mt-3 space-y-3">
                <div>
                  <p className="font-medium">{selectedParticipant.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatPosition(selectedParticipant.position)}
                  </p>
                </div>
                {selectedParticipant.characterId && (
                  <p className="text-xs text-muted-foreground">
                    Ficha: {selectedParticipant.characterId}
                  </p>
                )}
                {isAdministrator && (
                  <form
                    className="space-y-3 border-t border-border/60 pt-3"
                    onSubmit={(event) =>
                      savePosition(event, selectedParticipant.id)
                    }
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={"position-x-" + selectedParticipant.id}>
                          X (pés)
                        </Label>
                        <Input
                          id={"position-x-" + selectedParticipant.id}
                          type="number"
                          step="1"
                          value={drafts[selectedParticipant.id]?.x ?? ""}
                          onChange={(event) =>
                            updateDraft(
                              selectedParticipant.id,
                              "x",
                              event.target.value,
                            )
                          }
                          disabled={isApplying}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={"position-y-" + selectedParticipant.id}>
                          Y (pés)
                        </Label>
                        <Input
                          id={"position-y-" + selectedParticipant.id}
                          type="number"
                          step="1"
                          value={drafts[selectedParticipant.id]?.y ?? ""}
                          onChange={(event) =>
                            updateDraft(
                              selectedParticipant.id,
                              "y",
                              event.target.value,
                            )
                          }
                          disabled={isApplying}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={isApplying}>
                        Salvar posição
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          isApplying ||
                          selectedParticipant.position === undefined
                        }
                        onClick={() => clearPosition(selectedParticipant.id)}
                      >
                        Limpar posição
                      </Button>
                    </div>
                  </form>
                )}
                <p className="text-xs text-muted-foreground">
                  {isAdministrator
                    ? "Clique em uma célula para mover este token. A posição continua sendo um par de coordenadas inteiras persistido."
                    : "A visualização é compartilhada; somente o administrador pode alterar a posição."}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Nenhum participante disponível.
              </p>
            )}
          </aside>
        </div>

        <details className="rounded-lg border border-border/70">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            Configurações do mapa e regras de cobertura
          </summary>
          <div className="space-y-4 border-t border-border/60 p-4">
            <div
              className="space-y-3"
              aria-labelledby="encounter-line-of-effect-title"
            >
              <div>
                <p id="encounter-line-of-effect-title" className="font-medium">
                  Barreiras de linha de efeito
                </p>
                <p className="text-sm text-muted-foreground">
                  Segmentos sólidos persistidos. Um Burst não alcança um alvo
                  quando a linha entre a origem e a posição dele cruza uma
                  barreira.
                </p>
              </div>
              {lineOfEffectBlockers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma barreira configurada.
                </p>
              ) : (
                <div className="space-y-2">
                  {lineOfEffectBlockers.map((blocker) => (
                    <div
                      key={blocker.id}
                      className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">{blocker.id}</p>
                        <p className="text-sm text-muted-foreground">
                          {formatBlocker(blocker)}
                        </p>
                      </div>
                      {isAdministrator && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isApplying}
                          onClick={() => clearBlocker(blocker.id)}
                        >
                          Remover barreira
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {isAdministrator && (
                <form
                  className="grid gap-3 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-5"
                  onSubmit={saveBlocker}
                >
                  <div className="space-y-1 lg:col-span-1">
                    <Label htmlFor="line-of-effect-blocker-id">
                      Identificador
                    </Label>
                    <Input
                      id="line-of-effect-blocker-id"
                      value={blockerDraft.id}
                      onChange={(event) =>
                        updateBlockerDraft("id", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="line-of-effect-blocker-start-x">
                      Ponto inicial X (pés)
                    </Label>
                    <Input
                      id="line-of-effect-blocker-start-x"
                      type="number"
                      step="1"
                      value={blockerDraft.startX}
                      onChange={(event) =>
                        updateBlockerDraft("startX", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="line-of-effect-blocker-start-y">
                      Ponto inicial Y (pés)
                    </Label>
                    <Input
                      id="line-of-effect-blocker-start-y"
                      type="number"
                      step="1"
                      value={blockerDraft.startY}
                      onChange={(event) =>
                        updateBlockerDraft("startY", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="line-of-effect-blocker-end-x">
                      Ponto final X (pés)
                    </Label>
                    <Input
                      id="line-of-effect-blocker-end-x"
                      type="number"
                      step="1"
                      value={blockerDraft.endX}
                      onChange={(event) =>
                        updateBlockerDraft("endX", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="line-of-effect-blocker-end-y">
                      Ponto final Y (pés)
                    </Label>
                    <Input
                      id="line-of-effect-blocker-end-y"
                      type="number"
                      step="1"
                      value={blockerDraft.endY}
                      onChange={(event) =>
                        updateBlockerDraft("endY", event.target.value)
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isApplying}
                    className="sm:col-span-2 lg:col-span-5 lg:justify-self-start"
                  >
                    Adicionar barreira
                  </Button>
                </form>
              )}
            </div>

            <div
              className="space-y-3 border-t border-border/60 pt-3"
              aria-labelledby="encounter-perception-blocker-title"
            >
              <div>
                <p
                  id="encounter-perception-blocker-title"
                  className="font-medium"
                >
                  Ocultação por sentido
                </p>
                <p className="text-sm text-muted-foreground">
                  Estado manual do encontro: um participante bloqueado para o
                  sentido configurado não é selecionado pela Shape Perception.
                </p>
              </div>
              {perceptionBlockers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum bloqueio de percepção configurado.
                </p>
              ) : (
                <div className="space-y-2">
                  {perceptionBlockers.map((blocker) => (
                    <div
                      key={blocker.participantId + ":" + blocker.sense}
                      className="flex flex-col gap-2 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">
                          {encounter.state.participants[blocker.participantId]
                            ?.label ?? blocker.participantId}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Sentido bloqueado: {blocker.sense}
                        </p>
                      </div>
                      {isAdministrator && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isApplying}
                          onClick={() =>
                            clearPerceptionBlocker(
                              blocker.participantId,
                              blocker.sense,
                            )
                          }
                        >
                          Remover bloqueio
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {isAdministrator && (
                <form
                  className="grid gap-3 rounded-lg border border-border/60 p-3 sm:grid-cols-2 lg:grid-cols-3"
                  onSubmit={savePerceptionBlocker}
                >
                  <div className="space-y-1">
                    <Label htmlFor="perception-blocker-participant">
                      Participante
                    </Label>
                    <select
                      id="perception-blocker-participant"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={perceptionBlockerDraft.participantId}
                      onChange={(event) =>
                        updatePerceptionBlockerDraft(
                          "participantId",
                          event.target.value,
                        )
                      }
                      disabled={isApplying}
                    >
                      <option value="">Selecione um participante</option>
                      {participantIds.map((participantId) => (
                        <option key={participantId} value={participantId}>
                          {encounter.state.participants[participantId]?.label ??
                            participantId}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="perception-blocker-sense">Sentido</Label>
                    <Input
                      id="perception-blocker-sense"
                      value={perceptionBlockerDraft.sense}
                      onChange={(event) =>
                        updatePerceptionBlockerDraft(
                          "sense",
                          event.target.value,
                        )
                      }
                      disabled={isApplying}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isApplying}
                    className="lg:self-end"
                  >
                    Bloquear percepção
                  </Button>
                </form>
              )}
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
