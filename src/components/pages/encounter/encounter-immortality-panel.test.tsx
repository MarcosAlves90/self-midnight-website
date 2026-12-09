// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } }, configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { EncounterImmortalityPanel } from "./encounter-immortality-panel";

afterEach(cleanup);

it("adjudicates only as GM and sends the exact version and death occurrence", () => {
  const { encounter: source, session } = disarmFixture();
  const state = { ...source, immortality: { clock: { round: 2, sceneSeconds: 12 },
    pending: [{ participantId: "holder", deathConditionId: "unique-death", powerId: "secret",
      limitationPending: true, due: { kind: "round-start" as const, dueRound: 2 } }],
  } };
  const encounter: EncounterDocument = { state, session, id: state.id, status: "active", version: 6,
    createdAt: new Date(0), updatedAt: new Date(0), title: "Session", adminId: "gm", participantUserIds: ["actor", "holder"],
  };
  const apply = vi.fn();
  const tree = render(<EncounterImmortalityPanel encounter={encounter} userId="holder" disabled={false} apply={apply} />);
  expect(screen.queryByText(/Relógio da cena/)).toBeNull();
  tree.rerender(<EncounterImmortalityPanel encounter={encounter} userId="gm" disabled={false} apply={apply} />);
  fireEvent.click(screen.getByText(/Relógio da cena/));
  const advance = screen.getByRole<HTMLButtonElement>("button", { name: "Avançar tempo da cena" });
  expect(advance.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Segundos adicionais"), { target: { value: "0.5" } });
  expect(advance.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Segundos adicionais"), { target: { value: "60" } });
  expect(advance.disabled).toBe(false);
  fireEvent.click(advance);
  expect(apply).toHaveBeenCalledWith({ type: "advance-immortality-scene-clock", expectedVersion: 6, elapsedSeconds: 60 });
  fireEvent.click(screen.getByRole("button", { name: /Liberar retorno de/ }));
  expect(apply).toHaveBeenLastCalledWith({ type: "clear-immortality-limitation", expectedVersion: 6,
    participantId: "holder", deathConditionId: "unique-death" });
  tree.rerender(<EncounterImmortalityPanel encounter={encounter} userId="gm" disabled apply={apply} />);
  expect(advance.disabled).toBe(true);
  expect(apply).toHaveBeenCalledTimes(2);
});
