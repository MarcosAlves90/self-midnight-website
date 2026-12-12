// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } }, configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterStandaloneAdventure } from "./encounter-standalone-adventure";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function fixture() {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: state.id, title: "Mesa", adminId: "gm", participantUserIds: ["actor", "holder"], state, session,
    version: 8, status: "active", createdAt: new Date(0), updatedAt: new Date(0),
  };
  const adventure = { id: "session", revision: 6, round: 3, isActiveMap: true, hasOpenRoll: true, ended: false };
  return { encounter, adventure };
}

function openPanel() {
  const summary = screen.getByText("Aventura independente · Sorte");
  const details = summary.closest("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
}

it("shows the sheet owner's provisional test, then sends a versioned Luck decision", async () => {
  const { encounter, adventure } = fixture();
  const get = { adventure, check: { id: "check", skillId: "ACRO", participantId: "actor", canRoll: false, canDecide: true,
    roll: { id: "check", total: 8, remaining: 2, canSpend: true } } };
  const fetch = vi.fn(async (_url: string, init: RequestInit) => ({
    ok: true, json: async () => init.method === "POST" ? { adventure: { presentationD20: 7 } } : get,
  }));
  const presentDice = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<EncounterStandaloneAdventure encounter={encounter} userId="actor" getToken={async () => "fixture"} presentDice={presentDice} />);
  openPanel();
  expect(await screen.findByText("Total provisório: 8")).toBeTruthy();
  expect(presentDice).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Usar Sorte (2)" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/adventure$/), expect.objectContaining({
    method: "POST", body: JSON.stringify({
      action: "luck", adventureId: "session", revision: 6, expectedVersion: 8, id: "check",
    }),
  })));
  await waitFor(() => expect(presentDice).toHaveBeenCalledWith([7]));
});

it("shows the GM the authorized map-switch action without any player roll controls", async () => {
  const { encounter, adventure } = fixture();
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({
    adventure: { ...adventure, isActiveMap: false, hasOpenRoll: false }, activeMapVersion: 4, check: null,
  }) }));
  vi.stubGlobal("fetch", fetch);
  render(<EncounterStandaloneAdventure encounter={encounter} userId="gm" getToken={async () => "fixture"} />);
  openPanel();
  const activate = await screen.findByRole("button", { name: "Ativar este mapa" });
  expect(screen.queryByRole("button", { name: "Rolar teste" })).toBeNull();
  fireEvent.click(activate);
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/adventure$/), expect.objectContaining({
    method: "POST", body: JSON.stringify({
      action: "activate-map", adventureId: "session", revision: 6, expectedVersion: 8, expectedPreviousVersion: 4,
    }),
  })));
});

it("prepares the exact specialization supplied for the selected linked sheet", async () => {
  const { encounter, adventure } = fixture();
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({
    adventure: { ...adventure, hasOpenRoll: false }, check: null,
    skillOptions: { participantId: "actor", options: [
      { id: "ACRO", label: "Acrobacia" }, { id: "arcane-lore", label: "Conhecimento arcano" },
    ] },
  }) }));
  vi.stubGlobal("fetch", fetch);
  render(<EncounterStandaloneAdventure encounter={encounter} userId="gm" getToken={async () => "fixture"} />);
  openPanel();
  expect(await screen.findByRole("option", { name: "Conhecimento arcano" })).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/adventure\?participant=actor$/), expect.any(Object));
  fireEvent.change(screen.getByLabelText("Perícia"), { target: { value: "arcane-lore" } });
  fireEvent.click(screen.getByRole("button", { name: "Preparar teste" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/adventure$/), expect.objectContaining({
    method: "POST", body: expect.stringContaining('"skillId":"arcane-lore"'),
  })));
});
