"use client";

import { CANVAS_EMBEDDED_ACTION_SIZE, canvasMountedEntries, canvasObjectActions, CanvasObjectActionsButton, CanvasObjectMenu, CanvasObjectMenuScope, CanvasObjectPicker, CanvasSelectedActionButton, CanvasSelectionToolbar, CanvasTrayMenu, useShowCanvasObjectActionButtons, CanvasPositionDockContext, isCanvasObjectDropSurface, type CanvasListedEntry, type CanvasMoveAdapter } from "./tabletop-canvas-object";
import { CanvasMapIndicators } from "./canvas-map-indicators";
import type { CanvasIndicatorBounds } from "./canvas-indicator-layout";
import type { MapArtPointerOwnership } from "./tabletop-map-art-object";
import { TabletopLayerGrid, TabletopLayerPlane, TabletopLayerScope, useTabletopLayer, withTabletopLayerAction } from "./tabletop-layer-scope";
import { TabletopLayerPanel } from "./tabletop-layer-panel";
import { describeLayerRows, layerRowKey, type LayerDescription, type LayerRow } from "./tabletop-layer-labels";
import { tabletopLayerInventory } from "@/modules/encounter-state/domain/tabletop-layer-inventory";
import { MapArtBackdrop, MapArtMarks, useMapArt } from "./tabletop-map-art-layer";
import { TabletopMapText, type VisibleTextSize } from "./tabletop-map-text";
import { useTabletopTextManifest } from "./use-tabletop-text-manifest";
import { TabletopSceneNoteEditor, type SceneNoteDraft } from "./tabletop-scene-note-editor";
import { artImages, imageFrame, strokeFrame, type MapArtImage, type MapArtImageManifest, type MapArtStroke } from "@/lib/tabletop-map-art";
import { strokePaintGeometry } from "@/lib/tabletop-stroke-geometry";
import { nearbyExposedStroke } from "./tabletop-stroke-touch-target";
import { tabletopFontPixels } from "@/lib/tabletop-text-style";
import { groupMemberKey, isGroupArtKind, type GroupMember } from "@/lib/tabletop-groups";
import { focusTabletopControl } from "./tabletop-workspace-layout";
import { TabletopGroupOverlay, type CanvasGroupFrame } from "./tabletop-group-overlay";
import { isTabletopGroupTouch, TabletopGroupArtContext, useTabletopGroupInteraction } from "./use-tabletop-group-interaction";
import type { MapArtBrush } from "@/lib/tabletop-map-art";
import type { MapArtTool } from "./tabletop-map-art-controls";
import { resolveTabletopGmSheetPerspective } from "@/lib/tabletop-account-client";
import { createDropFence, createTabletopDragPublisher, type TabletopDragPublisher } from "@/lib/tabletop-drag-client";
import { isCanvasArtTarget, type DragTarget } from "@/lib/tabletop-drag";
import { TabletopArtDragContext, useTabletopDragPreview } from "./use-tabletop-drag-preview";
import { canOpenMapGrab } from "./encounter-grab-action";
import { getSessionActionRestriction } from "@/modules/session-state";
import { canOpenMapSceneObject } from "./encounter-scene-object-action";
import { canOpenMapAid } from "./encounter-aid-action";
import { canOpenMapTrip } from "./encounter-trip-action";
import { canOpenMapFinishing } from "./encounter-map-finishing";

import { NativeSelect } from "@/components/ui/native-select";
import { getSessionPersonalForm } from "@/modules/power-uses/domain/personal-form-session";
import { EncounterDockPanel, type EncounterDockPlacement } from "./encounter-dock-panel";
import { EncounterMovementTerrain } from "./encounter-movement-terrain";

