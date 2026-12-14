"use client";

import { createContext, useLayoutEffect, useRef, useState, type RefObject } from "react";

export type WorkspaceBox = { left: number; top: number; right: number; bottom: number };
export type WorkspacePoint = { x: number; y: number };
type WorkspaceSize = { width: number; height: number };
/** Adapt the map to usable space, not to a browser or device name. */
export function isMobileTabletopComposition(size: WorkspaceSize, coarsePointer: boolean) {
  return size.width > 0 && size.height > 0 && (
    size.width <= 560 || (coarsePointer && size.width <= 960 && size.height <= 500)
  );
}

const gap = 6;
const separate = (a: WorkspaceBox, b: WorkspaceBox) =>
  a.right + gap <= b.left || b.right + gap <= a.left || a.bottom + gap <= b.top || b.bottom + gap <= a.top;

/** Places pixel-space UI within the canvas, without changing any camera/world coordinate. */
function findWorkspaceRect(size: WorkspaceSize, viewport: WorkspaceSize, occupied: readonly WorkspaceBox[],
  preferred: WorkspacePoint, preferBottom = false): { best: WorkspacePoint | undefined; fallback: WorkspacePoint } {
  const maxX = Math.max(gap, viewport.width - size.width - gap);
  const maxY = Math.max(gap, viewport.height - size.height - gap);
  const clamp = (value: number, max: number) => Math.max(gap, Math.min(max, value));
  const fallback = { x: clamp(preferred.x, maxX), y: clamp(preferred.y, maxY) };
  const columns = new Set([fallback.x, gap, maxX]);
  const rows = new Set([fallback.y, gap, maxY]);
  for (const box of occupied) {
    columns.add(clamp(box.left - size.width - gap, maxX));
    columns.add(clamp(box.right + gap, maxX));
    rows.add(clamp(box.top - size.height - gap, maxY));
    rows.add(clamp(box.bottom + gap, maxY));
  }
  let best: WorkspacePoint | undefined;
  let score = Infinity;
  for (const y of rows) for (const x of columns) {
    const rect = { left: x, top: y, right: x + size.width, bottom: y + size.height };
    if (!occupied.every((box) => separate(rect, box))) continue;
    const next = preferBottom ? maxY - y + x * 0.65 : Math.hypot(x - preferred.x, y - preferred.y);
    if (next < score) { best = { x, y }; score = next; }
  }
  return { best, fallback };
}

export function placeWorkspaceRect(size: WorkspaceSize, viewport: WorkspaceSize, occupied: readonly WorkspaceBox[],
  preferred: WorkspacePoint, soft: readonly WorkspaceBox[] = []) {
  // Prefer staying off the object's ink. If its bounds fill the board, keep
  // docks and earlier handles protected before falling back to a clamped point.
  const first = findWorkspaceRect(size, viewport, [...occupied, ...soft], preferred);
  return first.best ?? (soft.length ? findWorkspaceRect(size, viewport, occupied, preferred).best : undefined) ?? first.fallback;
}

/** For controls that must not occlude a dock even at their fallback size. */
export function placeWorkspaceRectStrict(size: WorkspaceSize, viewport: WorkspaceSize,
  occupied: readonly WorkspaceBox[], preferred: WorkspacePoint) {
  if (size.width + 2 * gap > viewport.width || size.height + 2 * gap > viewport.height) return undefined;
  return findWorkspaceRect(size, viewport, occupied, preferred).best;
}

export function placeWorkspaceDice(size: WorkspaceSize, viewport: WorkspaceSize, occupied: readonly WorkspaceBox[]) {
  // Retain the usual rendering unless the free region is truly too small.
  // Scale the presentation, never the roll or its hit behaviour.
  for (const scale of [1, 0.9, 0.8, 0.7]) {
    const scaled = { width: size.width * scale, height: size.height * scale };
    if (scaled.width + 2 * gap > viewport.width || scaled.height + 2 * gap > viewport.height) continue;
    const { best } = findWorkspaceRect(scaled, viewport, occupied, { x: gap, y: viewport.height - scaled.height - gap }, true);
    if (best) return { ...best, scale };
  }
  // The optional animation must never cover controls when the workspace
  // cannot fit it. The normal roll result remains in the activity feed.
  return undefined;
}

