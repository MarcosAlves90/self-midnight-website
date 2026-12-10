"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type DragEventHandler, type ReactNode, type Ref } from "react";
import { ChevronDown, ChevronUp, Layers3, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const desktopQuery = "(min-width: 640px)";
function subscribeViewport(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function getDesktopViewport() { return typeof window.matchMedia === "function" && window.matchMedia(desktopQuery).matches; }
function getServerViewport() { return false; }

function getTrayPortrait(value?: string): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    // Match the app image allow-list. Offers must not silently load arbitrary tracking URLs.
    return url.origin === "https://res.cloudinary.com" ? url.href : undefined;
  } catch { return; }
}

export const TABLE_PIECE_MIME = "application/x-midnight-table-piece";

export interface TablePiece {
  id: string;
  label: string;
  image?: string;
  owner?: string;
}

export function getPieceDestinationStatus(knownFootprint: boolean, error?: string): string {
  return error ?? (knownFootprint ? "Posição disponível." : "Posição a confirmar. O tamanho da peça será verificado ao posicionar.");
}

export interface TablePieceSource {
  load: () => Promise<readonly TablePiece[]>;
  lookupAccount?: (email: string) => Promise<{ owner: string; pieces: readonly TablePiece[] }>;
  place: (pieceId: string, position: { x: number; y: number }, existing: boolean, expectedVersion: number) => Promise<void>;
}

