"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react";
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

function CustomTrayCategory({ render, category, actions }: {
  render: NonNullable<TablePieceSource["renderCategory"]>; category: TablePieceCategory; actions: PlacementControls;
}) {
  return render(category, actions);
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
  // The real source's first-page call rebuilds its placement-identity map.
  // Remember only page depth (not rows or old cursor tokens) and replay fresh
  // pages before restoring scroll when returning from another query/category.
  const history = useMemo(() => source ? new Map<string, number>() : undefined, [source]);
  const [result, setResult] = useState<RequestResult>();
  const action = useRef<((cursor?: string, wait?: number) => void) | null>(null);

  useEffect(() => {
    if (!source || !active || !history) return;
    const rememberedDepth = history;
    const loader: NonNullable<TablePieceSource["loadPage"]> = source.loadPage
      ? source.loadPage
      : async (currentCategory: TablePieceCategory) => ({
        pieces: currentCategory === "characters" ? await source.load() : (await source.load()).map((piece) => ({ ...piece, category: currentCategory })),
      });
    const abort = new AbortController();
    const key = JSON.stringify([category, query]);
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pieces: readonly TablePiece[] = [];
    let pages = 0;
    function load(cursor?: string, wait = 0) {
      if (pending || abort.signal.aborted) return;
      pending = true;
      const run = async () => {
        if (abort.signal.aborted) return;
        if (!cursor) { pieces = []; pages = 0; }
        const wanted = Math.max(pages + 1, rememberedDepth.get(key) ?? 1);
        setResult({ scope, status: "loading", pieces, nextCursor: cursor });
        let next = cursor;
        const visited = new Set<string>();
        try {
          do {
            if (next) visited.add(next);
            const page = await loader(category, query, next, abort.signal);
            abort.signal.throwIfAborted();
            pieces = mergePages(pieces, page.pieces);
            pages++;
            next = page.nextCursor && !visited.has(page.nextCursor) ? page.nextCursor : undefined;
          } while (next && pages < wanted);
          rememberedDepth.delete(key);
          rememberedDepth.set(key, pages);
          if (rememberedDepth.size > 32) {
            const oldest = rememberedDepth.keys().next().value;
            if (oldest !== undefined) rememberedDepth.delete(oldest);
          }
          setResult({ scope, status: "ready", pieces, nextCursor: next });
        } catch {
          if (!abort.signal.aborted) setResult({ scope, status: "error", pieces, failedCursor: next });
        } finally { pending = false; }
      };
      if (wait > 0) timer = setTimeout(() => void run(), wait);
      else void Promise.resolve().then(run);
    }
    action.current = load;
    load(undefined, query && source.loadPage ? 200 : 0);
    return () => {
      abort.abort();
      clearTimeout(timer);
      action.current = null;
    };
  }, [active, category, query, scope, source, history]);

  return {
    result: result?.scope === scope ? result : undefined,
    load: (cursor?: string) => action.current?.(cursor),
  };
}

