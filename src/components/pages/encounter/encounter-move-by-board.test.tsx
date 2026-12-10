// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import { applyEncounterEvent } from "@/modules/encounter-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { applyEncounterPageEvent } from "./encounter-event-application";
import { EncounterMoveByAction } from "./encounter-move-by-action";

afterEach(cleanup);
const fixture = (): EncounterDocument => {
  const source = disarmFixture();
  return {
    id: "move-table", title: "Move", version: 3, status: "active", adminId: "gm",
    tabletop: true, participantUserIds: ["actor", "holder"],
    createdAt: new Date(0), updatedAt: new Date(0),
    session: { ...source.session, participants: {
      ...source.session.participants,
      actor: { ...source.session.participants.actor, moveByAction: true },
    } },
    state: {
      ...source.encounter,
      participants: {
        ...source.encounter.participants,
        holder: { ...source.encounter.participants.holder, position: { x: 5, y: 0 } },
      },
    },
  };
};

it("prevents occupied and blocked destinations and resets the picked cell after a live change", async () => {
  const model = fixture();
  model.state = applyEncounterEvent(model.state, { type: "add-line-of-effect-blocker",
    blocker: { id: "wall", start: { x: 2, y: -1 }, end: { x: 2, y: 1 } },
  }).state;
  const apply = vi.fn(async () => ({ ...model, version: 5 }));
  const props = { currentUserId: "actor", isAdministrator: false, isApplying: false, onApply: apply };
  const view = render(<EncounterMoveByAction {...props} encounter={model} />);
  const cell = (name: string) => screen.getByRole("button", { name });
  const submit = cell("Fazer primeiro trecho") as HTMLButtonElement;
  expect(screen.queryByRole("spinbutton")).toBeNull();
  for (const name of ["Casa 0, 0: Actor", "Casa 5, 0: Holder", "Casa 10, 0"]) {
    expect(cell(name).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(cell(name));
  }
  expect(submit.disabled).toBe(true);
  fireEvent.click(cell("Casa 0, 5"));
  expect(submit.disabled).toBe(false);
  view.rerender(<EncounterMoveByAction {...props} encounter={{ ...model, version: 4 }} />);
  fireEvent.click(submit);
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(cell("Casa 0, 5"));
  fireEvent.click(submit);
  expect(apply).toHaveBeenCalledWith({type: "move-by-action", participantId: "actor", phase: "before",
    destination: { x: 0, y: 5 }, expectedVersion: 4 });
  await waitFor(() => expect(submit.disabled).toBe(true));
});

it("requires the intervening standard action, limits segment two, and preserves a rejected choice", async () => {
  const model = fixture();
  model.state.participants.actor.position = {x:0,y:5};
  model.state.moveBySequence = {participantId:"actor", round:model.state.round,
    from:{x:0,y:0}, intermediate:{x:0,y:5}, maximumFeet:15, standardUsed:false};
  const apply = vi.fn().mockRejectedValue(new Error("A velocidade mudou."));
  const error = vi.fn();
  const accept = vi.fn();
  const props = {currentUserId:"actor",isAdministrator:false,isApplying:false,
    onApply: (event: Parameters<typeof applyEncounterPageEvent>[0]) =>
      applyEncounterPageEvent(event, {apply, error, accept, applying: vi.fn()}),
  };
  const view = render(<EncounterMoveByAction {...props} encounter={model} />);
  expect(screen.queryByText("Concluir movimento")).toBeNull();
  view.rerender(<EncounterMoveByAction {...props} encounter={{...model, version:4,
    state:{...model.state,moveBySequence:{...model.state.moveBySequence,standardUsed:true}}}} />);
  const far = screen.getByRole("button",{name:"Casa 0, 20"});
  expect(far.getAttribute("aria-disabled")).toBe("true");
  const edge = screen.getByRole("button",{name:"Casa 0, 15"});
  fireEvent.click(edge);
  const submit=screen.getByRole("button",{name:"Concluir movimento"});
  fireEvent.submit(submit.closest("form")!);
  fireEvent.submit(submit.closest("form")!);
  expect(apply).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledWith({type:"move-by-action",participantId:"actor",phase:"after",
    destination:{x:0,y:15},expectedVersion:4});
  await waitFor(() => expect(error).toHaveBeenLastCalledWith("A velocidade mudou."));
  expect(accept).not.toHaveBeenCalled();
  expect(edge.getAttribute("aria-pressed")).toBe("true");
});