export function TablePieceTray({
  source, revision, present, token, onSelect, selected, destinationLabel, destinationStatus, disabled, error, onCancel, toggleRef,
}: {
  source?: TablePieceSource;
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
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"auto" | "closed" | "compact" | "expanded">("auto");
  const desktop = useSyncExternalStore(subscribeViewport, getDesktopViewport, getServerViewport);
  const currentMode = mode === "auto" ? (desktop ? "compact" : "closed") : mode;
  const isVisible = currentMode !== "closed";
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ pieces?: readonly TablePiece[]; error?: boolean }>({});
  useEffect(() => {
    if (!source || !isVisible) return;
    let current = true;
    source.load().then(
      (pieces) => { if (current) setResult({ pieces }); },
      () => { if (current) setResult({ error: true }); },
    );
    return () => { current = false; };
  }, [source, isVisible, revision, attempt]);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountResult, setAccountResult] = useState<{ source: TablePieceSource; owner: string; pieces: readonly TablePiece[] }>();
  const [accountProgress, setAccountProgress] = useState<{ source: TablePieceSource; phase: "loading" | "error"; message?: string }>();
  const currentProgress = source && accountProgress?.source === source ? accountProgress : undefined;
  const accountBusy = currentProgress?.phase === "loading";
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, [source]);
  const activeAccount = source && accountResult?.source === source ? accountResult : undefined;
  const resetAccount = () => {
    request.current++;
    setAccountResult(undefined);
    setAccountProgress(undefined);
  };
  const lookupAccount = async () => {
    if (!source?.lookupAccount) return;
    resetAccount();
    const sequence = request.current;
    setAccountProgress({ source, phase: "loading" });
    try {
      const response = await source.lookupAccount(accountEmail.trim());
      if (request.current === sequence) {
        setAccountResult({ source, ...response });
        setAccountProgress(undefined);
      }
    } catch (cause) {
      if (request.current === sequence) setAccountProgress({
        source, phase: "error", message: cause instanceof Error ? cause.message : "Não foi possível buscar a conta.",
      });
    }
  };
  const display = isVisible ? "block" : "hidden";
  const needle = query.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
  const matches = ({ label, owner }: TablePiece) => currentMode !== "expanded" ||
    [label, owner ?? ""].some((value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").includes(needle));
  const candidatePieces = new Map((result.pieces ?? []).map((piece) => [piece.id, piece]));
  for (const piece of activeAccount?.pieces ?? []) candidatePieces.set(piece.id, piece);
  const available = [...candidatePieces.values()].filter((piece) => matches(piece) && !present.some(({ id }) => id === piece.id));
  const placed = present.filter((piece) => matches(piece) && (currentMode === "expanded" || !piece.positioned));
  if (!source && present.length === 0) return null;

  const drag = (piece: TablePiece): DragEventHandler<HTMLButtonElement> => (event) => {
    if (disabled) return;
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(TABLE_PIECE_MIME, revision + "|" + piece.id);
  };
  const pick = (piece: TablePiece) => {
    onSelect(piece);
    setMode("closed");
  };
  return (
    <section aria-label="Peças da mesa" data-map-control="true"
      className="pointer-events-auto absolute inset-x-3 bottom-[4.75rem] z-30 max-w-[36rem] rounded-md border border-border bg-slate-950/95 shadow-xl sm:right-auto sm:w-[min(36rem,calc(100%-1.5rem))]">
      <div role="status" aria-live="polite" aria-atomic="true">
        <span className="sr-only">{destinationLabel}</span>
        {destinationStatus && <p className="px-3 pt-2 text-xs text-muted-foreground">{destinationStatus}</p>}
      </div>
      <div className="flex items-center justify-between gap-2 p-1">
        <Button ref={toggleRef} type="button" variant="ghost" className="min-h-11 gap-2 text-left" disabled={!!selected}
          aria-controls="table-pieces-body"
          aria-expanded={currentMode !== "closed"}
          onClick={() => setMode(currentMode === "closed" ? "compact" : "closed")}>
          <Layers3 aria-hidden="true" /> Peças da mesa
        </Button>
        {source && !selected && currentMode !== "closed" && (
          <Button type="button" variant="ghost" className="min-h-11"
            aria-label={currentMode === "expanded" ? "Recolher bandeja" : "Expandir bandeja"}
            onClick={() => { setQuery(""); setMode(currentMode === "expanded" ? "compact" : "expanded"); }}>
            {currentMode === "expanded" ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          </Button>
        )}
        {selected && <Button type="button" variant="outline" className="min-h-11" onClick={onCancel}>Cancelar</Button>}
      </div>
      {selected && <p role="status" className="px-3 pb-2 text-xs">Escolha uma casa para colocar {selected.label}. No teclado, use as setas e Enter.</p>}
      {error && <p role="alert" className="px-3 pb-2 text-xs text-red-300">{error}</p>}
      <div id="table-pieces-body" className={display + " max-h-[35svh] space-y-2 overflow-auto px-2 pb-2"}>
        {currentMode === "expanded" && <Input aria-label="Buscar peças" placeholder="Buscar peças" value={query}
          onChange={(event) => setQuery(event.target.value)} />}
        {currentMode === "expanded" && source?.lookupAccount && (
          <div className="space-y-1.5 rounded-md border border-border p-2">
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void lookupAccount(); }}>
              <label className="min-w-0 flex-1 basis-40 space-y-1 text-xs">
                <span>Fichas de outra conta</span>
                <Input type="email" placeholder="E-mail da conta" autoComplete="off" required value={accountEmail}
                  onChange={(event) => { setAccountEmail(event.target.value); resetAccount(); }} />
              </label>
              <Button type="submit" variant="secondary" className="min-h-11" disabled={accountBusy || disabled}>Buscar conta</Button>
            </form>
            {accountBusy && <p role="status" className="text-xs">Buscando fichas da conta.</p>}
            {currentProgress?.phase === "error" && <p role="alert" className="text-xs text-red-300">{currentProgress.message}</p>}
            {activeAccount && <div className="flex flex-wrap items-center justify-between gap-1">
              <p role="status" className="text-xs text-muted-foreground break-all">
                {activeAccount.pieces.length ? "Fichas de " + activeAccount.owner : "Nenhuma ficha disponível para " + activeAccount.owner}
              </p>
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => { resetAccount(); setAccountEmail(""); }}>Limpar conta</Button>
            </div>}
          </div>
        )}
        {source && (
          <div aria-label="Disponíveis">
            <p className="px-1 text-xs text-muted-foreground">Disponíveis</p>
            {result.error && <Button variant="ghost" onClick={() => { setResult({}); setAttempt((n) => n + 1); }}>Tentar carregar as fichas novamente</Button>}
            {!result.error && !result.pieces && <p role="status" className="px-1 py-1 text-xs">Carregando fichas.</p>}
            {result.pieces && available.length === 0 && <p className="px-1 py-1 text-xs">Nenhuma ficha disponível.</p>}
            {available.length > 0 && <ul className={currentMode === "expanded" ? "grid gap-1 py-1 sm:grid-cols-2" : "flex gap-1 overflow-x-auto py-1"}>
                {available.map((piece) => <li key={piece.id} className={currentMode === "expanded" ? "min-w-0" : "shrink-0"}>
                  <Button type="button" variant="outline" disabled={disabled} draggable={!disabled}
                    onDragStart={drag(piece)} onClick={() => pick(piece)}
                    aria-label={`Posicionar ${piece.label}${piece.owner ? ", de " + piece.owner : ""}`} className={"min-h-11 gap-2 " + (currentMode === "expanded" ? "w-full justify-start" : "max-w-44")}>
                    <span aria-hidden="true" className="relative grid size-7 shrink-0 place-items-center">
                      <UserRound className="size-4" />
                      {getTrayPortrait(piece.image) && <span className="absolute inset-0 rounded bg-cover bg-center"
                        style={{ backgroundImage: `url(${JSON.stringify(getTrayPortrait(piece.image))})` }} />}
                    </span>
                    <span className="min-w-0 text-left">
                      <span className="block truncate">{piece.label}</span>
                      {piece.owner && <span className="block truncate text-[11px] font-normal text-muted-foreground">{piece.owner}</span>}
                    </span>
                  </Button>
                </li>)}
              </ul>}
          </div>
        )}
        {placed.length > 0 && (
          <div aria-label="Já na mesa">
            <p className="px-1 text-xs text-muted-foreground">Já na mesa</p>
            {!source && <p className="px-1 py-1 text-xs">O mestre posiciona estas peças na grade.</p>}
            <ul className={currentMode === "expanded" ? "space-y-1" : "flex gap-2 overflow-x-auto py-1"}>
              {placed.map((piece) => <li key={piece.id} className="flex shrink-0 items-center gap-2">
                {!piece.positioned && token(piece.id)}
                <span className="max-w-36 truncate text-xs">{piece.label}</span>
                {piece.owned && <span className="whitespace-nowrap rounded bg-primary/15 px-1 text-[11px] text-primary">Sua ficha</span>}
                {source && piece.placeable && !piece.positioned && <Button variant="ghost" draggable={!disabled}
                  onDragStart={drag(piece)} onClick={() => pick(piece)} disabled={disabled}
                  aria-label={`Posicionar ${piece.label}`} className="min-h-11">Posicionar</Button>}
              </li>)}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