type WorkspaceLayout = {
  controls: WorkspaceBox[];
  trayPriority: boolean;
  mobile: boolean;
  cameraHeight?: number;
  commandHeight?: number;
  mobileCombatHeight?: number;
  keyboardInset?: number;
  visualTopInset?: number;
  mobileFeedbackHeight?: number;
  appNavigationHeight?: number;
  appNavigationWidth?: number;
  trayClearance?: number;
  group?: WorkspacePoint;
  dice?: WorkspacePoint & { scale: number; receipt: string };
};
const empty: WorkspaceLayout = { controls: [], trayPriority: false, mobile: false };
export const TabletopWorkspaceLayout = createContext<readonly WorkspaceBox[]>([]);

const slots = {
  play: '[data-tabletop-zone="play"]',
  tools: '[data-tabletop-zone="tools"]',
  brush: "[data-tabletop-tool-panel]",
  navigation: '[data-tabletop-zone="navigation"]',
  application: '[data-tabletop-zone="application"]',
  camera: '[data-tabletop-zone="camera"]',
  selection: '[data-tabletop-zone="selection"]',
  pieces: '[data-tabletop-zone="pieces"]',
  group: "[data-tabletop-group-controls]",
  panel: '[data-tabletop-panel-dock]',
  viewport: "[data-map-viewport]",
  canvas: "[data-encounter-canvas]",
  dice: "[data-tabletop-dice-dock]",
  safe: "[data-tabletop-safe-frame]",
  formatting: '[data-tabletop-zone="text-formatting"]',
  textProperty: '[data-tabletop-zone="text-property"]',
  commands: '[data-tabletop-zone="mobile-commands"]',
  mobileCombat: '[data-tabletop-zone="mobile-combat"]',
  textNotice: '[data-tabletop-zone="text-notice"]',
  mobileFeedback: '[data-tabletop-zone="mobile-feedback"]',
} as const;
type Slot = keyof typeof slots;
const keys = Object.keys(slots) as Slot[];
const slotSelector = Object.values(slots).join(",");
const controlSlots: Slot[] = ["play", "tools", "brush", "navigation", "application", "camera", "selection", "pieces", "panel", "commands", "formatting", "textProperty", "mobileCombat", "textNotice", "mobileFeedback"];

function relativeBox(rect: DOMRect, origin: DOMRect): WorkspaceBox {
  return { left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top };
}

function visibleControl(el: HTMLElement | null | undefined): el is HTMLElement {
  return !!el?.isConnected && !el.closest("[inert],[hidden]") &&
    getComputedStyle(el).visibility !== "hidden" && !el.matches(":disabled");
}

export function focusTabletopControl(root: HTMLElement | null, trigger?: HTMLElement | null) {
  const tray = root?.querySelector<HTMLElement>(slots.pieces + ' button[data-piece-toggle]');
  const board = root?.querySelector<HTMLElement>(slots.viewport);
  for (const candidate of [trigger, tray, board]) {
    if (!visibleControl(candidate)) continue;
    candidate.focus({ preventScroll: true });
    if (candidate.ownerDocument.activeElement === candidate) return;
  }
}

