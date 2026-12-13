"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react";
import { TabletopPortrait } from "./tabletop-portrait";
import { Box, ChevronDown, ChevronUp, Layers3, StickyNote, Truck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import styles from "./encounter-tabletop.module.css";

const categories = [
  { id: "characters", label: "Personagens", Icon: UserRound },
  { id: "objects", label: "Objetos", Icon: Box },
  { id: "mounts", label: "Montarias", Icon: Truck },
  { id: "notes", label: "Anotações", Icon: StickyNote },
] as const;

export type TablePieceCategory = (typeof categories)[number]["id"];
export const TABLE_PIECE_MIME = "application/x-midnight-table-piece";
const byName = new Intl.Collator("pt-BR").compare;
const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();

export interface TablePiece {
  id: string;
  label: string;
  image?: string;
  owner?: string;
  ownerId?: string;
  ownerCode?: string;
  category?: TablePieceCategory;
}

export function getPieceDestinationStatus(knownFootprint: boolean, error?: string): string {
  return error ?? (knownFootprint ? "Posição disponível." : "Posição a confirmar. O tamanho da peça será verificado ao posicionar.");
}

interface PiecePage {
  pieces: readonly TablePiece[];
  nextCursor?: string;
}

interface PlacementControls {
  pick: (piece: TablePiece) => void;
  drag: (event: DragEvent, piece: TablePiece) => void;
}

export interface TablePieceSource {
  updateSceneAssets?: (command: import("@/modules/encounter-state/domain/tabletop-scene-assets").TabletopSceneAssetCommand) => Promise<void>;
  load: () => Promise<readonly TablePiece[]>;
  loadPage?: (category: TablePieceCategory, query: string, cursor?: string, signal?: AbortSignal) => Promise<PiecePage>;
  renderCategory?: (category: TablePieceCategory, controls: PlacementControls) => ReactNode;
  place: (pieceId: string, position: { x: number; y: number }, existing: boolean, expectedVersion: number) => Promise<void>;
}

function getTrayPortrait(value?: string): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    // Match the app image allow-list. Offers must not silently load arbitrary tracking URLs.
    return url.origin === "https://res.cloudinary.com" ? url.href : undefined;
  } catch { return; }
}

function mergePages(current: readonly TablePiece[], incoming: readonly TablePiece[]) {
  const byId = new Map(current.map((piece) => [piece.id, piece]));
  for (const piece of incoming) byId.set(piece.id, piece);
  return [...byId.values()];
}

type RequestResult = PiecePage & {
  scope: object; status: "loading" | "ready" | "error";
  failedCursor?: string;
};

function usePiecePages(source: TablePieceSource | undefined, category: TablePieceCategory, query: string, active: boolean) {
  const scope = useMemo(() => ({ source, category, query, active }), [source, category, query, active]);
  const [result, setResult] = useState<RequestResult>();
  const action = useRef<((cursor?: string, wait?: number) => void) | null>(null);

  useEffect(() => {
    if (!source || !active) return;
    const loader: NonNullable<TablePieceSource["loadPage"]> = source.loadPage
      ? source.loadPage
      : async (currentCategory: TablePieceCategory) => ({
        pieces: currentCategory === "characters" ? await source.load() : (await source.load()).map((piece) => ({ ...piece, category: currentCategory })),
      });
    const abort = new AbortController();
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function load(cursor?: string, wait = 0) {
      if (pending || abort.signal.aborted) return;
      pending = true;
      const run = () => {
        if (abort.signal.aborted) return;
        setResult((previous) => ({
          scope, status: "loading",
          ...((cursor && previous?.scope === scope) ? { pieces: previous.pieces, nextCursor: cursor } : { pieces: [] }),
        }));
        void Promise.resolve().then(() => {
          abort.signal.throwIfAborted();
          return loader(category, query, cursor, abort.signal);
        }).then((page) => {
          if (!abort.signal.aborted) setResult((previous) => ({
            ...page, scope, status: "ready",
            pieces: mergePages(cursor && previous?.scope === scope ? previous.pieces : [], page.pieces),
            nextCursor: page.nextCursor === cursor ? undefined : page.nextCursor,
          }));
        }).catch(() => {
          if (!abort.signal.aborted) setResult((previous) => ({
            scope, status: "error", pieces: previous?.scope === scope ? previous.pieces : [], failedCursor: cursor,
          }));
        }).finally(() => { pending = false; });
      };
      if (wait > 0) timer = setTimeout(run, wait);
      else void Promise.resolve().then(run);
    }
    action.current = load;
    load(undefined, query && source.loadPage ? 200 : 0);
    return () => {
      abort.abort();
      clearTimeout(timer);
      action.current = null;
    };
  }, [active, category, query, scope, source]);

  return {
    result: result?.scope === scope ? result : undefined,
    load: (cursor?: string) => action.current?.(cursor),
  };
}

