"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { FavoredFoeFocusField } from "@/components/shared/favored-foe-focus-field";
import type { FavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { Button } from "@/components/ui/button";
import {
  isSocialPurpose, SOCIAL_PURPOSES, type SocialInteractionCommand, type SocialPurpose,
} from "@/modules/encounter-session-state/application/resolve-social-interaction";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterSocialInteraction({ encounter, isApplying, onApply }: {
  encounter: EncounterDocument;
  isApplying?: boolean;
  onApply: (event: SocialInteractionCommand) => Promise<void>;
}) {
  const [participantId, setParticipant] = useState("");
  const [targetId, setTarget] = useState("");
  const [foeContext, setFoeContext] = useState<FavoredFoeFocus>();
  const [purpose, setPurpose] = useState<SocialPurpose>("deceive");
  const [nature, setNature] = useState<SocialInteractionCommand["targetNature"]>("other");
  const [interprets, setInterprets] = useState(true);
  const [appealing, setAppealing] = useState(false);
  const [difficulty, setDifficulty] = useState("15");
  const id = useId();
  if (encounter.status !== "active" || !encounter.session) return null;
  const { session, state } = encounter;
  const candidates = Object.values(state.participants).filter((participant) => participant.characterId &&
    participant.kind !== "object" && session.participants[participant.id]?.kind === "character");
  if (candidates.length < 2) return null;
  const participant = candidates.find((entry) => entry.id === participantId);
  const target = candidates.find((entry) => entry.id === targetId && entry.id !== participantId);
  const needsDc = purpose === "seduce" || purpose === "change-attitude" || purpose === "observe";
  const observational = purpose === "observe" || purpose === "read-target";
  const showsFoe = purpose === "deceive" || purpose === "coerce" || observational;
  const dc = Number(difficulty);
  const invalidDc = needsDc && (difficulty.trim() === "" || !Number.isSafeInteger(dc) || dc < 0 || dc > 100);
  const disabled = isApplying || !!state.interposeWindow;
  const last = state.lastSocialInteraction;
  const controls = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Interação social</summary>
      <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (disabled || !participant || !target || invalidDc) return;
        const base = {
          type: "social-interaction", expectedVersion: encounter.version,
          participantId: participant.id, targetId: target.id, targetNature: nature,
          communication: interprets ? "understands" : "cannot-understand",
          appearanceMatters: !observational && purpose !== "coerce" && appealing,
          ...(showsFoe && foeContext ? { foeContext } : {}),
        } as const;
        if (purpose === "seduce" || purpose === "change-attitude" || purpose === "observe")
          void onApply({ ...base, purpose, difficulty: dc });
        else void onApply({ ...base, purpose });
      }}>
        <p className="text-xs text-muted-foreground">
          Use quando houver tempo e oportunidade para conversar. A rolagem não muda automaticamente a atitude nem substitui manobras de combate.
        </p>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <label htmlFor={`${id}-actor`} className="grid gap-1 text-xs">Quem age
            <NativeSelect id={`${id}-actor`} className={controls} disabled={disabled} value={participant?.id ?? ""}
              onChange={(event) => {
                setParticipant(event.target.value); setTarget(""); setAppealing(false); setInterprets(true); setNature("other"); setFoeContext(undefined);
              }}>
              <option value="">Selecione</option>
              {candidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-target`} className="grid gap-1 text-xs">Alvo
            <NativeSelect id={`${id}-target`} className={controls} disabled={disabled || !participant} value={target?.id ?? ""}
              onChange={(event) => { setTarget(event.target.value); setAppealing(false); setInterprets(true); setNature("other"); setFoeContext(undefined); }}>
              <option value="">Selecione</option>
              {candidates.filter((entry) => entry.id !== participantId).map((entry) =>
                <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </NativeSelect>
          </label>
        </div>
        <label htmlFor={`${id}-purpose`} className="grid gap-1 text-xs">Intenção
          <NativeSelect id={`${id}-purpose`} className={controls} disabled={disabled} value={purpose} onChange={(event) => {
            const value = event.target.value;
            if (isSocialPurpose(value)) { setPurpose(value); setAppealing(false); }
          }}>
            {Object.entries(SOCIAL_PURPOSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </label>
        {needsDc && <label htmlFor={`${id}-dc`} className="grid gap-1 text-xs">CD escolhida pelo mestre
          <Input id={`${id}-dc`} className={controls} type="number" min={0} max={100} step={1} inputMode="numeric"
            disabled={disabled} aria-invalid={invalidDc} value={difficulty} onChange={(event) => setDifficulty(event.target.value)} />
        </label>}
        {target && <fieldset className="space-y-1.5 text-xs" disabled={disabled}>
          <legend className="font-medium">Condições confirmadas pelo mestre</legend>
          <label className="flex items-start gap-2"><Checkbox
            checked={nature === "animal"} onCheckedChange={(state) => setNature((state === true) ? "animal" : "other")} />
            O alvo é um animal
          </label>
          {!observational && nature === "other" && <label className="flex items-start gap-2"><Checkbox
            checked={!interprets} onCheckedChange={(state) => setInterprets(!(state === true))} />
            O alvo percebe a tentativa, mas não entende a comunicação
          </label>}
          {!observational && purpose !== "coerce" && <label className="flex items-start gap-2"><Checkbox
            checked={appealing} onCheckedChange={(state) => setAppealing((state === true))} />
            A aparência influencia este alvo e esta tentativa
          </label>}
        </fieldset>}
        {target && showsFoe && <FavoredFoeFocusField key={`${participantId}:${targetId}`} value={foeContext}
          legend="Categoria do alvo confirmada (Inimigo Favorito)" disabled={disabled} onChange={setFoeContext} />}
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start"
          disabled={disabled || !participant || !target || invalidDc}>Resolver teste social</Button>
        {last && <p role="status" className="break-words rounded-md bg-muted/40 p-2 text-xs">
          {SOCIAL_PURPOSES[last.purpose]}: {last.outcome === "success" ? "sucesso" : "falha"} ({last.total}
          {last.opposingTotal !== undefined ? ` contra ${last.opposingTotal}` : ` contra CD ${last.difficulty}`}).
          {last.favoredFoe && " Inimigo Favorito +2."}
          {last.animalEmpathy && " Empatia Animal removeu a penalidade."}
          {last.attractiveBonus !== undefined && ` Atrativo +${last.attractiveBonus}.`}
        </p>}
      </form>
    </details>
  );
}
