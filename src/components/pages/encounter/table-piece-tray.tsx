"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEventHandler, type ReactNode, type Ref } from "react";
import { ChevronDown, ChevronUp, Layers3, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TabletopAccount, TabletopAccountDirectory } from "@/lib/tabletop-account-contract";
import styles from "./encounter-tabletop.module.css";
import { TabletopAccountPicker } from "./tabletop-account-picker";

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
  accounts?: {
    list: (name: string, cursor?: string) => Promise<TabletopAccountDirectory>;
    loadSheets: (account: TabletopAccount) => Promise<{ owner: string; pieces: readonly TablePiece[] }>;
  };
  place: (pieceId: string, position: { x: number; y: number }, existing: boolean, expectedVersion: number) => Promise<void>;
}

export const PIECE_CATALOG_REFRESH_INTERVAL_MS = 750;

type PieceCatalog = { source?: TablePieceSource; pieces?: readonly TablePiece[]; error?: boolean };

/** A burst of encounter updates may include a sheet offer. Refresh once after the burst,
 * without starting overlapping catalog reads on every turn or token movement. */
function usePieceCatalog(source: TablePieceSource | undefined, visible: boolean, revision: number) {
  const [value, setValue] = useState<PieceCatalog>({});
  const requestRefresh = useRef<((immediate?: boolean) => void) | null>(null);
  const lastRevision = useRef(revision);

  useEffect(() => {
    if (!source || !visible) return;
    const activeSource = source;
    let active = true;
    let loading = false;
    let dirty = false;
    let nextReadAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule(immediate = false) {
      if (!active) return;
      dirty = true;
      if (immediate) {
        nextReadAt = 0;
        clearTimeout(timer);
        timer = undefined;
      }
      if (loading || timer !== undefined) return;
      const delay = nextReadAt - Date.now();
      if (delay > 0) {
        timer = setTimeout(() => {
          timer = undefined;
          schedule();
        }, delay);
        return;
      }
      dirty = false;
      loading = true;
      nextReadAt = Date.now() + PIECE_CATALOG_REFRESH_INTERVAL_MS;
      void Promise.resolve().then(() => active ? activeSource.load() : []).then(
        (pieces) => { if (active) setValue({ source, pieces }); },
        () => { if (active) setValue({ source, error: true }); },
      ).finally(() => {
        loading = false;
        if (dirty) schedule();
      });
    }
    requestRefresh.current = schedule;
    schedule(true);
    return () => {
      active = false;
      clearTimeout(timer);
      requestRefresh.current = null;
    };
  }, [source, visible]);

  useEffect(() => {
    if (lastRevision.current === revision) return;
    lastRevision.current = revision;
    requestRefresh.current?.();
  }, [revision]);

  return {
    result: value.source === source ? value : {},
    retry() {
      setValue({ source });
      requestRefresh.current?.(true);
    },
  };
}

export function TablePieceTray({
  source, revision, present, token, onSelect, selected, destinationLabel, destinationStatus, disabled, error, placementFeedback, placingBusy = false, onCancel, toggleRef, docked = false,
