import { createEncounterDocument } from "@/services/repository/encounter-repo";
import { addTabletopCharacter } from "@/services/repository/tabletop-roster";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { doc, getDocFromServer, onSnapshot } from "firebase/firestore";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as applyEvent } from "../src/app/api/encounters/[encounterId]/events/route";
import { POST as updateTabletop } from "../src/app/api/encounters/[encounterId]/tabletop/route";
import { applyEncounterEvent, createCharacterEncounterParticipantId, createEncounterState, startEncounterStateWithInitiative, type EncounterParticipant, type EncounterState } from "../src/modules/encounter-state";
import type { SceneMarker } from "../src/modules/encounter-state/domain/tabletop-scene-assets";

const firebase = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, disabled: false, customClaims: { admin: uid === "keeper" } }) }),
  verifyIdToken: vi.fn(),
}));
vi.mock("@/lib/firebaseAdmin", () => firebase);

const integration = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
const anchor = { x: 5, y: 10 };
const destination = { x: 25, y: 10 };
const remoteProfile: EncounterParticipant["vehicleProfile"] = {
  kind: "vehicle", size: "medium", strength: 0, defense: 0, toughness: 5,
  speed: [{ mode: "ground", effectId: "speed", rank: 6 }], features: ["Remote Control"],
};

