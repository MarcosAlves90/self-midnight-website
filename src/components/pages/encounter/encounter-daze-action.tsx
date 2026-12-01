"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DAZE_SKILLS, DAZE_SKILL_LABELS, isDazeSkillId, type DazeSkillId } from "@/modules/advantages/domain/daze-focus";
import type { DazeCommand } from "@/modules/encounter-session-state/application/execute-daze";
import { getSessionActionRestriction } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

const interactions = {
  "understands": "Percebe a tentativa e entende",
  "cannot-understand": "Percebe, mas não entende (−5)",
  "unaware": "Não percebe a tentativa",
  "immune": "Não pode ser influenciado",
} as const;

export function EncounterDazeAction({
  encounter, onApplyEvent, isApplying,
}: {
  encounter: EncounterDocument;
  onApplyEvent: (event: DazeCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [target, setTarget] = useState("");
  const [skill, setSkill] = useState<DazeSkillId | "">("");
  const [interaction, setInteraction] = useState<DazeCommand["interaction"] | "">("");
  const id = useId();
  const { state, session } = encounter;
  if (encounter.status !== "active" || !state.started || !session || !state.activeParticipantId) return null;
  const participantId = state.activeParticipantId;
  const actor = state.participants[participantId];
  if (!actor?.characterId || actor.kind === "object") return null;
  const candidates = Object.values(state.participants).filter((entry) =>
    entry.id !== participantId && entry.kind !== "object" && entry.characterId);
  if (candidates.length === 0) return null;
  const targetId = candidates.some((candidate) => candidate.id === target) ? target : "";
  const disabled = isApplying || !!state.interposeWindow
    || (state.actionsByParticipant[participantId]?.standard ?? 0) < 1
    || getSessionActionRestriction(session, participantId) === "stunned";
  const last = state.lastDaze?.actorId === participantId && state.lastDaze.round === state.round
    ? state.lastDaze : undefined;
  const selectClass = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Atordoar (deixa Tonto)</summary>
      <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (disabled || !targetId || !skill || !interaction) return;
        void onApplyEvent({ type: "daze", expectedVersion: encounter.version, participantId, targetId, skillId: skill, interaction });
      }}>
        <p className="text-xs text-muted-foreground">
          Ação padrão. A perícia deve estar escolhida na vantagem da ficha. Se vencer, o alvo fica Tonto até o fim do seu próximo turno.
        </p>
        {last && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-sm">
          {state.participants[last.targetId]?.label ?? "Alvo"}:{" "}
          {last.outcome === "dazed" ? "Tonto" : last.outcome === "blocked" ? "Não foi influenciado" : "Resistiu"}
          {last.checkTotal !== undefined && last.resistanceTotal !== undefined
            ? ` (${last.checkTotal} contra ${last.resistanceTotal})` : ""}.
        </p>}
        <label htmlFor={`${id}-target`} className="grid gap-1 text-xs">
          Alvo
          <NativeSelect id={`${id}-target`} className={selectClass} value={targetId} disabled={disabled} onChange={(event) => {
            setTarget(event.target.value); setInteraction("");
          }}>
            <option value="">Selecione</option>
            {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
          </NativeSelect>
        </label>
        <label htmlFor={`${id}-skill`} className="grid gap-1 text-xs">
          Perícia escolhida na ficha
          <NativeSelect id={`${id}-skill`} className={selectClass} value={skill} disabled={disabled} onChange={(event) => {
            const value = event.target.value;
            setSkill(isDazeSkillId(value) ? value : "");
          }}>
            <option value="">Selecione</option>
            {DAZE_SKILLS.map((value) => <option key={value} value={value}>{DAZE_SKILL_LABELS[value]}</option>)}
          </NativeSelect>
        </label>
        <label htmlFor={`${id}-interaction`} className="grid gap-1 text-xs">
          Interação com o alvo
          <NativeSelect id={`${id}-interaction`} className={selectClass} value={interaction} disabled={disabled || !targetId}
            onChange={(event) => {
              const value = event.target.value;
              setInteraction(Object.hasOwn(interactions, value) ? value as DazeCommand["interaction"] : "");
            }}>
            <option value="">Confirme como mestre</option>
            {Object.entries(interactions).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </NativeSelect>
        </label>
        <Button variant="outline" type="submit" className="min-h-11" disabled={disabled || !targetId || !skill || !interaction}>
          Usar Atordoar
        </Button>
      </form>
    </details>
  );
}
