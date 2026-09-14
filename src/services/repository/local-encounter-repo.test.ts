import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEncounterState } from "@/modules/encounter-state";
import {
  LocalEncounterRepository,
  resetLocalEncounterRepositoryForTests,
} from "./local-encounter-repo";
import type { EncounterDocument } from "./encounter-repo";

const source = readFileSync(
  new URL("./local-encounter-repo.ts", import.meta.url),
  "utf8",
);

describe("local encounter Cloud persistence", () => {
  afterEach(() => {
    resetLocalEncounterRepositoryForTests();
  });

  it("advances the encounter through the same server-owned Cloud schedule path", () => {
    expect(source).toContain(
      "advanceEncounterTurn(current.state, current.session",
    );
    expect(source).toContain("state: nextState");
    expect(source).toContain("session: advanced.session");
  });

  it("persists administrator perception blockers through the local repository", async () => {
    const admin = new LocalEncounterRepository("admin-1", true);
    const participant = new LocalEncounterRepository("user-1", false);
    const created = await admin.createEncounter({
      title: "Cena sensorial",
      participants: [
        { userId: "user-1", label: "Alvo", initiative: 10 },
        { userId: "user-2", label: "Outro", initiative: 5 },
      ],
    });

    const blocked = await admin.applyEvent(created.id, {
      type: "add-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });

    expect(blocked.state.perceptionBlockers).toEqual([
      { participantId: "user-1", sense: "visual" },
    ]);
    await expect(
      participant.applyEvent(created.id, {
        type: "remove-perception-blocker",
        participantId: "user-1",
        sense: "visual",
      }),
    ).rejects.toThrow("configurar");

    const cleared = await admin.applyEvent(created.id, {
      type: "remove-perception-blocker",
      participantId: "user-1",
      sense: "visual",
    });
    expect(cleared.state.perceptionBlockers).toBeUndefined();
  });

  it("exposes only active maps to match the Firebase subscription", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const now = new Date("2026-09-13T00:00:00.000Z");
      const active = {
        id: "active-map",
        adminId: "admin-1",
        title: "Mapa ativo",
        participantUserIds: ["user-1"],
        state: createEncounterState("active-map"),
        status: "active" as const,
        version: 1,
        createdAt: now,
        updatedAt: now,
      } satisfies EncounterDocument;
      const ended: EncounterDocument = {
        ...active,
        id: "ended-map",
        title: "Mapa encerrado",
        state: { ...active.state, id: "ended-map" },
        status: "ended",
      };
      storage.set("midnight-local-encounters", JSON.stringify([ended, active]));

      const repository = new LocalEncounterRepository("admin-1", true);
      const updates: EncounterDocument[][] = [];
      const stop = repository.onAvailableEncounters((items) =>
        updates.push(items),
      );
      await Promise.resolve();

      expect(updates.at(-1)?.map((item) => item.id)).toEqual(["active-map"]);
      stop();
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });

  it("rehydrates persisted maps and propagates updates to subscribers", async () => {
    const storage = new Map<string, string>();
    const storageListeners = new Set<(event: { key: string | null }) => void>();
    vi.stubGlobal("window", {
      addEventListener: (
        _eventName: string,
        listener: (event: { key: string | null }) => void,
      ) => storageListeners.add(listener),
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });

    try {
      const admin = new LocalEncounterRepository("admin-1", true);
      const participant = new LocalEncounterRepository("user-1", false);
      const updates: EncounterDocument[][] = [];
      const stop = participant.onAvailableEncounters((items) =>
        updates.push(items),
      );
      const created = await admin.createEncounter({
        title: "Mapa persistido",
        participants: [
          { userId: "user-1", label: "Alvo", initiative: 10 },
          { userId: "user-2", label: "Outro", initiative: 5 },
        ],
      });

      const positioned = await admin.applyEvent(created.id, {
        type: "set-position",
        participantId: "user-1",
        position: { x: 25, y: -10 },
      });
      const resized = await admin.applyEvent(positioned.id, {
        type: "set-size-rank",
        participantId: "user-1",
        sizeRank: 0,
      });
      expect(storage.has("midnight-local-encounters")).toBe(true);
      expect(updates.at(-1)?.[0].state.participants["user-1"].position).toEqual(
        { x: 25, y: -10 },
      );

      for (const listener of storageListeners) {
        listener({ key: "midnight-local-encounters" });
      }

      const recovered = updates
        .at(-1)
        ?.find((item) => item.id === positioned.id);
      expect(recovered?.state.participants["user-1"].position).toEqual({
        x: 25,
        y: -10,
      });
      expect(recovered?.state.participants["user-1"].sizeRank).toBe(0);
      expect(recovered?.version).toBe(resized.version);
      stop();
    } finally {
      resetLocalEncounterRepositoryForTests();
      vi.unstubAllGlobals();
    }
  });
});
