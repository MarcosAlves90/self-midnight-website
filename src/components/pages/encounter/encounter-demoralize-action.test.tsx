/** @vitest-environment jsdom */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterDemoralizeAction } from "./encounter-demoralize-action";

vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
  }
});
afterEach(cleanup);

function encounterFixture(): EncounterDocument {
  let state = createEncounterState("fixture");
  let session = createSessionState();
  for (const [id, label, initiative] of [
    ["actor", "Capitã", 15],
    ["target", "Brutamontes", 7],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, userId: id, label, initiative, characterId: id },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return {
    state: applyEncounterEvent(state, { type: "start-encounter" }).state,
    session,
    id: "fixture",
    version: 3,
    adminId: "gm",
    title: "Fixture",
    participantUserIds: ["actor", "target"],
    status: "active",
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

it("requires explicit GM context and sends the active actor, target and current version", async () => {
  const onExecute = vi.fn().mockResolvedValue(undefined);
  render(
    <EncounterDemoralizeAction
      encounter={encounterFixture()}
      onExecute={onExecute}
    />,
  );
  fireEvent.click(screen.getByText("Desmoralizar (GM)"));
  const submit = screen.getByRole("button", {
    name: "Resolver desmoralização",
  }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Alvo"), {
    target: { value: "target" },
  });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Condições da interação"), {
    target: { value: "cannot-understand" },
  });
  fireEvent.change(screen.getByLabelText("Perícia"), {
    target: { value: "taunt" },
  });
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await waitFor(() =>
    expect(onExecute).toHaveBeenCalledWith({
      actorId: "actor",
      targetId: "target",
      expectedVersion: 3,
      method: "taunt",
      interaction: "cannot-understand",
      leverage: 0,
    }),
  );
});
