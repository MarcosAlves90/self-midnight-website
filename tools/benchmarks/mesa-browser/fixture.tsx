import { useLayoutEffect, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { EncounterLiveConsole } from "@/components/pages/encounter/encounter-live-console";
import { applyEncounterEvent, createEncounterState, type EncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import "@/app/globals.css";

const parameters = new URLSearchParams(location.search);
const size = parameters.get("size") === "64" ? 64 : 8;
const openConstructLifecycle = parameters.get("painel") === "construct";
const player = parameters.get("role") === "player";
const id = "bench-mesa";
const gm = "bench-gm";
const guest = "bench-player";
let initial = createEncounterState(id);
for (let i = 0; i < size; i += 1) {
  initial = applyEncounterEvent(initial, {
    type: "add-participant",
    participant: {
      id: `piece-${i}`,
      label: `Peça sintética ${i + 1}`,
      initiative: size - i,
      userId: i === 1 ? guest : gm,
      position: { x: (i % 8) * 5, y: Math.floor(i / 8) * 5 },
    },
  }).state;
}
initial = applyEncounterEvent(initial, { type: "start-encounter" }).state;

type FixtureGlobals = Window & {
  mesaBench?: {
    commit: number;
    commitAt: number;
    active: string | null;
    position: { x: number; y: number } | undefined;
    writes: string[];
    mount: number;
    error?: string;
  };
};
const fixtureWindow = window as FixtureGlobals;
const trace = {
  commit: 0,
  commitAt: 0,
  active: null as string | null,
  position: undefined as { x: number; y: number } | undefined,
  writes: [] as string[],
  mount: 0,
  error: undefined as string | undefined,
};
fixtureWindow.mesaBench = trace;

// An empty fixture does not attach a combat sheet. The live preview treats
// unavailable options as a settled failure without raising a browser error.
const unavailablePreview = async (): Promise<never> => {
  throw new Error("The synthetic scene has no attack sheet");
};

function Fixture() {
  const [encounter, setEncounter] = useState<EncounterDocument>({
    id, adminId: gm, title: "Mesa sintética", tabletop: true,
    participantUserIds: [guest], state: initial, status: "active",
    session: openConstructLifecycle ? applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "piece-1", kind: "character",
      noStamina: true, absentAbilities: ["VIG", "INT", "PRE"], constructBasePair: "intellect-presence",
    }).state : undefined,
    version: 1, createdAt: new Date(0), updatedAt: new Date(0),
  });

  useLayoutEffect(() => {
    trace.commit += 1;
    trace.commitAt = performance.now();
    trace.active = encounter.state.activeParticipantId;
    trace.position = encounter.state.participants["piece-0"]?.position;
    if (trace.mount === 0) trace.mount = trace.commitAt;
  }, [encounter]);

  const onApplyEvent: ComponentProps<typeof EncounterLiveConsole>["onApplyEvent"] = async (event) => {
    trace.writes.push(event.type);
    setEncounter((previous) => {
      try {
        const next = applyEncounterEvent(previous.state, event as EncounterEvent);
        return next.changed ? { ...previous, state: next.state, version: previous.version + 1 } : previous;
      } catch (cause) {
        trace.error = String(cause);
        return previous;
      }
    });
  };

  // No character sheets or remote actions are part of these reference scenes.
  const props: ComponentProps<typeof EncounterLiveConsole> = {
    encounter, onApplyEvent, openConstructLifecycle, currentUserId: player ? guest : gm,
    isAdministrator: !player, isApplying: false,
    onApplyEventWithResult: unavailablePreview,
    onLoadDamageAttackOptions: unavailablePreview,
    onExecuteDamageAttack: unavailablePreview,
    onLoadCureOptions: unavailablePreview,
    onExecuteCure: unavailablePreview,
    onLoadComplicationOptions: unavailablePreview,
    onExecuteComplication: unavailablePreview,
    onExecuteHeroPointGrant: unavailablePreview,
    onLoadNullifyAttackOptions: unavailablePreview,
    onExecuteNullifyAttack: unavailablePreview,
    onLoadNullifyAreaOptions: unavailablePreview,
    onExecuteNullifyArea: unavailablePreview,
    onLoadNullifySimultaneousOptions: unavailablePreview,
    onExecuteNullifySimultaneous: unavailablePreview,
    onLoadAfflictionAttackOptions: unavailablePreview,
    onExecuteAfflictionAttack: unavailablePreview,
    onLoadWeakenAttackOptions: unavailablePreview,
    onExecuteWeakenAttack: unavailablePreview,
    onLoadTeamDamageAttackOptions: unavailablePreview,
    onExecuteTeamDamageAttack: unavailablePreview,
    onLoadTeamAfflictionAttackOptions: unavailablePreview,
    onExecuteTeamAfflictionAttack: unavailablePreview,
    onLoadTeamWeakenAttackOptions: unavailablePreview,
    onExecuteTeamWeakenAttack: unavailablePreview,
  };
  return <EncounterLiveConsole {...props} />;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
