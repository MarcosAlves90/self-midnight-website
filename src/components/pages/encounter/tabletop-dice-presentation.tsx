"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { DiceSettingsCommand, TableDiceSettings } from "@/modules/tabletop-dice/settings";

type Receipt = { id: string; faces: number[] };
type Packet = { after: string; eligible: boolean; receipts: Receipt[] };
type GetToken = () => Promise<string>;
type DiceStage = ComponentType<{ faces: readonly number[] }>;
const READER_HEARTBEAT_MS = 4_500;
const DISPLAY_MS = 1_600;

export function useTabletopDice({
  tableId, version, getToken, settingsOpen, mayManage,
}: { tableId: string; version: number; getToken?: GetToken; settingsOpen: boolean; mayManage: boolean }) {
  const [settings, setSettings] = useState<TableDiceSettings>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ receipt: Receipt; Stage: DiceStage }>();
  const [reduced, setReduced] = useState(true);
  const pullRef = useRef<() => void>(null);
  const activeWrite = useRef<AbortController>(null);
  const viewerEnabled = settings?.viewerEnabled === true;

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  const request = useCallback(async (endpoint: string, signal: AbortSignal, command?: DiceSettingsCommand) => {
    if (!getToken) throw new Error("Dice presentation unavailable");
    const token = await getToken();
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const requestHeaders = { Authorization: "Bearer " + token, ...(command ? { "Content-Type": "application/json" } : {}) };
    const response = await fetch("/api/encounters/" + encodeURIComponent(tableId) + "/" + endpoint, {
      headers: requestHeaders, signal, cache: "no-store",
      ...(command ? { method: "PATCH", body: JSON.stringify(command) } : {}),
    });
    if (!response.ok) throw new Error("Unable to reach dice settings");
    return response;
  }, [getToken, tableId]);

  useEffect(() => {
    if (!getToken) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await request(settingsOpen && mayManage ? "dice-settings?participants=1" : "dice-settings", controller.signal);
        const prefs = await response.json() as TableDiceSettings;
        if (!controller.signal.aborted) { setSettings(prefs); setStatus(""); }
      } catch {
        // Ordinary play is unaffected; if the dialog is open, expose its failure.
        if (settingsOpen && !controller.signal.aborted) setStatus("Não foi possível carregar as preferências de dados.");
      }
    };
    void load();
    return () => controller.abort();
  }, [getToken, mayManage, request, settingsOpen]);

  useEffect(() => () => {
    const write = activeWrite.current;
    activeWrite.current = null;
    write?.abort();
  }, [request]);

  const save = useCallback(async (command: DiceSettingsCommand) => {
    if (!getToken || activeWrite.current) return;
    const controller = new AbortController();
    activeWrite.current = controller;
    setBusy(true);
    setStatus("");
    if (command.type === "viewer" && !command.enabled) setShown(undefined);
    try {
      await request("dice-settings", controller.signal, command);
      if (controller.signal.aborted) return;
      setSettings((previous) => {
        if (!previous) return previous;
        if (command.type === "viewer") return { ...previous, viewerEnabled: command.enabled };
        if (command.type === "own-sharing") return { ...previous, ownSharing: command.enabled };
        if (command.type === "eligibility") return {
          ...previous, participants: previous.participants?.map((participant) => participant.userId === command.userId
            ? { ...participant, eligible: command.enabled } : participant),
        };
        return previous;
      });
    } catch {
      if (!controller.signal.aborted) setStatus("Não foi possível salvar. Nenhuma preferência foi confirmada.");
    } finally {
      if (activeWrite.current === controller) activeWrite.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [getToken, request]);

  useEffect(() => {
    if (!getToken || reduced || !viewerEnabled || busy) return;
    let current = true;
    let after: string | undefined;
    let inFlight: AbortController | undefined;
    let pending = false;
    let hide: number | undefined;
    const seen = new Set<string>();
    const reset = () => {
      inFlight?.abort();
      after = undefined;
      pending = false;
      window.clearTimeout(hide);
      setShown(undefined);
    };
    const pull = async (): Promise<void> => {
      if (!current || document.visibilityState === "hidden" || navigator.onLine === false) return;
      if (inFlight) { pending = true; return; }
      const controller = new AbortController();
      inFlight = controller;
      try {
        const endpoint = "dice-receipts" + (after ? "?after=" + encodeURIComponent(after) : "");
        const response = await request(endpoint, controller.signal);
        const packet = await response.json() as Packet;
        if (!current || controller.signal.aborted) return;
        after = packet.after;
        if (!packet.eligible) {
          setShown(undefined);
          return;
        }
        // While busy, preserve regular outcomes and animate only the latest
        // new receipt in a packet; do not build an unbounded playback queue.
        const fresh = packet.receipts.filter((item) => !seen.has(item.id));
        for (const item of fresh) seen.add(item.id);
        while (seen.size > 48) seen.delete(seen.values().next().value!);
        const receipt = fresh.at(-1);
        if (!receipt) return;
        const receivedAt = performance.now();
        const { default: Stage } = await import("./tabletop-dice-stage");
        if (!current || controller.signal.aborted || document.visibilityState !== "visible" ||
            performance.now() - receivedAt > 2_000) return;
        window.clearTimeout(hide);
        setShown({ receipt, Stage });
        hide = window.setTimeout(() => setShown(undefined), DISPLAY_MS);
      } catch {
        if (current && !controller.signal.aborted) reset();
      } finally {
        if (inFlight === controller) inFlight = undefined;
        if (pending) { pending = false; void pull(); }
      }
    };
    const reconnect = () => { reset(); void pull(); };
    pullRef.current = () => { void pull(); };
    document.addEventListener("visibilitychange", reconnect);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", reset);
    const timer = window.setInterval(pull, READER_HEARTBEAT_MS);
    void pull();
    return () => {
      current = false;
      setShown(undefined);
      pullRef.current = null;
      inFlight?.abort();
      window.clearInterval(timer);
      window.clearTimeout(hide);
      document.removeEventListener("visibilitychange", reconnect);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", reset);
    };
  }, [busy, getToken, reduced, request, viewerEnabled]);

  useEffect(() => { pullRef.current?.(); }, [version]);

  return { settings, busy, status, save, shown: viewerEnabled && !reduced && !busy ? shown : undefined };
}

export function TabletopDiceOptions({ settings, busy, status, save }: ReturnType<typeof useTabletopDice>) {
  return (
    <section className="space-y-3 rounded-lg border px-3 py-3" aria-label="Dados em 3D">
      <h3 className="text-sm font-semibold">Dados em 3D</h3>
      {status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
      {settings ? (<>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" checked={settings.viewerEnabled} disabled={busy}
            onChange={(event) => { void save({ type: "viewer", enabled: event.target.checked }); }} />
          Mostrar animações para mim
        </label>
        {settings.canManage && (<>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={settings.ownSharing} disabled={busy}
              onChange={(event) => { void save({ type: "own-sharing", enabled: event.target.checked }); }} />
            Mostrar minhas rolagens públicas em 3D para outras pessoas
          </label>
          {settings.participants && settings.participants.length > 0 && (
            <fieldset>
              <legend className="text-sm font-medium">Quem pode ver animações nesta mesa</legend>
              <p className="text-xs text-muted-foreground">Cada pessoa ainda escolhe se quer ver animações.</p>
              {settings.participants.map((participant) => (
                <label key={participant.userId} className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" checked={participant.eligible} disabled={busy}
                    onChange={(event) => { void save({ type: "eligibility", userId: participant.userId, enabled: event.target.checked }); }} />
                  {participant.displayName}
                </label>
              ))}
            </fieldset>
          )}
        </>)}
        {!settings.eligible && <p className="text-xs text-muted-foreground">As animações estão desativadas para você nesta mesa.</p>}
      </>) : !status && <p className="text-sm text-muted-foreground">Carregando preferências…</p>}
    </section>
  );
}
