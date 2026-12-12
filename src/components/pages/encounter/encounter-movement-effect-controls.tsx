"use client";

import type { TerrainMovementCommand } from "@/modules/encounter-session-state/application/execute-terrain-movement";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { canPlayEncounterParticipant } from "./encounter-ui";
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

const moveCopy: Partial<Record<MaintainedMovement["mode"], { label: string; help: string }>> = {
  ground: { label: "Mover por terra", help: "Use uma superfície terrestre livre confirmada. O poder não atravessa obstáculos." },
  flight: { label: "Voar", help: "Use um corredor aéreo livre confirmado. Mudanças de altura não são simuladas aqui." },
  swim: { label: "Nadar", help: "Use água confirmada. O poder não concede respiração subaquática." },
  burrow: { label: "Escavar", help: "Use solo confirmado. O traçado não cria um túnel permanente." },
  "water-walk": { label: "Andar sobre a água", help: "Ande em pé sobre água confirmada à sua velocidade terrestre. Quedas são decididas pelo mestre." },
};

export function EncounterMovementEffectControls({ encounter, userId, isAdmin, isApplying, scopedParticipantId, onApply }: {
  encounter: EncounterDocument;
  userId: string;
  isAdmin: boolean;
  isApplying: boolean;
  scopedParticipantId?: string;
  onApply: (command: ManageMovementEffectCommand | TerrainMovementCommand) => Promise<unknown>;
}) {
  const { state, session } = encounter;
  const id = state.activeParticipantId;
  if (!id || !session || !state.started || encounter.status !== "active") return null;
  const actor = state.participants[id];
  const effects = session.participants[id]?.movementEffects;
  const isGm = isAdmin && encounter.adminId === userId;
  if (
    !effects?.length ||
    (scopedParticipantId !== id && ((!isGm && !encounter.participantUserIds.includes(userId)) ||
      !canPlayEncounterParticipant(actor, userId, isGm)))
  ) return null;
  const blocked = isApplying || !protectionCanTakeFreeAction(session, id);
  return (
    <section aria-label="Poderes de movimento e alcance" className="min-w-0 space-y-3 rounded-md border p-4">
      <div>
        <h2 className="font-medium">Movimento e alcance</h2>
        <p className="text-sm text-muted-foreground">O personagem usa os poderes ativos. Ativar, manter e desativar são ações livres.</p>
      </div>
      <ul className="divide-y text-sm">
        {effects.map((effect) => {
          const movement = moveCopy[effect.mode];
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
                {effect.mode === "reach" && <p className="text-xs text-muted-foreground">Estende ataques de perto. Não desloca o personagem nem atravessa bloqueios por padrão.</p>}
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
              {available && effect.status === "active" && movement && (
                <form className="grid min-w-0 gap-2 sm:col-span-2" onSubmit={(event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  const x = values.get("destination-x");
                  const y = values.get("destination-y");
                  if (typeof x !== "string" || typeof y !== "string" || !x.trim() || !y.trim()) return;
                  const destination = { x: Number(x), y: Number(y) };
                  if (!Number.isSafeInteger(destination.x) || !Number.isSafeInteger(destination.y)) return;
                  void onApply({ type: "terrain-movement", participantId: id, powerId: effect.powerId,
                    expectedVersion: encounter.version, destination }).catch(() => {
                    // The encounter page displays the server's error.
                  });
                }}>
                  <p className="text-xs text-muted-foreground">
                    {movement.help}
                  </p>
                  <div className="grid min-w-0 grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,6rem)_minmax(0,6rem)_auto]">
                    <label className="grid gap-1 text-xs">Destino X (pés)<Input name="destination-x" type="number" step={1} required /></label>
                    <label className="grid gap-1 text-xs">Destino Y (pés)<Input name="destination-y" type="number" step={1} required /></label>
                    <Button type="submit" size="sm" className="col-span-2 sm:col-span-1"
                      disabled={isApplying || (state.actionsByParticipant[id]?.move ?? 0) < 1 || !state.confirmedMovementZones?.length}>
                      {movement.label}
                    </Button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
