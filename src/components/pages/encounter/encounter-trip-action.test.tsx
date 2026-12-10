// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterTripAction } from "./encounter-trip-action";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
});

afterEach(cleanup);

it("chooses accessible game locations and keeps the regular and Improved Trip paths exclusive", () => {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: "trip", title: "Trip", state, session, version: 3, status: "active",
    adminId: "gm", participantUserIds: ["actor", "holder"],
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  const onApply = vi.fn().mockResolvedValue(undefined);
  render(<EncounterTripAction encounter={encounter} isApplying={false} onApply={onApply} />);
  const submit = screen.getByRole("button", { name: "Resolver Derrubar" });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Alvo"), { target: { value: "holder" } });
  expect(screen.queryByRole("option", { name: "Object" })).toBeNull();
  const counter = screen.getByLabelText("Se resistir, o defensor reage?");
  fireEvent.change(counter, { target: { value: "0:0" } });
  fireEvent.change(screen.getByLabelText("Perícia do defensor"), { target: { value: "acrobatics" } });
  expect(screen.queryByLabelText("Se resistir, o defensor reage?")).toBeNull();
  fireEvent.click(submit);
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply).toHaveBeenCalledWith({
    type: "trip-maneuver", participantId: "actor", targetId: "holder", expectedVersion: 3,
    landing: { x: 3, y: 4 }, defenderSkill: "acrobatics",
  });
});


it("locks the map target, suppresses referee choices, and ignores duplicate submits and removal", () => {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: "trip", title: "Trip", state, session, version: 3, status: "active", tabletop: true,
    adminId: "gm", participantUserIds: ["actor", "holder"],
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  const onApply = vi.fn(() => new Promise<void>(() => {}));
  const props = { isApplying: false, onApply, refereeOptions: false, locked: { actorId: "actor", targetId: "holder" } };
  const view = render(<EncounterTripAction encounter={encounter} {...props} />);
  expect(screen.queryByLabelText("Alvo")).toBeNull();
  expect(screen.queryByLabelText("Perícia do defensor")).toBeNull();
  expect(screen.getByText("Holder")).toBeDefined();
  const launch = screen.getByRole("button", { name: "Resolver Derrubar" });
  fireEvent.submit(launch.closest("form")!);
  fireEvent.submit(launch.closest("form")!);
  expect(onApply).toHaveBeenCalledOnce();
  expect(onApply).toHaveBeenCalledWith({ type: "trip-maneuver", participantId: "actor",
    targetId: "holder", expectedVersion: 3, landing: { x: 3, y: 4 } });
  const participants = { ...state.participants };
  delete participants.holder;
  view.rerender(<EncounterTripAction encounter={{ ...encounter, version: 4, state: { ...state, participants } }} {...props} />);
  expect(screen.queryByRole("button", { name: "Resolver Derrubar" })).toBeNull();
  expect(screen.getByText("O alvo não está mais disponível para Derrubar.")).toBeDefined();
});