export function TablePieceTray({
  source, revision, present, token, onSelect, selected, renderCategory, destinationLabel, destinationStatus, disabled, error, placingBusy = false, onCancel, toggleRef, docked = false, mobile,
}: {
  source?: TablePieceSource;
  renderCategory?: TablePieceSource["renderCategory"];
  docked?: boolean;
  mobile?: { id: string; open: boolean; close: () => void; park: () => void };
  toggleRef?: Ref<HTMLButtonElement>;
  revision: number;
  present: readonly (TablePiece & { positioned: boolean; placeable?: boolean; owned?: boolean })[];
  token: (id: string) => ReactNode;
  onSelect: (piece: TablePiece) => boolean | void;
  selected?: TablePiece;
  destinationLabel?: string;
  destinationStatus?: string;
  disabled: boolean;
  error?: string;
  placingBusy?: boolean;
  onCancel: () => void;
}) {
  const trayDisclosure = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"closed" | "compact" | "expanded">("compact");
  const [category, setCategory] = useState<TablePieceCategory>("characters");
  const [queries, setQueries] = useState({ characters: "", mounts: "" });
  const [mountSheets, setMountSheets] = useState(false);
  const [armedSource, setArmedSource] = useState<TablePieceSource>();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [dragging, setDragging] = useState(false);
  const dragFrame = useRef<number | undefined>(undefined);
  const dragActive = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef(new Map<string, number>());
  const restored = useRef(false);
  const unique = useId();
  const placing = !!selected || placingBusy;
  const mobileVisible = !mobile || mobile.open || placing || dragging;
  const effective = placing || dragging || !mobileVisible ? "closed" : mobile && mode === "closed" ? "compact" : mode;
  const expanded = effective === "expanded";
  const browseSheets = category === "characters" || (category === "mounts" && mountSheets);
  const queryField = category === "mounts" ? "mounts" : "characters";
  const query = queries[queryField];
  const needle = browseSheets ? fold(query) : "";
  const browseKey = category + (mountSheets && category === "mounts" ? ":sheets" : "") + (browseSheets ? ":" + needle : "");
  const catalog = usePiecePages(source, category, source?.loadPage ? needle : "", !!source && browseSheets && (expanded || source === armedSource));
  const { result } = catalog;
  const renderCustom = renderCategory ?? source?.renderCategory;
  useLayoutEffect(() => { restored.current = false; }, [expanded, browseKey, source]);
  useLayoutEffect(() => {
    if (expanded && content.current && !restored.current && (!browseSheets || result?.status === "ready")) {
      content.current.scrollTop = scrollPositions.current.get(browseKey) ?? 0;
      restored.current = true;
    }
  }, [expanded, browseKey, browseSheets, result?.status]);
  const finishDrag = useCallback((event?: Event) => {
    if (!dragActive.current) return;
    dragActive.current = false;
    if (dragFrame.current !== undefined) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = undefined;
    setDragging(false);
    if (event?.type === "drop" && event.target instanceof Element &&
      event.target.closest("[data-map-viewport]")) setMode("closed");
  }, []);
  useEffect(() => {
    // A successful drop can remove the source before dragend bubbles to the
    // tray. Capture at the window, while the source is still mounted.
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") finishDrag(); };
    window.addEventListener("drop", finishDrag, true);
    window.addEventListener("dragend", finishDrag, true);
    window.addEventListener("blur", finishDrag);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("drop", finishDrag, true);
      window.removeEventListener("dragend", finishDrag, true);
      window.removeEventListener("blur", finishDrag);
      window.removeEventListener("keydown", escape, true);
      if (dragFrame.current !== undefined) cancelAnimationFrame(dragFrame.current);
    };
  }, [finishDrag]);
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
  // The Fichas search does not hide manual pieces in Simples or Objetos.
  const placed = present.filter((piece) => matches(piece) && !piece.positioned &&
    (category !== "mounts" || !mountSheets));
  if (!source && !present.length) return null;

  const drag: PlacementControls["drag"] = (event, piece) => {
    if (disabled) { event.preventDefault(); return; }
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(TABLE_PIECE_MIME, revision + "|" + piece.id);
    // Let the browser capture the drag image before clipping the catalog.
    // Keep the draggable source mounted until native dragend.
    if (dragFrame.current !== undefined) cancelAnimationFrame(dragFrame.current);
    dragActive.current = true;
    dragFrame.current = requestAnimationFrame(() => {
      dragFrame.current = undefined;
      if (dragActive.current) setDragging(true);
    });
  };
  const rememberScroll = () => {
    if (expanded && restored.current && content.current) scrollPositions.current.set(browseKey, content.current.scrollTop);
  };
  const pick = (piece: TablePiece) => {
    if (disabled) return;
    rememberScroll();
    if (onSelect(piece) !== false) {
      if (mobile) mobile.park();
      else setMode("closed");
    }
  };
  const open = (next: TablePieceCategory) => {
    rememberScroll();
    if (expanded && next === category) {
      setMode("compact");
      return;
    }
    setArmedSource(source);
    setCategory(next);
    setMode("expanded");
  };
  const toggle = () => {
    rememberScroll();
    if (mobile && (effective === "expanded" || !source)) mobile.close();
    else if (mode === "closed") { if (mobile) open(category); else setMode("compact"); }
    else if (mode === "expanded" || !source) setMode("closed");
    else open(category);
  };
  const returnToToggle = () => trayDisclosure.current?.querySelector<HTMLButtonElement>("button")?.focus();
  return (
    <section aria-label="Peças da mesa"
      {...(mobile ? { id: mobile.id, "data-mobile-panel-layout": placing ? undefined : "pieces",
        "data-mobile-placement": placing || undefined, hidden: !mobileVisible, inert: !mobileVisible } : {})}
      data-map-control="true" data-tabletop-zone="pieces" data-tray-mode={effective} data-piece-dragging={dragging || undefined} data-piece-placing={placing || undefined} onDragEnd={() => finishDrag()}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || (!selected && !expanded)) return;
        event.preventDefault();
        event.stopPropagation();
        if (selected) {
          if (!placingBusy) onCancel();
          return;
        }
        rememberScroll();
        setMode("compact");
        returnToToggle();
      }}
      className={styles.pieceTray + " pointer-events-auto absolute z-30 rounded-md border border-border bg-slate-950/95 shadow-xl " +
        (docked ? styles.piecesDock : "inset-x-3 bottom-[4.75rem] max-w-[36rem] sm:right-auto sm:w-[min(36rem,calc(100%-1.5rem))]")}>
      <div ref={trayDisclosure} className={styles.pieceTrayHeader}>
        <Button ref={toggleRef} type="button" variant="ghost" data-piece-toggle=""
          className={placing ? "sr-only" : "min-h-11 min-w-11 shrink-0 gap-1.5 px-2 " + styles.pieceTrayToggle} disabled={placing}
          title={effective === "expanded" || !source && effective === "compact" ? "Fechar bandeja" : effective === "compact" ? "Abrir biblioteca" : source ? "Mostrar categorias" : "Mostrar peças"}
          aria-label="Peças da mesa" aria-controls={unique + "-pieces-body"} aria-describedby={unique + "-mode"}
          aria-expanded={expanded || (!source && effective === "compact")}
          onClick={toggle}>
          <Layers3 aria-hidden="true" />
          <span className={styles.pieceTrayTitle}>Peças da mesa</span>
          {effective === "expanded" ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
        </Button>
        <span id={unique + "-mode"} className="sr-only">
          {effective === "closed" ? source ? "Fechada. Ative para mostrar categorias." : "Fechada. Ative para mostrar peças."
            : expanded || !source ? "Aberta. Ative para fechar." : "Modo compacto. Ative para abrir a biblioteca."}
        </span>
        {source && (effective !== "closed" || dragging) && !placing && (
          <div id={unique + "-categories"} role="group" aria-label="Categorias de peças" data-piece-categories="" className={styles.pieceTrayCategories}>
            {categories.map(({ id, label, Icon }) => (
              <Button key={id} type="button" variant={expanded && category === id ? "secondary" : "ghost"}
                className="min-h-11 min-w-11 flex-col gap-0.5 px-1 py-0.5 text-[11px]" disabled={disabled}
                aria-label={label} title={label} aria-expanded={expanded && category === id}
                aria-controls={expanded && category === id ? unique + "-category" : undefined}
                onClick={() => open(id)}>
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className={styles.trayCategoryLabel}>{label}</span>
              </Button>
            ))}
          </div>
        )}
        <div role="status" aria-live="polite" aria-atomic="true"
          className={placing ? "min-w-0 flex-1 px-2 text-xs" : "sr-only"}>
          {selected && <p className="truncate font-medium" title={selected.label}>Posicionar: {selected.label}</p>}
          {!placingBusy && <span className="sr-only">{destinationLabel}</span>}
          <p className="truncate text-muted-foreground" title={destinationStatus}>
            {placingBusy ? "Posicionando peça…" : destinationStatus}
          </p>
        </div>
        {selected && <Button type="button" variant="outline" className="ml-auto min-h-11 shrink-0" disabled={placingBusy} onClick={onCancel}>Cancelar</Button>}
      </div>
      {selected && !placingBusy && <p className="sr-only">Escolha uma casa para colocar {selected.label}. No teclado, use as setas e Enter.</p>}
      {error && <p role="alert" className="px-2 pb-1 text-xs text-destructive">{error}</p>}
      {source && category === "mounts" && (expanded || dragging && mode === "expanded") &&
        <div data-piece-mount-tabs="" className="flex flex-wrap gap-1 border-t border-border px-2" role="group" aria-label="Tipos de montaria">
          <Button type="button" className="min-h-11" variant={!mountSheets ? "secondary" : "ghost"}
            aria-pressed={!mountSheets} onClick={() => { rememberScroll(); setMountSheets(false); }}>Simples</Button>
          <Button type="button" className="min-h-11" variant={mountSheets ? "secondary" : "ghost"}
            aria-pressed={mountSheets} onClick={() => { rememberScroll(); setMountSheets(true); setArmedSource(source); }}>Fichas</Button>
        </div>}
      <div id={unique + "-pieces-body"} ref={content} data-piece-content=""
        hidden={!dragging && !expanded && (!!source || effective === "closed")} onScroll={(event) => {
          if (expanded && restored.current) scrollPositions.current.set(browseKey, event.currentTarget.scrollTop);
        }}
        className={styles.pieceTrayBody}>
        {source && (expanded || dragging && mode === "expanded") && <div id={unique + "-category"} className="space-y-2">
          {category === "mounts" && mountSheets && <p className="px-1 text-xs text-muted-foreground">
            Posiciona a ficha no mapa sem vincular um cavaleiro ou alterar suas regras.
          </p>}
          {renderCustom && !(category === "mounts" && mountSheets) && <CustomTrayCategory render={renderCustom} category={category} actions={{ pick, drag }} />}
          {!browseSheets && !renderCustom && category !== "mounts" && !placed.length &&
            <p className="px-1 py-1 text-xs">Nenhuma peça disponível nesta categoria.</p>}
          {browseSheets && <div id="table-pieces-sheets" aria-label="Disponíveis" className="space-y-2">
            <Input aria-label="Buscar peças" placeholder="Buscar ficha ou conta" value={query} maxLength={80}
              onChange={(event) => { const value = event.target.value; setQueries((old) => ({ ...old, [queryField]: value })); }} />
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
            {groups.map(([key, group], index) => {
              const expandedGroup = !!needle || !collapsedGroups[category + ":" + key];
              const label = group.label + (group.code && (matchingNames.get(group.label) ?? 0) > 1 ? " · " + group.code : "");
              const listId = unique + "-account-" + index;
              return <section key={key} aria-label={label} className="border-b border-border/60 pb-1 last:border-b-0">
                <h3>
                  <Button type="button" variant="ghost" className="min-h-11 w-full min-w-0 justify-start gap-1.5 px-1 text-xs"
                    aria-expanded={expandedGroup} aria-controls={listId}
                    onClick={() => { if (!needle) setCollapsedGroups((old) => ({ ...old, [category + ":" + key]: expandedGroup })); }}
                    aria-disabled={!!needle}>
                    <span className="min-w-0 truncate" title={label}>{label}</span>
                    <span className="text-muted-foreground">{group.pieces.length} {group.pieces.length === 1 ? "carregada" : "carregadas"}</span>
                    {expandedGroup ? <ChevronUp className="ml-auto" aria-hidden="true" /> : <ChevronDown className="ml-auto" aria-hidden="true" />}
                  </Button>
                </h3>
                <ul id={listId} hidden={!expandedGroup} className={styles.pieceTrayGrid}>
                  {group.pieces.slice().sort((a, b) => byName(a.label, b.label) || a.id.localeCompare(b.id))
                    .map((piece) => {
                    const portrait = getTrayPortrait(piece.image);
                    return <li key={piece.id} className="min-w-0">
                      <Button type="button" variant="outline" disabled={disabled} draggable={!disabled}
                        onDragStart={(event) => drag(event, piece)} onClick={() => pick(piece)}
                        aria-label={`Posicionar ${piece.label}${piece.owner ? ", de " + piece.owner : ""}`}
                        className="min-h-11 w-full min-w-0 justify-start gap-1.5 px-1.5 text-xs" title={piece.label}>
                        <span aria-hidden="true" className="relative grid size-7 shrink-0 place-items-center">
                          <TabletopPortrait src={portrait} width={28} height={28} unoptimized loading="lazy"
                            className="absolute inset-0 size-7 rounded" fallback={<UserRound className="size-4" />} />
                        </span>
                        <span className="truncate text-left">{piece.label}</span>
                      </Button>
                    </li>;
                    })}
                </ul>
              </section>;
            })}
            {result?.nextCursor && <Button variant="ghost" className="min-h-11"
              disabled={result.status !== "ready"} onClick={() => catalog.load(result.nextCursor)}>Carregar mais fichas</Button>}
          </div>}
        </div>}
        {(!source || expanded || dragging && mode === "expanded") && placed.length > 0 && (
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
