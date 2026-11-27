"use client";

import { Button } from "@/components/ui/button";
import {
  getEncounterParticipantUserId,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import { getPowerConcentrationAfflictionIdentity } from "@/modules/power-uses";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterConcentrationControls({
  encounter,
  userId,
  isAdministrator,
  isApplying,
  onApply,
}: Readonly<{
  encounter: EncounterDocument;
  userId: string;
  isAdministrator: boolean;
  isApplying: boolean;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}>) {
  const { state } = encounter;
  const turnKey = `${state.round}:${state.activeParticipantId}`;
  const entries = (state.concentrationAfflictions ?? []).filter(
    ({ actorId, targetId }) => {
      const actor = state.participants[actorId];
      return (
        actor &&
        state.participants[targetId] &&
        (getEncounterParticipantUserId(actor) === userId ||
          (isAdministrator && encounter.adminId === userId))
      );
    },
  );
  if (!entries.length) return null;
  return (
    <section
      className="mt-3 rounded border border-slate-700 p-2"
      aria-label="Concentração de Aflição"
    >
      <h3 className="font-medium">Concentração de Aflição</h3>
      <p className="mb-2 text-xs">
        Manter usa a ação padrão no turno da fonte e provoca nova resistência,
        sem outro ataque.
      </p>
      {entries.map((token) => {
        const concentrationId = getPowerConcentrationAfflictionIdentity(token);
        const due =
          state.activeParticipantId === token.actorId &&
          token.nextMaintenanceTurnKey === turnKey;
        const run = (mode: "maintain" | "end") =>
          onApply({
            type: "manage-affliction-concentration",
            participantId: token.actorId,
            concentrationId,
            turnKey,
            mode,
          });
        return (
          <div key={concentrationId} className="mt-2 space-y-1 text-xs">
            <p>
              {state.participants[token.actorId].label}: {token.power.name} →{" "}
              {state.participants[token.targetId].label}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!due || isApplying}
                onClick={() => void run("maintain")}
              >
                Manter concentração
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isApplying}
                onClick={() => void run("end")}
              >
                Encerrar concentração
              </Button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