integration("hosted tabletop element position locks", () => {
  const projectId = "demo-midnight-tabletop-position-lock";
  let app: ReturnType<typeof initializeApp>;
  let environment: Awaited<ReturnType<typeof initializeTestEnvironment>>;
  beforeAll(async () => {
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
      throw new Error("This fixture requires a loopback Firestore emulator");
    }
    app = initializeApp({ projectId }, "tabletop-lock-" + randomUUID());
    firebase.getAdminDb.mockReturnValue(getFirestore(app));
    firebase.verifyIdToken.mockImplementation(async (token: string) => {
      if (token !== "keeper" && token !== "guest") throw new Error("Invalid fixture identity");
      return { uid: token, admin: token === "keeper" };
    });
    environment = await initializeTestEnvironment({
      projectId,
      firestore: { rules: readFileSync(new URL("./firestore.rules", import.meta.url), "utf8") },
    });
  }, 45000);
  afterAll(async () => {
    await environment?.cleanup();
    if (app) await deleteApp(app);
  });

  it("synchronizes combat membership without moving the character", async () => {
    const encounterId = "combat-membership-" + randomUUID();
    const path = "encounters/" + encounterId;
    const first = createCharacterEncounterParticipantId("keeper", "first");
    const second = createCharacterEncounterParticipantId("guest", "second");
    const profile = (id: string, agility: number) => ({ id, agility, dodge: agility, awareness: 0, improvedInitiativeRanks: 0 });
    let document = createEncounterDocument({ title: "Synthetic table", tabletop: true, participants: [] }, encounterId, "keeper");
    document = addTabletopCharacter(document, { userId: "keeper", characterId: "first", label: "First", initiative: 0,
      initiativeProfile: profile(first, 5) }, {x: 0, y: 0});
    document = addTabletopCharacter(document, { userId: "guest", characterId: "second", label: "Second", initiative: 0,
      initiativeProfile: profile(second, 0) }, anchor);
    document = { ...document, participantUserIds: ["guest"], state: startEncounterStateWithInitiative(document.state, () => 10).state };
    await getFirestore(app).doc(path).set(document);
    const snapshots = new Map<number, EncounterState>();
    const guest = environment.authenticatedContext("guest").firestore();
    const stop = onSnapshot(doc(guest,path), { includeMetadataChanges: true }, (value) => {
      if (value.metadata.fromCache || value.metadata.hasPendingWrites) return;
      const row = value.data();
      if (row) snapshots.set(row.version, row.state);
    });
    const call = (uid: string, type: "join-combat" | "leave-combat", expectedVersion: number) =>
      updateTabletop(new Request("http://localhost/tabletop", {
        method: "POST", headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
        body: JSON.stringify({ type, participantId: second, expectedVersion }),
      }), { params: Promise.resolve({ encounterId }) });
    try {
      const v = document.version;
      expect((await call("guest", "leave-combat", v)).status).toBe(403);
      const left = await call("keeper", "leave-combat", v);
      expect(left.status, await left.text()).toBe(200);
      await vi.waitFor(() => expect(snapshots.get(v+1)?.participants[second]).toMatchObject({ sceneOnly: true, position: anchor }), { timeout: 6000 });
      const fresh = environment.authenticatedContext("guest").firestore();
      const read = async () => (await getDocFromServer(doc(fresh,path))).data()!;
      expect((await read()).state.participants[second]).toMatchObject({ sceneOnly: true, position: anchor });
      expect((await call("keeper", "join-combat", v)).status).toBe(409);
      expect((await call("keeper", "join-combat", v+1)).status).toBe(200);
      await vi.waitFor(() => {
        expect(snapshots.get(v+2)?.participants[second]?.position).toEqual(anchor);
        expect(snapshots.get(v+2)?.participants[second]?.sceneOnly).toBeUndefined();
      }, { timeout: 6000 });
      expect((await read()).state.activeParticipantId).toBe(first);
      expect((await read()).participantUserIds).toEqual(["guest"]);
    } finally { stop(); }
  }, 30000);

  it.each(["character", "scene-object", "remote-vehicle", "note", "mount"] as const)(
    "persists a $0 lock through the command route, guest subscription, and fresh guest read",
    async (kind) => {
      const encounterId = "position-lock-" + randomUUID();
      const path = `encounters/${encounterId}`;
      const participantId = kind === "scene-object" ? "scene-object:chest" : "hero";
      const markerId = "scenery";
      const remote = kind === "remote-vehicle";
      const marker: SceneMarker | undefined = kind === "note"
        ? { kind, id: markerId, color: "pink", text: "", position: anchor }
        : kind === "mount" ? { kind, id: markerId, assetId: "parked-mount", position: anchor } : undefined;
      const empty = createEncounterState(encounterId);
      const state: EncounterState = marker ? {
        ...empty,
        tabletopAssets: {
          markers: [marker],
          library: marker.kind === "mount" ? [{ kind: "mount", id: marker.assetId, label: "Parked mount" }] : [],
        },
      } : applyEncounterEvent(empty, {
        type: "add-participant",
        participant: {
          id: participantId, label: "Fixture piece", initiative: 0,
          position: remote ? { x: 0, y: 0 } : anchor,
          ...(kind === "scene-object" ? { kind: "object" as const } : { userId: "guest", characterId: "hero-sheet" }),
          ...(remote ? {
            vehicleAssetId: "fixture-vehicle", vehicleLabel: "Remote vehicle",
            vehicleControlMode: "remote" as const, vehiclePosition: anchor, vehicleProfile: remoteProfile,
          } : {}),
        },
      }).state;
      await getFirestore(app).doc(path).set({
        title: "Fixture table", tabletop: true, status: "active", adminId: "keeper",
        participantUserIds: ["guest"], version: 1, state,
        createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-01T00:00:00Z"),
      });

      const route = marker ? updateTabletop : applyEvent;
      const lock = (locked: boolean, expectedVersion: number) => marker
        ? { type: "set-scene-marker-position-lock", markerId, locked, expectedVersion }
        : { type: "set-position-lock", participantId, anchor: remote ? "remote-vehicle" : "token", locked, expectedVersion };
      const move = (expectedVersion: number) => marker
        ? { type: "move-scene-marker", markerId, position: destination, expectedVersion }
        : { type: remote ? "set-vehicle-position" : "set-position", participantId, position: destination, expectedVersion };
      const command = async (uid: string, input: object, expectedStatus: number) => {
        const response = await route(new Request("http://localhost/position-lock", {
          method: "POST", headers: { Authorization: "Bearer " + uid, "Content-Type": "application/json" },
          body: JSON.stringify(marker ? input : { event: input }),
        }), { params: Promise.resolve({ encounterId }) });
        expect(response.status, await response.text()).toBe(expectedStatus);
      };
      const object = (current: EncounterState | undefined) => {
        const token = current?.participants[participantId];
        const scenery = current?.tabletopAssets?.markers.find(({ id }) => markerId === id);
        return marker ? { position: scenery?.position, locked: scenery?.positionLocked }
          : remote ? { position: token?.vehiclePosition, locked: token?.vehiclePositionLocked }
          : { position: token?.position, locked: token?.positionLocked };
      };
      const guest = environment.authenticatedContext("guest").firestore();
      const snapshots = new Map<number, ReturnType<typeof object>>();
      const unsubscribe = onSnapshot(doc(guest, path), { includeMetadataChanges: true }, (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const value = snapshot.data();
        if (value) snapshots.set(value.version, object(value.state as EncounterState));
      });
      const observed = (version: number, position: typeof anchor, locked?: true) =>
        vi.waitFor(() => expect(snapshots.get(version)).toEqual({ position, locked }), { timeout: 8000 });
      try {
        await observed(1, anchor);
        await command("guest", lock(true, 1), 403);
        await command("keeper", lock(true, 1), 200);
        await observed(2, anchor, true);

        const fresh = environment.authenticatedContext("guest").firestore();
        const read = async () => {
          const value = (await getDocFromServer(doc(fresh, path))).data();
          return { version: value?.version, ...object(value?.state as EncounterState | undefined) };
        };
        expect(await read()).toEqual({ version: 2, position: anchor, locked: true });
        await command("guest", lock(false, 2), 403);
        await command("keeper", move(1), 409);
        await command("keeper", move(2), 409);
        expect(await read()).toEqual({ version: 2, position: anchor, locked: true });
        await command("keeper", lock(false, 2), 200);
        await observed(3, anchor);
        await command("keeper", move(3), 200);
        expect(await read()).toEqual({ version: 4, position: destination, locked: undefined });
      } finally {
        unsubscribe();
      }
    }, 30000,
  );
});
