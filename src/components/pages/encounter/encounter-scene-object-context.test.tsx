// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import { EFFECTS } from "@/lib/powers/effects";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { getActiveElongation } from "@/modules/encounter-session-state/application/active-elongation";
import { manageMovementEffect } from "@/modules/encounter-session-state/application/manage-movement-effect";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterSceneObjectAction, canOpenMapSceneObject } from "./encounter-scene-object-action";

afterEach(cleanup);

function fixture(): EncounterDocument {
  const { encounter, session: base } = disarmFixture();
  const session = applySessionEvent(base, {
    type:"register-participant", participantId:"object", kind:"object",
    objectProfile:{material:"wood",baseToughness:3,thicknessRankAdjustment:0},
  }).state;
  const state={...encounter,participants:{...encounter.participants, object:{...encounter.participants.object, heldByParticipantId:"actor"}}};
  return {id:"object",title:"Object",version:3,status:"active",tabletop:true,adminId:"gm",
    participantUserIds:["actor","holder"],createdAt:new Date(0),updatedAt:new Date(0),state,session};
}

it("requires a scene object actually held, an active sheet and a reachable target", () => {
  const encounter=fixture();
  expect(canOpenMapSceneObject(encounter,"actor","holder")).toBe(true);
  expect(canOpenMapSceneObject(encounter,"holder","actor")).toBe(false);
  expect(canOpenMapSceneObject(encounter,"actor","object")).toBe(false);
  const blocked=applyEncounterEvent(encounter.state,{type:"add-line-of-effect-blocker",
    blocker:{id:"wall",start:{x:1,y:0},end:{x:1,y:3}},
  }).state;
  expect(canOpenMapSceneObject({...encounter,state:blocked},"actor","holder")).toBe(false);
  const noObject={...encounter.state,participants:{...encounter.state.participants,object:{
    ...encounter.state.participants.object,heldByParticipantId:"holder",
  }}};
  expect(canOpenMapSceneObject({...encounter,state:noObject},"actor","holder")).toBe(false);
});

it("fixes the opponent while leaving the held object explicit without repeated submissions", () => {
  const encounter=fixture();
  const apply=vi.fn(()=>new Promise<void>(()=>{}));
  const locked={actorId:"actor",targetId:"holder"};
  const view=render(<EncounterSceneObjectAction encounter={encounter} locked={locked}
    isApplying={false} refereeOptions={false} onApply={apply}/>);
  expect(screen.queryByLabelText("Alvo")).toBeNull();
  expect(screen.queryByLabelText(/Dano de base/)).toBeNull();
  expect(screen.queryByLabelText("Como usar")).toBeNull();
  fireEvent.change(screen.getByLabelText("Objeto empunhado"),{target:{value:"object"}});
  const submit=screen.getByRole("button",{name:"Resolver ataque"});
  fireEvent.submit(submit.closest("form")!);
  fireEvent.submit(submit.closest("form")!);
  expect(apply).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledWith({type:"scene-object-attack",participantId:"actor",targetId:"holder",
    objectId:"object",mode:"improvised-close",baseDamageRank:0,strengthBased:true,expectedVersion:3});
  const participants={...encounter.state.participants};delete participants.holder;
  view.rerender(<EncounterSceneObjectAction encounter={{...encounter,version:4,state:{...encounter.state,participants}}}
    locked={locked} isApplying={false} refereeOptions={false} onApply={apply}/>);
  expect(screen.queryByRole("button",{name:"Resolver ataque"})).toBeNull();
});


it("does not expose the improvised option beyond ordinary reach even with active Elongation", () => {
  const encounter=fixture();
  const sources=createMaintainedMovementOptions([{
    id:"stretch", name:"Alongamento", rank:2,
    effects:EFFECTS.filter(({id})=>id==="alongamento"), modifiers:[], descriptors:[],
  }]);
  const prepared=applySessionEvent(encounter.session!,{type:"register-participant",participantId:"actor",
    kind:"character",movementEffects:sources}).state;
  const state=applyEncounterEvent(encounter.state,{type:"set-position",participantId:"holder",
    position:{x:20,y:0}}).state;
  const session=manageMovementEffect(state,prepared,encounter.version,{
    type:"manage-movement-effect",participantId:"actor",powerId:"stretch",operation:"activate",expectedVersion:encounter.version,
  }).session;
  expect(getActiveElongation(state,session,"actor")?.reachFeet).toBe(30);
  expect(canOpenMapSceneObject({...encounter,state,session},"actor","holder")).toBe(false);
});
