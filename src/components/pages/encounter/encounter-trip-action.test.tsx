// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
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
