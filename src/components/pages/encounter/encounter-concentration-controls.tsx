"use client";

import { getConcentrationWeakenCommandId } from "@/modules/power-uses/domain/concentration-weaken-ledger";

import { Button } from "@/components/ui/button";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import { canPlayEncounterParticipant } from "./encounter-ui";
import { getPowerConcentrationAfflictionCommandId } from "@/modules/power-uses/domain/concentration-affliction-ledger";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterConcentrationControls({
  encounter,
  userId,
  isAdministrator,
  isApplying,
  scopedParticipantId,
  onApply,
}: Readonly<{
  encounter: EncounterDocument;
  userId: string;
  isAdministrator: boolean;
  isApplying: boolean;
  scopedParticipantId?: string;
  onApply: (event: EncounterEventCommand) => Promise<void>;
}>) {
  const { state } = encounter;
  const turnKey = `${state.round}:${state.activeParticipantId}`;
  const isGm = isAdministrator && (encounter.tabletop === true || encounter.adminId === userId);
  const canManage = (participantId: string) => scopedParticipantId
    ? scopedParticipantId === participantId && state.activeParticipantId === participantId
    : canPlayEncounterParticipant(state.participants[participantId], userId, isGm);
  const entries = [
    ...(state.concentrationAfflictions ?? []).map((token) => ({
      type: "manage-affliction-concentration" as const,
      id: getPowerConcentrationAfflictionCommandId(token),
      actorId: token.actorId,
      targetId: token.targetId,
      label: token.power.name,
      due: token.nextMaintenanceTurnKey === turnKey,
      maintained: token.lastMaintainedTurnKey === turnKey,
      action: "standard" as const,
    })),
    ...(state.concentrationWeakens ?? []).map((token) => ({
      type: "manage-weaken-concentration" as const,
      id: getConcentrationWeakenCommandId(token),
      actorId: token.request.actorId,
      targetId: token.request.targetId,
      label: token.request.power.name,
      due: token.nextMaintenanceRound === state.round,
      maintained: token.lastMaintainedRound === state.round && state.activeParticipantId === token.request.actorId,
      action: "standard" as const,
    })),
    ...(state.nullifySuppressions ?? []).map(
      ({ id, targetPowerLabel, token }) => ({
        type: "manage-nullify-concentration" as const,
        id,
        actorId: token.nullifierId,
        targetId: token.effectUserId,
        label: "Suprimindo " + targetPowerLabel,
        due: token.nextMaintenanceTurnKey === turnKey,
        maintained: token.lastMaintainedTurnKey === turnKey,
        action:
          token.maintenanceActionType === "free"
            ? ("free" as const)
            : ("standard" as const),
      }),
    ),
  ].filter(({ actorId, targetId }) => {
    return canManage(actorId) && state.participants[targetId];
  });
  const suppressed = (state.nullifySuppressions ?? []).filter(({ token }) =>
    isGm || canManage(token.effectUserId),
  );
  const visibleGroups = new Map<string, (typeof entries)[number] & { targetIds: string[] }>();
  for (const entry of entries) {
    const key = JSON.stringify([entry.type, entry.id]);
    const previous = visibleGroups.get(key);
    if (previous) previous.targetIds.push(entry.targetId);
    else visibleGroups.set(key, { ...entry, targetIds: [entry.targetId] });
  }
  if (!visibleGroups.size && !suppressed.length) return null;
  const kinds = new Set(entries.map((entry) => entry.type));
  if (suppressed.length) kinds.add("manage-nullify-concentration");
  const title =
    kinds.size > 1
      ? "Concentrações ativas"
      : kinds.has("manage-weaken-concentration")
        ? "Concentração de Enfraquecer"
        : kinds.has("manage-nullify-concentration")
          ? "Supressão de Nulificar"
          : "Concentração de Aflição";
  return (
    <section
      className="mt-3 space-y-2 rounded-md border border-border bg-card/50 p-3"
      aria-label={title}
    >
      <h3 className="font-medium">{title}</h3>
      <p className="text-xs text-muted-foreground">
        {kinds.size === 1 && kinds.has("manage-nullify-concentration")
          ? "Mantenha no turno da fonte para que o poder continue suprimido."
          : "Mantenha no turno da fonte. Aflição e Enfraquecer forçam uma nova resistência sem outro ataque."}
      </p>
      {[...visibleGroups.values()].map((token) => {
        const concentrationId = token.id;
        const due =
          state.activeParticipantId === token.actorId &&
          token.due &&
          (state.actionsByParticipant[token.actorId]?.[token.action] ?? 0) > 0;
        const run = (mode: "maintain" | "end") =>
          onApply({
            type: token.type,
            participantId: token.actorId,
            concentrationId,
            turnKey,
            mode,
            ...(scopedParticipantId ? { expectedVersion: encounter.version } : {}),
          });
        return (
          <div key={JSON.stringify([token.type, concentrationId])} className="mt-2 space-y-1 text-xs">
            <p className="break-words [overflow-wrap:anywhere]">
              {state.participants[token.actorId].label}: {token.label} →{" "}
              {token.targetIds.map((targetId) => state.participants[targetId].label).join(", ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!due || isApplying}
                onClick={() => void run("maintain")}
              >
                {token.maintained ? "Mantida nesta rodada" :
                  token.action === "free" ? "Manter (ação livre)" : "Manter concentração"}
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
      {suppressed.map(({ id, targetPowerLabel, token }) => {
        const participant = encounter.session?.participants[token.effectUserId];
        const due =
          state.activeParticipantId === token.effectUserId &&
          participant?.extraEffort?.usedTurnKey !== turnKey;
        return (
          <div key={id + ":target"} className="mt-2 space-y-1 text-xs">
            <p>
              Supressão de {targetPowerLabel}. Esforço Extra permite uma nova
              disputa.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!due || isApplying}
              onClick={() =>
                void onApply({
                  type: "manage-nullify-concentration",
                  mode: "reactivate",
                  participantId: token.effectUserId,
                  concentrationId: id,
                  turnKey,
                  ...(scopedParticipantId ? { expectedVersion: encounter.version } : {}),
                })
              }
            >
              Tentar romper a supressão (Esforço Extra)
            </Button>
          </div>
        );
      })}
    </section>
  );
}
