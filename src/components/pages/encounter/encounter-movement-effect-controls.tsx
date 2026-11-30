"use client";

import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { ManageMovementEffectCommand } from "@/modules/encounter-session-state/application/manage-movement-effect";
import type { MaintainedMovement } from "@/modules/power-uses/domain/maintained-movement";
import { movementEffectSourceAvailable } from "@/modules/power-uses/domain/movement-effect-session";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const statusLabel: Record<MaintainedMovement["status"], string> = {
  active: "Ativo", inactive: "Inativo", interrupted: "Interrompido", lapsed: "Expirou por falta de manutenção",
};
const durationLabel: Record<MaintainedMovement["duration"], string> = {
  sustentado: "Exige manutenção a cada rodada", continuo: "Não exige manutenção", permanente: "Sempre ativo, salvo interrupção externa",
};

export function EncounterMovementEffectControls({ encounter, userId, isAdmin, isApplying, onApply }: {
  encounter: EncounterDocument;
  userId: string;
  isAdmin: boolean;
  isApplying: boolean;
  onApply: (command: ManageMovementEffectCommand) => Promise<unknown>;
}) {
  const { state, session } = encounter;
  const id = state.activeParticipantId;
  if (!id || !session || !state.started || encounter.status !== "active") return null;
  const actor = state.participants[id];
  const effects = session.participants[id]?.movementEffects;
  if (!actor || !effects?.length || (!(isAdmin && encounter.adminId === userId) &&
    (!encounter.participantUserIds.includes(userId) || getEncounterParticipantUserId(actor) !== userId))) return null;
  const blocked = isApplying || !protectionCanTakeFreeAction(session, id);
  return (
    <section aria-label="Poderes de movimento" className="min-w-0 space-y-3 rounded-md border p-4">
      <div>
        <h2 className="font-medium">Poderes de movimento</h2>
        <p className="text-sm text-muted-foreground">O personagem usa os poderes ativos. Ativar, manter e desativar são ações livres.</p>
      </div>
      <ul className="divide-y text-sm">
        {effects.map((effect) => {
          const available = movementEffectSourceAvailable(session, id, effect.powerId, state.nullifySuppressions);
          const run = (operation: ManageMovementEffectCommand["operation"]) => {
            void onApply({ type: "manage-movement-effect", participantId: id, powerId: effect.powerId,
              operation, expectedVersion: encounter.version }).catch(() => {
              // The encounter page displays the server’s error.
            });
          };
          return (
            <li key={effect.powerId} className="grid min-w-0 gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-medium">{effect.label}</p>
                <p className="text-xs text-muted-foreground">{available ? statusLabel[effect.status] : "Fonte indisponível"} · {durationLabel[effect.duration]}</p>
              </div>
              {effect.duration !== "permanente" && (
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {effect.status === "active" ? <>
                    {effect.duration === "sustentado" && (
                      <Button type="button" size="sm" variant="outline"
                        disabled={blocked || !available || effect.maintainedRound === state.round}
                        aria-label={"Manter " + effect.label} onClick={() => run("maintain")}>
                        {effect.maintainedRound === state.round ? "Mantido nesta rodada" : "Manter"}
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" disabled={blocked || !available}
                      aria-label={"Desativar " + effect.label} onClick={() => run("end")}>Desativar</Button>
                  </> : (
                    <Button type="button" size="sm" disabled={blocked || !available}
                      aria-label={"Ativar " + effect.label} onClick={() => run("activate")}>Ativar</Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