import { isNarrativePieceId, isNoteColor, isSceneMarkerPosition, sceneNoteStyle, sceneObjectParticipantId } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { SCENE_MARKER_HEIGHT_PX, SCENE_MARKER_WIDTH_PX, SceneAssetTray, SceneMarkerControl } from "./tabletop-scene-assets";
import { getTabletopPlacementError } from "@/modules/encounter-state/domain/tabletop-placement";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { indexPassengerOffsets } from "./encounter-map-passenger-offsets";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal, flushSync } from "react-dom";
import {
  Ear,
  Hand,
  HeartPulse,
  LocateFixed,
  Move,
  SlidersHorizontal,
  Swords,
  UserRound,
  Shield,
  Link2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { EncounterDocument, TabletopCombatMembershipCommand } from "@/services/repository/encounter-repo";
import type {
  EncounterEventCommand,
  EncounterLineOfEffectBlocker,
  EncounterParticipant,
  EncounterPosition,
} from "@/modules/encounter-state";
import { getEncounterParticipantUserId, isCreatedObjectParticipant, listEncounterMapParticipantIds } from "@/modules/encounter-state";
import { isHeroPointRecoverableConditionId } from "@/modules/hero-point-uses";
import { isAsleepCondition } from "@/modules/session-state";
import { hasRemoteControlVehicleFeature } from "@/modules/character-assets";
import {
  getEffectiveCharacterSizeRank,
  getTokenFootprint,
  MAX_SUPPORTED_CHARACTER_SIZE_RANK,
  MIN_SUPPORTED_CHARACTER_SIZE_RANK,
} from "@/modules/encounter-state";
import { canPlayEncounterParticipant, getEncounterActorParticipantId, getEncounterParticipantRole } from "./encounter-ui";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog";
import tabletopStyles from "./encounter-tabletop.module.css";
import { toast } from "@/lib/toast";
import type { TabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { tabletopMobilePanelId, type TabletopMobilePanel } from "./tabletop-mobile-command-bar";
import { getPieceDestinationStatus, TablePieceTray, TABLE_PIECE_MIME, type TablePiece, type TablePieceSource } from "./table-piece-tray";
import { EncounterGmBadge } from "./encounter-gm-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabletopPortrait } from "./tabletop-portrait";
import {
  type CardAction,
} from "@/components/ui/custom/card-actions-menu";

import { conditionAttackKey, listTokenAttackChoices, type MapConditionAttackOptions } from "./encounter-token-attack-choices";

export type EncounterActionPanel =
  | "damage"
  | "wake-hearing"
  | "cure"
  | "hero-point-recovery"
  | "complication"
  | "hero-point-grant"
  | "gm-adjudication"
  | "nullify"
  | "nullify-area"
  | "nullify-simultaneous"
  | "team-damage"
  | "team-affliction"
  | "team-weaken"
  | "affliction"
  | "weaken"
  | "grab-target"
  | "feint-target"
  | "demoralize-target"
  | "scene-object-close"
  | "aid"
  | "trip"
  | "finishing"
  | "vehicle-move"
  | "vehicle-tools"
  | "move-created-object";

export const ENCOUNTER_ACTION_PANEL_LABELS: Readonly<
  Record<EncounterActionPanel, string>
> = {
  damage: "Dano",
  "wake-hearing": "Despertar",
  cure: "Cura",
  "hero-point-recovery": "Recuperação com Hero Point",
  complication: "Complicação / lesão duradoura",
  "hero-point-grant": "Concessão de Hero Point",
  "gm-adjudication": "Adjudicação GM",
  nullify: "Nulificar",
  "nullify-area": "Nulificar em Área",
  "nullify-simultaneous": "Nulificar Simultâneo",
  "team-damage": "Team Attack · Dano",
  "team-affliction": "Team Attack · Aflição",
  "team-weaken": "Team Attack · Enfraquecer",
  affliction: "Aflição",
  weaken: "Enfraquecer",
  "grab-target": "Agarrar",
  "feint-target": "Fintar",
  "demoralize-target": "Desmoralizar",
  "scene-object-close": "Improvisar ataque",
  aid: "Auxílio",
  trip: "Derrubar",
  finishing: "Finalização desarmada",
  "move-created-object": "Mover com Mover Objeto",
  "vehicle-move": "Mover veículo",
  "vehicle-tools": "Veículos",
};

export interface EncounterSpatialPositionProps {
  mobileControls?: { scope: string; panel: TabletopMobilePanel | null; closePanel: (panel: TabletopMobilePanel, restoreFocus?: boolean) => void; cursorDock?: HTMLElement | null };
  mapArt?: { tool: MapArtTool; brush?: MapArtBrush; stopTool: (returnFocus?: boolean) => void };
  underFloatingControls?: boolean;
  showObjectActionButtons?: boolean;
  settingsDock?: EncounterDockPlacement;
  layersControl?: { open: boolean; close: () => void; trigger: import("react").RefObject<HTMLButtonElement | null> };
  mapSettingsControl?: { ref: import("react").Ref<HTMLButtonElement>; open: boolean; toggle: () => void };
  tabletopPieces?: TablePieceSource;
  onRemoveTabletopPiece?: (participantId: string, expectedVersion: number) => Promise<void>;
  onChangeTabletopCombatMembership?: (command: TabletopCombatMembershipCommand) => Promise<void>;
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<void>;
  onConfirmCanvasPosition?: (event: Extract<EncounterEventCommand, { type: "set-position" | "set-vehicle-position" }>) => Promise<EncounterDocument | undefined>;
  onSelectParticipant?: (participantId: string | null) => void;
  onSheetPerspectiveChange?: (participantId: string | null | undefined) => void;
  isLocalMode?: boolean;
  onOpenAction?: (action: EncounterActionPanel, targetId?: string, trigger?: HTMLElement, actorId?: string, attackKey?: string) => void;
  allowDemoralize?: boolean;
  ordinaryCureTargetIds?: ReadonlySet<string>;
  conditionAttackOptions?: MapConditionAttackOptions;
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

interface MapCamera {
  offsetX: number;
  offsetY: number;
  zoom: number;
}

interface CanvasViewport {
  width: number;
  height: number;
}

interface VisibleSquareMap {
  cellSize: number;
  originX: number;
  originY: number;
  firstColumn: number;
  lastColumn: number;
  firstRow: number;
  lastRow: number;
}

type CanvasGridTarget = { participantId: string; marker?: never; version: number; tableId: string; remote?: boolean } | {
  participantId?: never;
  marker: { id: string; tableId: string; version: number };
};
type TokenDragPreview = CanvasGridTarget & { column: number; row: number };
type ActiveTokenDrag = TokenDragPreview & {
  pointerId: number;
  captureTarget: HTMLButtonElement;
  startX: number;
  startY: number;
  publisher?: TabletopDragPublisher;
};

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
const GRID_DROP_CONFIRM_TIMEOUT_MS = 12_000;
const BASE_CELL_SIZE = 64;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const DEFAULT_VIEWPORT = { width: 1280, height: 720 };

function draftsFromEncounter(
  encounter: EncounterDocument,
): Record<string, PositionDraft> {
  return Object.fromEntries(
    listEncounterMapParticipantIds(encounter.state).map((participantId) => {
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

function getSafeProfileImageSource(profileImage: string | undefined): string | undefined {
  if (!profileImage) return undefined;
  try {
    const url = new URL(profileImage);
    return url.protocol === "http:" || url.protocol === "https:" ? profileImage : undefined;
  } catch {
    return undefined;
  }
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



function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getVisibleSquareMap(
  viewport: CanvasViewport,
  camera: MapCamera,
): VisibleSquareMap {
  const width = viewport.width || DEFAULT_VIEWPORT.width;
  const height = viewport.height || DEFAULT_VIEWPORT.height;
  const cellSize = BASE_CELL_SIZE * camera.zoom;
  const originX = width / 2 + camera.offsetX;
  const originY = height / 2 + camera.offsetY;
  const firstColumn = Math.floor(-originX / cellSize) - 1;
  const lastColumn = Math.ceil((width - originX) / cellSize) + 1;
  const firstRow = Math.floor(-originY / cellSize) - 1;
  const lastRow = Math.ceil((height - originY) / cellSize) + 1;
  return {
    cellSize,
    originX,
    originY,
    firstColumn,
    lastColumn,
    firstRow,
    lastRow,
  };
}

function getPositionCell(position: EncounterPosition): {
  column: number;
  row: number;
} {
  return {
    column: Math.round(position.x / MAP_CELL_FEET),
    row: Math.round(position.y / MAP_CELL_FEET),
  };
}

function fitParticipantCamera(
  viewport: CanvasViewport,
  tokens: ReadonlyArray<{ position: EncounterPosition; occupiedCells: number }>,
): MapCamera {
  if (!tokens.length) return { offsetX: 0, offsetY: 0, zoom: 1 };
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { position, occupiedCells } of tokens) {
    const { column, row } = getPositionCell(position);
    left = Math.min(left, column);
    right = Math.max(right, column + occupiedCells);
    top = Math.min(top, row);
    bottom = Math.max(bottom, row + occupiedCells);
  }
  const width = viewport.width || DEFAULT_VIEWPORT.width;
  const height = viewport.height || DEFAULT_VIEWPORT.height;
  if (
    tokens.length > 1 && (
      (right - left) * BASE_CELL_SIZE * MIN_ZOOM > width ||
      (bottom - top) * BASE_CELL_SIZE * MIN_ZOOM > height
    )
  ) {
    // Widely separated tokens need a useful starting point, not empty space.
    return fitParticipantCamera(viewport, [tokens[0]]);
  }
  const zoom = clamp(Math.min(
    width / ((right - left + 2) * BASE_CELL_SIZE),
    height / ((bottom - top + 2) * BASE_CELL_SIZE),
  ), MIN_ZOOM, 1);
  return {
    offsetX: -(left + right) * BASE_CELL_SIZE * zoom / 2,
    offsetY: -(top + bottom) * BASE_CELL_SIZE * zoom / 2,
    zoom,
  };
}

export { getVisibleSquareMap, getPositionCell, fitParticipantCamera };

const TOKEN_DETAILS_GAP = 8;
const TOKEN_DETAILS_WIDTH = 192;
const TOKEN_DETAILS_HEIGHT = 80;

export function tokenDetailsFrame(anchor: { x: number; y: number }, size: number, viewport: CanvasViewport) {
  const width = Math.min(TOKEN_DETAILS_WIDTH, viewport.width - 2 * TOKEN_DETAILS_GAP);
  const below = anchor.y + size / 2 + TOKEN_DETAILS_GAP;
  const above = anchor.y - size / 2 - TOKEN_DETAILS_GAP;
  if (width <= 0 || viewport.height < TOKEN_DETAILS_HEIGHT + 2 * TOKEN_DETAILS_GAP ||
      anchor.x + size / 2 <= 0 || anchor.x - size / 2 >= viewport.width ||
      anchor.y + size / 2 <= 0 || anchor.y - size / 2 >= viewport.height) return undefined;
  const fitsBelow = below + TOKEN_DETAILS_HEIGHT <= viewport.height - TOKEN_DETAILS_GAP;
  const fitsAbove = above >= TOKEN_DETAILS_HEIGHT + TOKEN_DETAILS_GAP;
  const top = fitsBelow ? below : fitsAbove ? above - TOKEN_DETAILS_HEIGHT
    : Math.max(TOKEN_DETAILS_GAP, Math.min(below, viewport.height - TOKEN_DETAILS_HEIGHT - TOKEN_DETAILS_GAP));
  return { width, top, left: Math.max(TOKEN_DETAILS_GAP,
    Math.min(anchor.x - width / 2, viewport.width - width - TOKEN_DETAILS_GAP)) };
}

function TabletopLayerTokenMenu({ target, title, actions, prepare, children }: {
  target: { kind: "remote-vehicle"; id: string }; title: string; actions: CardAction[]; prepare?: () => boolean; children: (actions: CardAction[]) => ReactElement;
}) {
  const layer = useTabletopLayer()?.actions(target);
  const available = withTabletopLayerAction(actions, layer);
  return <CanvasObjectMenu title={title} actions={available} prepare={prepare}>{children(available)}</CanvasObjectMenu>;
}

function EncounterToken({
  participant,
  cellSize,
  isSelected,
  isApplying,
  canDrag,
  isOwn,
  onSelect,
  onOpenAction,
  onPointerDown,
  isDragging,
  canUseGmTools,
  allowVehicleMove,
  allowHeroPointRecovery,
  passengerCarrierLabel,
  attackChoices,
  onFinishTarget,
  onTripTarget,
  onAidTarget,
  onCloseObjectTarget,
  socialActions,
  details,
  onCureTarget,
  onWakeHearing,
  combatMembershipAction,
  onRemovePiece,
  positionMove,
  onTogglePositionLock,
  lockedByCreate,
  onMoveCreatedObject,
  onChoosePerspective,
  onInspectPerspective,
  checkingPerspective,
  perspectiveLabel,
  isPerspective,
  tray = false,
}: {
  participant: EncounterParticipant;
  cellSize: number;
  isSelected: boolean;
  isApplying: boolean;
  canDrag: boolean;
  isOwn: boolean;
  onSelect: () => void;
  onOpenAction: (action: EncounterActionPanel) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  isDragging: boolean;
  canUseGmTools: boolean;
  allowVehicleMove: boolean;
  allowHeroPointRecovery: boolean;
  passengerCarrierLabel?: string;
  attackChoices: CardAction[];
  onFinishTarget?: () => void;
  onTripTarget?: () => void;
  onAidTarget?: () => void;
  onCloseObjectTarget?: () => void;
  socialActions?: readonly CardAction[];
  details?: { layer: HTMLDivElement; anchor: { x: number; y: number }; viewport: CanvasViewport };
  onCureTarget?: () => void;
  onWakeHearing?: () => void;
  combatMembershipAction?: CardAction;
  onRemovePiece?: () => void;
  positionMove?: CanvasMoveAdapter;
  onTogglePositionLock?: () => void;
  lockedByCreate?: boolean;
  onMoveCreatedObject?: () => void;
  onChoosePerspective?: () => void;
  onInspectPerspective?: (open: boolean) => void;
  checkingPerspective?: boolean;
  perspectiveLabel?: string;
  isPerspective: boolean;
  tray?: boolean;
}) {
  const layers = useTabletopLayer();
  const footprint = getTokenFootprint(participant.sizeRank);
  const tokenSize = tray ? 44 : cellSize * footprint.scale;

  const actions: CardAction[] = withTabletopLayerAction(canvasObjectActions([
    ...(onChoosePerspective ? [{
      id: "choose-perspective", label: "Usar esta ficha", icon: UserRound,
      onSelect: onChoosePerspective,
    }] : checkingPerspective ? [{
      id: "check-perspective", label: "Verificando ficha…", icon: UserRound, disabled: true,
      onSelect: () => {},
    }] : []),
    ...(!tray && attackChoices.length > 0 ? [
      attackChoices.length === 1 && attackChoices[0].id === "attack-damage"
        ? { ...attackChoices[0], label: "Atacar" }
        : { id: "attack", label: "Atacar", icon: Swords, submenu: attackChoices },
    ] : []),
    ...(socialActions ?? []),
    ...(onCloseObjectTarget && !tray ? [{
      id: "close-object-target", label: ENCOUNTER_ACTION_PANEL_LABELS["scene-object-close"], icon: Swords,
      onSelect: onCloseObjectTarget,
    }] : []),
    ...(onAidTarget && !tray ? [{
      id: "aid-target", label: "Ajudar", icon: Hand,
      onSelect: onAidTarget,
    }] : []),
    ...(onTripTarget && !tray ? [{
      id: "trip-target", label: ENCOUNTER_ACTION_PANEL_LABELS.trip, icon: Swords,
      onSelect: onTripTarget,
    }] : []),
    ...(onFinishTarget && !tray ? [{
      id: "finish-target", label: ENCOUNTER_ACTION_PANEL_LABELS.finishing, icon: Swords,
      onSelect: onFinishTarget,
    }] : []),
    ...(onCureTarget && !tray ? [{
      id: "cure-target", label: isPerspective ? "Curar a si mesmo" : "Curar", icon: HeartPulse,
      onSelect: onCureTarget,
    }] : []),
    ...(allowVehicleMove ? [{
      id: "vehicle-move", label: "Mover veículo", icon: Move,
      onSelect: () => onOpenAction("vehicle-move"),
    }] : []),
    ...(allowHeroPointRecovery ? [{
      id: "hero-point-recovery", label: "Recuperar com ponto heroico", icon: HeartPulse,
      onSelect: () => onOpenAction("hero-point-recovery"),
    }] : []),
    ...(canUseGmTools || onWakeHearing || (!tray && (lockedByCreate || combatMembershipAction)) ? [{
      id: "gm-tools", label: "Mestre", badge: "Só GM", icon: Shield, separatorBefore: true,
      submenu: [
        ...(!tray && combatMembershipAction ? [combatMembershipAction] : []),
        ...(lockedByCreate && !tray ? [
          { id: "fixed-created-piece", label: "Criar: não arrasta nem remove diretamente", icon: Shield, disabled: true },
          ...(onMoveCreatedObject ? [{ id: "move-created-piece", label: "Mover com Mover Objeto", icon: Move, onSelect: onMoveCreatedObject }] : []),
        ] : []),
        ...(canUseGmTools ? [{ id: "hero-point-grant", label: "Conceder ponto heroico", badge: "Só GM", icon: Shield,
          onSelect: () => onOpenAction("hero-point-grant") },
        { id: "complication", label: "Registrar complicação ou lesão", badge: "Só GM", icon: Shield,
          onSelect: () => onOpenAction("complication") },
        { id: "gm-adjudication", label: "Adjudicação", badge: "Só GM", icon: Shield,
          onSelect: () => onOpenAction("gm-adjudication") }] : []),
        ...(onWakeHearing ? [{
          id: "wake-hearing", label: "Despertar", badge: "Só GM", icon: Ear, onSelect: onWakeHearing,
        }] : []),
      ],
    }] : []),
  ], { remove: onRemovePiece, busy: isApplying,
    positionLock: !tray && onTogglePositionLock ? { locked: participant.positionLocked === true, toggle: onTogglePositionLock } : undefined }),
    tray ? undefined : layers?.actions({ kind: "participant", id: participant.id }));

  const menuTitle = perspectiveLabel ? "Perspectiva de " + perspectiveLabel : participant.label;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const detailFrame = details && (hovered || focused) && !dismissed && !isDragging
    ? tokenDetailsFrame(details.anchor, tokenSize, details.viewport)
    : undefined;
  const detailDescriptionId = useId();
  const detailContent = <>
    <span className="block truncate text-[10px] text-slate-300">
      {participant.sceneOnly ? "Na cena, fora do combate" : participant.kind === "object" ? "Objeto da cena" : "Iniciativa " + participant.initiative}
      {isPerspective ? " · ficha em uso" : isOwn ? " · seu personagem" : participant.characterId ? " · ficha vinculada" : ""}
    </span>
    {passengerCarrierLabel && (
      <span className="block truncate text-[10px] text-amber-200">
        A bordo de {passengerCarrierLabel} · mantém turno e ações
        próprios
      </span>
    )}
    <span className="block truncate text-[10px] text-slate-400">
      Tamanho {footprint.sizeRank} · {footprint.cellsPerSide}×
      {footprint.cellsPerSide} célula(s)
    </span>
  </>;
  const showEmbeddedActions = useShowCanvasObjectActionButtons();
  const Menu = tray ? CanvasTrayMenu : CanvasObjectMenu;
  const showTokenAction = !tray && showEmbeddedActions && isSelected && actions.length > 0;
  return (
    <Menu title={menuTitle} actions={actions} onOpenChange={onInspectPerspective} {...(!tray ? { prepare: () => { onSelect(); return true; } } : {})}>
      <div
        className="group relative flex items-center justify-center rounded-lg"
        data-encounter-token="true"
        style={tray ? undefined : { width: tokenSize, height: tokenSize }}
      >
        <button
          data-encounter-participant-id={participant.id}
          type="button"
          className={
            "relative aspect-square overflow-visible rounded-md border bg-background/95 text-left shadow-xl backdrop-blur transition focus-visible:z-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary " +
            (isSelected
              ? "border-primary ring-2 ring-primary/40"
              : "border-border/80 hover:border-primary/60") +
            (isDragging ? " cursor-grabbing" : "") +
            (canDrag ? " cursor-grab touch-none" : " cursor-pointer")
          }
          style={{ width: tokenSize, height: tokenSize }}
          aria-label={[
            canDrag && !passengerCarrierLabel
              ? "Mover " + participant.label + " pelo mapa"
              : "Ver " + participant.label + " no mapa",
            isOwn ? "seu personagem" : null,
            isPerspective ? "ficha em uso" : null,
            passengerCarrierLabel ? "a bordo de " + passengerCarrierLabel : null,
            participant.positionLocked ? "posição travada" : null,
          ].filter(Boolean).join(", ")}
          aria-pressed={isSelected}
          aria-keyshortcuts={!tray && actions.length ? "Shift+F10 ContextMenu" : undefined}
          aria-describedby={detailDescriptionId}
          draggable={false}
          onPointerDown={
            canDrag && !isApplying && passengerCarrierLabel === undefined
              ? onPointerDown
              : undefined
          }
          onPointerEnter={details ? () => { setHovered(true); setDismissed(false); } : undefined}
          onPointerLeave={() => setHovered(false)}
          onFocus={details ? () => { setFocused(true); setDismissed(false); } : undefined}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => { if (event.key === "Escape" && detailFrame) setDismissed(true); }}
          onClick={onSelect}
        >
          <span className="absolute inset-0 overflow-hidden rounded-[0.35rem] border border-primary/30 bg-muted">
            <TabletopPortrait
              src={getSafeProfileImageSource(participant.profileImage)}
              fill
              sizes={Math.max(1, Math.round(tokenSize)) + "px"}
              fallback={
                <span className="flex size-full items-center justify-center bg-primary/10 text-xs font-semibold text-primary">
                  {getInitials(participant.label)}
                </span>
              }
            />
          </span>
          {isOwn && tray && (
            <span data-token-ownership-cue="" aria-hidden="true" title="Seu personagem"
              className="pointer-events-none absolute -bottom-1 -left-1 z-20 inline-flex size-5 items-center justify-center rounded-full border border-primary bg-primary text-primary-foreground">
              <UserRound className="size-3" />
            </span>
          )}
          {!tray && <CanvasMapIndicators width={tokenSize} height={tokenSize} ownerNamesCues
            obstacles={showTokenAction ? [{ left: tokenSize, top: 0, right: tokenSize + CANVAS_EMBEDDED_ACTION_SIZE,
              bottom: CANVAS_EMBEDDED_ACTION_SIZE }] : undefined}
            cues={[...(isOwn ? ["ownership" as const] : []), ...(isPerspective ? ["perspective" as const] : []),
              ...(participant.positionLocked ? ["positionLock" as const] : [])]} />}
          <span className="sr-only" id={detailDescriptionId}>
            {detailContent}
          </span>
          {tray && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-[-0.45rem] top-full z-50 mt-2 w-max max-w-52 rounded-md border border-primary/30 bg-slate-950/95 px-2.5 py-2 text-left opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <span className="block truncate text-xs font-semibold text-slate-100">{participant.label}</span>
              {detailContent}
            </span>
          )}
        </button>
        {detailFrame && details && createPortal((
          <span data-token-details={participant.id} aria-hidden="true"
            className="absolute block rounded-md border border-primary/30 bg-slate-950 px-2.5 py-2 text-left shadow-xl"
            style={detailFrame}>
            <span className="block truncate text-xs font-semibold text-slate-100">{participant.label}</span>
            {detailContent}
          </span>
        ), details.layer)}
        {actions.length > 0 && tray && (
          <CanvasObjectActionsButton menuTitle={menuTitle} className="size-11 sm:opacity-100"
            ariaLabel={"Abrir ações de " + participant.label} actions={actions} isBusy={isApplying} onOpenChange={onInspectPerspective} />
        )}
        {showTokenAction &&
          <CanvasSelectedActionButton embedded label={"Mais ações de " + participant.label} className="absolute left-full top-0" />}
        {!tray && isSelected && <CanvasSelectionToolbar name={participant.label} move={positionMove} disabled={isApplying}>
          {actions.length > 0 && <CanvasSelectedActionButton label={"Abrir ações de " + participant.label} />}
        </CanvasSelectionToolbar>}
      </div>
    </Menu>
  );
}

function EncounterMapSettings({ dock, children }: { dock?: EncounterDockPlacement; children: ReactNode }) {
  if (dock) {
    return (
      <EncounterDockPanel placement={dock} title="Ajustes do mapa" closeLabel="Fechar ajustes do mapa"
        className="bg-slate-950 text-slate-100">
        {children}
      </EncounterDockPanel>
    );
  }

  return (
    <details className="pointer-events-auto absolute right-3 top-3 z-40 w-max max-w-[calc(100%-1.5rem)] rounded-lg border border-border/70 bg-slate-950/95 shadow-2xl backdrop-blur open:w-[25rem]">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium text-slate-100 focus-visible:outline-2 focus-visible:outline-primary">
        <SlidersHorizontal aria-hidden="true" className="size-4" /> Ajustes do mapa
      </summary>
      <div className="max-h-[min(40svh,28rem)] overflow-y-auto border-t border-border/60">
        {children}
      </div>
    </details>
  );
}

export function EncounterSpatialPosition({
  mobileControls,
  mapArt,
  underFloatingControls = false,
  showObjectActionButtons = true,
  settingsDock,
  layersControl,
  mapSettingsControl,
  tabletopPieces,
  onRemoveTabletopPiece,
  onChangeTabletopCombatMembership,
  encounter,
  currentUserId,
  isAdministrator,
  isApplying = false,
  onApplyEvent,
  onConfirmCanvasPosition,
  onSelectParticipant,
  onSheetPerspectiveChange,
  isLocalMode = false,
  ordinaryCureTargetIds,
  conditionAttackOptions,
  allowDemoralize,
  onOpenAction,
}: EncounterSpatialPositionProps) {
  const { participants, initiativeOrder, sustainedObjectEffects } = encounter.state;
  const participantIds = useMemo(
    () => listEncounterMapParticipantIds({ participants, initiativeOrder, sustainedObjectEffects }),
    [participants, initiativeOrder, sustainedObjectEffects],
  );
  const passengerOffsets = useMemo(() => indexPassengerOffsets(participants), [participants]);
  const isGm = isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId);
  const isOwn = (participant: EncounterParticipant | undefined) =>
    getEncounterParticipantRole(participant, currentUserId) === "own";
  const canPlay = (participant: EncounterParticipant | undefined) =>
    canPlayEncounterParticipant(participant, currentUserId, isGm);
  // Operational sheet/turn resolution below does not select anything visually.
  const selectionScope = JSON.stringify([encounter.id, currentUserId, isGm, encounter.status]);
  const [visual, setVisual] = useState<{
    scope: string;
    kind: "participant" | "remote-vehicle" | "art";
    id: string;
  }>();
  const currentVisual = visual?.scope === selectionScope ? visual : undefined;
  const [perspectiveChoice, setPerspectiveChoice] = useState<{
    table: string; userId: string; participantId: string; crossAccount?: true; revoked?: true;
  }>();
  const [perspectiveNotice, setPerspectiveNotice] = useState<{ scope: string; text: string }>();
  const [menuSubject, setMenuSubject] = useState<{ table: string; user: string; id: string }>();
  const [menuPermission, setMenuPermission] = useState<{ key: string; allowed: boolean }>();
  const [confirmed, setConfirmed] = useState<{ key: string; allowed: boolean }>();
  const selectingSheet = useRef<AbortController | undefined>(undefined);
  const scope = JSON.stringify([encounter.id, encounter.version, encounter.status, currentUserId, isGm, isLocalMode]);
  const currentScope = useRef(scope);
  useLayoutEffect(() => {
    currentScope.current = scope;
    return () => selectingSheet.current?.abort();
  }, [scope]);
  const mayProbe = isGm && !isLocalMode && encounter.tabletop && encounter.status === "active";
  function crossAccountCandidate(row?: EncounterParticipant) {
    return !!(mayProbe && row?.position && row.kind !== "object" && !row.npcCampaignId &&
      row.userId && row.userId !== currentUserId && row.characterId);
  }
  const controlledSheets = participantIds.filter((id) => {
    const participant = encounter.state.participants[id];
    return canPlay(participant) && !!participant?.characterId;
  });
  const choice = perspectiveChoice?.table === encounter.id && perspectiveChoice.userId === currentUserId
    ? perspectiveChoice : undefined;
  const chosenCrossId = choice?.crossAccount && !choice.revoked && crossAccountCandidate(participants[choice.participantId])
    ? choice.participantId : undefined;
  const menuId = menuSubject?.table === encounter.id && menuSubject.user === currentUserId &&
    crossAccountCandidate(participants[menuSubject.id]) ? menuSubject.id : undefined;
  const menuKey = menuId ? JSON.stringify([scope, menuId]) : undefined;
  const choiceKey = chosenCrossId ? JSON.stringify([scope, chosenCrossId]) : undefined;
  useEffect(() => {
    if (!choice?.crossAccount || choice.revoked || chosenCrossId) return;
    setPerspectiveChoice({ ...choice, revoked: true });
    setPerspectiveNotice({ scope, text: "Esta ficha não está disponível." });
  }, [choice, chosenCrossId, scope]);
  const allowCross = choiceKey && confirmed?.key === choiceKey && confirmed.allowed ? chosenCrossId : undefined;
  const { id: tableId, version: tableVersion } = encounter;
  useEffect(() => {
    if (!menuId || !menuKey) return;
    const controller = new AbortController();
    void resolveTabletopGmSheetPerspective(tableId, menuId, tableVersion, controller.signal).then((id) => {
      if (!controller.signal.aborted) setMenuPermission({ key: menuKey, allowed: id === menuId });
    }).catch(() => {
      if (!controller.signal.aborted) setMenuPermission({ key: menuKey, allowed: false });
    });
    return () => controller.abort();
  }, [tableId, tableVersion, menuId, menuKey]);

  useEffect(() => {
    if (!chosenCrossId || !choiceKey) return;
    let request: AbortController | undefined;
    const verify = () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const finish = (allowed: boolean) => {
        if (controller.signal.aborted) return;
        setConfirmed({ key: choiceKey, allowed });
        if (allowed) return;
        setPerspectiveChoice((previous) => previous?.crossAccount && previous.participantId === chosenCrossId &&
          previous.table === tableId && previous.userId === currentUserId ? { ...previous, revoked: true } : previous);
        setPerspectiveNotice({ scope, text: "Esta ficha não está disponível." });
      };
      void resolveTabletopGmSheetPerspective(tableId, chosenCrossId, tableVersion, controller.signal)
        .then((id) => finish(id === chosenCrossId)).catch(() => finish(false));
    };
    if (confirmed?.key !== choiceKey) verify();
    // Sheet privacy can change without an encounter revision. Only refresh
    // the active cross-account choice, never each token, and defer hidden tabs.
    const verifyVisible = () => { if (document.visibilityState === "visible") verify(); };
    const timer = window.setInterval(verifyVisible, 30_000);
    window.addEventListener("focus", verifyVisible);
    document.addEventListener("visibilitychange", verifyVisible);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", verifyVisible);
      document.removeEventListener("visibilitychange", verifyVisible);
    };
  }, [tableId, tableVersion, chosenCrossId, choiceKey, confirmed?.key, currentUserId, scope]);

  // Undefined retains the legacy target-driven offer before any explicit choice;
  // null fences it while an explicit perspective is stale or revoked.
  const actionPerspective = !choice ? undefined : choice.crossAccount
    ? allowCross ?? null : controlledSheets.includes(choice.participantId) ? choice.participantId : null;
  useEffect(() => { onSheetPerspectiveChange?.(actionPerspective); }, [actionPerspective, onSheetPerspectiveChange]);

  const eligibleTurnActor = getEncounterActorParticipantId(encounter.state, currentUserId);
  const chosenId = choice?.participantId;
  const actingId = encounter.state.activeParticipantId;
  // Cross-account action authorization is still supplied by the canonical scoped
  // turn and reaction handlers, not by this local perspective.
  const maneuverTurnActor = actingId && controlledSheets.includes(actingId) ? actingId : undefined;
  const perspectiveId = allowCross ?? (chosenId && controlledSheets.includes(chosenId)
    ? chosenId : maneuverTurnActor ?? eligibleTurnActor ?? controlledSheets[0]);
  const perspective = perspectiveId ? encounter.state.participants[perspectiveId] : undefined;
  function chooseOwnPerspective(id: string) {
    selectingSheet.current?.abort();
    setConfirmed(undefined);
    setPerspectiveNotice(undefined);
    setPerspectiveChoice({ table: tableId, userId: currentUserId, participantId: id });
  }
  function inspectPerspective(id: string, open: boolean) {
    if (open) {
      setMenuPermission(undefined);
      setMenuSubject({ table: tableId, user: currentUserId, id });
    } else setMenuSubject((previous) => previous?.id === id ? undefined : previous);
  }
  async function chooseCrossPerspective(id: string) {
    selectingSheet.current?.abort();
    const controller = new AbortController();
    selectingSheet.current = controller;
    setPerspectiveNotice(undefined);
    try {
      const allowed = await resolveTabletopGmSheetPerspective(tableId, id, tableVersion, controller.signal);
      if (controller.signal.aborted || currentScope.current !== scope) return;
      if (allowed !== id) throw new Error("Sheet unavailable");
      setMenuSubject(undefined);
      setConfirmed({ key: JSON.stringify([scope, id]), allowed: true });
      setPerspectiveChoice({ table: tableId, userId: currentUserId, participantId: id, crossAccount: true });
      selectParticipant(id);
    } catch {
      if (!controller.signal.aborted && currentScope.current === scope) {
        setMenuPermission({ key: JSON.stringify([scope, id]), allowed: false });
        setPerspectiveNotice({ scope, text: "Esta ficha não está disponível." });
      }
    }
  }
  const [drafts, setDrafts] = useState(() => draftsFromEncounter(encounter));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [blockerDraft, setBlockerDraft] =
    useState<LineOfEffectBlockerDraft>(EMPTY_BLOCKER_DRAFT);
  const [perceptionBlockerDraft, setPerceptionBlockerDraft] =
    useState<PerceptionBlockerDraft>(EMPTY_PERCEPTION_BLOCKER_DRAFT);
  const [canvasPicker, setCanvasPicker] = useState<{ tableId: string }>();
  const pickerFocus = useRef<HTMLElement | null>(null);
  const pickerTarget = useRef<Pick<CanvasListedEntry, "kind" | "id"> | null>(null);
  const layerFocusTarget = useRef<LayerRow | null>(null);
  const [locatedLayer, setLocatedLayer] = useState<{ tableId: string; key: string }>();
  useEffect(() => {
    if (!locatedLayer) return;
    const clear = setTimeout(() => setLocatedLayer(undefined), 1600);
    return () => clearTimeout(clear);
  }, [locatedLayer]);
  const selectedArt = useMemo(() => currentVisual?.kind === "art"
    ? { table: encounter.id, key: currentVisual.id } : undefined, [currentVisual, encounter.id]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const priorSelectionFocus = useRef<HTMLElement | null>(null);
  const selectionControls = '[data-canvas-selection-toolbar],[data-map-art-select-control],[data-tabletop-group-controls]';
  const embeddedMarkerActions = useShowCanvasObjectActionButtons();
  const [markerActionBounds, setMarkerActionBounds] = useState<CanvasIndicatorBounds>();
  const trayReturnRef = useRef<HTMLButtonElement>(null);
  const [textSizes, setTextSizes] = useState<Record<string, VisibleTextSize>>({});
  const measureMapText = useCallback((id: string, size?: VisibleTextSize) => {
    setTextSizes((current) => {
      const previous = current[id];
      if (previous?.width === size?.width && previous?.height === size?.height) return current;
      if (size) return { ...current, [id]: size };
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);
  const [noteDraft, setNoteDraft] = useState<SceneNoteDraft>();
  const cancelNoteDraft = useRef<(() => void) | null>(null);
  const [placingPiece, setPlacingPiece] = useState<TablePiece & { expectedVersion: number }>();
  const [placementCell, setPlacementCell] = useState<{ column: number; row: number }>();
  const [placementError, setPlacementError] = useState<string>();
  const canSelectMapArt = isGm && !placingPiece && mapArt?.tool === null;
  const activeMapTool = placingPiece ? null : mapArt?.tool ?? null;
  const [placingBusy, setPlacingBusy] = useState(false);
  const placementPending = useRef(false);
  const [removal, setRemoval] = useState<{ id: string; label: string; version: number; tableId: string; remote?: boolean }>();
  const [removalError, setRemovalError] = useState("");
  const [removalBusy, setRemovalBusy] = useState(false);
  const [removalNotice, setRemovalNotice] = useState("");
  const [combatMembershipBusy, setCombatMembershipBusy] = useState(false);
  const [combatMembershipFeedback, setCombatMembershipFeedback] = useState<{ tableId: string; label: string; error?: boolean }>();
  const combatMembershipPending = useRef(false);
  async function changeCombatMembership(command: TabletopCombatMembershipCommand) {
    if (!onChangeTabletopCombatMembership || combatMembershipPending.current) return;
    combatMembershipPending.current = true;
    setCombatMembershipBusy(true);
    setCombatMembershipFeedback(undefined);
    try {
      await onChangeTabletopCombatMembership(command);
      setCombatMembershipFeedback({ tableId: encounter.id,
        label: command.type === "join-combat" ? "Personagem adicionado ao combate." : "Personagem retirado do combate. A peça continua no mapa." });
    } catch (cause) {
      setCombatMembershipFeedback({ tableId: encounter.id, error: true,
        label: cause instanceof Error ? cause.message : "Não foi possível mudar a participação no combate." });
    } finally {
      combatMembershipPending.current = false;
      setCombatMembershipBusy(false);
    }
  }
  const removalPending = useRef(false);
  const removalFocus = useRef<HTMLElement | null>(null);
  const staleRemoval = removal !== undefined && (removal.tableId !== encounter.id || removal.version !== encounter.version);

  async function confirmRemoval() {
    if (!isAdministrator || !removal || staleRemoval || removalPending.current) return;
    removalPending.current = true;
    setRemovalBusy(true);
    setRemovalError("");
    try {
      if (removal.remote && onConfirmCanvasPosition) {
        const result = await onConfirmCanvasPosition({ type: "set-vehicle-position",
          participantId: removal.id, position: null, expectedVersion: removal.version });
        if (result?.state.participants[removal.id]?.vehicleControlMode !== "attached")
          throw new Error("O veículo não foi anexado ao personagem.");
      } else if (!removal.remote && onRemoveTabletopPiece) {
        await onRemoveTabletopPiece(removal.id, removal.version);
      } else return;
      setRemovalNotice(removal.label + (removal.remote ? " foi anexado ao personagem." : " foi removido do mapa."));
      removalFocus.current = null;
      setRemoval(undefined);
    } catch (cause) {
      setRemovalError(cause instanceof Error ? cause.message : "Não foi possível remover a peça.");
    } finally {
      removalPending.current = false;
      setRemovalBusy(false);
    }
  }
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    artKey?: string;
    emptyStart: boolean;
    multipleTouches: boolean;
    travelled: boolean;
  } | null>(null);
  const tokenDragRef = useRef<ActiveTokenDrag | null>(null);
  const markerMovePending = useRef(false);
  const [mobileMovementReceipt, setMobileMovementReceipt] = useState(0);
  const [markerMoveError, setMarkerMoveError] = useState<{ tableId: string; label: string }>();
  const artPointer = useRef<number | null>(null);
  const artPointerOwnership = useMemo<MapArtPointerOwnership>(() => ({
    claim(pointerId) {
      if (artPointer.current !== null || panRef.current || tokenDragRef.current) return null;
      artPointer.current = pointerId;
      return () => { if (artPointer.current === pointerId) artPointer.current = null; };
    },
    hasOwner: () => artPointer.current !== null,
  }), []);
  const panFrame = useRef<number | null>(null);
  const pendingPan = useRef<Pick<MapCamera, "offsetX" | "offsetY"> | null>(null);
  useEffect(() => () => {
    if (panFrame.current !== null) cancelAnimationFrame(panFrame.current);
    panFrame.current = null;
    pendingPan.current = null;
  }, []);
  const [viewportSize, setViewportSize] = useState<CanvasViewport>({
    width: 0,
    height: 0,
  });
  const [camera, setCamera] = useState<MapCamera>({
    offsetX: 0,
    offsetY: 0,
    zoom: 1,
  });
  const flushPan = useCallback(() => {
    const offsets = pendingPan.current;
    pendingPan.current = null;
    if (!offsets) return;
    setCamera((current) => current.offsetX === offsets.offsetX && current.offsetY === offsets.offsetY
      ? current : { ...current, ...offsets });
  }, []);
  const hasFramedScene = useRef(false);
  const [isPanning, setIsPanning] = useState(false);
  const [draggingGridPreview, setTokenDragPreview] =
    useState<TokenDragPreview | null>(null);
  const [pendingGridDrop, setPendingGridDrop] = useState<TokenDragPreview | null>(null);
  const [gridWrites, setGridWrites] = useState(0);
  const [localGesture, setLocalGesture] = useState<string>();
  const gridDropTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridDropFence = useRef<ReturnType<typeof createDropFence> | null>(null);
  const cancelPendingGridDrop = useCallback(() => {
    if (!gridDropFence.current?.cancel()) return false;
    setPendingGridDrop(null);
    return true;
  }, []);
  const isCurrentGridPreview = (preview: TokenDragPreview | null) => {
    const target = preview?.marker ?? preview;
    return target?.tableId === encounter.id && target.version === encounter.version;
  };
  const tokenDragPreview = isAdministrator
    ? isCurrentGridPreview(draggingGridPreview) ? draggingGridPreview : isCurrentGridPreview(pendingGridDrop) ? pendingGridDrop : null
    : null;
  const sharedDrags = useTabletopDragPreview(encounter.id, !!mapArt && encounter.status === "active");
  const artDragScope = useMemo(() => ({ enabled: encounter.status === "active",
    previews: sharedDrags.filter(({ target }) => isCanvasArtTarget(target)) }), [encounter.status, sharedDrags]);
  const sharedGridDrags = useMemo(() => {
    const cells = new Map<string, ReturnType<typeof getPositionCell>>();
    for (const move of sharedDrags) {
      if (move.gesture === localGesture || isCanvasArtTarget(move.target) || move.target.revision !== encounter.version) continue;
      const key = move.target.kind + ":" + move.target.id;
      if (!cells.has(key)) cells.set(key, getPositionCell(move.position));
    }
    return cells;
  }, [sharedDrags, localGesture, encounter.version]);
  useLayoutEffect(() => () => {
    const drag = tokenDragRef.current;
    tokenDragRef.current = null;
    drag?.publisher?.cancel();
    if (drag?.captureTarget.hasPointerCapture(drag.pointerId)) drag.captureTarget.releasePointerCapture(drag.pointerId);
    gridDropFence.current?.cancel();
    if (gridDropTimer.current !== null) clearTimeout(gridDropTimer.current);
  }, [encounter.id, encounter.version, isAdministrator]);
  const [interactiveLayer, setInteractiveLayer] = useState<HTMLDivElement | null>(null);
  const [tokenDetailsLayer, setTokenDetailsLayer] = useState<HTMLDivElement | null>(null);
  const [actionDock, setActionDock] = useState<HTMLDivElement | null>(null);
  const lineOfEffectBlockers = encounter.state.lineOfEffectBlockers ?? [];
  const perceptionBlockers = encounter.state.perceptionBlockers ?? [];
  const targetParticipant = currentVisual && currentVisual.kind !== "art" && participantIds.includes(currentVisual.id)
    ? participants[currentVisual.id] : undefined;
  const remoteDockActive = currentVisual?.kind === "remote-vehicle" &&
    targetParticipant?.vehicleControlMode === "remote" && targetParticipant.vehiclePosition !== undefined;
  const selectedParticipant = currentVisual?.kind === "participant" && targetParticipant?.position
    ? targetParticipant : undefined;
  const selectedId = remoteDockActive ? targetParticipant?.id : selectedParticipant?.id;
  const selectedActionParticipant = selectedParticipant && (isGm || canPlay(selectedParticipant))
    ? selectedParticipant.id : null;
  useLayoutEffect(() => { onSelectParticipant?.(selectedActionParticipant); },
    [onSelectParticipant, selectedActionParticipant]);
  const canMoveVehicle = (participant: EncounterParticipant): boolean =>
    !isApplying && encounter.state.started === true &&
    participant.id === encounter.state.activeParticipantId &&
    (!perspectiveId || perspectiveId === participant.id) &&
    canPlay(participant) &&
    (participant.position !== undefined ||
      (participant.vehicleControlMode === "remote" &&
        participant.vehiclePosition !== undefined)) &&
    participant.vehicleProfile?.kind === "vehicle" &&
    (encounter.state.actionsByParticipant[participant.id]?.move ?? 0) > 0;
  const projectedSize = useCallback((participant: EncounterParticipant | undefined) =>
    (participant ? getSessionPersonalSizeProjection(encounter.session, participant.id)?.sizeRank : undefined)
      ?? participant?.sizeRank, [encounter.session]);
  const selectedHasActiveSize = selectedParticipant &&
    getSessionPersonalSizeProjection(encounter.session, selectedParticipant.id) !== undefined;
  const selectedSizeRank = selectedParticipant ? getEffectiveCharacterSizeRank(projectedSize(selectedParticipant)) : null;
  const selectedFootprint =
    selectedSizeRank === null ? undefined : getTokenFootprint(selectedSizeRank);
  const { positioned, unpositionedParticipants, remoteVehicleParticipants, cameraTargets } = useMemo(() => {
    const positioned = new Map<string, ReturnType<typeof getPositionCell> & { occupiedCells: number }>();
    const unpositionedParticipants: string[] = [];
    const remoteVehicleParticipants: EncounterParticipant[] = [];
    const cameraTargets: { position: EncounterPosition; occupiedCells: number }[] = [];
    for (const id of participantIds) {
      const participant = participants[id];
      if (participant?.position) {
        const occupiedCells = Math.max(1, Math.ceil(getTokenFootprint(projectedSize(participant)).cellsPerSide));
        positioned.set(id, { ...getPositionCell(participant.position), occupiedCells });
        cameraTargets.push({ position: participant.position, occupiedCells });
      } else {
        unpositionedParticipants.push(id);
      }
      if (participant?.vehicleControlMode === "remote" && participant.vehiclePosition) {
        remoteVehicleParticipants.push(participant);
        cameraTargets.push({ position: participant.vehiclePosition, occupiedCells: 1 });
      }
    }
    return { positioned, unpositionedParticipants, remoteVehicleParticipants, cameraTargets };
  }, [participants, participantIds, projectedSize]);

  useEffect(() => {
    if (hasFramedScene.current || !viewportSize.width || !viewportSize.height || !cameraTargets.length) return;
    hasFramedScene.current = true;
    setCamera(fitParticipantCamera(viewportSize, cameraTargets));
  }, [cameraTargets, viewportSize]);

  const visibleMap = useMemo(
    () => getVisibleSquareMap(viewportSize, camera),
    [camera, viewportSize],
  );
  const artView = useMemo(() => ({ ...visibleMap, viewport: viewportSize }), [visibleMap, viewportSize]);
  const dragId = tokenDragPreview && !tokenDragPreview.marker && !tokenDragPreview.remote ? tokenDragPreview.participantId : undefined;
  const draggedParticipant = dragId ? encounter.state.participants[dragId] : undefined;
  const draggedFootprint = draggedParticipant
    ? getTokenFootprint(projectedSize(draggedParticipant))
    : undefined;
  const { firstColumn, lastColumn, firstRow, lastRow } = visibleMap;
  const visibleParticipants = useMemo(() => {
    const visible = new Set<string>();
    for (const [id, { column, row, occupiedCells }] of positioned) {
      const cell = sharedGridDrags.get("participant:" + id) ?? { column, row };
      if (cell.column + occupiedCells - 1 >= firstColumn && cell.column <= lastColumn &&
          cell.row + occupiedCells - 1 >= firstRow && cell.row <= lastRow) visible.add(id);
    }
    if (dragId) visible.add(dragId);
    return visible;
  }, [positioned, firstColumn, lastColumn, firstRow, lastRow, dragId, sharedGridDrags]);

  const renderedParticipantIds = selectedId && !remoteDockActive && positioned.has(selectedId) && !visibleParticipants.has(selectedId)
    ? [...visibleParticipants, selectedId]
    : visibleParticipants;

  useEffect(() => {
    setDrafts(draftsFromEncounter(encounter));
  }, [encounter]);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;

    const updateViewport = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setViewportSize((current) => current.width === width && current.height === height ? current : { width, height });
    };
    updateViewport();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateViewport);
      observer.observe(element);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const selectParticipant = (participantId: string, remoteVehicle = false) => {
    if (artPointerOwnership.hasOwner()) return;
    groupUi.clearChoices();
    setVisual({ scope: selectionScope, id: participantId, kind: remoteVehicle ? "remote-vehicle" : "participant" });
  };

  const artImagesData = useMapArt<MapArtImage | MapArtImageManifest>(encounter.id, "image", !!mapArt);
  const artStrokesData = useMapArt<{ strokes: MapArtStroke[] }>(encounter.id, "drawing", !!mapArt);
  const textManifest = useTabletopTextManifest(encounter.id, currentUserId, !!mapArt);
  const artTextData = textManifest.data;
  const strokesById = useMemo(() => new Map(artStrokesData?.strokes.map((stroke) => [stroke.id, stroke])), [artStrokesData]);
  const layerInventory = useMemo(() => tabletopLayerInventory(encounter.state, artImages(artImagesData),
    artStrokesData?.strokes ?? [], artTextData?.texts ?? []), [encounter.state, artImagesData, artStrokesData, artTextData]);
  const readOnlyMarkerSelected = !isGm && selectedArt?.key.startsWith("marker:");
  const artExists = !!selectedArt && layerInventory.some(({ kind, id }) => kind + ":" + id === selectedArt.key);
  const artDockActive = artExists && !placingPiece && (canSelectMapArt || readOnlyMarkerSelected);
  const groupBoard = useMemo(() => ({
    encounter, images: artImages(artImagesData), strokes: artStrokesData?.strokes ?? [], texts: artTextData?.texts ?? [],
  }), [encounter, artImagesData, artStrokesData, artTextData]);
  const groupUi = useTabletopGroupInteraction(groupBoard, !!mapArt && encounter.status === "active",
    canSelectMapArt, artView, viewportRef, () => setVisual(undefined), selectionScope);
  const invalidVisual = !!visual && (!currentVisual ||
    (currentVisual.kind === "art" ? !artExists : !selectedId));
  useLayoutEffect(() => {
    if (!invalidVisual) return;
    const viewport = viewportRef.current;
    const focused = priorSelectionFocus.current;
    if (viewport && focused && !focused.isConnected && viewport.ownerDocument.activeElement === viewport.ownerDocument.body)
      viewport.focus({ preventScroll: true });
    priorSelectionFocus.current = null;
    setVisual(undefined);
  }, [invalidVisual]);

  function clearVisualSelection() {
    const viewport = viewportRef.current;
    if (viewport && viewport.ownerDocument.activeElement?.closest(selectionControls))
      viewport.focus({ preventScroll: true });
    setVisual(undefined);
    groupUi.clearChoices();
    setValidationError(null);
  }

  function selectArtwork(key: string) {
    groupUi.clearChoices();
    setVisual({ scope: selectionScope, kind: "art", id: key });
  }

  const groupArtScope = useMemo(() => ({
    offsets: groupUi.artOffsets, grouped: groupUi.grouped,
    ready: isLocalMode || encounter.status !== "active" || groupUi.groupSnapshotReady,
  }), [groupUi.artOffsets, groupUi.grouped, groupUi.groupSnapshotReady, isLocalMode, encounter.status]);

  function canPositionGridPiece(kind: "participant" | "remote-vehicle" | "marker", id: string) {
    return (!mapArt || groupArtScope.ready) && !groupUi.grouped.has(kind + ":" + id);
  }

  function projectGroupCell<T extends { column: number; row: number }>(kind: GroupMember["kind"], id: string, cell: T): T {
    const preview = groupUi.preview;
    if (!preview || preview.version !== encounter.version ||
        !preview.members.some((member) => member.kind === kind && member.id === id)) return cell;
    return { ...cell, column: cell.column + preview.offset.columns, row: cell.row + preview.offset.rows };
  }

  function memberFrame(key: string): CanvasGroupFrame | undefined {
    const member = groupUi.inventory.get(key);
    if (!member) return;
    const shift = groupUi.artOffsets.get(key);
    const offset = shift?.revision === member.revision ? shift.offset : undefined;
    const unit = isGroupArtKind(member.kind) ? 1 : MAP_CELL_FEET;
    const position = member.kind === "participant" || member.kind === "marker" || member.kind === "remote-vehicle"
      ? getPositionCell(member.position) : { column: member.position.x / unit, row: member.position.y / unit };
    const stroke = member.kind === "stroke" ? strokesById.get(member.id) : undefined;
    if (stroke) {
      const scale = visibleMap.cellSize;
      const ink = strokePaintGeometry(stroke, { ...strokeFrame(stroke),
        x: position.column + (offset?.columns ?? 0), y: position.row + (offset?.rows ?? 0) }, scale).frame;
      return { x: visibleMap.originX + ink.x * scale, y: visibleMap.originY + ink.y * scale,
        width: ink.width * scale, height: ink.height * scale };
    }
    const tokenSize = member.kind === "participant" ? positioned.get(member.id)?.occupiedCells ?? 1 : 1;
    const x = visibleMap.originX + (position.column + (offset?.columns ?? 0)) * visibleMap.cellSize;
    const y = visibleMap.originY + (position.row + (offset?.rows ?? 0)) * visibleMap.cellSize;
    const textSize = member.kind === "text" ? textSizes[member.id] : undefined;
    return { x, y,
      width: textSize?.width ?? (member.artSize?.width ?? tokenSize) * visibleMap.cellSize,
      height: textSize?.height ?? (member.artSize?.height ?? tokenSize) * visibleMap.cellSize };
  }

  const groupFrames = groupUi.groups.flatMap((group) => {
    const frames = group.members.flatMap((member) => memberFrame(groupMemberKey(member)) ?? []);
    if (frames.length !== group.members.length) return [];
    const x = Math.min(...frames.map((member) => member.x)) - 3;
    const y = Math.min(...frames.map((member) => member.y)) - 3;
    const right = Math.max(...frames.map((member) => member.x + member.width)) + 3;
    const bottom = Math.max(...frames.map((member) => member.y + member.height)) + 3;
    if (x > viewportSize.width || right < 0 || y > viewportSize.height || bottom < 0) return [];
    return [{ group, frame: { x, y, width: right - x, height: bottom - y } }];
  });
  const renderedWithGroups = new Set(renderedParticipantIds);
  for (const member of groupUi.preview?.members ?? []) {
    if (member.kind === "participant" && member.revision === encounter.version) renderedWithGroups.add(member.id);
  }

  const needLayerDetails = layersControl?.open || canvasPicker?.tableId === encounter.id || locatedLayer?.tableId === encounter.id;
  const layerRows = useMemo(() => {
    if (!needLayerDetails) return [];
    const images = new Map(artImages(artImagesData).map((art) => [art.id, art]));
    const texts = new Map(artTextData?.texts.map((art) => [art.id, art]));
    const assets = encounter.state.tabletopAssets;
    const markers = new Map(assets?.markers.map((marker) => [marker.id, marker]));
    const assetNames = new Map(assets?.library.map(({ id, label }) => [id, label]));
    const atCell = (position: EncounterPosition) => {
      const { column, row } = getPositionCell(position);
      return { column: column + 0.5, row: row + 0.5 };
    };
    const worldCenter = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) =>
      ({ column: x + width / 2, row: y + height / 2 });
    const descriptions: LayerDescription[] = [];
    for (const target of layerInventory) {
      switch (target.kind) {
        case "participant": {
          const participant = participants[target.id];
          const cell = positioned.get(target.id);
          if (!participant || !cell) break;
          const apparent = getSessionPersonalForm(encounter.session, target.id);
          descriptions.push({ ...target, typeLabel: participant.kind === "object" ? "Objeto criado" : "Token",
            label: apparent?.effectId === "morfar" ? apparent.alternateAppearance : participant.label,
            location: { column: cell.column + cell.occupiedCells / 2, row: cell.row + cell.occupiedCells / 2 } });
          break;
        }
        case "remote-vehicle": {
          const participant = participants[target.id];
          if (!participant?.vehiclePosition) break;
          const apparent = getSessionPersonalForm(encounter.session, target.id);
          descriptions.push({ ...target,
            // Vehicle labels may embed the unmasked driver's identity.
            label: apparent?.effectId === "morfar" ? undefined :
              participant.vehicleLabel ?? ("Veículo de " + participant.label),
            location: atCell(participant.vehiclePosition) });
          break;
        }
        case "marker": {
          const marker = markers.get(target.id);
          if (!marker) break;
          descriptions.push({ ...target, typeLabel: marker.kind === "note" ? "Post-it" : "Peça de cena",
            label: marker.kind === "note" ? marker.text : assetNames.get(marker.assetId), location: atCell(marker.position) });
          break;
        }
        case "image": {
          const art = images.get(target.id);
          if (art) descriptions.push({ ...target, location: worldCenter(imageFrame(art)) });
          break;
        }
        case "stroke": {
          const art = strokesById.get(target.id);
          if (art) descriptions.push({ ...target, location: worldCenter(strokePaintGeometry(art, strokeFrame(art), 1).frame) });
          break;
        }
        case "text": {
          const text = texts.get(target.id);
          if (text) descriptions.push({ ...target, label: text.text, location: { column: text.anchor.x, row: text.anchor.y } });
          break;
        }
      }
    }
    return describeLayerRows(descriptions);
  }, [artImagesData, artTextData, encounter.session, encounter.state.tabletopAssets, layerInventory, needLayerDetails, participants, positioned, strokesById]);
  const layerRowsByKey = useMemo(() => new Map(layerRows.map(row => [layerRowKey(row), row])), [layerRows]);
  const located = locatedLayer?.tableId === encounter.id ? layerRowsByKey.get(locatedLayer.key) : undefined;

  function openCanvasPicker(trigger: HTMLElement) {
    if (!canSelectMapArt || artPointerOwnership.hasOwner() || tokenDragRef.current || !viewportRef.current) return;
    pickerFocus.current = trigger;
    pickerTarget.current = null;
    setCanvasPicker({ tableId: encounter.id });
  }

  function locateCanvasObject(entry: CanvasListedEntry, readOnlyAllowed = false) {
    const viewport = viewportRef.current;
    if ((!readOnlyAllowed && !canSelectMapArt) || !viewport || placingPiece || activeMapTool ||
        artPointerOwnership.hasOwner() || tokenDragRef.current) return false;
    const current = layerRowsByKey.get(layerRowKey(entry));
    if (!current) return false;
    if (current.kind === "participant" || current.kind === "remote-vehicle") selectParticipant(current.id, current.kind === "remote-vehicle");
    else if (canSelectMapArt || current.kind === "marker") selectArtwork(layerRowKey(current));
    const { column, row } = current.location;
    const cameraX = visibleMap.originX + column * visibleMap.cellSize;
    const cameraY = visibleMap.originY + row * visibleMap.cellSize;
    const { width, height } = viewport.getBoundingClientRect();
    if (cameraX < 24 || cameraX > width - 24 || cameraY < 24 || cameraY > height - 24) {
      // Locate by panning only; keep zoom and all canonical scene positions.
      setCamera((previous) => ({ ...previous, offsetX: -column * BASE_CELL_SIZE * previous.zoom,
        offsetY: -row * BASE_CELL_SIZE * previous.zoom }));
    }
    setLocatedLayer({ tableId: encounter.id, key: layerRowKey(current) });
    return true;
  }

  function chooseCanvasObject(entry: CanvasListedEntry) {
    if (canvasPicker?.tableId !== encounter.id || !locateCanvasObject(entry)) return false;
    pickerTarget.current = { kind: entry.kind, id: entry.id };
    setCanvasPicker(undefined);
    if (settingsDock?.open) settingsDock.close();
    return true;
  }

  function focusCanvasEntry(entry: Pick<CanvasListedEntry, "kind" | "id">, fallback?: HTMLElement | null) {
    const viewport = viewportRef.current;
    if (viewport?.dataset.mapTable !== encounter.id) return;
    const mounted = canvasMountedEntries(viewport).find(({ kind, id }) => kind === entry.kind && id === entry.id);
    const artKey = layerRowKey(entry);
    const findDocked = () => actionDock && Array.from(actionDock.querySelectorAll<HTMLButtonElement>("button[data-map-art-action-key]"))
      .find((button) => button.dataset.mapArtActionKey === artKey && !button.disabled && button.tabIndex >= 0);
    const docked = findDocked();
    const focusable = (button: HTMLButtonElement | null | undefined) =>
      button && !button.disabled && button.tabIndex >= 0 ? button : undefined;
    const localAction = mounted?.element.querySelector<HTMLButtonElement>("button[data-card-actions-trigger], button[data-map-art-options]");
    const surface = mounted?.element.querySelector<HTMLButtonElement>("button[data-scene-marker-surface], button[data-map-art-select-control]");
    const positionedToken = entry.kind === "participant" || entry.kind === "remote-vehicle";
    const target = docked || (positionedToken ? mounted?.element : focusable(localAction) ?? focusable(surface))
      || (fallback?.isConnected ? fallback : viewport);
    target.focus({ preventScroll: true });
    if (!docked && !positionedToken && actionDock) {
      // The locator can dismiss before React mounts the selected object's HUD.
      // Keep an immediate keyboard target, then hand off only if focus stayed there.
      const doc = viewport.ownerDocument;
      let frames = 3;
      const handOff = () => {
        if (!viewport.isConnected || doc.activeElement !== target) return;
        const button = findDocked();
        if (button) button.focus({ preventScroll: true });
        else if (--frames > 0) doc.defaultView?.requestAnimationFrame(handOff);
      };
      doc.defaultView?.requestAnimationFrame(handOff);
    }
  }

  const isMapInteractionTarget = (target: EventTarget | null): boolean => {
    return (
      target instanceof Element &&
      Boolean(
        target.closest(
          '[data-encounter-token="true"], [data-map-control="true"], button, details',
        ),
      )
    );
  };

  const getPointerCell = (
    clientX: number,
    clientY: number,
  ): { column: number; row: number } | null => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || visibleMap.cellSize <= 0) return null;
    return {
      column: Math.floor(
        (clientX - rect.left - visibleMap.originX) / visibleMap.cellSize,
      ),
      row: Math.floor(
        (clientY - rect.top - visibleMap.originY) / visibleMap.cellSize,
      ),
    };
  };

  const sceneAssets = encounter.state.tabletopAssets;
  const sceneAssetLabels = useMemo(() => new Map(sceneAssets?.library.map((asset) => [asset.id, asset.label])), [sceneAssets?.library]);
  const savedObjectIds = useMemo(() => new Set(sceneAssets?.library.flatMap((asset) =>
    asset.kind === "object" ? [sceneObjectParticipantId(asset.id)] : [])), [sceneAssets?.library]);
  const sceneCommand = isGm ? tabletopPieces?.updateSceneAssets : undefined;
  const [sceneWrites, setSceneWrites] = useState(0);
  const trackSceneWrite = useCallback(async (command: TabletopSceneAssetCommand) => {
    if (!sceneCommand) return;
    setSceneWrites((count) => count + 1);
    try { await sceneCommand(command); }
    finally { setSceneWrites((count) => count - 1); }
  }, [sceneCommand]);
  const updateSceneAssets = sceneCommand ? trackSceneWrite : undefined;
  if (noteDraft && (!updateSceneAssets || noteDraft.tableId !== encounter.id || noteDraft.authorId !== currentUserId)) {
    setNoteDraft(undefined);
  }
  const validatePiecePlacement = (id: string, position: { x: number; y: number }) =>
    isNarrativePieceId(id)
      ? !isSceneMarkerPosition(position) ? "Posição fora da grade."
        : sceneAssets?.markers.some((marker) => marker.position.x === position.x && marker.position.y === position.y)
          ? "Esta casa já tem um marcador." : undefined
      : getTabletopPlacementError(encounter, position, id);

  const previewError = placingPiece && placementCell ? placingPiece.expectedVersion !== encounter.version
    ? "A mesa mudou. Selecione a peça novamente." : validatePiecePlacement(placingPiece.id, {
    x: placementCell.column * MAP_CELL_FEET, y: placementCell.row * MAP_CELL_FEET,
  }) : undefined;

  const knownFootprint = placingPiece !== undefined && (isNarrativePieceId(placingPiece.id) || Object.hasOwn(encounter.state.participants, placingPiece.id));
  const destinationStatus = placementCell && placingPiece ? getPieceDestinationStatus(knownFootprint, previewError) : undefined;

  function focusPiecePlacementReturn() {
    const workspace = viewportRef.current?.closest<HTMLElement>("[data-encounter-workspace]") ?? null;
    const mobileReturn = mobileControls && workspace?.querySelector<HTMLElement>('[data-tabletop-mobile-command="pieces"]');
    if (mobileReturn) focusTabletopControl(workspace, mobileReturn);
    else (trayReturnRef.current ?? viewportRef.current)?.focus({ preventScroll: true });
  }

  function clearPiecePlacement(restoreFocus = false) {
    const previousFocus = document.activeElement;
    setPlacingPiece(undefined);
    setPlacementCell(undefined);
    setPlacementError(undefined);
    if (restoreFocus || previousFocus === viewportRef.current) requestAnimationFrame(() => {
      if (document.activeElement === previousFocus || document.activeElement === document.body) {
        focusPiecePlacementReturn();
      }
    });
  }

  function cancelPiecePlacement() {
    if (placementPending.current) return;
    clearPiecePlacement(true);
  }

  function selectTablePiece(piece: TablePiece) {
    if (!isGm || isApplying || placementPending.current || noteDraft) return false;
    const rect = viewportRef.current?.getBoundingClientRect();
    const initial = rect && getPointerCell(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (!initial) return false;
    setPlacingPiece({ ...piece, expectedVersion: encounter.version });
    setPlacementCell(initial);
    setPlacementError(undefined);
    viewportRef.current?.focus();
    return true;
  }

  function submitPiecePlacement(pieceId: string, cell: { column: number; row: number }, expectedVersion = placingPiece?.expectedVersion) {
    if (!isGm || isApplying || !tabletopPieces || placementPending.current || noteDraft) return;
    const { column, row } = cell;
    const position = { x: column * MAP_CELL_FEET, y: row * MAP_CELL_FEET };
    if (column < visibleMap.firstColumn || column > visibleMap.lastColumn ||
        row < visibleMap.firstRow || row > visibleMap.lastRow || !isSafeCoordinate(position.x) || !isSafeCoordinate(position.y)) return;
    if (expectedVersion !== encounter.version) {
      setPlacementError("A mesa mudou. Selecione a peça novamente.");
      return;
    }
    const error = validatePiecePlacement(pieceId, position);
    if (error) {
      setPlacementError(error);
      return;
    }
    const color = pieceId.startsWith("note:") ? pieceId.slice(5) : undefined;
    if (updateSceneAssets && isNoteColor(color)) {
      flushSync(() => {
        clearPiecePlacement();
        if (mapArt?.tool) mapArt.stopTool();
        setNoteDraft({ tableId: encounter.id, authorId: currentUserId, expectedVersion, position, color,
          restoreFocus: focusPiecePlacementReturn });
      });
      return;
    }
    placementPending.current = true;
    setPlacingBusy(true);
    setPlacementError(undefined);
    void tabletopPieces.place(pieceId, position, Object.hasOwn(encounter.state.participants, pieceId), expectedVersion).then(() => {
      clearPiecePlacement();
      if (viewportRef.current?.isConnected) toast.success("Peça posicionada.");
    }, (error: unknown) => {
        setPlacementError(error instanceof Error ? error.message : "Não foi possível posicionar a peça.");
    }).finally(() => {
      placementPending.current = false;
      setPlacingBusy(false);
    });
  }

  const mapArtKey = (target: EventTarget | null) => target instanceof Element
    ? target.closest("[data-art-select-key]")?.getAttribute("data-art-select-key") ?? undefined
    : undefined;
  const isEmptyCanvasHit = (viewport: HTMLElement, hit: EventTarget | null | undefined) =>
    hit instanceof Element && viewport.contains(hit) && !isMapInteractionTarget(hit) &&
    !hit.closest('[data-art-select-key], form, input, select, textarea, a, [contenteditable], [role="menu"], [role="dialog"]') &&
    (hit === viewport || !!hit.closest("[data-map-grid]"));

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // A second touch must not turn a stationary primary contact into a tap.
    // Keep current camera handling unchanged.
    if (event.pointerType === "touch" && event.isPrimary === false && panRef.current) {
      panRef.current.multipleTouches = true;
    }
    if (isTabletopGroupTouch(event.nativeEvent) || event.isPrimary === false || artPointerOwnership.hasOwner() || activeMapTool || placingPiece || panRef.current || tokenDragRef.current || event.button !== 0 || isMapInteractionTarget(event.target)) return;
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: camera.offsetX,
      offsetY: camera.offsetY,
      artKey: canSelectMapArt ? mapArtKey(event.target) : undefined,
      emptyStart: isEmptyCanvasHit(event.currentTarget, event.target),
      multipleTouches: false,
      travelled: false,
    };
    setIsPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const beginGridDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    startCell: { column: number; row: number },
    target: CanvasGridTarget,
  ) => {
    if (isTabletopGroupTouch(event.nativeEvent) || event.isPrimary === false || artPointerOwnership.hasOwner() || activeMapTool || panRef.current ||
        tokenDragRef.current || isCurrentGridPreview(pendingGridDrop) || event.button !== 0 || !isAdministrator || isApplying || placingPiece) return false;
    event.preventDefault();
    event.stopPropagation();
    const preview = { ...target, column: startCell.column, row: startCell.row };
    const dragTarget: DragTarget = target.marker
      ? { kind: "marker", id: target.marker.id, revision: target.marker.version }
      : { kind: target.remote ? "remote-vehicle" : "participant", id: target.participantId, revision: target.version };
    const publisher = mapArt ? createTabletopDragPublisher(encounter.id, dragTarget) : undefined;
    tokenDragRef.current = {
      ...preview,
      pointerId: event.pointerId, captureTarget: event.currentTarget, startX: event.clientX, startY: event.clientY,
      publisher,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      tokenDragRef.current = null;
      return false;
    }
    if (publisher) setLocalGesture(publisher.gesture);
    setTokenDragPreview(preview);
    return true;
  };

  const handleTokenPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    participantId: string,
    remote = false,
  ) => {
    const participant = encounter.state.participants[participantId];
    if (!participant || (remote ? participant.vehiclePositionLocked : participant.positionLocked)) return;
    const position = remote ? participant.vehiclePosition : participant.position;
    const start = position ? getPositionCell(position) : getPointerCell(event.clientX, event.clientY);
    if (start && beginGridDrag(event, start, { participantId, remote, tableId: encounter.id, version: encounter.version }))
      selectParticipant(participantId, remote);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tokenDrag = tokenDragRef.current;
    if (tokenDrag?.pointerId === event.pointerId) {
      event.preventDefault();
      const nextCell = getPointerCell(event.clientX, event.clientY);
      if (
        !nextCell ||
        (nextCell.column === tokenDrag.column && nextCell.row === tokenDrag.row)
      ) {
        return;
      }
      tokenDrag.column = nextCell.column;
      tokenDrag.row = nextCell.row;
      tokenDrag.publisher?.move({ x: nextCell.column * MAP_CELL_FEET, y: nextCell.row * MAP_CELL_FEET });
      setTokenDragPreview({
        ...(tokenDrag.marker ? { marker: tokenDrag.marker } : { participantId: tokenDrag.participantId, remote: tokenDrag.remote, tableId: tokenDrag.tableId, version: tokenDrag.version }),
        column: nextCell.column,
        row: nextCell.row,
      });
      return;
    }

    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) >= 4) pan.travelled = true;
    if (pan.artKey && !pan.travelled) return;
    pendingPan.current = {
      offsetX: pan.offsetX + event.clientX - pan.startX,
      offsetY: pan.offsetY + event.clientY - pan.startY,
    };
    if (panFrame.current === null) {
      panFrame.current = requestAnimationFrame(() => {
        panFrame.current = null;
        flushPan();
      });
    }
  };


  const clearTokenDrag = useCallback((pointerId: number, dropping = false): ActiveTokenDrag | null => {
    const tokenDrag = tokenDragRef.current;
    if (!tokenDrag || tokenDrag.pointerId !== pointerId) return null;
    tokenDragRef.current = null;
    if (!dropping) tokenDrag.publisher?.cancel();
    setTokenDragPreview(null);
    if (tokenDrag.captureTarget.hasPointerCapture(pointerId)) {
      tokenDrag.captureTarget.releasePointerCapture(pointerId);
    }
    return tokenDrag;
  }, []);

  const stopPanning = useCallback((pointerId: number) => {
    if (panRef.current?.pointerId !== pointerId) return;
    panRef.current = null;
    if (panFrame.current !== null) cancelAnimationFrame(panFrame.current);
    panFrame.current = null;
    flushPan();
    setIsPanning(false);
    const viewport = viewportRef.current;
    if (viewport?.hasPointerCapture(pointerId)) {
      viewport.releasePointerCapture(pointerId);
    }
  }, [flushPan]);

  useEffect(() => {
    function cancelMapDrag() {
      if (panRef.current) stopPanning(panRef.current.pointerId);
      if (tokenDragRef.current) clearTokenDrag(tokenDragRef.current.pointerId);
      cancelPendingGridDrop();
    }
    if (activeMapTool || !isAdministrator) cancelMapDrag();
    function cancelDragOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || (!tokenDragRef.current && !cancelPendingGridDrop())) return;
      event.preventDefault();
      event.stopPropagation();
      if (tokenDragRef.current) clearTokenDrag(tokenDragRef.current.pointerId);
    }
    window.addEventListener("blur", cancelMapDrag);
    window.addEventListener("offline", cancelMapDrag);
    window.addEventListener("keydown", cancelDragOnEscape, true);
    return () => {
      window.removeEventListener("blur", cancelMapDrag);
      window.removeEventListener("offline", cancelMapDrag);
      window.removeEventListener("keydown", cancelDragOnEscape, true);
    };
  }, [activeMapTool, cancelPendingGridDrop, clearTokenDrag, stopPanning, isAdministrator]);

  function confirmGridDrop(drag: ActiveTokenDrag, cell: { column: number; row: number }, commit: () => Promise<unknown>) {
    if (gridDropTimer.current !== null) clearTimeout(gridDropTimer.current);
    const target = drag.marker
      ? { marker: drag.marker }
      : { participantId: drag.participantId, remote: drag.remote, tableId: drag.tableId, version: drag.version };
    const pending: TokenDragPreview = { ...target, ...cell };
    setPendingGridDrop(pending);
    setMarkerMoveError(undefined);
    const tableId = drag.marker ? drag.marker.tableId : drag.tableId;
    const fence = createDropFence(drag.publisher, { x: cell.column * MAP_CELL_FEET, y: cell.row * MAP_CELL_FEET });
    gridDropFence.current = fence;
    const expire = () => {
      setPendingGridDrop((current) => current === pending ? null : current);
    };
    gridDropTimer.current = setTimeout(() => { fence.cancel(); expire(); }, GRID_DROP_CONFIRM_TIMEOUT_MS);
    setGridWrites((count) => count + 1);
    void fence.commit(commit).then((committed) => { if (!committed) expire(); }).catch((error: unknown) => {
      expire();
      setMarkerMoveError({ tableId, label: error instanceof Error ? error.message : "Não foi possível mover a peça." });
    }).finally(() => {
      setGridWrites((count) => count - 1);
      if (gridDropFence.current === fence) gridDropFence.current = null;
    });
  }

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const tokenDrag = clearTokenDrag(event.pointerId, true);
    if (tokenDrag) {
      event.preventDefault();
      const viewport = viewportRef.current;
      const hit = viewport?.ownerDocument.elementFromPoint(event.clientX, event.clientY);
      const cell = getPointerCell(event.clientX, event.clientY);
      // Clicking a piece selects it. Only commit an actual drop on the map,
      // not a release over the piece tray, another control, or outside the board.
      if (!viewport || !isCanvasObjectDropSurface(viewport, hit) || !cell ||
          Math.hypot(event.clientX - tokenDrag.startX, event.clientY - tokenDrag.startY) < 4) { tokenDrag.publisher?.cancel(); return; }
      const nextX = cell.column * MAP_CELL_FEET;
      const nextY = cell.row * MAP_CELL_FEET;
      if (tokenDrag.marker) {
        const { id, tableId, version } = tokenDrag.marker;
        if (!updateSceneAssets || markerMovePending.current || tableId !== encounter.id) { tokenDrag.publisher?.cancel(); return; }
        if (version !== encounter.version) { tokenDrag.publisher?.cancel(); setMarkerMoveError({ tableId, label: "A cena mudou. Selecione a peça novamente." }); return; }
        const marker = sceneAssets?.markers.find((entry) => entry.id === id);
        if (!marker || marker.positionLocked || (marker.position.x === nextX && marker.position.y === nextY)) { tokenDrag.publisher?.cancel(); return; }
        confirmGridDrop(tokenDrag, cell, async () => {
          markerMovePending.current = true;
          try {
            await updateSceneAssets({ type: "move-scene-marker", markerId: id, expectedVersion: version, position: { x: nextX, y: nextY } });
            if (viewportRef.current?.isConnected) {
              if (mobileControls) setMobileMovementReceipt((receipt) => receipt + 1);
              else toast.success("Posição atualizada.");
            }
          } finally { markerMovePending.current = false; }
        });
        return;
      }
      if (tokenDrag.tableId !== encounter.id) { tokenDrag.publisher?.cancel(); return; }
      if (tokenDrag.version !== encounter.version) { tokenDrag.publisher?.cancel(); setMarkerMoveError({ tableId: tokenDrag.tableId, label: "A mesa mudou. Selecione a peça novamente." }); return; }
      const participant = encounter.state.participants[tokenDrag.participantId];
      const previousPosition = tokenDrag.remote ? participant?.vehiclePosition : participant?.position;
      if (
        participant && isAdministrator && isSafeCoordinate(nextX) && isSafeCoordinate(nextY) &&
        !(tokenDrag.remote ? participant.vehiclePositionLocked : participant.positionLocked) &&
        (tokenDrag.remote || !isCreatedObjectParticipant(encounter.state, participant.id)) &&
        (!previousPosition ||
          getPositionCell(previousPosition).column !== cell.column ||
          getPositionCell(previousPosition).row !== cell.row)
      ) {
        const event = { type: tokenDrag.remote ? "set-vehicle-position" as const : "set-position" as const,
          participantId: tokenDrag.participantId, position: { x: nextX, y: nextY }, expectedVersion: tokenDrag.version };
        confirmGridDrop(tokenDrag, cell, async () => {
          if (!onConfirmCanvasPosition) return onApplyEvent(event);
          const updated = await onConfirmCanvasPosition(event);
          const moved = updated?.state.participants[event.participantId];
          const confirmed = tokenDrag.remote ? moved?.vehiclePosition : moved?.position;
          if (confirmed?.x !== nextX || confirmed.y !== nextY) throw new Error("A posição não foi confirmada pela mesa.");
        });
      } else tokenDrag.publisher?.cancel();
      return;
    }
    const pan = panRef.current;
    if (pan?.pointerId === event.pointerId && !pan.travelled && !pan.multipleTouches &&
        Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) < 4) {
      const viewport = viewportRef.current;
      const hit = viewport?.ownerDocument.elementFromPoint(event.clientX, event.clientY);
      const key = canSelectMapArt && viewport?.contains(hit ?? null) ? mapArtKey(hit ?? null) : undefined;
      const empty = viewport && pan.emptyStart && isEmptyCanvasHit(viewport, hit);
      const touchStroke = canSelectMapArt && empty && viewport && groupArtScope.ready && event.pointerType === "touch" &&
        !groupUi.multi && !groupUi.keys.length && !groupUi.selected
        ? nearbyExposedStroke(viewport, event.clientX, event.clientY) : undefined;
      if (touchStroke && groupUi.selectGroupForMember(touchStroke)) {
        stopPanning(event.pointerId);
        return;
      }
      const ungroupedStroke = touchStroke && !groupUi.grouped.has(touchStroke) ? touchStroke : undefined;
      const chosen = key && key === pan.artKey ? key : ungroupedStroke;
      if (chosen) selectArtwork(chosen);
      else if (empty) clearVisualSelection();
    }
    stopPanning(event.pointerId);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (clearTokenDrag(event.pointerId)) {
      event.preventDefault();
      return;
    }
    stopPanning(event.pointerId);
  };

  const handleWheel = useCallback((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    if (activeMapTool || artPointerOwnership.hasOwner() || tokenDragRef.current) {
      event.preventDefault();
      return;
    }
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || event.deltaY === 0) return;
    event.preventDefault();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    flushPan();
    setCamera((current) => {
      const nextZoom = clamp(
        current.zoom * (event.deltaY > 0 ? 0.9 : 1.1),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      const worldX =
        (pointerX - rect.width / 2 - current.offsetX) /
        (BASE_CELL_SIZE * current.zoom);
      const worldY =
        (pointerY - rect.height / 2 - current.offsetY) /
        (BASE_CELL_SIZE * current.zoom);
      return {
        zoom: nextZoom,
        offsetX: pointerX - rect.width / 2 - worldX * BASE_CELL_SIZE * nextZoom,
        offsetY:
          pointerY - rect.height / 2 - worldY * BASE_CELL_SIZE * nextZoom,
      };
    });
  }, [activeMapTool, artPointerOwnership, flushPan]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  const resetCamera = () => {
    flushPan();
    hasFramedScene.current = true;
    setCamera(fitParticipantCamera(viewportSize, cameraTargets));
  };

  const zoomBy = (factor: number) => {
    flushPan();
    setCamera((current) => ({
      ...current,
      zoom: clamp(current.zoom * factor, MIN_ZOOM, MAX_ZOOM),
    }));
  };

  const handleMapKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (noteDraft && event.target === event.currentTarget && event.key === "Escape") {
      event.preventDefault();
      cancelNoteDraft.current?.();
      return;
    }
    if (event.key === "Escape" && tokenDragRef.current) {
      event.preventDefault();
      clearTokenDrag(tokenDragRef.current.pointerId);
      return;
    }
    if (event.key === "Escape" && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !activeMapTool &&
        !artPointerOwnership.hasOwner() && !noteDraft && !placingPiece &&
        (selectedId || artDockActive || groupUi.selected || groupUi.keys.length)) {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest('[role="menu"],[role="dialog"],[role="alertdialog"],input,select,textarea,[contenteditable]')) {
        event.preventDefault();
        const fromSelectionControl = target?.closest(selectionControls);
        if (fromSelectionControl || groupUi.selected) event.currentTarget.focus({ preventScroll: true });
        clearVisualSelection();
        return;
      }
    }
    if (
      activeMapTool || artPointerOwnership.hasOwner() ||
      event.target !== event.currentTarget ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    if (placingPiece && placementCell) {
      if (event.key === "Escape") { event.preventDefault(); cancelPiecePlacement(); return; }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        submitPiecePlacement(placingPiece.id, placementCell);
        return;
      }
      if (placementPending.current) return;
      const offsets: Record<string, readonly [number, number]> = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      };
      const offset = offsets[event.key];
      if (offset) {
        event.preventDefault();
        const column = placementCell.column + offset[0];
        const row = placementCell.row + offset[1];
        if (column >= visibleMap.firstColumn && column <= visibleMap.lastColumn &&
            row >= visibleMap.firstRow && row <= visibleMap.lastRow)
          setPlacementCell({ column, row });
      }
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      resetCamera();
      return;
    }
    const offsets: Record<string, readonly [number, number]> = {
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    flushPan();
    setCamera((current) => ({
      ...current,
      offsetX: current.offsetX + offset[0] * BASE_CELL_SIZE * current.zoom,
      offsetY: current.offsetY + offset[1] * BASE_CELL_SIZE * current.zoom,
    }));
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

  const moveParticipant = (participantId: string, x: number, y: number, expectedVersion?: number) => {
    if (
      !isAdministrator ||
      isApplying ||
      !participantIds.includes(participantId) ||
      participants[participantId]?.positionLocked ||
      isCreatedObjectParticipant(encounter.state, participantId) ||
      !isSafeCoordinate(x) ||
      !isSafeCoordinate(y)
    ) {
      return;
    }
    updateDraft(participantId, "x", String(x));
    updateDraft(participantId, "y", String(y));
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: { x, y },
      ...(expectedVersion === undefined ? {} : { expectedVersion }),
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
    moveParticipant(participantId, x, y, encounter.version);
  };

  const teleportToDraft = (participantId: string, extended = false) => {
    if (
      !isAdministrator ||
      currentUserId !== encounter.adminId ||
      isApplying ||
      !encounter.state.started ||
      encounter.state.activeParticipantId !== participantId
    )
      return;
    const draft = drafts[participantId];
    const x = parseSafeCoordinate(draft?.x.trim() ?? "");
    const y = parseSafeCoordinate(draft?.y.trim() ?? "");
    if (x === null || y === null) {
      setValidationError("Informe o destino do Teleporte em pés.");
      return;
    }
    if (
      !window.confirm(
        "Confirma que o personagem está no solo, conhece bem ou percebe com precisão o destino livre no mesmo plano e não leva passageiros nem carga adicional?",
      )
    )
      return;
    setValidationError(null);
    void onApplyEvent({
      type: "teleport",
      participantId,
      position: { x, y },
      expectedVersion: encounter.version,
      gmConfirmedTeleportDestination: true,
      ...(extended ? { mode: "extended" } : {}),
    });
  };

  const leapToDraft = (participantId: string) => {
    if (
      !isAdministrator ||
      currentUserId !== encounter.adminId ||
      isApplying ||
      !encounter.state.started ||
      encounter.state.activeParticipantId !== participantId
    )
      return;
    const draft = drafts[participantId];
    const x = parseSafeCoordinate(draft?.x.trim() ?? "");
    const y = parseSafeCoordinate(draft?.y.trim() ?? "");
    if (x === null || y === null) {
      setValidationError("Informe o destino do Salto em pés.");
      return;
    }
    if (
      !window.confirm(
        "Confirma que o personagem está em pé e que este é um salto com trajeto e aterrissagem livres, sem permanecer no ar?",
      )
    )
      return;
    setValidationError(null);
    void onApplyEvent({
      type: "leap",
      participantId,
      position: { x, y },
      expectedVersion: encounter.version,
      gmConfirmedGroundedPath: true,
    });
  };

  const clearPosition = (participantId: string) => {
    if (!isAdministrator || isApplying || isCreatedObjectParticipant(encounter.state, participantId)) return;
    setValidationError(null);
    void onApplyEvent({
      type: "set-position",
      participantId,
      position: null,
    });
  };

  const saveVehiclePosition = (
    event: FormEvent<HTMLFormElement>,
    participantId: string,
  ) => {
    event.preventDefault();
    if (participants[participantId]?.vehiclePositionLocked) return;
    const form = new FormData(event.currentTarget);
    const x = parseSafeCoordinate(String(form.get("vehicleX") ?? ""));
    const y = parseSafeCoordinate(String(form.get("vehicleY") ?? ""));
    if (x === null || y === null) {
      setValidationError(
        "Informe coordenadas inteiras e seguras para a posição do veículo.",
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "set-vehicle-position",
      participantId,
      position: { x, y },
      expectedVersion: encounter.version,
    });
  };

  const clearVehiclePosition = (participantId: string) => {
    if (!isAdministrator || isApplying || participants[participantId]?.vehiclePositionLocked) return;
    setValidationError(null);
    void onApplyEvent({
      type: "set-vehicle-position",
      participantId,
      position: null,
      expectedVersion: encounter.version,
    });
  };

  const changeParticipantSize = (delta: -1 | 1) => {
    if (
      !isAdministrator ||
      isApplying ||
      !selectedParticipant ||
      selectedHasActiveSize ||
      selectedSizeRank === null
    ) {
      return;
    }
    const nextSizeRank = selectedSizeRank + delta;
    if (
      nextSizeRank < MIN_SUPPORTED_CHARACTER_SIZE_RANK ||
      nextSizeRank > MAX_SUPPORTED_CHARACTER_SIZE_RANK
    ) {
      setValidationError(
        `O rank de tamanho deve ficar entre ${MIN_SUPPORTED_CHARACTER_SIZE_RANK} e ${MAX_SUPPORTED_CHARACTER_SIZE_RANK}.`,
      );
      return;
    }
    setValidationError(null);
    void onApplyEvent({
      type: "set-size-rank",
      participantId: selectedParticipant.id,
      sizeRank: nextSizeRank,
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
    if (!isAdministrator || isApplying) return;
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
    if (!isAdministrator || isApplying) return;
    setValidationError(null);
    void onApplyEvent({
      type: "remove-perception-blocker",
      participantId,
      sense,
    });
  };

  const tokenProps = (
    participant: EncounterParticipant,
    cellSize = BASE_CELL_SIZE,
  ) => {
    const sessionParticipant = encounter.session?.participants[participant.id];
    const allowHeroPointRecovery =
      currentUserId.length > 0 &&
      participant.kind !== "object" &&
      getEncounterParticipantUserId(participant) === currentUserId &&
      sessionParticipant !== undefined &&
      sessionParticipant.kind !== "object" &&
      (sessionParticipant.heroPoints ?? 1) > 0 &&
      sessionParticipant.conditions.some((condition) =>
        isHeroPointRecoverableConditionId(condition.conditionId),
      );

    const activeId = encounter.state.activeParticipantId;
    const actor = activeId ? encounter.state.participants[activeId] : undefined;
    const canTargetFromPerspective = onOpenAction && !isApplying && encounter.state.started && activeId &&
      perspectiveId === activeId &&
      !!actor?.characterId && !!participant.characterId &&
      participant.kind !== "object" && !participant.vehicleProfile &&
      encounter.session?.participants[participant.id]?.kind === "character" &&
      getSessionActionRestriction(encounter.session, activeId) !== "stunned" &&
      (encounter.state.actionsByParticipant[activeId]?.standard ?? 0) > 0;
    const canTarget = canTargetFromPerspective && eligibleTurnActor === activeId;
    const socialActions: CardAction[] = [];
    if (onOpenAction && encounter.tabletop && canTargetFromPerspective && activeId && maneuverTurnActor === activeId && activeId !== participant.id &&
        !encounter.state.interposeWindow) {
      const socialChoices = ["feint-target", ...(allowDemoralize ? ["demoralize-target" as const] : []),
        ...(canOpenMapGrab(encounter, activeId, participant.id) ? ["grab-target" as const] : [])] as const;
      for (const id of socialChoices) socialActions.push({
        id, label: ENCOUNTER_ACTION_PANEL_LABELS[id], icon: Hand,
        onSelect: () => { selectParticipant(participant.id); onOpenAction(id, participant.id, undefined, activeId); },
      });
    }
    const form = getSessionPersonalForm(encounter.session, participant.id);
    return {
      participant: {
        ...participant, sizeRank: projectedSize(participant),
        ...(form?.effectId === "morfar" ? { label: form.alternateAppearance } : {}),
      },
      cellSize,
      isSelected: !artDockActive && !remoteDockActive && !groupUi.selected && selectedId === participant.id,
      isApplying,
      canDrag: isGm && !participant.positionLocked && !isCreatedObjectParticipant(encounter.state, participant.id),
      lockedByCreate: isGm && isCreatedObjectParticipant(encounter.state, participant.id),
      ...(isGm && encounter.adminId === currentUserId && isCreatedObjectParticipant(encounter.state, participant.id) &&
        encounter.state.started && activeId && participants[activeId]?.characterId && onOpenAction ? {
          onMoveCreatedObject: () => onOpenAction("move-created-object", participant.id, undefined, activeId),
        } : {}),
      isOwn: isOwn(participant),
      isPerspective: perspectiveId === participant.id,
      perspectiveLabel: perspective?.label,
      socialActions,
      ...(controlledSheets.includes(participant.id) && perspectiveId !== participant.id ? {
        onChoosePerspective: () => chooseOwnPerspective(participant.id),
      } : {}),
      ...(crossAccountCandidate(participant) && perspectiveId !== participant.id ? {
        onInspectPerspective: (open: boolean) => inspectPerspective(participant.id, open),
        checkingPerspective: menuId !== participant.id || menuPermission?.key !== menuKey,
        ...(menuId === participant.id && menuPermission?.key === menuKey && menuPermission?.allowed ? {
          onChoosePerspective: () => void chooseCrossPerspective(participant.id),
        } : {}),
      } : {}),
      canUseGmTools: Boolean(onOpenAction && isGm && participant.kind !== "object" &&
        sessionParticipant?.kind === "character"),
      attackChoices: canTarget && activeId !== participant.id
        ? listTokenAttackChoices(conditionAttackOptions, activeId, participant.id).map(({ action, power }) => ({
          id: power ? action + conditionAttackKey(power) : "attack-damage",
          label: power ? `${power.label} · ${ENCOUNTER_ACTION_PANEL_LABELS[action]}` : "Dano",
          icon: Swords,
          onSelect: () => {
            selectParticipant(participant.id);
            if (power) onOpenAction?.(action, participant.id, undefined, activeId, conditionAttackKey(power));
            else onOpenAction?.(action, participant.id, undefined, activeId);
          },
        }))
        : [],
      allowHeroPointRecovery,
      allowVehicleMove: !participant.positionLocked && participant.vehicleControlMode !== "remote" && canMoveVehicle(participant),
      ...(isGm && encounter.tabletop && participant.position ? { onTogglePositionLock: () => void onApplyEvent({
        type: "set-position-lock", participantId: participant.id, anchor: "token", locked: !participant.positionLocked, expectedVersion: encounter.version,
      }) } : {}),
      isDragging: !tokenDragPreview?.marker && !tokenDragPreview?.remote && tokenDragPreview?.participantId === participant.id,
      onSelect: () => selectParticipant(participant.id),
      ...(onConfirmCanvasPosition && isGm && participant.position && !participant.positionLocked &&
        !participant.ridingVehicleParticipantId && !isCreatedObjectParticipant(encounter.state, participant.id) &&
        canPositionGridPiece("participant", participant.id) ? {
        positionMove: {
          position: participant.position, step: MAP_CELL_FEET, version: encounter.version,
          restoreFocus: () => focusCanvasEntry({ kind: "participant", id: participant.id }),
          commit: async (position: EncounterPosition, expectedVersion: number) => {
            if (!isSafeCoordinate(position.x) || !isSafeCoordinate(position.y)) throw new Error("Posição fora do mapa.");
            const updated = await onConfirmCanvasPosition({ type: "set-position", participantId: participant.id, position, expectedVersion });
            const applied = updated?.state.participants[participant.id]?.position;
            if (!applied || applied.x !== position.x || applied.y !== position.y)
              throw new Error("A posição não foi confirmada pela mesa.");
          },
        },
      } : {}),
      ...(isGm && onChangeTabletopCombatMembership && encounter.tabletop && encounter.state.started &&
          !encounter.state.standaloneAdventure?.paused && participant.position &&
          (!participant.sceneOnly || participant.combatWithdrawn || participant.initiativeProfile) &&
          participant.kind !== "object" && sessionParticipant?.kind === "character" ? {
        combatMembershipAction: {
          id: "combat-membership", badge: "Só GM", icon: Swords, disabled: combatMembershipBusy || isApplying,
          label: participant.sceneOnly ? "Adicionar ao combate" : "Remover do combate",
          onSelect: () => void changeCombatMembership({
            type: participant.sceneOnly ? "join-combat" : "leave-combat",
            participantId: participant.id, expectedVersion: encounter.version,
          }),
        },
      } : {}),
      ...(isGm && onRemoveTabletopPiece && participant.position && !isCreatedObjectParticipant(encounter.state, participant.id) ? {
        onRemovePiece: () => {
          removalFocus.current = Array.from(viewportRef.current?.querySelectorAll<HTMLElement>("[data-encounter-participant-id]") ?? [])
            .find((token) => token.dataset.encounterParticipantId === participant.id) ?? null;
          setRemovalError("");
          setRemovalNotice("");
          setRemoval({ id: participant.id, label: form?.effectId === "morfar" ? form.alternateAppearance : participant.label, version: encounter.version, tableId: encounter.id });
        },
      } : {}),
      ...(isGm && encounter.session?.participants[participant.id]?.conditions.some(
        ({ conditionId }) => isAsleepCondition(conditionId),
      ) ? { onWakeHearing: () => onOpenAction?.("wake-hearing", participant.id) } : {}),
      ...(onOpenAction && !isApplying && activeId && maneuverTurnActor === activeId && perspectiveId === activeId &&
          encounter.tabletop && canOpenMapSceneObject(encounter, activeId, participant.id) ? { onCloseObjectTarget: () => {
        selectParticipant(participant.id);
        onOpenAction?.("scene-object-close", participant.id, undefined, activeId);
      } } : {}),
      ...(onOpenAction && !isApplying && activeId && maneuverTurnActor === activeId && perspectiveId === activeId &&
          encounter.tabletop && canOpenMapAid(encounter, activeId, participant.id) ? { onAidTarget: () => {
        selectParticipant(participant.id);
        onOpenAction?.("aid", participant.id, undefined, activeId);
      } } : {}),
      ...(encounter.tabletop && onOpenAction && !isApplying && activeId && maneuverTurnActor === activeId && perspectiveId === activeId &&
          canOpenMapTrip(encounter, activeId, participant.id) ? { onTripTarget: () => {
        selectParticipant(participant.id);
        onOpenAction?.("trip", participant.id, undefined, activeId);
      } } : {}),
      ...(onOpenAction && !isApplying && activeId && maneuverTurnActor === activeId && perspectiveId === activeId &&
          canOpenMapFinishing(encounter, activeId, participant.id) ? { onFinishTarget: () => {
        selectParticipant(participant.id);
        onOpenAction?.("finishing", participant.id, undefined, activeId);
      } } : {}),
      ...(canTarget && ordinaryCureTargetIds?.has(participant.id) ? { onCureTarget: () => {
        selectParticipant(participant.id);
        onOpenAction?.("cure", participant.id, undefined, activeId);
      } } : {}),
      onOpenAction: (action: EncounterActionPanel) => {
        selectParticipant(participant.id);
        if (action === "vehicle-move") onOpenAction?.(action, participant.id, undefined, participant.id);
        else onOpenAction?.(action, participant.id);
      },
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        if (!isCreatedObjectParticipant(encounter.state, participant.id))
          handleTokenPointerDown(event, participant.id);
      },
    };
  };

  const hasLockedMarker = sceneAssets?.markers.some((marker) => marker.positionLocked) ?? false;
  useLayoutEffect(() => {
    // There is at most one selected object action. Read it once for the stage,
    // not once per marker, after selection and projected positions are painted.
    const viewport = viewportRef.current;
    const action = hasLockedMarker && embeddedMarkerActions
      ? viewport?.querySelector('[data-canvas-menu-button="object"]')
      : null;
    const current = action?.getBoundingClientRect();
    const origin = current ? viewport?.getBoundingClientRect() : undefined;
    const bounds = current && origin && current.width > 0 && current.height > 0
      ? { left: current.left - origin.left, right: current.right - origin.left,
        top: current.top - origin.top, bottom: current.bottom - origin.top }
      : undefined;
    setMarkerActionBounds((previous) =>
      bounds?.left === previous?.left && bounds?.right === previous?.right &&
      bounds?.top === previous?.top && bounds?.bottom === previous?.bottom
        ? previous : bounds);
  }, [hasLockedMarker, embeddedMarkerActions, selectedArt, selectedId, artDockActive,
    remoteDockActive, groupUi.selected, visibleMap, viewportSize, actionDock,
    tokenDragPreview, sharedGridDrags, textSizes, artImagesData, artStrokesData,
    artTextData, encounter.version, sceneAssets]);

  const orderedLayers = encounter.tabletop && !!mapArt;
  const gridStyle = {
    backgroundImage: "linear-gradient(to right, rgba(100,116,139,0.32) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.32) 1px, transparent 1px)",
    backgroundSize: visibleMap.cellSize + "px " + visibleMap.cellSize + "px",
    backgroundPosition: visibleMap.originX + "px " + visibleMap.originY + "px",
  };
  const backdrop = mapArt && <MapArtBackdrop snapshot={{ data: artImagesData }} tableId={encounter.id} view={artView} editing={canSelectMapArt} pointerOwnership={artPointerOwnership}
    selected={selectedArt?.table === encounter.id && selectedArt.key.startsWith("image:") ? selectedArt.key.slice(6) : undefined}
    select={(id) => selectArtwork("image:" + id)} />;
  const draftMarker = noteDraft?.original
    ? sceneAssets?.markers.find((entry) => entry.id === noteDraft.original?.id)
    : undefined;
  const noteEditor = noteDraft && updateSceneAssets && noteDraft.tableId === encounter.id &&
    noteDraft.authorId === currentUserId && <TabletopSceneNoteEditor
      key={noteDraft.original?.id ?? `new:${noteDraft.position.x}:${noteDraft.position.y}:${noteDraft.expectedVersion}`}
      draft={noteDraft} view={artView}
      anchor={{ x: noteDraft.position.x / MAP_CELL_FEET, y: noteDraft.position.y / MAP_CELL_FEET }}
      mapPlane={interactiveLayer} stale={noteDraft.expectedVersion !== encounter.version ||
        (!!noteDraft.original && (!draftMarker || draftMarker.kind !== "note" || !!draftMarker.positionLocked))}
      close={() => setNoteDraft(undefined)} commit={updateSceneAssets} cancelRef={cancelNoteDraft} />;
  const notePlane = interactiveLayer?.closest("[data-encounter-workspace]") ?? interactiveLayer;
  const map = (
    <CanvasObjectMenuScope tableId={encounter.id} showObjectActionButtons={showObjectActionButtons}
      disabled={!!activeMapTool || !!noteDraft || !!placingPiece}
      beforeOpen={({ kind, contact }) => {
        if (activeMapTool || noteDraft || placingPiece ||
          viewportRef.current?.closest("[data-encounter-workspace]")?.querySelector("[data-map-text-editor][data-map-text-active]")) return false;
        if (kind === "hold" && contact) {
          if (tokenDragRef.current?.pointerId === contact.id) clearTokenDrag(contact.id);
          if (panRef.current?.pointerId === contact.id) stopPanning(contact.id);
          return !tokenDragRef.current && !panRef.current && groupUi.prepareMenu(contact.id);
        }
        return !tokenDragRef.current && !panRef.current && !artPointerOwnership.hasOwner() && groupUi.prepareMenu();
      }}>
    <div
      className="relative h-full min-h-0 w-full overflow-hidden bg-slate-950 text-slate-100"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {canSelectMapArt && canvasPicker?.tableId === encounter.id && <CanvasObjectPicker entries={layerRows}
        close={() => setCanvasPicker(undefined)} choose={chooseCanvasObject} restoreFocus={() => {
          const target = pickerTarget.current;
          const anchor = pickerFocus.current;
          pickerTarget.current = null;
          if (target) focusCanvasEntry(target);
          else (anchor?.isConnected ? anchor : viewportRef.current)?.focus({ preventScroll: true });
        }} />}
      <p role="status" className="sr-only">{removalNotice}</p>
      {mobileControls && <p role="status" className="sr-only">
        {mobileMovementReceipt > 0 && <span key={mobileMovementReceipt}>Posição atualizada.</span>}
      </p>}
      {combatMembershipFeedback?.tableId === encounter.id && <p role={combatMembershipFeedback.error ? "alert" : "status"}
        className="absolute bottom-20 left-3 z-40 max-w-[70%] rounded-md border bg-background p-2 text-sm">
        {combatMembershipFeedback.label}
      </p>}
      {markerMoveError?.tableId === encounter.id && <p role="alert" className="absolute bottom-20 left-3 z-40 max-w-[70%] rounded-md border bg-background p-2 text-sm">{markerMoveError.label}</p>}
      <AlertDialog open={removal !== undefined} onOpenChange={(open) => {
        if (!open && !removalPending.current) setRemoval(undefined);
      }}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto" onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = removalFocus.current;
          (target?.isConnected ? target : viewportRef.current)?.focus();
        }}>
          <AlertDialogTitle>{removal?.remote ? "Anexar " + removal.label + " ao personagem?" : "Remover " + removal?.label + " da mesa?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {removal?.remote ? "O veículo deixa de aparecer como peça separada. O personagem e o veículo são preservados." : "A peça sai do mapa. A ficha original e o acesso da conta não serão apagados."}
          </AlertDialogDescription>
          {removalError && <p className="text-sm text-destructive" role="alert">{removalError}</p>}
          {staleRemoval && <p className="text-sm text-muted-foreground" role="status">
            A mesa mudou. Feche este aviso e abra o menu da peça novamente.
          </p>}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={removalBusy}>Cancelar</AlertDialogCancel>
            <Button variant="destructive" className="min-h-11" disabled={staleRemoval || removalBusy || isApplying}
              onClick={() => void confirmRemoval()}>{removalBusy ? "Removendo…" : "Remover da mesa"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <p id="encounter-map-keyboard" className="sr-only">
        {activeMapTool ? "Saia da ferramenta para mover o mapa." :
          "Arraste o fundo para mover o mapa. No teclado, use as setas e pressione Home para centralizar."}
      </p>
      <div
        ref={viewportRef}
        className={
          "absolute inset-0 isolate touch-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary " +
          (activeMapTool ? "cursor-crosshair" : tokenDragPreview || isPanning ? "cursor-grabbing" : "cursor-grab")
        }
        role="group"
        aria-label="Área interativa do mapa"
        aria-describedby="encounter-map-keyboard"
        data-map-viewport="true"
        data-tabletop-write-pending={placingBusy || groupUi.writing || gridWrites > 0 || sceneWrites > 0 || undefined}
        data-map-table={encounter.id}
        tabIndex={0}
        onFocusCapture={(event) => {
          const target = event.target;
          priorSelectionFocus.current = target instanceof HTMLElement &&
            target.closest(selectionControls + ",[data-encounter-participant-id],[data-remote-vehicle-id],[data-art-select-key]")
            ? target : null;
        }}
        onPointerDownCapture={groupUi.pointerCapture}
        onClickCapture={groupUi.clickCapture}
        onKeyDown={handleMapKeyDown}
        onPointerDown={handlePointerDown}
        onClick={(event) => {
          if (!placingPiece || isMapInteractionTarget(event.target)) return;
          const position = getPointerCell(event.clientX, event.clientY);
          if (position) submitPiecePlacement(placingPiece.id, position);
        }}
        onDragOver={(event) => {
          if (!isGm || !tabletopPieces || !event.dataTransfer.types.includes(TABLE_PIECE_MIME)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes(TABLE_PIECE_MIME)) return;
          event.preventDefault();
          const [version, ...parts] = event.dataTransfer.getData(TABLE_PIECE_MIME).split("|");
          const id = parts.join("|");
          const cell = getPointerCell(event.clientX, event.clientY);
          if (id && cell) submitPiecePlacement(id, cell, Number(version));
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {perspectiveNotice?.scope === scope && <p role="status" className="pointer-events-none absolute bottom-24 left-3 z-40 max-w-[70%] rounded-md border bg-background p-2 text-sm">{perspectiveNotice.text}</p>}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.16),transparent_68%)]" />

        {!orderedLayers && backdrop}
        <div
          className={orderedLayers ? "absolute inset-0 isolate" : "absolute inset-0"}
          data-map-grid="true"
          style={orderedLayers ? { ...gridStyle, backgroundImage: undefined } : gridStyle}
        >
          {orderedLayers && backdrop}
          {orderedLayers && <TabletopLayerGrid style={gridStyle} />}
          {mapArt && <MapArtMarks snapshot={{ data: artStrokesData }} tableId={encounter.id} view={artView} tool={isGm && activeMapTool !== "text" ? activeMapTool : null} editing={canSelectMapArt} pointerOwnership={artPointerOwnership} stopTool={mapArt.stopTool} brush={mapArt.brush}
            selected={artDockActive ? selectedArt?.key : undefined}
            select={selectArtwork} />}
          {mapArt && <TabletopMapText key={encounter.id + ":" + currentUserId} tableId={encounter.id} view={artView} texts={artTextData?.texts ?? []}
            sizes={textSizes} onMeasure={measureMapText}
            placing={!noteDraft && isGm && activeMapTool === "text"} editing={!noteDraft && canSelectMapArt} canAuthor={isGm && textManifest.status !== "denied"} pointerOwnership={artPointerOwnership}
            manifestStatus={textManifest.status} retryManifest={textManifest.retry}
            stopTool={mapArt.stopTool} selected={artDockActive ? selectedArt?.key : undefined}
            select={selectArtwork} />}
          {placingPiece && placementCell && (
            <div aria-hidden="true" className={"pointer-events-none absolute z-10 border-2 " + (previewError ? "border-destructive bg-destructive/20" : knownFootprint ? "border-primary bg-primary/20" : "border-dashed border-muted-foreground bg-muted/20")}
              style={{ left: visibleMap.originX + placementCell.column * visibleMap.cellSize,
                top: visibleMap.originY + placementCell.row * visibleMap.cellSize,
                width: visibleMap.cellSize, height: visibleMap.cellSize }} />
          )}
          {tokenDragPreview && draggedFootprint && (
            <div
              className="pointer-events-none absolute z-10 rounded-md border-2 border-primary/70 bg-primary/10 transition-[left,top] duration-75 ease-out"
              data-map-drag-preview="true"
              style={{
                left:
                  visibleMap.originX +
                  tokenDragPreview.column * visibleMap.cellSize,
                top:
                  visibleMap.originY +
                  tokenDragPreview.row * visibleMap.cellSize,
                width:
                  visibleMap.cellSize *
                  Math.max(1, Math.ceil(draggedFootprint.cellsPerSide)),
                height:
                  visibleMap.cellSize *
                  Math.max(1, Math.ceil(draggedFootprint.cellsPerSide)),
              }}
            />
          )}

          {sceneAssets?.markers.map((marker) => {
            const preview = tokenDragPreview?.marker?.id === marker.id ? tokenDragPreview
              : !marker.positionLocked ? sharedGridDrags.get("marker:" + marker.id) : undefined;
            const { column, row } = projectGroupCell("marker", marker.id, preview ?? getPositionCell(marker.position));
            const noteStyle = marker.kind === "note" ? sceneNoteStyle(marker) : undefined;
            const footprint = noteStyle?.size ?? 0;
            if (column + footprint < visibleMap.firstColumn || column > visibleMap.lastColumn ||
                row + footprint < visibleMap.firstRow || row > visibleMap.lastRow) return null;
            const mountLabel = marker.kind === "mount"
              ? sceneAssetLabels.get(marker.assetId) : undefined;
            const left = visibleMap.originX + (column + (noteStyle ? 0 : 0.5)) * visibleMap.cellSize;
            const top = visibleMap.originY + row * visibleMap.cellSize;
            const padding = 4;
            const markerLeft = noteStyle ? left : Math.max(padding, Math.min(left, viewportSize.width - SCENE_MARKER_WIDTH_PX - 48 - padding));
            const markerTop = noteStyle ? top : Math.max(padding, Math.min(top, viewportSize.height - SCENE_MARKER_HEIGHT_PX - padding));
            const adjoiningAction = marker.positionLocked && markerActionBounds ? {
              left: markerActionBounds.left - markerLeft, right: markerActionBounds.right - markerLeft,
              top: markerActionBounds.top - markerTop, bottom: markerActionBounds.bottom - markerTop,
            } : undefined;
            return <TabletopLayerPlane target={{ kind: "marker", id: marker.id }} key={encounter.id + ":" + marker.id} data-map-drag-preview={preview ? "true" : undefined}
                className="absolute z-[12]" style={{ left: markerLeft, top: markerTop }}>
              <SceneMarkerControl marker={marker} mountLabel={mountLabel} version={encounter.version} adjoiningAction={adjoiningAction}
                selected={artDockActive && selectedArt?.key === "marker:" + marker.id}
                readOnly={!isGm}
                inlineEditing={noteDraft?.original?.id === marker.id}
                select={canSelectMapArt || !isGm ? () => {
                  if (!artPointerOwnership.hasOwner()) selectArtwork("marker:" + marker.id);
                } : undefined}
                noteFrame={noteStyle ? { size: noteStyle.size * visibleMap.cellSize,
                  fontSize: tabletopFontPixels(noteStyle.fontSize, visibleMap.cellSize) } : undefined}
                onPointerDown={!noteDraft && canSelectMapArt && updateSceneAssets && !marker.positionLocked &&
                  (!noteStyle || canPositionGridPiece("marker", marker.id)) ? (event) => {
                  if (markerMovePending.current) return;
                  if (beginGridDrag(event, getPositionCell(marker.position), {
                    marker: { id: marker.id, tableId: encounter.id, version: encounter.version },
                  })) selectArtwork("marker:" + marker.id);
                } : undefined}
                onRemoved={() => requestAnimationFrame(() => {
                  if (document.activeElement === document.body) viewportRef.current?.focus();
                })}
                onEdit={!noteDraft && canSelectMapArt && updateSceneAssets && marker.kind === "note" && !marker.positionLocked
                  ? () => {
                    if (markerMovePending.current || isCurrentGridPreview(pendingGridDrop) || artPointerOwnership.hasOwner()) return;
                    selectArtwork("marker:" + marker.id);
                    setNoteDraft((draft) => draft ?? { tableId: encounter.id, authorId: currentUserId, original: marker,
                    expectedVersion: encounter.version, position: marker.position, color: marker.color, restoreFocus: () => {
                      const viewport = viewportRef.current;
                      const surface = [...(viewport?.querySelectorAll<HTMLElement>("[data-sticky-note]") ?? [])]
                        .find((entry) => entry.dataset.stickyNote === marker.id);
                      requestAnimationFrame(() => (surface ?? viewport)?.focus({ preventScroll: true }));
                    } });
                  } : undefined}
                setPositionLock={isGm && updateSceneAssets ? (locked, expectedVersion) => updateSceneAssets({
                  type: "set-scene-marker-position-lock", markerId: marker.id, locked, expectedVersion,
                }) : undefined}
                move={canSelectMapArt && canPositionGridPiece("marker", marker.id) && updateSceneAssets
                  ? (position, expectedVersion) => updateSceneAssets({
                  type: "move-scene-marker", markerId: marker.id, position, expectedVersion,
                }) : undefined}
                remove={isGm && updateSceneAssets ? (expectedVersion) => updateSceneAssets({
                  type: "remove-scene-marker", markerId: marker.id, expectedVersion,
                }) : undefined} />
            </TabletopLayerPlane>;
          })}
          {Array.from(renderedWithGroups, (participantId) => {
            const participant = encounter.state.participants[participantId];
            const placed = positioned.get(participantId);
            const dragPreview =
              dragId === participantId ? tokenDragPreview : !participant?.positionLocked ? sharedGridDrags.get("participant:" + participantId) : undefined;
            const baseCell = dragPreview ?? placed;
            if (!participant || !baseCell) return null;
            const cell = projectGroupCell("participant", participantId, baseCell);
            const occupiedCells = placed?.occupiedCells ??
              Math.max(1, Math.ceil(getTokenFootprint(projectedSize(participant)).cellsPerSide));
            const carrier = participant.ridingVehicleParticipantId
              ? participants[participant.ridingVehicleParticipantId]
              : undefined;
            const passengerOffset = passengerOffsets.get(participantId);
            const left = visibleMap.originX + cell.column * visibleMap.cellSize;
            const top = visibleMap.originY + cell.row * visibleMap.cellSize;
            const anchor = {
              x: left + visibleMap.cellSize * (occupiedCells / 2 + (passengerOffset?.x ?? 0)),
              y: top + visibleMap.cellSize * (occupiedCells / 2 + (passengerOffset?.y ?? 0)),
            };
            return (
              <TabletopLayerPlane target={{ kind: "participant", id: participant.id }}
                key={participant.id}
                className={"absolute z-20 -translate-x-1/2 -translate-y-1/2" + (isPanning ? "" : " motion-safe:transition-[left,top] motion-safe:duration-75 motion-safe:ease-out")}
                style={{
                  visibility: visibleParticipants.has(participantId) || cell !== baseCell ? undefined : "hidden",
                  left: anchor.x,
                  top: anchor.y,
                }}
              >
                <EncounterToken
                  {...tokenProps(participant, visibleMap.cellSize)}
                  details={tokenDetailsLayer && visibleParticipants.has(participantId) && !activeMapTool
                    ? { layer: tokenDetailsLayer, anchor, viewport: viewportSize } : undefined}
                  passengerCarrierLabel={
                    carrier?.vehicleLabel ?? carrier?.label
                  }
                />
              </TabletopLayerPlane>
            );
          })}
          {remoteVehicleParticipants.map((participant) => {
            const vehiclePosition = participant.vehiclePosition;
            const selectedRemote = remoteDockActive && !artDockActive && selectedId === participant.id;
            if (!vehiclePosition) return null;
            const baseCell = tokenDragPreview && !tokenDragPreview.marker && tokenDragPreview.remote && tokenDragPreview.participantId === participant.id
              ? tokenDragPreview : (!participant.vehiclePositionLocked ? sharedGridDrags.get("remote-vehicle:" + participant.id) : undefined)
                ?? getPositionCell(vehiclePosition);
            const cell = projectGroupCell("remote-vehicle", participant.id, baseCell);
            const standardActions: CardAction[] = !isApplying && !participant.vehiclePositionLocked && onOpenAction && canMoveVehicle(participant) ? [{
              id: "vehicle-move", label: ENCOUNTER_ACTION_PANEL_LABELS["vehicle-move"], icon: Move,
              onSelect: () => {
                selectParticipant(participant.id, true);
                onOpenAction("vehicle-move", participant.id, undefined, participant.id);
              },
            }] : [];
            const moveRemote: CanvasMoveAdapter | undefined = isGm && !participant.vehiclePositionLocked &&
              canPositionGridPiece("remote-vehicle", participant.id) && onConfirmCanvasPosition ? {
              position: vehiclePosition, step: MAP_CELL_FEET, version: encounter.version,
              restoreFocus: () => focusCanvasEntry({ kind: "remote-vehicle", id: participant.id }),
              commit: async (position, expectedVersion) => {
                if (!isSafeCoordinate(position.x) || !isSafeCoordinate(position.y)) throw new Error("Posição fora do mapa.");
                const updated = await onConfirmCanvasPosition({ type: "set-vehicle-position",
                  participantId: participant.id, position, expectedVersion });
                const applied = updated?.state.participants[participant.id]?.vehiclePosition;
                if (!applied || applied.x !== position.x || applied.y !== position.y)
                  throw new Error("A posição remota não foi confirmada pela mesa.");
              },
            } : undefined;
            if (isAdministrator && !participant.vehiclePositionLocked && onConfirmCanvasPosition && participant.position?.x === vehiclePosition.x &&
                participant.position?.y === vehiclePosition.y) {
              standardActions.push({
                id: "gm-tools", label: "Mestre", badge: "Só GM", icon: Shield, submenu: [{
                  id: "attach-remote-vehicle", label: "Anexar ao personagem", icon: Link2, disabled: isApplying,
                  onSelect: () => {
                    removalFocus.current = null;
                    setRemovalError("");
                    setRemoval({ id: participant.id, label: participant.vehicleLabel ?? participant.label,
                      tableId: encounter.id, version: encounter.version, remote: true });
                  },
                }],
              });
            }
            const layerTarget = { kind: "remote-vehicle", id: participant.id } as const;
            const actions = canvasObjectActions(standardActions, { busy: isApplying,
              positionLock: isGm && encounter.tabletop ? { locked: participant.vehiclePositionLocked === true, toggle: () => void onApplyEvent({
                type: "set-position-lock", participantId: participant.id, anchor: "remote-vehicle",
                locked: !participant.vehiclePositionLocked, expectedVersion: encounter.version,
              }) } : undefined,
            });
            return (
              <TabletopLayerTokenMenu key={participant.id + ":remote-vehicle"} target={layerTarget}
                title="Ações do veículo" actions={actions} prepare={() => { selectParticipant(participant.id, true); return true; }}>
                {(available) => <TabletopLayerPlane target={layerTarget}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2" data-position-locked={participant.vehiclePositionLocked}
                  style={{
                    left:
                      visibleMap.originX +
                      cell.column * visibleMap.cellSize +
                      visibleMap.cellSize / 2,
                    top:
                      visibleMap.originY +
                      cell.row * visibleMap.cellSize +
                      visibleMap.cellSize / 2,
                  }}
                >
                  <button
                    type="button"
                    data-encounter-token="true"
                    data-remote-vehicle-id={participant.id}
                    className={
                      "flex items-center justify-center rounded-full border-2 border-amber-300 bg-amber-950 text-xs font-bold text-amber-100 shadow-lg " +
                      (selectedRemote
                        ? "ring-2 ring-amber-200"
                        : "")
                    }
                    style={{
                      width: visibleMap.cellSize * 0.72,
                      height: visibleMap.cellSize * 0.72,
                    }}
                    aria-label={
                      "Veículo remoto " +
                      (participant.vehicleLabel ?? participant.label) +
                      " de " +
                      participant.label + (participant.vehiclePositionLocked ? ", posição travada" : "")
                    }
                    aria-keyshortcuts={available.length ? "Shift+F10 ContextMenu" : undefined}
                    aria-pressed={selectedRemote}
                    onPointerDown={(event) => handleTokenPointerDown(event, participant.id, true)}
                    onClick={() => selectParticipant(participant.id, true)}
                  >
                    V
                  </button>
                  {participant.vehiclePositionLocked && <CanvasMapIndicators width={visibleMap.cellSize * 0.72}
                    height={visibleMap.cellSize * 0.72} cues={["positionLock"]} ownerNamesCues />}
                  {showObjectActionButtons && selectedRemote && available.length > 0 &&
                    <CanvasSelectedActionButton embedded label="Mais ações do veículo" className="absolute left-full top-0" />}
                  {selectedRemote && <CanvasSelectionToolbar name={participant.vehicleLabel ?? "Veículo remoto"}
                    positionName={participant.vehicleLabel ?? "veículo remoto"} move={moveRemote} disabled={isApplying}>
                    {available.length > 0 && <CanvasSelectedActionButton label={"Abrir ações do veículo de " + participant.label} />}
                  </CanvasSelectionToolbar>}
                </TabletopLayerPlane>}
              </TabletopLayerTokenMenu>
            );
          })}
        </div>
        <div ref={setInteractiveLayer} className="pointer-events-none absolute inset-0 z-[36]" />
        {mapArt && interactiveLayer && createPortal(<>
          {located && <span aria-hidden="true" data-layer-located="true"
            className="pointer-events-none absolute z-[28] size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary shadow-[0_0_0_2px_var(--background)]"
            style={{ left: visibleMap.originX + located.location.column * visibleMap.cellSize,
              top: visibleMap.originY + located.location.row * visibleMap.cellSize }} />}
          <TabletopGroupOverlay groups={groupFrames} selected={groupUi.selected?.id}
            choiceFrames={groupUi.keys.flatMap((key) => memberFrame(key) ?? [])} canEdit={groupUi.canEdit}
            touchToggle={groupUi.touchToggle} multi={groupUi.multi}
            mobile={mobileControls ? { cursorDock: mobileControls.cursorDock,
              onArm: () => mobileControls.closePanel("tools") } : undefined} count={groupUi.keys.length} locked={groupUi.locked} busy={groupUi.busy}
            toggleMulti={groupUi.toggleMulti} create={groupUi.create} remove={groupUi.remove} select={groupUi.select}
            start={groupUi.start} track={groupUi.track} finish={groupUi.finish} cancel={groupUi.cancel} nudge={groupUi.nudge}
            width={viewportSize.width} />
          {groupUi.notice && <p role="alert" className="pointer-events-none absolute bottom-20 left-3 z-[38] max-w-[70%] rounded-md border bg-background p-2 text-sm">{groupUi.notice}</p>}
        </>, interactiveLayer)}
        <div ref={setTokenDetailsLayer} data-token-details-layer="true"
          className="pointer-events-none absolute inset-0 z-[34] overflow-hidden" />
      </div>

      <div className="pointer-events-none absolute inset-0">
        <TablePieceTray
          key={JSON.stringify([encounter.id, currentUserId, isGm])}
          docked={underFloatingControls}
          mobile={mobileControls ? { id: tabletopMobilePanelId(mobileControls.scope, "pieces"),
            open: mobileControls.panel === "pieces", close: () => mobileControls.closePanel("pieces"),
            park: () => mobileControls.closePanel("pieces", false) } : undefined}
          toggleRef={trayReturnRef}
          source={isGm ? tabletopPieces : undefined}
          revision={encounter.version}
          renderCategory={updateSceneAssets && ((category, actions) => category !== "characters" &&
            <SceneAssetTray key={encounter.id + ":" + category} category={category} assets={sceneAssets} actions={actions}
              piecePositioned={(id) => !!participants[id]?.position}
              create={(draft) => updateSceneAssets({ type: "create-scene-asset", draft, expectedVersion: encounter.version })} />)}
          present={(isGm && tabletopPieces ? participantIds : unpositionedParticipants).flatMap((id) => {
            const piece = encounter.state.participants[id];
            if (!piece || savedObjectIds.has(id)) return [];
            const category = piece.kind === "object" ? "objects" : piece.kind === "vehicle" ? "mounts" : "characters";
            return [{ id, label: piece.label, category, positioned: piece.position !== undefined,
              placeable: !isCreatedObjectParticipant(encounter.state, id), owned: isOwn(piece) }];
          })}
          token={(id) => <EncounterToken {...tokenProps(encounter.state.participants[id])} tray />}
          onSelect={selectTablePiece}
          selected={placingPiece}
          destinationLabel={placementCell && placingPiece ? "Coluna " + placementCell.column +
            ", linha " + placementCell.row + ". " : undefined}
          destinationStatus={destinationStatus}
          error={placementError}
          placingBusy={placingBusy}
          onCancel={cancelPiecePlacement}
          disabled={isApplying || placingBusy}
        />
        <div
          className={"pointer-events-auto absolute flex items-center gap-1 rounded-lg border border-border/70 bg-slate-950/90 p-1.5 shadow-xl backdrop-blur " + (underFloatingControls ? tabletopStyles.cameraDock : "bottom-3 left-3")}
          data-tabletop-zone="camera"
          {...(mobileControls ? { id: tabletopMobilePanelId(mobileControls.scope, "camera"),
            "data-mobile-panel-layout": "camera", hidden: mobileControls.panel !== "camera",
            inert: mobileControls.panel !== "camera" } : {})}
          role="group"
          aria-label="Controles do mapa"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            data-map-control="true"
            aria-label="Aumentar zoom"
            onClick={() => zoomBy(1.1)}
          >
            <ZoomIn className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            data-map-control="true"
            aria-label="Reduzir zoom"
            onClick={() => zoomBy(0.9)}
          >
            <ZoomOut className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            data-map-control="true"
            aria-label="Centralizar mapa"
            onClick={resetCamera}
          >
            <LocateFixed className="size-4" aria-hidden="true" />
          </Button>
          {mapSettingsControl && <Button ref={mapSettingsControl.ref} type="button" variant="ghost" size="icon"
            className="size-11" data-map-control="true" aria-label="Ajustes do mapa" title="Ajustes do mapa"
            aria-expanded={mapSettingsControl.open} onClick={mapSettingsControl.toggle}>
            <SlidersHorizontal className="size-4" aria-hidden="true" />
          </Button>}
          {!underFloatingControls && <div ref={setActionDock} className="contents" />}
          {!underFloatingControls && <span className="hidden items-center gap-1 px-2 text-[10px] text-slate-400 md:flex">
            <Move className="size-3" aria-hidden="true" /> Arraste para mover · Ctrl/Cmd + roda para zoom
          </span>}
        </div>

        {underFloatingControls && <div ref={setActionDock} className={tabletopStyles.selectionDock}
          data-map-control="true" data-tabletop-zone="selection" />}
        <EncounterMapSettings dock={settingsDock}>
          <div className="space-y-4 p-3">
            {canSelectMapArt && <Button type="button" variant="outline" className="min-h-11"
              onClick={(event) => openCanvasPicker(event.currentTarget)}>Localizar peça na mesa</Button>}
            {validationError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {validationError}
              </p>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Personagem selecionado
              </p>
              {selectedParticipant ? (
                <div className="space-y-3 rounded-md border border-border/60 bg-background/30 p-3">
                  <div>
                    <p className="font-medium text-slate-100">
                      {selectedParticipant.label}
                    </p>
                    <p className="text-sm text-slate-400">
                      {formatPosition(selectedParticipant.position)}
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                          {selectedHasActiveSize ? "Tamanho em efeito" : "Tamanho canônico"}
                        </p>
                        <p className="text-xs text-slate-400">
                          Rank {selectedSizeRank} ·{" "}
                          {selectedFootprint?.cellsPerSide}×
                          {selectedFootprint?.cellsPerSide} célula(s)
                        </p>
                      </div>
                      <output
                        className="font-mono text-lg text-slate-100"
                        aria-live="polite"
                        aria-label="Rank de tamanho atual"
                      >
                        {selectedSizeRank}
                      </output>
                    </div>
                    {isAdministrator && !selectedHasActiveSize && (
                      <div className="space-y-2">
                        <EncounterGmBadge />
                        <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Reduzir tamanho"
                          title="Reduzir tamanho"
                          disabled={
                            isApplying ||
                            selectedSizeRank === null ||
                            selectedSizeRank <=
                              MIN_SUPPORTED_CHARACTER_SIZE_RANK
                          }
                          onClick={() => changeParticipantSize(-1)}
                        >
                          −
                        </Button>
                        <span className="min-w-0 flex-1 text-center text-xs text-slate-400">
                          O token acompanha este rank e a escala da grade.
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Aumentar tamanho"
                          title="Aumentar tamanho"
                          disabled={
                            isApplying ||
                            selectedSizeRank === null ||
                            selectedSizeRank >=
                              MAX_SUPPORTED_CHARACTER_SIZE_RANK
                          }
                          onClick={() => changeParticipantSize(1)}
                        >
                          +
                        </Button>
                        </div>
                      </div>
                    )}
                  </div>
                  {isAdministrator &&
                    selectedParticipant.vehicleProfile?.kind === "vehicle" &&
                    hasRemoteControlVehicleFeature(
                      selectedParticipant.vehicleProfile,
                    ) && (
                      <form
                        key={
                          "vehicle-position-" +
                          selectedParticipant.id +
                          ":" +
                          (selectedParticipant.vehiclePosition?.x ??
                            selectedParticipant.position?.x ??
                            "unset") +
                          ":" +
                          (selectedParticipant.vehiclePosition?.y ??
                            selectedParticipant.position?.y ??
                            "unset")
                        }
                        className="space-y-3 border-t border-border/60 pt-3"
                        onSubmit={(event) =>
                          saveVehiclePosition(event, selectedParticipant.id)
                        }
                      >
                        <div>
                          <p className="text-xs font-semibold text-amber-200">
                            Posição do veículo remoto
                          </p>
                          <p className="text-xs text-slate-400">
                            Ajuste a posição separada do token do personagem.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label
                              htmlFor={
                                "vehicle-position-x-" + selectedParticipant.id
                              }
                            >
                              X (pés)
                            </Label>
                            <Input
                              id={
                                "vehicle-position-x-" + selectedParticipant.id
                              }
                              name="vehicleX"
                              type="number"
                              step="1"
                              defaultValue={
                                selectedParticipant.vehiclePosition?.x ??
                                selectedParticipant.position?.x ??
                                ""
                              }
                              disabled={isApplying}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor={
                                "vehicle-position-y-" + selectedParticipant.id
                              }
                            >
                              Y (pés)
                            </Label>
                            <Input
                              id={
                                "vehicle-position-y-" + selectedParticipant.id
                              }
                              name="vehicleY"
                              type="number"
                              step="1"
                              defaultValue={
                                selectedParticipant.vehiclePosition?.y ??
                                selectedParticipant.position?.y ??
                                ""
                              }
                              disabled={isApplying}
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" disabled={isApplying || selectedParticipant.vehiclePositionLocked}>
                            Definir posição remota
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={
                              isApplying ||
                              selectedParticipant.vehicleControlMode !==
                                "remote" ||
                              selectedParticipant.position?.x !==
                                selectedParticipant.vehiclePosition?.x ||
                              selectedParticipant.position?.y !==
                                selectedParticipant.vehiclePosition?.y
                            }
                            onClick={() =>
                              clearVehiclePosition(selectedParticipant.id)
                            }
                          >
                            Anexar ao personagem
                          </Button>
                        </div>
                      </form>
                    )}
                  {isAdministrator && !isCreatedObjectParticipant(encounter.state, selectedParticipant.id) && (
                    <form
                      className="space-y-3 border-t border-border/60 pt-3"
                      onSubmit={(event) =>
                        savePosition(event, selectedParticipant.id)
                      }
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">Posição no mapa</p>
                        <EncounterGmBadge />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label
                            htmlFor={"position-x-" + selectedParticipant.id}
                          >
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
                          <Label
                            htmlFor={"position-y-" + selectedParticipant.id}
                          >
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
                        <Button type="submit" disabled={isApplying || selectedParticipant.positionLocked}>
                          Salvar posição
                        </Button>
                        {currentUserId === encounter.adminId &&
                          encounter.state.started &&
                          encounter.state.activeParticipantId ===
                            selectedParticipant.id &&
                          selectedParticipant.characterId &&
                          selectedParticipant.position &&
                          !selectedParticipant.ridingVehicleParticipantId &&
                          !selectedParticipant.vehicleProfile && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isApplying}
                                onClick={() =>
                                  leapToDraft(selectedParticipant.id)
                                }
                              >
                                Usar Salto
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isApplying}
                                onClick={() =>
                                  teleportToDraft(selectedParticipant.id)
                                }
                              >
                                Usar Teleporte simples
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isApplying ||
                                  encounter.state.actionsByParticipant[selectedParticipant.id]?.standard !== 1 ||
                                  encounter.state.actionsByParticipant[selectedParticipant.id]?.move !== 1}
                                onClick={() => teleportToDraft(selectedParticipant.id, true)}
                              >
                                Teleporte estendido
                              </Button>
                            </>
                          )}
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
                  <p className="text-xs text-slate-400">
                    {isAdministrator
                      ? "Arraste uma peça ou use as coordenadas acima para posicioná-la pelo teclado. Quem estiver a bordo acompanha o veículo."
                      : "Apenas o mestre pode mudar a posição dos personagens."}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-400">
                  Nenhum personagem selecionado.
                </p>
              )}
            </div>

            {positioned.size > visibleParticipants.size && (
              <p className="border-t border-border/60 pt-3 text-xs text-slate-400">
                {positioned.size - visibleParticipants.size}{" "}
                personagem(ns) fora da área visível. Mova o mapa para
                encontrá-los.
              </p>
            )}

            <EncounterMovementTerrain zones={encounter.state.confirmedMovementZones ?? []}
              canConfirm={isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId)}
              isApplying={isApplying} onApply={onApplyEvent} />

            <details className="border-t border-border/60 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-100">
                Configurações e regras de cobertura
              </summary>
              <div className="mt-3 space-y-4">
                <div
                  className="space-y-3"
                  aria-labelledby="encounter-line-of-effect-title"
                >
                  <div>
                    <p
                      id="encounter-line-of-effect-title"
                      className="font-medium"
                    >
                      Barreiras de linha de efeito
                    </p>
                    <p className="text-xs text-slate-400">
                      Segmentos sólidos persistidos. Um Burst não alcança um
                      alvo quando a linha entre a origem e a posição dele cruza
                      uma barreira.
                    </p>
                  </div>
                  {lineOfEffectBlockers.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Nenhuma barreira configurada.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {lineOfEffectBlockers.map((blocker) => (
                        <div
                          key={blocker.id}
                          className="flex flex-col gap-2 rounded-md border border-border/60 p-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-medium">{blocker.id}</p>
                            <p className="text-xs text-slate-400">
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
                      className="grid gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-2"
                      onSubmit={saveBlocker}
                    >
                      <div className="space-y-1 sm:col-span-2">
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
                        className="sm:col-span-2"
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
                    <p className="text-xs text-slate-400">
                      Estado manual do encontro: um participante bloqueado para
                      o sentido configurado não é selecionado pela Shape
                      Perception.
                    </p>
                  </div>
                  {perceptionBlockers.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Nenhum bloqueio de percepção configurado.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {perceptionBlockers.map((blocker) => (
                        <div
                          key={blocker.participantId + ":" + blocker.sense}
                          className="flex flex-col gap-2 rounded-md border border-border/60 p-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="font-medium">
                              {encounter.state.participants[
                                blocker.participantId
                              ]?.label ?? blocker.participantId}
                            </p>
                            <p className="text-xs text-slate-400">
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
                      className="grid gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-2"
                      onSubmit={savePerceptionBlocker}
                    >
                      <div className="space-y-1">
                        <Label htmlFor="perception-blocker-participant">
                          Participante
                        </Label>
                        <NativeSelect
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
                              {encounter.state.participants[participantId]
                                ?.label ?? participantId}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="perception-blocker-sense">
                          Sentido
                        </Label>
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
                        className="sm:col-span-2"
                      >
                        Bloquear percepção
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </details>
          </div>
        </EncounterMapSettings>
      </div>
    </div>
    </CanvasObjectMenuScope>
  );
  const mapWithPositionDock = <CanvasPositionDockContext.Provider key={encounter.id} value={actionDock}>{map}
    {notePlane ? createPortal(noteEditor, notePlane) : noteEditor}
    {orderedLayers && layersControl && <TabletopLayerPanel open={layersControl.open} descriptions={layerRows}
      close={layersControl.close} locate={(entry) => {
        if (!locateCanvasObject(entry, true)) return false;
        layerFocusTarget.current = entry;
        return true;
      }} restoreFocus={() => {
        const entry = layerFocusTarget.current;
        layerFocusTarget.current = null;
        if (entry) focusCanvasEntry(entry);
        else focusTabletopControl(viewportRef.current?.closest<HTMLElement>("[data-encounter-workspace]") ?? null,
          layersControl.trigger.current ?? viewportRef.current);
      }} />}
  </CanvasPositionDockContext.Provider>;
  return orderedLayers ? <TabletopGroupArtContext.Provider value={groupArtScope}>
    <TabletopArtDragContext.Provider value={artDragScope}>
    <TabletopLayerScope key={encounter.id} tableId={encounter.id}
      version={encounter.version} inventory={layerInventory} isGm={isGm} overlay={interactiveLayer}>{mapWithPositionDock}</TabletopLayerScope>
    </TabletopArtDragContext.Provider>
  </TabletopGroupArtContext.Provider> : mapWithPositionDock;
}
