"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { DiceSettingsCommand, TableDiceSettings } from "@/modules/tabletop-dice/settings";
import { DICE_READING_MS, DICE_STAGE_TIMEOUT_MS, type TabletopDiceStageProps } from "./tabletop-dice-timing";

type Receipt = { id: string; faces: number[] };
type Packet = { after: string; eligible: boolean; receipts: Receipt[] };
type GetToken = () => Promise<string>;
type DiceStage = ComponentType<TabletopDiceStageProps>;
type VisibleRoll = { receipt: Receipt; Stage: DiceStage; onSettled: () => void };
const READER_HEARTBEAT_MS = 4_500;
const RENDERER_FRESHNESS_MS = 2_000;

export function useTabletopDice({
  tableId, version, getToken, settingsOpen, mayManage,
}: { tableId: string; version: number; getToken?: GetToken; settingsOpen: boolean; mayManage: boolean }) {
  const [settings, setSettings] = useState<TableDiceSettings>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<VisibleRoll>();
  const [reduced, setReduced] = useState(true);
  const pullRef = useRef<() => void>(null);
  const ownRollRef = useRef<((faces: readonly number[]) => void) | null>(null);
  const presentAuthorizedOwnRoll = useCallback((faces: readonly number[]) => {
    ownRollRef.current?.(faces);
  }, []);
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
    let shownGeneration: number | undefined;
    let visibleGeneration = 0;
    let nextLocal = 0;
    let ownRead: AbortController | undefined;
    const seen = new Set<string>();
    const clearPresentation = () => {
      shownGeneration = undefined;
      window.clearTimeout(hide);
      setShown(undefined);
    };
    const reset = () => {
      inFlight?.abort();
      ownRead?.abort();
      visibleGeneration++;
      after = undefined;
      pending = false;
      clearPresentation();
    };
    const visible = () => current && document.visibilityState === "visible" && navigator.onLine !== false;
    const show = async (receipt: Receipt, signal: AbortSignal) => {
      const generation = ++visibleGeneration;
      const receivedAt = performance.now();
      const { default: Stage } = await import("./tabletop-dice-stage");
      if (!visible() || signal.aborted || generation !== visibleGeneration ||
          performance.now() - receivedAt > RENDERER_FRESHNESS_MS) return;
      shownGeneration = generation;
      window.clearTimeout(hide);
      const dismiss = () => { if (shownGeneration === generation) clearPresentation(); };
      let settled = false;
      const onSettled = () => {
        if (settled || shownGeneration !== generation || !visible()) return;
        settled = true;
        window.clearTimeout(hide);
        hide = window.setTimeout(dismiss, DICE_READING_MS);
      };
      setShown({ receipt, Stage, onSettled });
      // Drop a stage that never reaches its final frame (for example no Canvas
      // context). A paint that finishes normally starts its own reading window.
      hide = window.setTimeout(dismiss, DICE_STAGE_TIMEOUT_MS);
    };
    // Use only a face explicitly returned to this caller by an ordinary action.
    // Check live presentation eligibility without uploading that private face.
    ownRollRef.current = (faces) => {
      if (!visible() || faces.length === 0 || faces.length > 128 ||
          !faces.every((value) => Number.isInteger(value) && value >= 1 && value <= 20)) return;
      ownRead?.abort();
      const controller = new AbortController();
      ownRead = controller;
      const receipt = { id: "own-" + ++nextLocal, faces: [...faces] };
      void (async () => {
        try {
          const response = await request("dice-receipts", controller.signal);
          const check = await response.json() as Packet;
          if (check.eligible && visible() && !controller.signal.aborted) await show(receipt, controller.signal);
        } catch { /* Presentation is optional and must never affect the action. */ }
      })();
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
          clearPresentation();
          return;
        }
        // While busy, preserve regular outcomes and animate only the latest
        // new receipt in a packet; do not build an unbounded playback queue.
        const fresh = packet.receipts.filter((item) => !seen.has(item.id));
        for (const item of fresh) seen.add(item.id);
        while (seen.size > 48) seen.delete(seen.values().next().value!);
        const receipt = fresh.at(-1);
        if (!receipt) return;
        await show(receipt, controller.signal);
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
      clearPresentation();
      pullRef.current = null;
      ownRollRef.current = null;
      ownRead?.abort();
      inFlight?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", reconnect);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", reset);
    };
  }, [busy, getToken, reduced, request, viewerEnabled]);

  useEffect(() => { pullRef.current?.(); }, [version]);

  return { settings, busy, status, save, presentAuthorizedOwnRoll, shown: viewerEnabled && !reduced && !busy ? shown : undefined };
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