/** One observer for live workspace slots. Pointer movement is never a measurement source. */
export function useTabletopWorkspaceLayout(rootRef: RefObject<HTMLElement | null>) {
  const [layout, setLayout] = useState<WorkspaceLayout>(empty);
  const queueLayout = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const win = root?.ownerDocument.defaultView;
    if (!root || !win || !win.ResizeObserver) return;
    const elements = new Map<Slot, HTMLElement>();
    let frame = 0;
    let snapshot = "";
    let blocked = false;
    let lastMobile: boolean | undefined;
    let focusFrame = 0;

    function handOffResponsiveFocus(mobile: boolean) {
      const doc = root!.ownerDocument;
      const before = doc.activeElement;
      if (!(before instanceof HTMLElement) || !root!.contains(before)) return;
      const advance = before.matches("[data-tabletop-advance]");
      const currentCommand = before.closest<HTMLElement>("[data-tabletop-mobile-command]")?.dataset.tabletopMobileCommand;
      const desktopOwner = (["play", "pieces", "tools", "camera", "navigation"] as const)
        .find((name) => elements.get(name)?.contains(before));
      if (!advance && !currentCommand && !desktopOwner) return;
      const key = desktopOwner === "navigation" ? "scene" : desktopOwner;
      const desktopSlot = currentCommand === "scene" ? "navigation" : currentCommand;
      const selector = advance
        ? (mobile ? slots.mobileCombat : slots.play) + " [data-tabletop-advance]"
        : mobile && key ? `[data-tabletop-mobile-command="${key}"]`
        : desktopSlot && Object.hasOwn(slots, desktopSlot) ? slots[desktopSlot as Slot] + " button" : undefined;
      if (focusFrame) win!.cancelAnimationFrame(focusFrame);
      let attempts = 4;
      function restore() {
        focusFrame = 0;
        if (!root!.isConnected || (doc.activeElement !== doc.body && doc.activeElement !== before)) return;
        const active = selector ? root!.querySelector<HTMLElement>(selector) : null;
        if (visibleControl(active) && active.getClientRects().length) {
          active.focus({ preventScroll: true });
        } else if (--attempts) focusFrame = win!.requestAnimationFrame(restore);
        else focusTabletopControl(root);
      }
      focusFrame = win!.requestAnimationFrame(restore);
    }
    const coarse = win.matchMedia?.("(any-pointer: coarse)");
    const visual = win.visualViewport;
    const measure = () => {
      frame = 0;
      const canvas = elements.get("canvas");
      const board = elements.get("viewport");
      if (!canvas || !board) return;
      const box = canvas.getBoundingClientRect();
      const viewport = board.getBoundingClientRect();
      const mobile = isMobileTabletopComposition(viewport, coarse?.matches ?? false);
      if (lastMobile !== undefined && lastMobile !== mobile) handOffResponsiveFocus(mobile);
      lastMobile = mobile;
      // Pin the mobile controls to the visual viewport when the keyboard
      // overlays, rather than resizing, the document. Don't confuse pinch-zoom
      // of browser chrome with a keyboard.
      const keyboardInset = mobile && visual?.scale === 1
        ? Math.max(0, Math.round(viewport.bottom - (visual.offsetTop + visual.height))) : 0;
      const visualTopInset = mobile && visual?.scale === 1
        ? Math.max(0, Math.round(visual.offsetTop - root!.getBoundingClientRect().top)) : 0;
      const trayPriority = !mobile && elements.get("pieces")?.dataset.trayMode === "expanded" &&
        getComputedStyle(canvas).getPropertyValue("--tabletop-tray-priority").trim() === "1";
      if (trayPriority && !blocked) {
        const active = root.ownerDocument.activeElement;
        if (active && (elements.get("tools")?.contains(active) || elements.get("play")?.contains(active))) focusTabletopControl(root);
      }
      blocked = trayPriority;
      const worldBoxes = controlSlots.flatMap((name) => {
        if (trayPriority && (name === "play" || name === "tools" || name === "brush")) return [];
        const el = elements.get(name);
        const rect = el?.getBoundingClientRect();
        return rect?.width && rect.height ? [{ name, rect }] : [];
      });
      const controls = worldBoxes.map(({ rect }) => relativeBox(rect, viewport));
      const safe = elements.get("safe")?.getBoundingClientRect();
      if (safe) {
        // A device cutout or an outer safe gutter is also reserved canvas space.
        if (safe.left > viewport.left) controls.push({ left: 0, top: 0, right: safe.left - viewport.left, bottom: viewport.height });
        if (safe.right < viewport.right) controls.push({ left: safe.right - viewport.left, top: 0, right: viewport.width, bottom: viewport.height });
        if (safe.top > viewport.top) controls.push({ left: 0, top: 0, right: viewport.width, bottom: safe.top - viewport.top });
        if (safe.bottom < viewport.bottom) controls.push({ left: 0, top: safe.bottom - viewport.top, right: viewport.width, bottom: viewport.height });
      }
      const groupEl = elements.get("group");
      const groupSize = groupEl?.offsetWidth && groupEl.offsetHeight ? { width: groupEl.offsetWidth, height: groupEl.offsetHeight } : undefined;
      const group = groupSize ? placeWorkspaceRect(groupSize, viewport, controls,
        { x: (viewport.width - groupSize.width) / 2, y: 64 }) : undefined;
      const groupBox = group && groupSize && {
        left: group.x, top: group.y, right: group.x + groupSize.width, bottom: group.y + groupSize.height,
      };
      if (groupBox) controls.push(groupBox);
      const diceEl = elements.get("dice");
      const diceBounds = safe ?? box;
      const diceOccupied = worldBoxes.map(({ rect }) => relativeBox(rect, diceBounds));
      if (groupBox) {
        const dx = viewport.left - diceBounds.left;
        const dy = viewport.top - diceBounds.top;
        diceOccupied.push({ left: groupBox.left + dx, top: groupBox.top + dy, right: groupBox.right + dx, bottom: groupBox.bottom + dy });
      }
      const dicePoint = diceEl?.offsetWidth && diceEl.offsetHeight ?
        placeWorkspaceDice({ width: diceEl.offsetWidth, height: diceEl.offsetHeight }, diceBounds, diceOccupied) : undefined;
      const receipt = diceEl?.dataset.tabletopDiceDock;
      const dice = dicePoint && receipt ? { ...dicePoint, receipt,
        x: dicePoint.x + diceBounds.left - box.left, y: dicePoint.y + diceBounds.top - box.top } : undefined;
      const application = worldBoxes.find(({ name }) => name === "application")?.rect;
      const appNavigationHeight = application?.height;
      const appNavigationWidth = application?.width;
      const mobileFeedbackHeight = worldBoxes.find(({ name }) => name === "mobileFeedback")?.rect.height;
      const commandHeight = worldBoxes.find(({ name }) => name === "commands" || name === "formatting")?.rect.height;
      const mobileCombatHeight = worldBoxes.find(({ name }) => name === "mobileCombat")?.rect.height;
      const cameraHeight = worldBoxes.find(({ name }) => name === "camera")?.rect.height;
      const tray = worldBoxes.find(({ name }) => name === "pieces")?.rect;
      const trayClearance = tray && Math.max(0, box.bottom - tray.top);
      const next = { controls, trayPriority, mobile, cameraHeight, commandHeight, keyboardInset, visualTopInset, mobileCombatHeight, mobileFeedbackHeight, appNavigationHeight, appNavigationWidth, trayClearance, group, dice };
      const serialized = JSON.stringify(next);
      if (serialized !== snapshot) {
        snapshot = serialized;
        setLayout((previous) => ({
          ...next, controls: JSON.stringify(previous.controls) === JSON.stringify(controls) ? previous.controls : controls,
        }));
      }
    };
    const queue = () => { if (!frame) frame = win.requestAnimationFrame(measure); };
    queueLayout.current = queue;
    const resized = new win.ResizeObserver(queue);
    function observeSlots() {
      for (const name of keys) {
        const old = elements.get(name);
        const next = root!.querySelector<HTMLElement>(slots[name]);
        if (old === next) continue;
        if (old) resized.unobserve(old);
        if (next) { elements.set(name, next); resized.observe(next); }
        else elements.delete(name);
      }
      queue();
    }
    const mutations = new win.MutationObserver((entries) => {
      if (entries.some(({ type, addedNodes, removedNodes }) => type === "childList" &&
          [...addedNodes, ...removedNodes].some((node) => node instanceof Element &&
            (node.matches(slotSelector) || !!node.querySelector(slotSelector))))) observeSlots();
      else if (entries.some(({ type }) => type === "attributes")) queue();
    });
    resized.observe(root);
    observeSlots();
    mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-tray-mode", "data-compact-play-rail", "hidden", "data-tabletop-mobile"] });
    win.addEventListener("resize", queue);
    coarse?.addEventListener("change", queue);
    visual?.addEventListener("resize", queue);
    visual?.addEventListener("scroll", queue);
    root.addEventListener("scroll", queue, { passive: true });
    return () => {
      queueLayout.current = null;
      if (frame) win.cancelAnimationFrame(frame);
      if (focusFrame) win.cancelAnimationFrame(focusFrame);
      resized.disconnect();
      mutations.disconnect();
      win.removeEventListener("resize", queue);
      coarse?.removeEventListener("change", queue);
      visual?.removeEventListener("resize", queue);
      visual?.removeEventListener("scroll", queue);
      root.removeEventListener("scroll", queue);
    };
  }, [rootRef]);
  useLayoutEffect(() => {
    // CSS moves the mobile docks when these measurements are committed. Their
    // rectangles can change without resizing, so sample the new positions
    // through the same batched measurement before treating them as obstacles.
    if (layout.mobile) queueLayout.current?.();
  }, [layout.mobile, layout.keyboardInset, layout.visualTopInset, layout.commandHeight, layout.mobileCombatHeight,
    layout.mobileFeedbackHeight, layout.appNavigationHeight, layout.appNavigationWidth, layout.cameraHeight]);
  return layout;
}
