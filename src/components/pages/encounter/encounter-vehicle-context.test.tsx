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
import { EncounterSpatialPosition } from "./encounter-spatial-position";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";

afterEach(cleanup);

function fixture(remote: boolean) {
  const { encounter: state, session } = disarmFixture();
  const actor = state.participants.actor;
  actor.vehicleAssetId = "car";
  actor.vehicleLabel = "Carro";
  actor.vehicleProfile = { kind: "vehicle", size: "large", strength: 4, defense: -1, toughness: 7,
    speed: [{mode:"ground",effectId:"speed",rank:2}] };
  if (remote) {
    actor.vehicleControlMode = "remote";
    actor.vehiclePosition = {x:10,y:0};
  }
  const encounter: EncounterDocument = { id:"vehicle",title:"Vehicle",version:3,state,session,
    tabletop:true,adminId:"gm",participantUserIds:["actor","holder"],status:"active",
    createdAt:new Date(0),updatedAt:new Date(0) };
  return encounter;
}

it.each(["pilot", "remote", "guest", "gm-observer", "spent"] as const)(
  "only opens a movement action from the correct vehicle and pilot (%s)", async (scenario) => {
    const encounter = fixture(scenario === "remote");
    if (scenario === "spent") encounter.state = {...encounter.state,
      actionsByParticipant:{...encounter.state.actionsByParticipant,actor:{...encounter.state.actionsByParticipant.actor,move:0}}};
    const onOpenAction = vi.fn();
    render(<EncounterSpatialPosition encounter={encounter}
      currentUserId={scenario === "guest" ? "holder" : scenario === "gm-observer" ? "gm" : "actor"}
      isAdministrator={scenario === "gm-observer"} onApplyEvent={vi.fn()} onOpenAction={onOpenAction} />);
    const pilot = screen.getByRole("button", {name:/Ver Actor no mapa|Mover Actor pelo mapa/});
    let target = pilot;
    if (scenario === "remote") {
      fireEvent.contextMenu(pilot);
      expect(screen.queryByRole("menuitem",{name:"Mover veículo"})).toBeNull();
      fireEvent.keyDown(document, {key:"Escape"});
      target = screen.getByRole("button",{name:/Veículo remoto Carro de Actor/});
    }
    fireEvent.click(target);
    expect(onOpenAction).not.toHaveBeenCalled();
    fireEvent.contextMenu(target);
    if (scenario === "pilot" || scenario === "remote") {
      fireEvent.click(await screen.findByRole("menuitem",{name:"Mover veículo"}));
      expect(onOpenAction).toHaveBeenCalledWith("vehicle-move","actor",undefined,"actor");
      expect(onOpenAction).toHaveBeenCalledOnce();
    } else {
      expect(screen.queryByRole("menuitem",{name:"Mover veículo"})).toBeNull();
    }
  },
);

it("does not resurrect a removed remote selection if the vehicle is redeployed", () => {
  const onOpenAction = vi.fn();
  const props = { currentUserId: "actor", isAdministrator: false, onApplyEvent: vi.fn(), onOpenAction };
  const view = render(<EncounterSpatialPosition {...props} encounter={fixture(true)} />);
  const remoteLabel = /Abrir ações do veículo de Actor/;
  fireEvent.click(screen.getByRole("button", { name: /Veículo remoto Carro de Actor/ }));
  expect(screen.getByRole("button", { name: remoteLabel })).toBeTruthy();
  view.rerender(<EncounterSpatialPosition {...props} encounter={{ ...fixture(false), version: 4 }} />);
  expect(screen.queryByRole("button", { name: remoteLabel })).toBeNull();
  view.rerender(<EncounterSpatialPosition {...props} encounter={{ ...fixture(true), version: 5 }} />);
  expect(screen.queryByRole("button", { name: remoteLabel })).toBeNull();
  expect(screen.getByRole("button", { name: /Veículo remoto Carro de Actor/ }).getAttribute("aria-pressed")).toBe("false");
});

it.each([false, true])("gives the selected GM piece a non-menu placement control (remote=%s)", async (remote) => {
  const scene = fixture(remote);
  const prior = remote ? scene.state.participants.actor.vehiclePosition! : scene.state.participants.actor.position!;
  const next = { x: prior.x + 5, y: prior.y };
  const result = { ...scene, version: 4, state: { ...scene.state, participants: { ...scene.state.participants,
    actor: { ...scene.state.participants.actor, [remote ? "vehiclePosition" : "position"]: next },
  } } };
  const commit = vi.fn().mockResolvedValue(result);
  const view = render(<EncounterSpatialPosition encounter={scene} currentUserId="gm" isAdministrator
    onApplyEvent={vi.fn()} onConfirmCanvasPosition={commit} />);
  const piece = screen.getByRole("button", { name: remote ? /Veículo remoto Carro/ : /Mover Actor pelo mapa/ });
  fireEvent.contextMenu(piece);
  expect(await screen.findByRole("menu")).toBeTruthy();
  expect(screen.queryByRole("menuitem", { name: /^Mover(?: Só GM)?$/ })).toBeNull();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  fireEvent.click(piece);
  const adjust = await screen.findByRole("button", { name: remote ? "Ajustar posição de Carro" : "Ajustar posição de Actor" });
  adjust.focus();
  fireEvent.click(adjust);
  fireEvent.click(screen.getByRole("button", { name: "Direita" }));
  expect(commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));
  await waitFor(() => expect(commit).toHaveBeenCalledWith({
    type: remote ? "set-vehicle-position" : "set-position", participantId: "actor", position: next, expectedVersion: 3,
  }));
  await waitFor(() => expect(document.activeElement).toBe(adjust));
  view.rerender(<EncounterSpatialPosition encounter={scene} currentUserId="holder" isAdministrator={false}
    onApplyEvent={vi.fn()} onConfirmCanvasPosition={commit} />);
  expect(screen.queryByRole("button", { name: /Ajustar posição/ })).toBeNull();
  expect(commit).toHaveBeenCalledOnce();
});
