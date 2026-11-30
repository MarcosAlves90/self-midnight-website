"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { isLeadershipConditionId } from "@/modules/advantages/domain/fortune-advantage-profile";
import type { FortuneCommand, FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Action = "beginners-luck" | "inspire" | "leadership";
const labels: Record<Action, string> = {
  "beginners-luck": "Sorte de Principiante",
  inspire: "Inspiração",
  leadership: "Liderança",
};
const fieldClass = "block w-full min-w-0 rounded-md border bg-background px-2 py-2 text-sm";

export function EncounterFortuneActions({
  encounter, currentUserId, isAdministrator, isApplying, load, execute,
}: {
  encounter: EncounterDocument;
  currentUserId: string;
  isAdministrator: boolean;
  isApplying?: boolean;
  load: (actorId: string) => Promise<FortuneOptions>;
  execute: (command: FortuneCommand) => Promise<void>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<FortuneOptions>();
  const [selection, setSelection] = useState("");
  const [action, setAction] = useState<Action>("beginners-luck");
  const [skill, setSkill] = useState("");
  const [allies, setAllies] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [condition, setCondition] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [closeConfirmed, setCloseConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const isGm = isAdministrator && encounter.adminId === currentUserId;
  const participants = Object.values(encounter.state.participants).filter((entry) =>
    entry.characterId && encounter.session?.participants[entry.id]?.kind === "character",
  );
  const eligibleActors = isGm ? participants : participants.filter((entry) => getEncounterParticipantUserId(entry) === currentUserId);
  const currentActor = eligibleActors.find((entry) => entry.id === encounter.state.activeParticipantId);
  const actorId = (isGm ? currentActor : eligibleActors.find((entry) => entry.id === selection) ??
    currentActor ?? eligibleActors[0])?.id;
  const activeOptions = options?.actorId === actorId && options?.expectedVersion === encounter.version ? options : undefined;
  const targets = participants.filter((entry) => entry.id !== actorId);
  const conditions = encounter.session?.participants[target]?.conditions.filter((entry) => isLeadershipConditionId(entry.conditionId)) ?? [];
  const hasScene = Boolean(encounter.session?.fortuneScene);

  useEffect(() => {
    if (!open || !actorId) return;
    let active = true;
    void load(actorId).then((found) => {
      if (active) { setOptions(found); setError(""); }
    }).catch((cause: unknown) => {
      if (active) {
        setOptions(undefined);
        setError(cause instanceof Error ? cause.message : "Não foi possível carregar as vantagens.");
      }
    });
    return () => { active = false; };
  }, [open, actorId, encounter.version, load]);

  if (!encounter.state.started || encounter.status !== "active" || (!actorId && !(isGm && hasScene))) return null;
  const actions = [
    ...(activeOptions?.beginnersLuckSkills.length ? ["beginners-luck"] as const : []),
    ...(activeOptions?.inspire ? ["inspire"] as const : []),
    ...(activeOptions?.leadership ? ["leadership"] as const : []),
  ];
  const currentAction = actions.includes(action) ? action : actions[0];
  const ready = !!actorId && !!activeOptions && !isApplying && !encounter.state.interposeWindow &&
    (encounter.session?.participants[actorId]?.heroPoints ?? 0) > 0 &&
    (currentAction === "beginners-luck" ? activeOptions.beginnersLuckSkills.some(({ id }) => id === skill) :
      (encounter.state.actionsByParticipant[actorId]?.standard ?? 0) > 0 && confirmed &&
      (currentAction === "inspire" ? allies.length > 0 && allies.every((ally) => targets.some(({ id }) => id === ally)) :
        currentAction === "leadership" && targets.some(({ id }) => id === target) && conditions.some(({ id }) => id === condition)));
  async function apply(command: FortuneCommand, success: string) {
    setError("");
    setResult("");
    try {
      await execute(command);
      setConfirmed(false);
      setCloseConfirmed(false);
      setSkill("");
      setAllies([]);
      setCondition("");
      setResult(success);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível usar a vantagem.");
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !actorId || !currentAction) return;
    const base = { actorId, expectedVersion: encounter.version };
    const command: FortuneCommand = currentAction === "beginners-luck" ? { ...base, type: currentAction, skillId: skill } :
      currentAction === "inspire" ? { ...base, type: currentAction, allyIds: allies } :
        { ...base, type: currentAction, allyId: target, conditionInstanceId: condition };
    void apply(command, `${labels[currentAction]} aplicada.`);
  }

  return (
    <details className="min-w-0 rounded-lg border bg-card p-3 sm:p-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Vantagens de Fortuna</summary>
      <div className="mt-3 space-y-3">
        {!isGm && eligibleActors.length > 1 && (
          <label className="block space-y-1 text-sm">Seu combatente
            <select className={fieldClass} value={actorId ?? ""} onChange={(event) => {
              setSelection(event.target.value); setSkill(""); setResult("");
            }}>
              {eligibleActors.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </label>
        )}
        {actorId && !activeOptions && !error && <p className="text-sm text-muted-foreground">Carregando vantagens da ficha…</p>}
        {activeOptions && actions.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma destas vantagens está disponível para este combatente agora.</p>
        )}
        {currentAction && (
          <form className="space-y-3" onSubmit={submit}>
            <div className="space-y-1">
              <Label htmlFor={id + "-action"}>Vantagem</Label>
              <select id={id + "-action"} value={currentAction} className={fieldClass} onChange={(event) => {
                setAction(event.target.value as Action); setConfirmed(false); setError(""); setResult("");
              }}>
                {actions.map((name) => <option value={name} key={name}>{labels[name]}</option>)}
              </select>
            </div>
            <p className="text-sm text-muted-foreground">
              {currentAction === "beginners-luck" ? "Custa 1 Ponto Heroico para ganhar 5 graduações na perícia até o fim da cena." :
                currentAction === "inspire" ? "Custa uma ação padrão e 1 Ponto Heroico. Os aliados ganham o bônus até o próximo turno de quem inspirou." :
                  "Custa uma ação padrão e 1 Ponto Heroico do líder. Remove Tonto, Fatigado ou Atordoado de um aliado."}
            </p>
            {currentAction === "beginners-luck" && (
              <label className="block space-y-1 text-sm">Perícia
                <select className={fieldClass} value={skill} onChange={(event) => setSkill(event.target.value)}>
                  <option value="">Escolha uma perícia</option>
                  {activeOptions?.beginnersLuckSkills.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                </select>
              </label>
            )}
            {currentAction === "inspire" && (
              <fieldset className="min-w-0 space-y-1">
                <legend className="mb-1 text-sm">Aliados que podem ouvir ou interagir</legend>
                <div className="grid max-h-40 gap-2 overflow-auto md:grid-cols-2">
                  {targets.map((entry) => (
                    <label key={entry.id} className="flex min-w-0 items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={allies.includes(entry.id)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setAllies((current) => checked ? [...current, entry.id] : current.filter((value) => value !== entry.id));
                          setConfirmed(false);
                        }} />
                      <span className="break-words">{entry.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {currentAction === "leadership" && (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <label className="block min-w-0 space-y-1 text-sm">Aliado
                  <select className={fieldClass} value={target} onChange={(event) => {
                    setTarget(event.target.value); setCondition(""); setConfirmed(false);
                  }}>
                    <option value="">Escolha um aliado</option>
                    {targets.map((entry) => <option value={entry.id} key={entry.id}>{entry.label}</option>)}
                  </select>
                </label>
                <label className="block min-w-0 space-y-1 text-sm">Condição
                  <select className={fieldClass} value={condition} onChange={(event) => setCondition(event.target.value)}>
                    <option value="">{conditions.length > 0 ? "Escolha uma condição" : "Sem condição elegível"}</option>
                    {conditions.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                  </select>
                </label>
              </div>
            )}
            {currentAction !== "beginners-luck" && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                Confirmo que os selecionados são aliados e conseguem interagir.
              </label>
            )}
            <Button type="submit" size="sm" disabled={!ready} className="w-full sm:w-auto">Usar vantagem</Button>
          </form>
        )}
        {isGm && hasScene && (
          <div className="space-y-2 border-t pt-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={closeConfirmed} onChange={(event) => setCloseConfirmed(event.target.checked)} />
              A cena terminou. Encerrar seus efeitos de Fortuna.
            </label>
            <Button type="button" size="sm" variant="outline" disabled={!closeConfirmed || isApplying || !!encounter.state.interposeWindow}
              onClick={() => void apply({ type: "end-fortune-scene", expectedVersion: encounter.version }, "Efeitos de Fortuna encerrados.")}>
              Encerrar efeitos
            </Button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {result && <p role="status" className="text-sm">{result}</p>}
      </div>
    </details>
  );
}
