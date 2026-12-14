"use client";
import { createContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { groupMemberKey, maxTabletopGroupMembers, projectTabletopGroups, type GroupMemberStamp, type GroupOffset, type TabletopGroupCommand } from "@/lib/tabletop-groups";
import { listGroupableCanvasMembers, type CanvasGroupBoard } from "@/lib/tabletop-group-members";
import { useTabletopGroups } from "./use-tabletop-groups";
import type { MapArtView } from "./tabletop-map-art-layer";

type GroupPreview = { table: string; version: number; id: string; members: readonly GroupMemberStamp[]; offset: GroupOffset };
type Engaged = { base: GroupPreview; pointerId: number; x: number; y: number; cellSize: number; target: HTMLButtonElement };
type ArtworkShift = { revision: number; offset: GroupOffset };
const emptyArtwork: ReadonlyMap<string, ArtworkShift> = new Map();

const primaryCoarse = "(pointer: coarse)";
const anyCoarse = "(any-pointer: coarse)";
function subscribeToPointerCapabilities(notify: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const queries = [window.matchMedia(primaryCoarse), window.matchMedia(anyCoarse)];
  queries.forEach((query) => query.addEventListener("change", notify));
  return () => queries.forEach((query) => query.removeEventListener("change", notify));
}
function pointerCapabilities() {
  if (typeof window.matchMedia !== "function") return 0;
  return (window.matchMedia(primaryCoarse).matches ? 2 : 0) | (window.matchMedia(anyCoarse).matches ? 1 : 0);
}
const serverPointerCapabilities = () => 0;
type GroupArtState = { offsets: ReadonlyMap<string, ArtworkShift>; grouped: ReadonlyMap<string, string>; ready: boolean };
export const TabletopGroupArtContext = createContext<GroupArtState | undefined>(undefined);

// Touch needs to reach the hit object's menu recognizer even when this contact
// belongs to grouping. Mark the native event so no pan or individual drag starts.
const groupClaimedTouches = new WeakSet<globalThis.PointerEvent>();
export const isTabletopGroupTouch = (event: globalThis.PointerEvent) => groupClaimedTouches.has(event);

const stamp = ({ kind, id, revision }: GroupMemberStamp): GroupMemberStamp => ({ kind, id, revision });

function memberKey(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element) ||
      target.closest("[data-canvas-menu-button],[data-canvas-position-trigger]")) return;
  const element = target.closest("[data-encounter-participant-id],[data-remote-vehicle-id],[data-scene-marker-id],[data-art-select-key]");
  if (!element) return;
  for (const [attribute, kind] of [["data-encounter-participant-id", "participant"], ["data-remote-vehicle-id", "remote-vehicle"],
    ["data-scene-marker-id", "marker"]] as const) {
    const id = element.getAttribute(attribute);
    if (id) return kind + ":" + id;
  }
  return element.getAttribute("data-art-select-key") ?? undefined;
}

