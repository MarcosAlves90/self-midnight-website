"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAuth } from "firebase/auth";
import type { TabletopGroupCommand, TabletopGroupSnapshot } from "@/lib/tabletop-groups";

type Snapshot = TabletopGroupSnapshot & { createdId?: string };
const empty: TabletopGroupSnapshot["groups"] = [];

async function request(tableId: string, command?: TabletopGroupCommand, signal?: AbortSignal): Promise<Snapshot> {
  const token = await getAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Sessão inválida.");
  const response = await fetch("/api/encounters/" + encodeURIComponent(tableId) + "/canvas-groups", {
    method: command ? "POST" : "GET", cache: "no-store", signal,
    headers: { Authorization: "Bearer " + token, ...(command ? { "Content-Type": "application/json" } : {}) },
    body: command ? JSON.stringify(command) : undefined,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined);
    throw new Error(detail?.message ?? "Não foi possível atualizar os grupos da mesa.");
  }
  return response.json();
}

export function useTabletopGroups(tableId: string, version: number, enabled: boolean, inventoryKey: string) {
  const [inventory, setInventory] = useState({ tableId, key: inventoryKey, epoch: 0 });
  const inventoryChanged = inventory.tableId !== tableId || inventory.key !== inventoryKey;
  const epoch = inventoryChanged ? inventory.epoch + 1 : inventory.epoch;
  if (inventoryChanged) setInventory({ tableId, key: inventoryKey, epoch });
  const [snapshot, setSnapshot] = useState<{ tableId: string; epoch: number; value: Snapshot }>();
  const [refresh, setRefresh] = useState(0);
  const mutation = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const retry = () => setRefresh((current) => current + 1);
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  }, [enabled]);
  const accept = useCallback((value: Snapshot) => {
    setSnapshot((previous) => previous?.tableId === tableId &&
        (previous.epoch > epoch || previous.value.version > value.version)
      ? previous : { tableId, epoch, value });
  }, [epoch, tableId]);
  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    void request(tableId, undefined, abort.signal).then((value) => {
      if (!abort.signal.aborted) accept(value);
    }).catch(() => { /* Keep an already loaded view if a refresh transiently fails. */ });
    return () => abort.abort();
  }, [accept, enabled, refresh, tableId, version]);
  useEffect(() => () => { mutation.current?.abort(); mutation.current = null; }, [tableId, enabled]);
  const send = useCallback(async (command: TabletopGroupCommand) => {
    if (!enabled || mutation.current) throw new Error("Aguarde o grupo ser atualizado.");
    const abort = new AbortController();
    mutation.current = abort;
    try {
      const value = await request(tableId, command, abort.signal);
      if (!abort.signal.aborted) {
        accept(value);
        // Also refresh if inventory changed while the write was in flight.
        setRefresh((current) => current + 1);
      }
      return value;
    } finally {
      if (mutation.current === abort) mutation.current = null;
    }
  }, [accept, enabled, tableId]);
  const data = enabled && snapshot?.tableId === tableId ? snapshot.value : undefined;
  const current = data && snapshot?.epoch === epoch ? data : undefined;
  return { groups: current?.groups ?? empty, loaded: !!data, current: !!current, send };
}
