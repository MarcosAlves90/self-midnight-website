"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterExtraEffortRecovery({
  encounter, currentUserId, isApplying, onApplyEvent,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isApplying?: boolean;
  onApplyEvent: (event: EncounterEventCommand) => Promise<EncounterDocument | undefined>;
}) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const rows = Object.values(encounter.state.participants).flatMap((participant) => {
    if (getEncounterParticipantUserId(participant) !== currentUserId || !participant.characterId) return [];
    const session = encounter.session?.participants[participant.id];
    if (!session) return [];
    const { extraEffort, heroPoints } = session;
    const chosen = extraEffort.useHeroPointForFatigue === true;
    const pending = extraEffort.pendingFatigue > 0 ||
      extraEffort.deferredResistance?.some((entry) => !entry.due);
    return chosen || (pending && heroPoints > 0) ? [{ participant, chosen }] : [];
  });
  if (encounter.status !== "active" || !encounter.state.started || !rows.length) return null;

  async function setChoice(participantId: string, enabled: boolean) {
    setSaving(true);
    setStatus("");
    try {
      const saved = await onApplyEvent({
        type: "set-extra-effort-fatigue-recovery",
        participantId,
        enabled,
        expectedVersion: encounter.version,
      });
      setStatus(saved
        ? enabled ? "Escolha salva. Nenhum ponto foi gasto agora." : "Escolha cancelada."
        : "Não foi possível salvar a escolha.");
    } catch {
      setStatus("Não foi possível salvar a escolha.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Fadiga do Esforço Extra" className="space-y-3 rounded-md border p-3">
      <h3 className="text-sm font-semibold">Fadiga do Esforço Extra</h3>
      <p className="text-sm text-muted-foreground">
        Use 1 Ponto Heroico no início do próximo turno para evitar uma fadiga. A escolha pode ser cancelada até lá.
      </p>
      <ul className="space-y-2">
        {rows.map(({ participant, chosen }) => (
          <li key={participant.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words text-sm">{participant.label}</span>
            <Button
              type="button" variant="outline" size="sm" disabled={saving || isApplying}
              aria-label={chosen ? "Cancelar escolha de " + participant.label : "Usar Ponto Heroico de " + participant.label}
              onClick={() => void setChoice(participant.id, !chosen)}
            >
              {chosen ? "Cancelar escolha" : "Usar Ponto Heroico"}
            </Button>
          </li>
        ))}
      </ul>
      {status && <p className="text-sm" role="status">{status}</p>}
    </section>
  );
}
