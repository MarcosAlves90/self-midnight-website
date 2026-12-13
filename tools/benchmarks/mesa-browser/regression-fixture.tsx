import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { applyEncounterPageEvent } from "@/components/pages/encounter/encounter-event-application";
import { EncounterLiveConsole } from "@/components/pages/encounter/encounter-live-console";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { setPersonalForm } from "@/modules/power-uses/domain/personal-form-session";
import { applyEncounterEvent, createEncounterState, type EncounterEvent } from "@/modules/encounter-state";
import { changeDragLease, parseDragMessage, type DragLease, type DragProjection } from "@/lib/tabletop-drag";
import { applyTabletopSceneAssetCommand } from "@/services/repository/tabletop-scene-assets";
import type { TabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { groupMemberKey, parseTabletopGroupCommand, type TabletopGroupSnapshot } from "@/lib/tabletop-groups";
import { addFixtureStroke, artAnchor, changeFixtureText, disconnectFixtureText, rejectFixtureText, reconnectFixtureText, observeStroke, observeText, observePlacement, placeFixtureArt, publishDrag, publishFixtureArt, restoreFixtureArt, setResizeFixtureStroke,
  tableId, type FixtureArtDelivery } from "./regression-map-art";
import { layerOrderFixture } from "./regression-layer-order";
import { fixtureAccount, syntheticToken } from "./regression-auth";
import { Sidebar, SidebarContent, SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import "@/app/globals.css";

if (!["127.0.0.1", "localhost"].includes(location.hostname)) throw new Error("Local fixture only");
const parameters = new URLSearchParams(location.search);
const player = parameters.get("role") === "player";
const usePersonalFixture = parameters.get("preferences") === "1";
const preferenceRoom = parameters.get("preferenceRoom");
const layerListing = parameters.has("layerList");
const heavyLayerListing = layerListing && parameters.has("heavyLayers");
const indicators = parameters.get("indicators") === "1";
const positionControls = parameters.get("positionControls") === "1" || layerListing || indicators;
const contextMenus = parameters.has("contextMenus") || indicators;
const sidebarFixture = parameters.get("sidebar") === "1";
const sidebarReaction = sidebarFixture && player && parameters.has("sidebarReaction");
const stickyNotes = parameters.get("stickyNotes") === "1";
const trayLibrary = parameters.get("trayLibrary") === "1";
const navigationFixture = parameters.get("immersiveNavigation") === "1";
const room = parameters.get("room");
const resizeShape = parameters.get("resizeShape");
const layerOrder = (parameters.has("layerTiming") || layerListing || usePersonalFixture || indicators || trayLibrary) && room
  ? layerOrderFixture(usePersonalFixture ? room + ":" + tableId : room, layerListing, heavyLayerListing) : undefined;
if (resizeShape) setResizeFixtureStroke(resizeShape, Number(parameters.get("inkWidth")));
if (layerListing) restoreFixtureArt({ channel: "text", value: { texts: [
  { id: "caption", text: "Synthetic caption", anchor: { x: 1, y: -1 }, revision: 0 },
  { id: "distant-label", text: "Texto distante " + "M".repeat(76), anchor: { x: 100, y: -64 }, revision: 0 },
] } });

const storagePrefix = parameters.get("artReload") === "1" && room && /^[a-f0-9-]{36}$/.test(room)
  ? "mesa-regression-art:" + room + ":" : undefined;
if (storagePrefix) for (const name of ["image", "drawing", "text"]) {
  const stored = localStorage.getItem(storagePrefix + name);
  if (stored) restoreFixtureArt(JSON.parse(stored));
}
const gm = "mesa-test-gm";
const guest = "mesa-test-player";
let state = createEncounterState(tableId);
for (const [id, label, userId, x, y, initiative] of [
  ["lead", "Synthetic Lead", gm, 10, 10, 15],
  ["group-a", "Group A", gm, -10, 5, 10],
  ["group-b", "Group B", guest, -5, 5, 5],
] as const) {
  state = applyEncounterEvent(state, { type: "add-participant",
    participant: { id, label: layerListing ? (id === "lead" ? "Original Hidden Driver" : "Eco duplicado") : label,
      userId: sidebarFixture && player && !sidebarReaction && id === "lead" ? guest : userId, initiative, position: { x, y },
      ...(indicators ? { sizeRank: id === "group-a" ? -4 : id === "group-b" ? -1 : -2,
        characterId: "indicator-fixture-" + id } : {}) },
  }).state;
}
state = { ...state, tabletopAssets: { library: trayLibrary
  ? [{ id: "box-asset", kind: "object", label: "Caixa fictícia", material: "wood" }, { id: "ride-asset", kind: "mount", label: "Montaria fictícia" }]
  : contextMenus ? [{ id: "bike-asset", kind: "mount", label: "Synthetic Bike" }] : [], markers: [
  { id: "note", kind: "note", color: "yellow", text: parameters.has("noteOverflow") ? "Conteúdo sintético da anotação.\n".repeat(12).trim() : "Synthetic note", position: { x: 5, y: 15 },
    ...(indicators ? { positionLocked: true as const, style: { size: 1, fontSize: 12 } } : {}) },
  ...(contextMenus ? [{ id: "bike", kind: "mount" as const, assetId: "bike-asset", position: { x: -20, y: -10 },
    ...(indicators ? { positionLocked: true as const } : {}) }] : []),
  ...Array.from({ length: heavyLayerListing ? 16 : 0 }, (_, index) => ({
    id: "cover-" + index, kind: "note" as const, color: "pink" as const, text: "Cover " + index,
    position: { x: 5, y: 5 }, style: { size: 4, fontSize: 12 },
  })),
] } };
if (positionControls) {
  const lead = state.participants.lead;
  state = { ...state, participants: { ...state.participants, lead: { ...lead,
    characterId: "synthetic-driver", vehicleAssetId: "synthetic-vehicle", vehicleLabel: layerListing ? "Original Private Rover" : "Synthetic Rover", vehicleControlMode: "remote",
    vehiclePosition: { x: -5, y: 15 },
    ...(indicators ? { positionLocked: true, vehiclePositionLocked: true } : {}),
    vehicleProfile: { kind: "vehicle", size: "large", strength: 4, defense: -1, toughness: 7, features: ["Remote Control"],
      speed: [{ mode: "ground", effectId: "speed", rank: 2 }] },
  } } };
}
if (indicators) {
  restoreFixtureArt({ channel: "image", value: { images: [{ id: "parchment", width: 200, height: 140, revision: 0,
    positionLocked: true, placement: { x: 0, y: 0, width: 4 } }] } });
  restoreFixtureArt({ channel: "drawing", value: { strokes: [{ id: "ink", revision: 0, positionLocked: true,
    brush: { color: "#F2AD41", width: 5 }, points: [{ x: 0, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 3 }] }] } });
  restoreFixtureArt({ channel: "text", value: { texts: [{ id: "caption", text: "Synthetic caption",
    revision: 0, positionLocked: true, anchor: { x: 1, y: -1 } }] } });
}
if (layerListing) {
  state = applyEncounterEvent(state, { type: "add-participant", participant: {
    id: "unplaced-private-item", label: "Unplaced Source Record", userId: guest, initiative: 0,
  } }).state;
  state = applyEncounterEvent(state, { type: "add-participant", participant: {
    id: "created-object", label: "Barreira visível", kind: "object", initiative: 0, position: { x: 15, y: 5 },
  } }).state;
  // An ordinary Create object paints a layer but is not an initiative or group member.
  state = { ...state, initiativeOrder: state.initiativeOrder.filter((id) => id !== "created-object"),
    sustainedObjectEffects: [{ kind: "created", actorId: "lead", objectId: "created-object",
      powerId: "fixture-create", maintainedRound: 1, effectToughness: 4, volumeRank: 2 }] };
}
if (sidebarFixture && parameters.has("sidebarCombat")) {
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  if (sidebarReaction) state = { ...state, pendingDisarmCounter: {
    attackerId: "lead", defenderId: "group-b", weaponAssetId: "synthetic-weapon",
    weaponObjectId: "synthetic-weapon-object", round: state.round, allowedVersion: layerOrder?.version() ?? 1,
  } };
}
if (trayLibrary) {
  state = applyEncounterEvent(state, { type: "add-participant", participant: {
    id: "manual-wall", label: "Parede manual", kind: "object", initiative: 0,
  } }).state;
}
const session = layerListing ? setPersonalForm(applySessionEvent(createSessionState(), {
  type: "register-participant", participantId: "lead", kind: "character",
}).state, "lead", { powerId: "fixture-morph", effectId: "morfar", rank: 1, maintainedRound: 1,
  alternateAppearance: "Máscara visível" }) : undefined;
let groups: TabletopGroupSnapshot = { version: 1, groups: [{ id: "synthetic-group", members: [
  { kind: "participant", id: "group-a" }, { kind: "participant", id: "group-b" },
  ...(contextMenus && parameters.has("contextGroupMarkers") ? [
    { kind: "marker" as const, id: "note" }, { kind: "marker" as const, id: "bike" },
  ] : []),
  ...(parameters.has("groupedResize") ? [{ kind: "stroke" as const, id: "ink" }] : []),
] }] };
const groupStorage = layerOrder ? "mesa-regression-groups:" + room : undefined;
function currentGroups() {
  const stored = groupStorage && localStorage.getItem(groupStorage);
  return stored ? JSON.parse(stored) as TabletopGroupSnapshot : groups;
}
let canonical: EncounterDocument = { id: tableId, adminId: gm, participantUserIds: [guest],
  title: "Synthetic mixed tabletop", tabletop: true, status: "active", state, version: layerOrder?.version() ?? 1,
  createdAt: new Date(0), updatedAt: new Date(0), ...(session ? { session } : {}),
};

const trayStorage = trayLibrary && room && /^[a-f0-9-]{36}$/.test(room) ? "mesa-regression-piece-placement:" + room : undefined;
if (trayStorage) {
  const recovered = localStorage.getItem(trayStorage);
  if (recovered) {
    const saved = JSON.parse(recovered) as Pick<EncounterDocument, "version" | "state">;
    canonical = { ...canonical, version: Math.max(canonical.version, saved.version), state: saved.state };
  }
}
if (stickyNotes && storagePrefix) {
  const recovered = localStorage.getItem(storagePrefix + "scene-notes");
  if (recovered) {
    const saved = JSON.parse(recovered) as Pick<EncounterDocument, "version"> & { assets: EncounterDocument["state"]["tabletopAssets"] };
    if (saved.assets && saved.version >= canonical.version)
      canonical = { ...canonical, version: saved.version, state: { ...canonical.state, tabletopAssets: saved.assets } };
  }
}

type Gate = "preview" | "write" | "snapshot" | "text-ack";
type Delivery = { encounter: EncounterDocument } | { drag: DragProjection } | { art: FixtureArtDelivery };
const listeners = new Set<(data: EncounterDocument) => void>();
const channel = parameters.has("room") ? new BroadcastChannel("mesa-regression:" + parameters.get("room")) : undefined;
let lease: DragLease | undefined;
let drag: DragProjection = { version: 0, settling: [] };
const queues: Record<Gate, (() => void)[]> = { preview: [], write: [], snapshot: [], "text-ack": [] };
const held = new Set<Gate>();
let requestedDice = 0;
let diceFaces: number[] = [17, 6];
const trace = {
  writes: [] as { type: string; version: number; position?: { x: number; y: number } }[],
  previews: [] as string[],
  groupWrites: [] as string[],
  preferenceReads: 0,
  diceReceiptReads: 0,
  preferenceWrites: [] as boolean[],
  failPreferenceWrite: false,
  layerReads: 0,
  layerWrites: [] as { action: string; requestedAt: number; committedAt?: number; status?: number }[],
  canvasTimings: [] as { kind: "group" | "text" | "drawing"; requestedAt: number; committedAt?: number }[],
  artWrites: [] as { target: string; x: number; y: number }[],
  textWrites: [] as Parameters<typeof changeFixtureText>[0][],
  strokeWrites: [] as Parameters<typeof addFixtureStroke>[0]["stroke"][],
  strokeAborts: 0,
  libraryReads: [] as { category: string; query: string; cursor?: string }[],
  libraryPlacements: [] as { id: string; x: number; y: number }[],
  sceneWrites: [] as TabletopSceneAssetCommand[],
  canonicalVersion: canonical.version,
  paintedVersion: 0,
  failWrite: false,
  loseNextTextAck: false,
  disconnectFixtureText,
  rejectFixtureText,
  reconnectFixtureText,
  failLayerReadOnce: false,
  rejectLayerWriteOnce: false,
  pending: (gate: Gate) => queues[gate].length,
  hold: (gate: Gate) => { held.add(gate); },
  release: (gate: Gate, newestFirst = false) => {
    held.delete(gate);
    const jobs = queues[gate].splice(0);
    for (const job of newestFirst ? jobs.reverse() : jobs) job();
  },
  rollDice: (faces?: number[]) => {
    diceFaces = faces ? [...faces] : [17, 6];
    requestedDice++;
    if (faces) {
      // A synthetic authorized action result, not a write from the browser UI.
      canonical = { ...canonical, version: canonical.version + 1 };
      broadcast({ encounter: canonical });
    }
  },
  removeImageSnapshot: () => {
    if (!positionControls) throw Error("Not a position control scenario");
    broadcast({ art: { channel: "image", value: { images: [] } } });
  },
  artAnchor,
};
declare global { interface Window { mesaRegression: typeof trace } }
window.mesaRegression = trace;
function recordCanvasTiming(kind: (typeof trace.canvasTimings)[number]["kind"]) {
  if (!layerOrder) return;
  const entry: (typeof trace.canvasTimings)[number] = { kind, requestedAt: Date.now() };
  trace.canvasTimings.push(entry);
  return () => { entry.committedAt = Date.now(); };
}

function through(gate: Gate, job: () => void) {
  if (held.has(gate)) queues[gate].push(job);
  else job();
}
function receive(data: Delivery) {
  through("snapshot", () => {
    if ("drag" in data) publishDrag(data.drag);
    else if ("art" in data) {
      if (data.art.channel === "text" || data.art.channel === "drawing") restoreFixtureArt(data.art);
      else publishFixtureArt(data.art);
    }
    else {
      if (layerOrder && canonical.version < data.encounter.version) canonical = data.encounter;
      for (const listener of listeners) listener(data.encounter);
    }
  });
}
if (channel) channel.onmessage = ({ data }: MessageEvent<Delivery>) => receive(data);
function broadcast(data: Delivery) {
  receive(data);
  channel?.postMessage(data);
}
observePlacement((command) => {
  if (player) throw new Error("Player cannot edit synthetic art");
  const { x, y } = command.placement;
  trace.artWrites.push({ target: command.target.kind + ":" + command.target.id, x, y });
  return new Promise<Response>((resolve, reject) => through("write", () => {
    try {
      if (trace.failWrite) throw new Error("Fixture rejected canonical artwork write (409)");
      const art = placeFixtureArt(command);
      if (storagePrefix) localStorage.setItem(storagePrefix + art.channel, JSON.stringify(art));
      broadcast({ art });
      resolve(Response.json({ ok: true }));
    } catch (error) { reject(error); }
  }));
});

observeText((input) => {
  if (player) throw new Error("Player cannot edit synthetic art");
  trace.textWrites.push(input);
  const commit = recordCanvasTiming("text");
  return new Promise<Response>((resolve, reject) => through("write", () => {
    try {
      if (trace.failWrite) throw new Error("O texto mudou; tente novamente (409).");
      const art = changeFixtureText(input);
      commit?.();
      if (storagePrefix) localStorage.setItem(storagePrefix + art.channel, JSON.stringify(art));
      broadcast({ art });
      const id = input.type === "create-text" ? input.id : input.target.id;
      if (trace.loseNextTextAck) {
        trace.loseNextTextAck = false;
        reject(new TypeError("Simulated dropped text response."));
        return;
      }
      through("text-ack", () => resolve(Response.json({
        ok: true, textReceipt: art.channel === "text" ? art.value.texts.find((item) => item.id === id) : undefined,
      })));
    } catch (error) { reject(error); }
  }));
});

observeStroke((input, signal) => {
  if (player) throw new Error("Player cannot draw on the synthetic board");
  trace.strokeWrites.push(input.stroke);
  const aborted = () => { trace.strokeAborts++; };
  signal?.addEventListener("abort", aborted, { once: true });
  const commit = recordCanvasTiming("drawing");
  return new Promise<Response>((resolve, reject) => through("write", () => {
    try {
      signal?.throwIfAborted();
      if (trace.failWrite) throw new Error("Fixture rejected stroke (409)");
      const art = addFixtureStroke(input);
      commit?.();
      if (storagePrefix) localStorage.setItem(storagePrefix + art.channel, JSON.stringify(art));
      broadcast({ art });
      resolve(Response.json({ ok: true }));
    } catch (error) { reject(error); }
    finally { signal?.removeEventListener("abort", aborted); }
  }));
});

async function writeEncounter(command: { type: string }) {
  trace.writes.push({ type: command.type, version: canonical.version,
    ...("position" in command ? { position: command.position as { x: number; y: number } } : {}) });
  return new Promise<EncounterDocument>((resolve, reject) => through("write", () => {
    try {
      if ("expectedVersion" in command && command.expectedVersion !== canonical.version)
        throw new Error("Fixture refused a stale encounter version");
      if (trace.failWrite) throw new Error("Fixture rejected canonical write");
      const next = applyEncounterEvent(canonical.state, command as EncounterEvent);
      if (next.changed) {
        canonical = { ...canonical, version: canonical.version + 1, state: next.state };
        trace.canonicalVersion = canonical.version;
        broadcast({ encounter: canonical });
      }
      resolve(canonical);
    } catch (error) { reject(error); }
  }));
}

async function writeStickyNotes(command: TabletopSceneAssetCommand) {
  if (player || !stickyNotes) throw new Error("Player cannot edit the synthetic scene");
  trace.sceneWrites.push(command);
  return new Promise<void>((resolve, reject) => through("write", () => {
    try {
      if (trace.failWrite) throw new Error("A cena mudou. Tente novamente (409).");
      canonical = applyTabletopSceneAssetCommand(canonical, command, "sticky-" + (canonical.version + 1));
      trace.canonicalVersion = canonical.version;
      if (storagePrefix) localStorage.setItem(storagePrefix + "scene-notes", JSON.stringify({
        version: canonical.version, assets: canonical.state.tabletopAssets,
      }));
      broadcast({ encounter: canonical });
      resolve();
    } catch (error) { reject(error); }
  }));
}

async function moveSceneAsset(command: TabletopSceneAssetCommand) {
  if (player || command.type !== "move-scene-marker" || command.expectedVersion !== canonical.version ||
      command.markerId !== "note" || !canonical.state.tabletopAssets) throw new Error("Unsupported synthetic marker update");
  const assets = canonical.state.tabletopAssets;
  trace.writes.push({ type: command.type, version: canonical.version, position: command.position });
  canonical = { ...canonical, version: canonical.version + 1, state: { ...canonical.state,
    tabletopAssets: { ...assets, markers: assets.markers.map(marker =>
      marker.id === command.markerId ? { ...marker, position: command.position } : marker) },
  } };
  trace.canonicalVersion = canonical.version;
  broadcast({ encounter: canonical });
}

// Run the production publisher and subscriptions against a bounded in-page transport.
// Requests outside the fictional fixture are rejected rather than forwarded.
window.fetch = async (input, init) => {
  const url = new URL(String(input), location.origin);
  if (init?.signal?.aborted) throw init.signal.reason;
  if (url.origin !== location.origin) throw new Error("Unexpected external request in fixture");
  if (url.pathname === "/api/account/tabletop-preferences") {
    if (new Headers(init?.headers).get("Authorization") !== "Bearer " + await syntheticToken())
      return Response.json({}, { status: 401 });
    if (!usePersonalFixture) return Response.json({ showObjectActionButtons: true });
    const key = "mesa-regression-personal:" + preferenceRoom + ":" + fixtureAccount();
    if (init?.method === "GET") {
      trace.preferenceReads++;
      const saved = localStorage.getItem(key);
      return Response.json({ showObjectActionButtons: saved === "true" ||
        (saved === null && contextMenus && parameters.has("contextPreferenceOn")) });
    }
    if (init?.method === "PATCH" && typeof init.body === "string") {
      const { showObjectActionButtons } = JSON.parse(init.body);
      if (typeof showObjectActionButtons !== "boolean") return Response.json({}, { status: 400 });
      trace.preferenceWrites.push(showObjectActionButtons);
      return new Promise<Response>((resolve, reject) => through("write", () => {
        if (init.signal?.aborted) { reject(init.signal.reason); return; }
        if (trace.failPreferenceWrite) { resolve(Response.json({ message: "Não foi possível salvar sua preferência." }, { status: 503 })); return; }
        localStorage.setItem(key, String(showObjectActionButtons));
        resolve(Response.json({ showObjectActionButtons }));
      }));
    }
    throw new Error("Unexpected fixture preference request");
  }
  const prefix = "/api/encounters/" + tableId + "/";
  if (!url.pathname.startsWith(prefix)) throw new Error("Unexpected synthetic encounter route");
  const path = url.pathname.slice(prefix.length);
  if (path === "layer-order" && layerOrder && init?.method === "GET") {
    trace.layerReads++;
    if (trace.failLayerReadOnce) {
      trace.failLayerReadOnce = false;
      return Response.json({}, { status: 503 });
    }
    return Response.json(layerOrder.snapshot(!player));
  }
  if (path === "layer-order" && layerOrder && init?.method === "POST" && typeof init.body === "string") {
    const command = JSON.parse(init.body);
    const timing: (typeof trace.layerWrites)[number] = { action: command.command, requestedAt: Date.now() };
    trace.layerWrites.push(timing);
    return new Promise<Response>((resolve, reject) => through("write", () => {
      if (init.signal?.aborted) { reject(init.signal.reason); return; }
      if (trace.rejectLayerWriteOnce) {
        trace.rejectLayerWriteOnce = false;
        timing.status = 409;
        resolve(Response.json({ message: "A ordem da mesa mudou. Tente novamente." }, { status: 409 }));
        return;
      }
      const { response, version } = layerOrder.change(command, !player);
      timing.status = response.status;
      if (version !== undefined) {
        timing.committedAt = Date.now();
        canonical = { ...canonical, version };
        trace.canonicalVersion = version;
        broadcast({ encounter: canonical });
      }
      resolve(response);
    }));
  }
  if (path === "canvas-groups" && init?.method === "GET") return Response.json(currentGroups());
  if (path === "canvas-groups" && init?.method === "POST" && typeof init.body === "string" && !player) {
    const command = parseTabletopGroupCommand(JSON.parse(init.body));
    if (!command || command.type === "move-group") return new Response(null, { status: 400 });
    trace.groupWrites.push(command.type);
    const commit = recordCanvasTiming("group");
    if (layerOrder) await new Promise<void>((resolve) => through("write", resolve));
    groups = currentGroups();
    if (command.expectedVersion !== canonical.version) return new Response(null, { status: 409 });
    let createdId: string | undefined;
    let next = groups.groups;
    if (command.type === "group") {
      const occupied = new Set(next.flatMap(({ members }) => members.map(groupMemberKey)));
      const available = new Set(["participant:lead", "participant:group-a", "participant:group-b",
        "image:parchment", "stroke:ink", "text:caption",
        ...(canonical.state.tabletopAssets?.markers ?? []).map(({ id }) => "marker:" + id)]);
      if (command.members.some((member) => {
        const key = groupMemberKey(member);
        return !available.has(key) || occupied.has(key);
      })) return new Response(null, { status: 409 });
      createdId = "fixture-group-" + (canonical.version + 1);
      next = [...next, { id: createdId, members: command.members.map(({ kind, id }) => ({ kind, id })) }];
    } else {
      next = next.filter(({ id }) => id !== command.id);
      if (next.length === groups.groups.length) return new Response(null, { status: 404 });
    }
    canonical = { ...canonical, version: canonical.version + 1 };
    trace.canonicalVersion = canonical.version;
    groups = { version: canonical.version, groups: next };
    if (groupStorage) localStorage.setItem(groupStorage, JSON.stringify(groups));
    commit?.();
    broadcast({ encounter: canonical });
    return Response.json({ ...groups, createdId });
  }
  if (path === "dice-settings") return Response.json({ viewerEnabled: !parameters.has("diceOptOut"), ownSharing: true });
  if (path === "dice-receipts") {
    trace.diceReceiptReads++;
    const after = String(requestedDice);
    const ready = requestedDice > Number(url.searchParams.get("after") ?? 0);
    return Response.json({ after, eligible: true, receipts: ready && !parameters.has("dicePrivate")
      ? [{ id: "fixture-" + after, faces: diceFaces }] : [] });
  }
  if (path !== "drag-preview" || init?.method !== "POST" || typeof init.body !== "string" || player)
    throw new Error("Unexpected request in fixture: " + path);
  const message = parseDragMessage(JSON.parse(init.body));
  if (!message) return new Response(null, { status: 400 });
  trace.previews.push(message.type);
  return new Promise<Response>((resolve) => through("preview", () => {
    if (init.signal?.aborted) { resolve(new Response(null, { status: 408 })); return; }
    const change = changeDragLease(lease, message, gm, Date.now());
    if (change.status === "conflict") { resolve(new Response(null, { status: 409 })); return; }
    if (change.status !== "throttled") {
      lease = change.lease;
      const head = drag.head;
      const gridPosition = head?.target.kind === "participant" ? canonical.state.participants[head.target.id]?.position : undefined;
      const revisioned = gridPosition ? { ...gridPosition, revision: canonical.version }
        : head ? artAnchor(head.target.kind, head.target.id) : undefined;
      const receipt = change.status === "confirm" && head?.phase === "drop"
        && revisioned && revisioned.revision > head.target.revision && revisioned.x === head.position.x && revisioned.y === head.position.y
        ? { ...head, phase: "drop" as const, confirmedRevision: revisioned.revision }
        : undefined;
      drag = { version: drag.version + 1, settling: receipt ? [receipt] : drag.settling,
        ...(change.status === "publish" ? { head: change.preview } : {}) };
      broadcast({ drag });
    }
    resolve(Response.json({ ok: true }));
  }));
};

const unavailablePreview = async (): Promise<never> => {
  throw new Error("No sheets attached to the regression scene");
};

const pieceTrayFixture: NonNullable<ComponentProps<typeof EncounterLiveConsole>["tabletopPieces"]> = {
  load: async () => [],
  async loadPage(category, query, cursor) {
    trace.libraryReads.push({ category, query, cursor });
    const list = Array.from({ length: 30 }, (_, i) => ({
      id: category + "-sheet-" + i, category,
      label: i === 0 ? "Aventurante com um nome longo no catálogo fictício" : "Ficha fictícia " + String(i).padStart(2, "0"),
      owner: "Mesmo nome", ownerId: i < 20 ? "fixture-a" : "fixture-b", ownerCode: i < 20 ? "FICT-A" : "FICT-B",
    })).filter((piece) => !query || piece.label.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().includes(query));
    const start = cursor === "page-2" ? 22 : 0;
    return { pieces: list.slice(start, start + 22), nextCursor: !start && list.length > 22 ? "page-2" : undefined };
  },
  async place(id, position, existing, expectedVersion) {
    await new Promise<void>((resolve, reject) => through("write", () => {
      if (trace.failWrite) reject(new Error("Posição recusada no fixture."));
      else resolve();
    }));
    if (expectedVersion !== canonical.version) throw Error("A mesa mudou.");
    if (id.startsWith("asset:")) {
      await writeStickyNotes({ type: "place-scene-asset", assetId: id.split(":")[2], position, expectedVersion });
    } else {
      const current = canonical.state.participants[id];
      const event: EncounterEvent = existing && current
        ? { type: "set-position", participantId: id, position }
        : { type: "add-participant", participant: { id, label: "Ficha fictícia posicionada", position, userId: gm, initiative: 0 } };
      canonical = { ...canonical, state: applyEncounterEvent(canonical.state, event).state, version: canonical.version + 1 };
      broadcast({ encounter: canonical });
    }
    trace.libraryPlacements.push({ id, ...position });
    if (trayStorage) localStorage.setItem(trayStorage, JSON.stringify({ version: canonical.version, state: canonical.state }));
  },
  updateSceneAssets: writeStickyNotes,
};

function DashboardFixture({ props }: { props: ComponentProps<typeof EncounterLiveConsole> }) {
  const [route, setRoute] = useState<"open" | "list" | "other">(
    parameters.has("missingTable") ? "list" : parameters.has("otherPage") ? "other" : "open",
  );
  const focusList = useRef(false);
  const tableHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (route === "list" && focusList.current) {
      focusList.current = false;
      tableHeading.current?.focus();
    }
  }, [route]);
  const showList = () => {
    const current = new URL(location.href);
    current.searchParams.delete("mesa");
    history.replaceState(history.state, "", current);
    focusList.current = true;
    setRoute("list");
  };
  return <SidebarProvider defaultOpen={false} style={{ "--header-height": "3rem" } as React.CSSProperties}>
    <Sidebar variant="inset"><SidebarContent>
      <Button data-fixture-application-sidebar="" onClick={() => setRoute("other")}>Página de teste</Button>
    </SidebarContent></Sidebar>
    <SidebarInset data-dashboard-scroll-layout className="min-w-0">
      <header data-dashboard-breadcrumb="" className="max-md:sticky max-md:top-0 max-md:z-30 max-md:bg-background max-md:pt-[max(0.25rem,env(safe-area-inset-top))] flex min-h-(--header-height) min-w-0 shrink-0 items-center gap-2 border-b px-4 py-1 lg:px-6">
        <SidebarTrigger aria-label="Mostrar ou ocultar menu" className="-ml-1 size-11 shrink-0" />
        <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
        <span>{route === "other" ? "Visão geral › Página de teste" : "Visão geral › Mesas"}</span>
      </header>
      <div data-dashboard-content className="@container/main flex min-w-0 flex-1 flex-col px-4 py-4 md:py-6 lg:px-6">
        {route === "open" ? <EncounterLiveConsole {...props} onViewTableList={showList}
          tabletopRoster={<p>Participantes fictícios</p>} tabletopInventory={<p>Inventário fictício</p>} />
          : route === "list" ? <><h1 ref={tableHeading} tabIndex={-1}>Mesas fictícias</h1>
              {parameters.has("missingTable") && <p role="status">Mesa fictícia indisponível.</p>}
              <Button onClick={() => setRoute("open")}>Abrir mesa fictícia</Button></>
          : <h1>Outra página de teste</h1>}
      </div>
    </SidebarInset>
  </SidebarProvider>;
}

