// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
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
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { EncounterDisarmAction } from "./encounter-disarm-action";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";

it("requires a held confirmation and sends only reference IDs, version and choice", () => {
  const { encounter: state, session, event } = disarmFixture();
  const onApplyEvent = vi.fn().mockResolvedValue(undefined);
  render(
    <EncounterDisarmAction
      encounter={{
        id: "demo",
        state,
        session,
        version: 3,
        title: "Demo",
        adminId: "gm",
        participantUserIds: ["actor", "holder"],
        status: "active",
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }}
      onApplyEvent={onApplyEvent}
    />,
  );
  const submit = screen.getByRole("button", { name: /Desarmar sem arma/ });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Objeto para desarmar"), {
    target: { value: "object" },
  });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByLabelText(/Confirmo/));
  fireEvent.click(screen.getByLabelText(/Pegar/));
  fireEvent.click(submit);
  expect(onApplyEvent).toHaveBeenCalledTimes(1);
  expect(onApplyEvent).toHaveBeenCalledWith({
    ...event,
    catchOnSuccess: true,
  });
});