export function TablePieceTray({
  source, revision, present, token, onSelect, selected, renderCategory, destinationLabel, destinationStatus, disabled, error, placementFeedback, placingBusy = false, onCancel, toggleRef, docked = false,
}: {
  source?: TablePieceSource;
  renderCategory?: TablePieceSource["renderCategory"];
  docked?: boolean;
  toggleRef?: Ref<HTMLButtonElement>;
  revision: number;
  present: readonly (TablePiece & { positioned: boolean; placeable?: boolean; owned?: boolean })[];
  token: (id: string) => ReactNode;
  onSelect: (piece: TablePiece) => void;
  selected?: TablePiece;
  destinationLabel?: string;
  destinationStatus?: string;
  disabled: boolean;
  error?: string;
  placementFeedback?: string;
  placingBusy?: boolean;
  onCancel: () => void;
}) {
  const trayDisclosure = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"closed" | "compact" | "expanded">("compact");
  const [category, setCategory] = useState<TablePieceCategory>("characters");
  const [query, setQuery] = useState("");
  const [mountSheets, setMountSheets] = useState(false);
  const needle = fold(query);
  const expanded = mode === "expanded";
  const browseSheets = category === "characters" || (category === "mounts" && mountSheets);
  const catalog = usePiecePages(source, category, source?.loadPage ? needle : "", expanded && browseSheets);
  const { result } = catalog;
  const renderCustom = renderCategory ?? source?.renderCategory;
  const matches = ({ label, owner, category: subtype }: TablePiece) => (!source || (subtype ?? "characters") === category) &&
    (!needle || fold(label).includes(needle) || fold(owner ?? "").includes(needle));
  const presentIds = new Set(present.map(({ id }) => id));
  const groupMap = new Map<string, { label: string; code?: string; pieces: TablePiece[] }>();
  for (const piece of result?.pieces ?? []) {
    if (presentIds.has(piece.id) || !matches(piece)) continue;
    const key = piece.ownerId ?? piece.owner ?? "";
    const group = groupMap.get(key);
    if (group) group.pieces.push(piece);
    else groupMap.set(key, { label: piece.owner ?? "Suas fichas", code: piece.ownerCode, pieces: [piece] });
  }
  const matchingNames = new Map<string, number>();
  for (const { label } of groupMap.values()) matchingNames.set(label, (matchingNames.get(label) ?? 0) + 1);
  const groups = [...groupMap].sort(([, a], [, b]) => byName(a.label, b.label) ||
    (a.code ?? "").localeCompare(b.code ?? ""));
  const placed = present.filter((piece) => matches(piece) && !piece.positioned);
  if (!source && !present.length) return null;

  const drag: PlacementControls["drag"] = (event, piece) => {
    if (disabled) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(TABLE_PIECE_MIME, revision + "|" + piece.id);
  };
  const pick = (piece: TablePiece) => {
    if (disabled) return;
    onSelect(piece);
    setMode("closed");
  };
  const open = (next: TablePieceCategory) => {
    if (next !== category) { setQuery(""); setMountSheets(false); }
    setCategory(next);
    setMode("expanded");
  };
  const returnToToggle = () => trayDisclosure.current?.querySelector<HTMLButtonElement>("button")?.focus();
  return (
    <section aria-label="Peças da mesa" data-map-control="true" data-tabletop-zone="pieces" data-tray-mode={mode}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || (!selected && !expanded)) return;
        event.preventDefault();
        event.stopPropagation();
        if (selected) {
          if (!placingBusy) onCancel();
          return;
        }
        setMode("compact");
        returnToToggle();
      }}
      className={"pointer-events-auto absolute z-30 rounded-md border border-border bg-slate-950/95 shadow-xl " +
        (docked ? styles.piecesDock : "inset-x-3 bottom-[4.75rem] max-w-[36rem] sm:right-auto sm:w-[min(36rem,calc(100%-1.5rem))]")}>
      <div role="status" aria-live="polite" aria-atomic="true">
        {!placingBusy && <span className="sr-only">{destinationLabel}</span>}
        {(placementFeedback || (!placingBusy && destinationStatus)) &&
          <p className="px-3 pt-2 text-xs text-muted-foreground">{placementFeedback || destinationStatus}</p>}
      </div>
      <div ref={trayDisclosure} className="flex items-center justify-between gap-2 p-1">
        <Button ref={toggleRef} type="button" variant="ghost" className="min-h-11 min-w-0 flex-1 shrink justify-start gap-2 px-2 text-left" disabled={!!selected}
          aria-controls="table-pieces-body" aria-expanded={mode !== "closed"}
          onClick={() => setMode(mode === "closed" ? "compact" : "closed")}>
          <Layers3 aria-hidden="true" /> <span className="min-w-0 whitespace-normal leading-tight">Peças da mesa</span>
        </Button>
        {source && !selected && mode !== "closed" && (
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0"
            aria-label={expanded ? "Recolher bandeja" : "Expandir bandeja"}
            onClick={() => expanded ? setMode("compact") : open(category)}>
            {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          </Button>
        )}
        {selected && <Button type="button" variant="outline" className="min-h-11" disabled={placingBusy} onClick={onCancel}>Cancelar</Button>}
      </div>
      {selected && !placingBusy && <p role="status" className="px-3 pb-2 text-xs">Escolha uma casa para colocar {selected.label}. No teclado, use as setas e Enter.</p>}
      {error && <p role="alert" className="px-3 pb-2 text-xs text-red-300">{error}</p>}
      <div id="table-pieces-body" hidden={mode === "closed"} className="max-h-[35svh] space-y-2 overflow-auto px-2 pb-2">
        {source && mode !== "closed" && (
          <div role="group" aria-label="Categorias de peças" className="grid grid-cols-4 gap-1">
            {categories.map(({ id, label, Icon }) => (
              <Button key={id} type="button" variant={expanded && category === id ? "secondary" : "ghost"}
                className="min-h-11 min-w-0 flex-col gap-0.5 px-1 py-1 text-[11px]" disabled={disabled || !!selected}
                title={label} aria-expanded={expanded && category === id} aria-controls={expanded && category === id ? "table-pieces-category" : undefined}
                onClick={() => open(id)}>
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className={styles.trayCategoryLabel}>{label}</span>
              </Button>
            ))}
          </div>
        )}
        {source && expanded && <div id="table-pieces-category" className="space-y-2">
          {renderCustom?.(category, { pick, drag })}
          {category === "mounts" && <div className="space-y-1 border-t border-border pt-2">
            <Button type="button" variant="outline" className="min-h-11 w-full justify-start" aria-expanded={mountSheets}
              aria-controls={mountSheets ? "table-pieces-sheets" : undefined}
              onClick={() => { setMountSheets((active) => !active); setQuery(""); }}>
              Usar uma ficha como montaria
            </Button>
            {mountSheets && <p className="px-1 text-xs text-muted-foreground">
              Posiciona a ficha no mapa sem vincular um cavaleiro ou alterar suas regras.
            </p>}
          </div>}
          {!browseSheets && !renderCustom && category !== "mounts" && !placed.length &&
            <p className="px-1 py-1 text-xs">Nenhuma peça disponível nesta categoria.</p>}
          {browseSheets && <div id="table-pieces-sheets" aria-label="Disponíveis" className="space-y-2">
            <Input aria-label="Buscar peças" placeholder="Buscar ficha ou conta" value={query} maxLength={80}
              onChange={(event) => setQuery(event.target.value)} />
            {(!result || result.status === "loading") && <p role="status" className="px-1 py-1 text-xs">Carregando peças.</p>}
            {result?.status === "error" && (
              <div role="alert" className="px-1 text-xs">Não foi possível carregar as peças.{" "}
                <Button variant="ghost" className="min-h-11" onClick={() => catalog.load(result.failedCursor)}>Tentar novamente</Button>
              </div>
            )}
            {result?.status === "ready" && !groups.length && (
              <p className="px-1 py-1 text-xs">{result.nextCursor
                ? "Nenhuma ficha encontrada nesta parte da busca." : "Nenhuma ficha disponível."}</p>
            )}
            {groups.map(([key, group]) => (
              <section key={key} aria-label={group.label} className="rounded-md border border-border px-2 py-1.5">
                <h3 className="mb-1 truncate text-xs font-medium">{group.label}
                  {group.code && (matchingNames.get(group.label) ?? 0) > 1 &&
                    <span className="ml-1.5 text-muted-foreground">· {group.code}</span>}
                </h3>
                <ul className="grid gap-1 @min-[950px]:grid-cols-2">
                  {group.pieces.slice().sort((a, b) => byName(a.label, b.label) || a.id.localeCompare(b.id))
                    .map((piece) => {
                    const portrait = getTrayPortrait(piece.image);
                    return <li key={piece.id} className="min-w-0">
                      <Button type="button" variant="outline" disabled={disabled} draggable={!disabled}
                        onDragStart={(event) => drag(event, piece)} onClick={() => pick(piece)}
                        aria-label={`Posicionar ${piece.label}${piece.owner ? ", de " + piece.owner : ""}`}
                        className="min-h-11 w-full min-w-0 justify-start gap-2">
                        <span aria-hidden="true" className="relative grid size-7 shrink-0 place-items-center">
                          <TabletopPortrait src={portrait} width={28} height={28} unoptimized loading="lazy"
                            className="absolute inset-0 size-7 rounded" fallback={<UserRound className="size-4" />} />
                        </span>
                        <span className="truncate text-left">{piece.label}</span>
                      </Button>
                    </li>;
                    })}
                </ul>
              </section>
            ))}
            {result?.nextCursor && <Button variant="ghost" className="min-h-11"
              disabled={result.status !== "ready"} onClick={() => catalog.load(result.nextCursor)}>Carregar mais fichas</Button>}
          </div>}
        </div>}
        {(!source || expanded) && placed.length > 0 && (
          <div aria-label="Já na mesa">
            <p className="px-1 text-xs text-muted-foreground">Já na mesa</p>
            {!source && <p className="px-1 py-1 text-xs">O mestre posiciona estas peças na grade.</p>}
            <ul className="space-y-1">
              {placed.map((piece) => <li key={piece.id} className="flex items-center gap-2">
                {!piece.positioned && token(piece.id)}
                <span className="max-w-36 truncate text-xs">{piece.label}</span>
                {piece.owned && <span className="whitespace-nowrap rounded bg-primary/15 px-1 text-[11px] text-primary">Sua ficha</span>}
                {source && piece.placeable && !piece.positioned && <Button variant="ghost" draggable={!disabled}
                  onDragStart={(event) => drag(event, piece)} onClick={() => pick(piece)} disabled={disabled}
                  aria-label={`Posicionar ${piece.label}`} className="min-h-11">Posicionar</Button>}
              </li>)}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
