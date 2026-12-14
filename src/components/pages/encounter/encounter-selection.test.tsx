// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterPage } from "./encounter-page";

// Keep React DOM's navigator detection consistent with the map interaction suite.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() { return originalNavigator.locks; },
    },
    configurable: true,
  });
});

const fixture = vi.hoisted(() => ({
  documents: [] as EncounterDocument[],
  uid: "guest",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: stableUser, isAdmin: false, loading: false }),
}));
const stableUser = { uid: fixture.uid };
vi.mock("@/lib/runtime-mode", () => ({ isLocalMode: true }));
vi.mock("@/services/repository/lazy-encounter-repo", () => ({
  LazyEncounterRepository: class {
    onAvailableEncounters(callback: (documents: EncounterDocument[]) => void) {
      callback(fixture.documents);
      return () => undefined;
    }
    async listAvailableCharacters() { return []; }
  },
}));
vi.mock("./encounter-live-console", () => ({
  EncounterLiveConsole: ({ encounter, tabletopRoster, openConstructLifecycle }: {
    encounter: EncounterDocument;
    tabletopRoster: React.ReactNode;
    openConstructLifecycle?: boolean;
  }) => <main><h2>{encounter.title}</h2>{tabletopRoster}{openConstructLifecycle && <p>Construct panel requested</p>}</main>,
}));

function table(id: string, title: string, tabletop?: true): EncounterDocument {
  return {
    id, title, tabletop, adminId: "gm", participantUserIds: [fixture.uid],
    status: "active", state: createEncounterState(id), version: 1,
    createdAt: new Date(0), updatedAt: new Date(0),
  };
}

describe("canonical Mesas selection", () => {
  afterEach(cleanup);

  it("leaves persisted legacy records untouched and lets an authorized guest open the shared canonical roster", async () => {
    fixture.documents = [table("legacy", "Mapa legado"), table("canonical", "Mesa compartilhada", true)];
    render(<EncounterPage initialTableId="legacy" openConstructLifecycle />);
    expect(await screen.findByText("Essa mesa não está disponível para a sua conta.")).toBeTruthy();
    expect(screen.queryByText("Mapa legado")).toBeNull();
    expect(screen.queryByText("Nova mesa")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Mesa compartilhada/ }));
    expect(await screen.findByRole("heading", { name: "Mesa compartilhada" })).toBeTruthy();
    expect(await screen.findByRole("region", { name: "Contas da mesa" })).toBeTruthy();
    expect(screen.queryByText("Construct panel requested")).toBeNull();
    expect(fixture.documents.map(({ id }) => id)).toEqual(["legacy", "canonical"]);
  });

  it("opens a canonical table directly without showing the global selector", async () => {
    fixture.documents = [table("canonical", "Mesa compartilhada", true)];
    render(<EncounterPage initialTableId="canonical" openConstructLifecycle />);
    expect(await screen.findByRole("region", { name: "Contas da mesa" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Escolha uma mesa" })).toBeNull();
    expect(screen.getByText("Construct panel requested")).toBeTruthy();
  });
});
