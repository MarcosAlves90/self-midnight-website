import { useState } from "react";
import { EncounterDrawWeaponAction } from "@/components/pages/encounter/encounter-draw-weapon-action";
import {
  getEquippedSessionProtection,
  listUsableSessionWeapons,
} from "@/modules/character-assets/domain/session-equipment";
import { readAlternateEquipmentGroup } from "@/modules/character-assets/domain/alternate-equipment";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { executeSwitchAlternateEquipment } from "@/modules/encounter-session-state/application/execute-switch-alternate-equipment";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { useCharacter } from "./fixture-state";

export function AlternateEquipmentSessionFixture() {
  const sheet = useCharacter().selectedCharacter;
  const actor = "synthetic-actor";
  const [encounter, setEncounter] = useState<EncounterDocument>(() => {
    const assets = sheet.assets ?? [];
    const groupId = assets.find((asset) => asset.alternateEquipment)
      ?.alternateEquipment?.groupId;
    const group = groupId && readAlternateEquipmentGroup(assets, groupId);
    if (!group)
      throw Error(
        "Save a synthetic group before opening the Mesa action fixture.",
      );
    const preStart = applyEncounterEvent(
      createEncounterState("synthetic-equipment-session"),
      {
        type: "add-participant",
        participant: {
          id: actor,
          userId: sheet.userId,
          characterId: sheet.id,
          label: "Participante sintético",
          initiative: 20,
        },
      },
    ).state;
    const state = applyEncounterEvent(preStart, {
      type: "start-encounter",
    }).state;
    const admission = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: actor,
      kind: "character",
      equipmentAssets: assets,
      equipmentBudgetVerified: true,
      verifiedAlternateEquipmentGroupIds: [group.groupId],
    }).state;
    const session = applySessionEvent(admission, {
      type: "adjudicate-session-equipment",
      participantId: actor,
      assetId: group.baseAssetId,
      mode: "ready",
    }).state;
    return {
      id: "synthetic-equipment-session",
      title: "Mesa sintética",
      state,
      session,
      status: "active",
      version: 1,
      adminId: "synthetic-gm",
      participantUserIds: [sheet.userId],
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
  });
  const activeWeapons = listUsableSessionWeapons(encounter.session!, actor);
  const activeArmor = getEquippedSessionProtection(encounter.session, actor);
  return (
    <section className="mx-auto w-full max-w-sm space-y-3 rounded-lg border bg-card p-3">
      <h1 className="text-base font-semibold">Mesa sintética</h1>
      <p role="status" className="text-sm">
        {activeWeapons[0]
          ? `Ataque disponível: ${activeWeapons[0].name}`
          : "Sem ataque deste grupo"}
        {activeArmor ? ` · Proteção ativa: ${activeArmor.asset.name}` : ""}
      </p>
      <EncounterDrawWeaponAction
        encounter={encounter}
        currentUserId={sheet.userId}
        isAdministrator={false}
        isApplying={false}
        onApply={async (event) => {
          if (
            event.type !== "switch-alternate-equipment" ||
            event.expectedVersion !== encounter.version
          )
            throw Error("Unexpected synthetic tabletop action.");
          const next = executeSwitchAlternateEquipment(
            encounter.state,
            encounter.session!,
            event,
            sheet,
          );
          setEncounter({
            ...encounter,
            state: next.encounter,
            session: next.session,
            version: encounter.version + 1,
          });
        }}
      />
    </section>
  );
}
