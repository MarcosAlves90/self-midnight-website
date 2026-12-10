// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applySessionEvent } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterAidAction } from "./encounter-aid-action";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});

afterEach(cleanup);

it("submits only selected participants and benefit, with an accessible scoped receipt", () => {
  const { encounter: base, session } = disarmFixture();
  const row = { ...base.participants.holder, id: "ally", label: "Ally", position: { x: 5, y: 0 } };
  const encounter: EncounterDocument = {
    id: "aid", title: "Aid", version: 3, adminId: "gm", status: "active",
    participantUserIds: [], createdAt: new Date(0), updatedAt: new Date(0),
    state: { ...base, participants: { ...base.participants, ally: row } },
    session: applySessionEvent(session, { type: "register-participant", participantId: "ally", kind: "character" }).state,
  };
  const onApply = vi.fn().mockResolvedValue(undefined);
  const view = render(<EncounterAidAction encounter={encounter} isApplying={false} onApply={onApply} />);
  const submit = screen.getByRole("button", { name: "Rolar Auxílio" });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Oponente"), { target: { value: "holder" } });
  expect(screen.queryByRole("option", { name: "Object" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Aliado"), { target: { value: "ally" } });
  fireEvent.change(screen.getByLabelText("Bônus"), { target: { value: "defense" } });
  fireEvent.click(submit);
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply).toHaveBeenCalledWith({
    type: "aid-maneuver", participantId: "actor", targetId: "holder",
    allyId: "ally", benefit: "defense", expectedVersion: 3,
  });
  view.rerender(<EncounterAidAction encounter={{ ...encounter, state: { ...encounter.state, lastAid: {
    actorId: "actor", allyId: "ally", targetId: "holder", bonus: 5, benefit: "defense",
    round: encounter.state.round, checkTotal: 22,
  } } }} isApplying onApply={onApply} />);
  expect(screen.getByRole("status").textContent).toContain("Ally recebeu +5 em Defesa contra Holder");
});


it("binds the acting sheet and opponent, requires an eligible ally, and does not replay", () => {
  const { encounter: base, session } = disarmFixture();
  const row = { ...base.participants.holder, id: "ally", label: "Ally", position: { x: 5, y: 0 } };
  const encounter: EncounterDocument = {
    id: "aid", title: "Aid", version: 3, adminId: "gm", status: "active", tabletop: true,
    participantUserIds: [], createdAt: new Date(0), updatedAt: new Date(0),
    state: { ...base, participants: { ...base.participants, ally: row } },
    session: applySessionEvent(session, { type: "register-participant", participantId: "ally", kind: "character" }).state,
  };
  const onApply = vi.fn(() => new Promise<void>(() => {}));
  const props = { isApplying: false, onApply, locked: { actorId: "actor", targetId: "holder" } };
  const view = render(<EncounterAidAction encounter={encounter} {...props} />);
  expect(screen.queryByLabelText("Oponente")).toBeNull();
  const submit = screen.getByRole("button", { name: "Rolar Auxílio" });
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Aliado"), { target: { value: "ally" } });
  fireEvent.submit(submit.closest("form")!);
  fireEvent.submit(submit.closest("form")!);
  expect(onApply).toHaveBeenCalledOnce();
  expect(onApply).toHaveBeenCalledWith({
    type: "aid-maneuver", participantId: "actor", targetId: "holder", allyId: "ally",
    benefit: "attack", expectedVersion: 3,
  });
  const participants = { ...encounter.state.participants };
  delete participants.holder;
  view.rerender(<EncounterAidAction encounter={{...encounter, version: 4, state:{...encounter.state, participants}}} {...props} />);
  expect(screen.queryByRole("button", { name: "Rolar Auxílio" })).toBeNull();
});
