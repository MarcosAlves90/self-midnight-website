// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterGrabAction } from "./encounter-grab-action";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
afterEach(cleanup);

it("submits only the verified power choice and version, not a client-calculated bonus", async () => {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = { id: state.id, title: "Fight", adminId: "gm",
    state, session, version: 3, status: "active", participantUserIds: ["actor"],
    createdAt: new Date(0), updatedAt: new Date(0) };
  const apply = vi.fn().mockResolvedValue(undefined);
  const onLoad = vi.fn().mockResolvedValue({ actorId: "actor", version: 3, powers: [],
    extraLimbs: [{ powerId: "arms", label: "Extra arms", rank: 8, distracting: false }] });
  const view = render(<EncounterGrabAction encounter={encounter} currentUserId="actor"
    isAdministrator={false} onApply={apply} onLoadPowers={onLoad} />);
  for (const details of view.container.querySelectorAll("details")) details.open = true;
  fireEvent.click(screen.getByRole("button", { name: "Consultar a ficha" }));
  const powers = await screen.findByLabelText("Poder utilizado");
  expect(onLoad).toHaveBeenCalledWith("actor");
  fireEvent.change(powers, { target: { value: "arms" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /usar todos os membros/i }));
  fireEvent.change(screen.getByLabelText("Alvo próximo"), { target: { value: "holder" } });
  fireEvent.click(screen.getByRole("button", { name: "Agarrar", exact: true }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    type: "grab-maneuver", kind: "grab", actorId: "actor", targetId: "holder", expectedVersion: 3,
    extraLimbs: { powerId: "arms", allocation: "all" },
  }));
});
