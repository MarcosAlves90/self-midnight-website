import { useEffect, useState } from "react";
import { EncounterEquipmentLifecycle } from "@/components/pages/encounter/encounter-equipment-lifecycle";
import { freezeDeviceLifecycleSource } from "@/modules/asset-uses/domain/device-lifecycle";
import { attemptEquipmentRepair } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { useCharacter } from "./fixture-state";

let current: EncounterDocument[] = [];
const listeners = new Set<(value: EncounterDocument[]) => void>();
export class LazyEncounterRepository {
  onAvailableEncounters(accept: (value: EncounterDocument[]) => void) {
    listeners.add(accept);
    queueMicrotask(() => { if (listeners.has(accept)) accept(current); });
    return () => { listeners.delete(accept); };
  }
}

export function GearLifecycleFixture() {
  const sheet = useCharacter().selectedCharacter;
  const fixture = disarmFixture();
  const loanOnly = new URLSearchParams(location.search).get("loanOnly") === "1";
  const deviceFixture = new URLSearchParams(location.search).get("browse") === "1";
  const [table, setTable] = useState<EncounterDocument>(() => {
    const registered = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "actor", kind: "character", equipmentAssets: deviceFixture ? [] : sheet.assets,
      equipmentBudgetVerified: true,
    }).state.participants.actor;
    const admitted = { ...fixture.session, participants: { ...fixture.session.participants, actor: registered } };
    const session = loanOnly ? freezeDeviceLifecycleSource({ ...admitted, deviceProtectionLoans: [{
      lenderId: "holder", borrowerId: "actor", assetId: "synthetic-loan", label: "Colete emprestado", powerId: "loan-power", rank: 3,
    }] }, "holder", { kind: "device", id: "synthetic-loan", name: "Colete emprestado", pointCost: 3, linkedPowerIds: ["loan-power"] }) :
      deviceFixture ? admitted : applySessionEvent(admitted, { type: "damage-equipment", participantId: "actor", assetId: "cast",
        mode: "circumstance-penalty", source: "gm-adjudication" }).state;
    const registeredDevice = deviceFixture
      ? sheet.assets?.find(({ id }) => id === "device") : undefined;
    const withDevice = registeredDevice ? freezeDeviceLifecycleSource(session, "actor", registeredDevice) : session;
    return {
      id: "synthetic-602", title: "Mesa Eclipse · teste", tabletop: true, adminId: "synthetic-owner", status: "active",
      state: { ...fixture.encounter, started: false, activeParticipantId: null, participants: {
        ...fixture.encounter.participants,
        actor: { ...fixture.encounter.participants.actor, characterId: sheet.id, userId: sheet.userId },
      } },
      session: withDevice, version: 1, participantUserIds: [sheet.userId], createdAt: new Date(0), updatedAt: new Date(0),
    };
  });
  useEffect(() => {
    current = [table];
    listeners.forEach((notify) => notify(current));
    return () => { current = []; };
  }, [table]);
  async function apply(event: EncounterEventCommand) {
    if (!table.session || !("expectedVersion" in event) || event.expectedVersion !== table.version)
      return undefined;
    if (event.type === "attempt-equipment-repair") {
      const result = attemptEquipmentRepair(table.state, table.session, {
        ...fixture.actor, skills: [{ id: "TECNOLOGIA", name: "Tecnologia", attribute: "INT", value: 10, others: 0, onlyTrained: true }],
      }, event, () => 15);
      const next = { ...table, state: result.encounter, session: result.session, version: table.version + 1 };
      setTable(next);
      return { ...next, equipmentRepairAttempt: result.summary };
    }
    if (event.type === "adjudicate-equipment-on-hand" || event.type === "expire-scene-equipment") {
      const result = applySessionEvent(table.session, event);
      if (result.changed) setTable({ ...table, session: result.state, version: table.version + 1 });
    }
    return undefined;
  }
  return (
    <aside aria-label="Controles sintéticos de equipamento" className="mx-auto mb-4 max-w-2xl rounded-lg border bg-card p-3">
      <h1 className="text-base font-semibold">{table.title}</h1>
      <p role="status" className="text-sm">Pontos Heroicos: {table.session?.participants.actor.heroPoints}</p>
      <EncounterEquipmentLifecycle encounter={table} onApplyEvent={async (event) => { await apply(event); }} onRepairAttempt={apply} />
    </aside>
  );
}


export function InventionWorkshopTableFixture() {
  const sheet = useCharacter().selectedCharacter;
  useEffect(() => {
    const fixture = disarmFixture();
    const table: EncounterDocument = {
      id: "synthetic-606", title: "Oficina da Aurora", tabletop: true,
      adminId: new URLSearchParams(location.search).get("workshopReview") === "1" ? sheet.userId : "synthetic-gm",
      status: "active", state: { ...fixture.encounter, participants: {
        ...fixture.encounter.participants,
        actor: { ...fixture.encounter.participants.actor, characterId: sheet.id, userId: sheet.userId },
      } }, session: fixture.session, version: 4, participantUserIds: [sheet.userId],
      createdAt: new Date(0), updatedAt: new Date(0),
    };
    current = [table];
    listeners.forEach((accept) => accept(current));
    return () => { current = []; };
  }, [sheet.id, sheet.userId]);
  return null;
}

export function ConstructCompanionTableFixture() {
  useEffect(() => {
    const fixture = disarmFixture();
    const participant = { ...fixture.encounter.participants.actor, userId: "synthetic-owner",
      characterId: "assistant-sheet", label: "Íris", position: { x: 40, y: 60 } };
    const state = { ...fixture.encounter, participants: { actor: participant } };
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: participant.id, kind: "character",
      noStamina: true, absentAbilities: ["VIG", "INT", "PRE"], constructBasePair: "intellect-presence",
    }).state;
    const table: EncounterDocument = { id: "synthetic-607", title: "Oficina da Aurora", tabletop: true,
      adminId: "synthetic-gm", status: "active", state, session, version: 1,
      participantUserIds: ["synthetic-owner"], createdAt: new Date(0), updatedAt: new Date(0) };
    current = [table];
    listeners.forEach((accept) => accept(current));
    return () => { current = []; };
  }, []);
  return null;
}