function Fixture() {
  const [encounter, setEncounter] = useState(canonical);
  const [fixtureError, setFixtureError] = useState<string | null>(null);
  const [fixtureApplying, setFixtureApplying] = useState(false);
  const withPageErrors = parameters.has("mobilePageErrors");
  useEffect(() => {
    const accept = (data: EncounterDocument) => {
      setEncounter((previous) => data.version > previous.version ? data : previous);
    };
    listeners.add(accept);
    return () => { listeners.delete(accept); };
  }, []);
  useLayoutEffect(() => { trace.paintedVersion = encounter.version; }, [encounter.version]);

  const props: ComponentProps<typeof EncounterLiveConsole> = {
    encounter, onApplyEvent: async (command) => {
      if (withPageErrors) await applyEncounterPageEvent(command, {
        apply: writeEncounter, error: setFixtureError, applying: setFixtureApplying, accept: setEncounter,
      });
      else await writeEncounter(command);
    }, currentUserId: player ? guest : gm,
    error: fixtureError,
    isAdministrator: !player, isApplying: fixtureApplying || ((sidebarFixture || navigationFixture) && parameters.has("sidebarPending")),
    tabletopRoster: sidebarFixture ? <ul aria-label="Participantes fictícios"><li>Synthetic GM</li><li>Synthetic Player</li></ul> : undefined,
    onApplyEventWithResult: writeEncounter, tabletopDiceToken: syntheticToken,
    tabletopPieces: trayLibrary ? pieceTrayFixture : { load: async () => [], place: unavailablePreview,
      ...(!player && (positionControls || stickyNotes) ? { updateSceneAssets: stickyNotes ? writeStickyNotes : moveSceneAsset } : {}) },
    onLoadDamageAttackOptions: unavailablePreview,
    onExecuteDamageAttack: unavailablePreview,
    onLoadCureOptions: unavailablePreview,
    onExecuteCure: unavailablePreview,
    onLoadComplicationOptions: unavailablePreview,
    onExecuteComplication: unavailablePreview,
    onExecuteHeroPointGrant: unavailablePreview,
    onLoadNullifyAttackOptions: unavailablePreview,
    onExecuteNullifyAttack: unavailablePreview,
    onLoadNullifyAreaOptions: unavailablePreview,
    onExecuteNullifyArea: unavailablePreview,
    onLoadNullifySimultaneousOptions: unavailablePreview,
    onExecuteNullifySimultaneous: unavailablePreview,
    onLoadAfflictionAttackOptions: unavailablePreview,
    onExecuteAfflictionAttack: unavailablePreview,
    onLoadWeakenAttackOptions: unavailablePreview,
    onExecuteWeakenAttack: unavailablePreview,
    onLoadTeamDamageAttackOptions: unavailablePreview,
    onExecuteTeamDamageAttack: unavailablePreview,
    onLoadTeamAfflictionAttackOptions: unavailablePreview,
    onExecuteTeamAfflictionAttack: unavailablePreview,
    onLoadTeamWeakenAttackOptions: unavailablePreview,
    onExecuteTeamWeakenAttack: unavailablePreview,
  };
  return navigationFixture ? <DashboardFixture props={props} /> : <EncounterLiveConsole {...props} />;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