export function useTabletopGroupInteraction(board: CanvasGroupBoard, enabled: boolean, canEdit: boolean, view: MapArtView,
  viewport: RefObject<HTMLDivElement | null>, clearSingleSelection: () => void,
  selectionScope?: string) {
  const { id: table, version } = board.encounter;
  const inventory = useMemo(() => listGroupableCanvasMembers(board), [board]);
  // Membership changes (including art-only deletes) need a new group snapshot.
  // Movement and non-structural edits do not change this fingerprint.
  const inventoryKey = useMemo(() => JSON.stringify([...inventory.keys()].sort()), [inventory]);
  const { groups: stored, loaded, current, send } = useTabletopGroups(table, version, enabled, inventoryKey);
  const editable = canEdit && current;
  const groups = useMemo(() => projectTabletopGroups(stored, new Set(inventory.keys())), [stored, inventory]);
  const byMember = useMemo(() => new Map(groups.flatMap((group) => group.members.map((member) =>
    [groupMemberKey(member), group.id] as const))), [groups]);
  const visualScope = selectionScope ?? table;
  const activeScope = useRef(visualScope);
  const selectionRevision = useRef(0);
  const [selection, setSelection] = useState<{ scope: string; multi: boolean; keys: string[]; group?: string }>();
  const [notice, setNotice] = useState<{ table: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const [shift, setShift] = useState<GroupPreview>();
  const gesture = useRef<Engaged | undefined>(undefined);
  const request = useRef(false);
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const capabilities = useSyncExternalStore(subscribeToPointerCapabilities, pointerCapabilities, serverPointerCapabilities);
  const [lastPointer, setLastPointer] = useState<{ table: string; kind: "touch" | "mouse" }>();
  const lastKind = lastPointer?.table === table ? lastPointer.kind : undefined;
  // Touch-first devices start with the toggle. A hybrid led by mouse exposes
  // it after a deliberate touch; keyboard input leaves that choice alone.
  const touchToggle = canEdit && (lastKind === "touch" ? capabilities !== 0 : lastKind === undefined && !!(capabilities & 2));
  const local = selection?.scope === visualScope ? selection : undefined;
  const multi = touchToggle && local?.multi === true;
  useLayoutEffect(() => {
    activeScope.current = visualScope;
    selectionRevision.current++;
    setSelection((previous) => previous?.scope === visualScope ? previous : undefined);
  }, [visualScope]);

  useEffect(() => {
    if (!touchToggle) setSelection((previous) => previous?.scope === visualScope && previous.multi
      ? { ...previous, multi: false } : previous);
  }, [visualScope, touchToggle]);
  const keys = canEdit ? (local?.keys ?? []).filter((key) => inventory.has(key) && !byMember.has(key)) : [];
  const selected = groups.find(({ id }) => id === local?.group);
  useEffect(() => {
    if (!loaded || !current) return;
    setSelection((previous) => {
      if (previous?.scope !== visualScope) return previous;
      const group = groups.some(({ id }) => id === previous.group) ? previous.group : undefined;
      const keys = previous.keys.filter((key) => inventory.has(key) && !byMember.has(key));
      return group === previous.group && keys.length === previous.keys.length
        ? previous : { ...previous, group, keys };
    });
  }, [loaded, current, inventory, byMember, groups, visualScope]);
  const locked = selected?.members.some((member) => inventory.get(groupMemberKey(member))?.locked) === true;
  const validShift = enabled && canEdit && shift?.table === table && groups.some(({ id }) => id === shift.id);
  const activeShift = useMemo(() => {
    if (!validShift || !shift) return;
    const members = shift.members.filter((member) => inventory.get(groupMemberKey(member))?.revision === member.revision);
    if (members.length) return { ...shift, members };
  }, [inventory, shift, validShift]);
  const artOffsets = useMemo(() => activeShift ? new Map(activeShift.members.map((member) =>
    [groupMemberKey(member), { revision: member.revision, offset: activeShift.offset }] as const)) : emptyArtwork, [activeShift]);

  useEffect(() => {
    if (!shift) return;
    if (!activeShift) {
      setShift(undefined);
    } else if (activeShift.members.length !== shift.members.length) {
      setShift((previous) => previous === shift ? activeShift : previous);
    }
  }, [activeShift, shift]);

  useEffect(() => {
    const abort = () => {
      const current = gesture.current;
      if (!current) return;
      gesture.current = undefined;
      if (current.target.hasPointerCapture?.(current.pointerId)) current.target.releasePointerCapture(current.pointerId);
      setShift(undefined);
    };
    addEventListener("blur", abort);
    addEventListener("offline", abort);
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !gesture.current) return;
      event.preventDefault();
      event.stopPropagation();
      abort();
    };
    addEventListener("keydown", cancelOnEscape, true);
    return () => {
      removeEventListener("blur", abort);
      removeEventListener("offline", abort);
      removeEventListener("keydown", cancelOnEscape, true);
      clearTimeout(hold.current);
      abort();
    };
  }, [table, canEdit, visualScope]);

  function select(id: string) {
    selectionRevision.current++;
    clearSingleSelection();
    setSelection({ scope: visualScope, multi: false, keys: [], group: id });
  }

  function selectGroupForMember(key: string): boolean {
    const group = editable && byMember.get(key);
    if (!group) return false;
    select(group);
    return true;
  }

  function shouldPick(key: string | undefined, shifted: boolean, armed: boolean) {
    return editable && !!key && inventory.has(key) && (armed || shifted || byMember.has(key));
  }

  function observePointer(kind: unknown) {
    if (canEdit && capabilities && (kind === "mouse" || kind === "touch") && lastKind !== kind) {
      setLastPointer({ table, kind });
    }
  }

  function pointerCapture(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary === false || event.button !== 0 || !(event.target instanceof Node) ||
        !event.currentTarget.contains(event.target)) return;
    const kind = event.pointerType;
    observePointer(kind);
    const armed = multi && kind !== "mouse";
    if (!shouldPick(memberKey(event.target), event.shiftKey, armed)) return;
    // Select on click, not pointerdown; never start an individual piece drag.
    if (kind === "touch") groupClaimedTouches.add(event.nativeEvent);
    else event.stopPropagation();
  }

  function clickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
    const key = memberKey(event.target);
    const kind = "pointerType" in event.nativeEvent ? event.nativeEvent.pointerType : undefined;
    // Some browsers deliver the activation click without a matching
    // pointerdown when switching input. Keyboard clicks have no pointer type.
    observePointer(kind);
    const armed = multi && kind !== "mouse";
    if (!key || !shouldPick(key, event.shiftKey, armed)) {
      if (!armed && keys.length && key) setSelection({ scope: visualScope, multi: false, keys: [] });
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (selectGroupForMember(key)) return;
    selectionRevision.current++;
    clearSingleSelection();
    const next = keys.includes(key) ? keys.filter((value) => value !== key) : [...keys, key].slice(0, maxTabletopGroupMembers);
    setSelection({ scope: visualScope, multi: armed, keys: next });
  }

  function clearChoices() {
    selectionRevision.current++;
    setSelection((previous) => previous?.scope === visualScope && (previous.keys.length || previous.group)
      ? { scope: visualScope, multi: previous.multi, keys: [] } : previous);
  }

  function toggleMulti() {
    if (!touchToggle) return;
    selectionRevision.current++;
    clearSingleSelection();
    setSelection({ scope: visualScope, multi: !multi, keys: multi ? [] : keys });
  }

  async function commit(command: TabletopGroupCommand, preview?: GroupPreview) {
    if (request.current || !editable) return;
    request.current = true;
    const selectionAtRequest = selectionRevision.current;
    setBusy(true);
    setNotice(undefined);
    if (preview) {
      clearTimeout(hold.current);
      setShift(preview);
      hold.current = setTimeout(() => setShift((previous) => previous?.id === preview.id && previous.offset === preview.offset
        ? undefined : previous), 10_000);
    }
    try {
      const result = await send(command);
      // A late ack changes the group ledger, not a newer local choice.
      if (activeScope.current !== visualScope || selectionRevision.current !== selectionAtRequest) return;
      if (result.createdId) select(result.createdId);
      if (command.type === "ungroup") {
        setShift((previous) => previous?.table === table && previous.id === command.id ? undefined : previous);
        setSelection({ scope: visualScope, keys: [], multi: false });
      }
    } catch (cause) {
      if (preview) setShift((previous) => previous?.offset === preview.offset ? undefined : previous);
      if (activeScope.current === visualScope)
        setNotice({ table, text: cause instanceof Error ? cause.message : "Não foi possível atualizar o grupo." });
    } finally { request.current = false; setBusy(false); }
  }

  function create() {
    if (keys.length < 2) return;
    const members = keys.map((key) => stamp(inventory.get(key)!));
    void commit({ type: "group", members, expectedVersion: version });
  }

  function remove() {
    if (selected) void commit({ type: "ungroup", id: selected.id, expectedVersion: version });
  }

  function draft(id: string): GroupPreview | undefined {
    if (!editable || request.current || selected?.id !== id || locked) return;
    return { table, version, id, members: selected.members.map((member) => stamp(inventory.get(groupMemberKey(member))!)),
      offset: { columns: 0, rows: 0 } };
  }

  function start(id: string, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || event.isPrimary === false || gesture.current) return;
    const base = draft(id);
    if (!base || view.cellSize <= 0) return;
    event.stopPropagation();
    const target = event.currentTarget;
    try { target.setPointerCapture(event.pointerId); }
    catch { return; }
    gesture.current = { base, pointerId: event.pointerId, x: event.clientX, y: event.clientY, cellSize: view.cellSize, target };
  }

  function track(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    setShift({ ...drag.base, offset: {
      columns: Math.round((event.clientX - drag.x) / drag.cellSize),
      rows: Math.round((event.clientY - drag.y) / drag.cellSize),
    } });
  }

  function release(pointerId: number) {
    const drag = gesture.current;
    if (!drag || drag.pointerId !== pointerId) return;
    gesture.current = undefined;
    if (drag.target.hasPointerCapture(pointerId)) drag.target.releasePointerCapture(pointerId);
    return drag;
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const drag = release(event.pointerId);
    if (!drag) return;
    event.stopPropagation();
    const bounds = viewport.current?.getBoundingClientRect();
    const offset = { columns: Math.round((event.clientX - drag.x) / drag.cellSize), rows: Math.round((event.clientY - drag.y) / drag.cellSize) };
    if (!bounds || event.clientX < bounds.left || event.clientX >= bounds.right || event.clientY < bounds.top || event.clientY >= bounds.bottom ||
        (!offset.columns && !offset.rows)) { setShift(undefined); return; }
    const preview = { ...drag.base, offset };
    void commit({ type: "move-group", id: drag.base.id, members: drag.base.members, expectedVersion: drag.base.version, offset }, preview);
  }

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (release(event.pointerId)) setShift(undefined);
  }

  function prepareMenu(pointerId?: number) {
    if (pointerId !== undefined && release(pointerId)) setShift(undefined);
    return !gesture.current;
  }

  function nudge(id: string, offset: GroupOffset) {
    const base = draft(id);
    if (base) void commit({ type: "move-group", id, members: base.members, expectedVersion: base.version, offset }, { ...base, offset });
  }

  return { groups, keys, selected, locked, multi, touchToggle, busy: busy || (loaded && !current), writing: busy, notice: notice?.table === table ? notice.text : undefined,
    inventory, artOffsets, grouped: byMember, groupSnapshotReady: current, canEdit: canEdit && loaded, preview: activeShift, select, selectGroupForMember, clearChoices, toggleMulti, pointerCapture, clickCapture,
    create, remove, start, track, finish, cancel, nudge, prepareMenu };
}
