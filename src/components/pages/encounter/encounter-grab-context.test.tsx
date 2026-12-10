/* @vitest-environment jsdom */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { canOpenMapGrab, EncounterGrabAction } from "./encounter-grab-action";

it("limits contextual Grab to a valid placed opponent within ordinary reach", () => {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: "fixture", version: 3, status: "active", tabletop: true, title: "Test",
    adminId: "gm", participantUserIds: ["actor", "holder"], state, session,
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  expect(canOpenMapGrab(encounter, "actor", "holder")).toBe(true);
  const withTarget = (position?: { x: number; y: number }): EncounterDocument => ({
    ...encounter, state: { ...state, participants: { ...state.participants,
      holder: { ...state.participants.holder, position } } },
  });
  expect(canOpenMapGrab(withTarget({ x: 20, y: 0 }), "actor", "holder")).toBe(false);
  expect(canOpenMapGrab(withTarget(), "actor", "holder")).toBe(false);
  expect(canOpenMapGrab(encounter, "holder", "actor")).toBe(false);
});

it("sends only a selected map destination for a maintained hold and invalidates it after a new version", () => {
  const { encounter: initial, session } = disarmFixture();
  const state = changeEncounterGrabHold(initial, "actor", {
    targetId: "holder", rank: 2, degree: 1, startedRound: initial.round,
    maintainedRound: initial.round, improvedGrab: false, improvedHold: false,
  });
  const encounter: EncounterDocument = {
    id: "fixture", version: 3, status: "active", tabletop: true, title: "Test",
    adminId: "gm", participantUserIds: ["actor", "holder"], state, session,
    createdAt: new Date(0), updatedAt: new Date(0),
  };
  const onApply = vi.fn(async () => {});
  const view = render(<EncounterGrabAction encounter={encounter} currentUserId="actor" isAdministrator={false} onApply={onApply} />);
  fireEvent.click(screen.getByRole("button", { name: "Arrastar", exact: true }));
  const confirm = screen.getByRole("button", { name: "Confirmar arrasto" });
  expect(confirm).toHaveProperty("disabled", true);
  expect(screen.queryByRole("spinbutton")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Casa -5, 0" }));
  expect(confirm).toHaveProperty("disabled", false);
  view.rerender(<EncounterGrabAction encounter={{ ...encounter, version: 4 }} currentUserId="actor" isAdministrator={false} onApply={onApply} />);
  expect(confirm).toHaveProperty("disabled", true);
  fireEvent.click(confirm);
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Casa -5, 0" }));
  fireEvent.click(confirm);
  expect(onApply).toHaveBeenCalledWith({ type: "grab-maneuver", kind: "drag", actorId: "actor",
    destination: { x: -5, y: 0 }, expectedVersion: 4 });
});
