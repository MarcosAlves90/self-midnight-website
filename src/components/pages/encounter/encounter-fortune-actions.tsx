"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { ultimateEffortFocusKey, isLeadershipConditionId } from "@/modules/advantages/domain/fortune-advantage-profile";
import type { FortuneCommand, FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Action = "beginners-luck" | "inspire" | "leadership" | "ultimate-effort" | "extraordinary-effort";
const labels: Record<Action, string> = {
  "beginners-luck": "Sorte de Principiante",
  inspire: "Inspiração",
  leadership: "Liderança",
  "ultimate-effort": "Esforço Supremo",
  "extraordinary-effort": "Esforço Extraordinário",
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
  const [ultimate, setUltimate] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [pair, setPair] = useState<"action-action" | "action-bonus" | "bonus-bonus">("action-action");
  const [confirmed, setConfirmed] = useState(false);
  const [closeConfirmed, setCloseConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const isGm = isAdministrator && (encounter.tabletop === true || encounter.adminId === currentUserId);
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
  const lastUltimate = encounter.session?.fortuneScene?.lastUltimateCheck;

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
    ...(activeOptions?.ultimateEffort.length ? ["ultimate-effort"] as const : []),
    ...(activeOptions?.extraordinaryEffort ? ["extraordinary-effort"] as const : []),
  ];
  const currentAction = actions.includes(action) ? action : actions[0];
  const selectedCheck = activeOptions?.ultimateEffort.find(({ focus }) => ultimateEffortFocusKey(focus) === ultimate)?.focus;
  const numericDifficulty = Number(difficulty);
  const ready = !!actorId && !!activeOptions && !isApplying && !encounter.state.interposeWindow &&
    (currentAction === "extraordinary-effort" || (encounter.session?.participants[actorId]?.heroPoints ?? 0) > 0) &&
    (currentAction === "extraordinary-effort" ? true :
      currentAction === "ultimate-effort" ? Boolean(confirmed && selectedCheck &&
        (selectedCheck.kind === "aim" || (Number.isInteger(numericDifficulty) && numericDifficulty >= 1 && numericDifficulty <= 100))) :
      currentAction === "beginners-luck" ? activeOptions.beginnersLuckSkills.some(({ id }) => id === skill) :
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
    let command: FortuneCommand;
    switch (currentAction) {
      case "beginners-luck": command = { ...base, type: currentAction, skillId: skill }; break;
      case "inspire": command = { ...base, type: currentAction, allyIds: allies }; break;
      case "leadership": command = { ...base, type: currentAction, allyId: target, conditionInstanceId: condition }; break;
      case "extraordinary-effort":
        command = { ...base, type: currentAction, benefits: pair === "action-action" ? ["action", "action"] :
          pair === "action-bonus" ? ["action", "bonus"] : ["bonus", "bonus"] };
        break;
      case "ultimate-effort":
        if (!selectedCheck) return;
        command = { ...base, type: currentAction, check: selectedCheck.kind === "aim"
          ? { focus: selectedCheck } : { focus: selectedCheck, difficulty: numericDifficulty } };
        break;
    }
    void apply(command, currentAction === "ultimate-effort" && selectedCheck?.kind === "aim"
      ? "Esforço Supremo aprovado para o próximo Dano direto com Mira." :
        `Vantagem aplicada: ${labels[currentAction]}.`);
  }

  return (
    <details className="min-w-0 rounded-lg border bg-card p-3 sm:p-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Vantagens de Fortuna</summary>
      <div className="mt-3 space-y-3">
        {!isGm && eligibleActors.length > 1 && (
          <label className="block space-y-1 text-sm">Seu combatente
            <NativeSelect className={fieldClass} value={actorId ?? ""} onChange={(event) => {
              setSelection(event.target.value); setSkill(""); setResult("");
            }}>
              {eligibleActors.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </NativeSelect>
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
              <NativeSelect id={id + "-action"} value={currentAction} className={fieldClass} onChange={(event) => {
                setAction(event.target.value as Action); setConfirmed(false); setError(""); setResult("");
              }}>
                {actions.map((name) => <option value={name} key={name}>{labels[name]}</option>)}
              </NativeSelect>
            </div>
            <p className="text-sm text-muted-foreground">
              {currentAction === "beginners-luck" ? "Custa 1 Ponto Heroico para ganhar 5 graduações na perícia até o fim da cena." :
                currentAction === "inspire" ? "Custa uma ação padrão e 1 Ponto Heroico. Os aliados ganham o bônus até o próximo turno de quem inspirou." :
                  currentAction === "ultimate-effort" ? "Custa 1 Ponto Heroico. O resultado é 20 efetivo, sem crítico. Perícia e resistência são testes avulsos aprovados pelo mestre." :
                    currentAction === "extraordinary-effort" ? "Escolha dois benefícios. A fadiga é aplicada em dois níveis no início do próximo turno." :
                      "Custa uma ação padrão e 1 Ponto Heroico do líder. Remove Tonto, Fatigado ou Atordoado de um aliado."}
            </p>
            {currentAction === "beginners-luck" && (
              <label className="block space-y-1 text-sm">Perícia
                <NativeSelect className={fieldClass} value={skill} onChange={(event) => setSkill(event.target.value)}>
                  <option value="">Escolha uma perícia</option>
                  {activeOptions?.beginnersLuckSkills.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                </NativeSelect>
              </label>
            )}
            {currentAction === "inspire" && (
              <fieldset className="min-w-0 space-y-1">
                <legend className="mb-1 text-sm">Aliados que podem ouvir ou interagir</legend>
                <div className="grid max-h-40 gap-2 overflow-auto md:grid-cols-2">
                  {targets.map((entry) => (
                    <label key={entry.id} className="flex min-w-0 items-start gap-2 text-sm">
                      <Checkbox className="mt-1" checked={allies.includes(entry.id)}
                        onCheckedChange={(state) => {
                          const checked = (state === true);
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
                  <NativeSelect className={fieldClass} value={target} onChange={(event) => {
                    setTarget(event.target.value); setCondition(""); setConfirmed(false);
                  }}>
                    <option value="">Escolha um aliado</option>
                    {targets.map((entry) => <option value={entry.id} key={entry.id}>{entry.label}</option>)}
                  </NativeSelect>
                </label>
                <label className="block min-w-0 space-y-1 text-sm">Condição
                  <NativeSelect className={fieldClass} value={condition} onChange={(event) => setCondition(event.target.value)}>
                    <option value="">{conditions.length > 0 ? "Escolha uma condição" : "Sem condição elegível"}</option>
                    {conditions.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                  </NativeSelect>
                </label>
              </div>
            )}
            {currentAction === "ultimate-effort" && (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <label className="block min-w-0 space-y-1 text-sm">Teste da ficha
                  <NativeSelect className={fieldClass} value={ultimate} onChange={(event) => {
                    setUltimate(event.target.value); setConfirmed(false);
                  }}>
                    <option value="">Escolha o teste aprovado</option>
                    {activeOptions?.ultimateEffort.map(({ focus, label }) => {
                      const key = ultimateEffortFocusKey(focus);
                      return <option value={key} key={key}>{label}</option>;
                    })}
                  </NativeSelect>
                </label>
                {selectedCheck && selectedCheck.kind !== "aim" && (
                  <label className="block space-y-1 text-sm">Classe de dificuldade
                    <Input className={fieldClass} type="number" min="1" max="100" inputMode="numeric" value={difficulty}
                      onChange={(event) => { setDifficulty(event.target.value); setConfirmed(false); }} />
                  </label>
                )}
              </div>
            )}
            {currentAction === "extraordinary-effort" && (
              <label className="block min-w-0 space-y-1 text-sm">Par de benefícios
                <NativeSelect className={fieldClass} value={pair} onChange={(event) => setPair(event.target.value as typeof pair)}>
                  <option value="action-action">Duas ações padrão</option>
                  <option value="action-bonus">Uma ação e bônus de Dano</option>
                  <option value="bonus-bonus">Dois níveis de bônus de Dano</option>
                </NativeSelect>
                {pair !== "action-action" && (
                  <span className="block text-xs text-muted-foreground">O bônus vale para o próximo ataque de Dano direto deste turno.</span>
                )}
              </label>
            )}
            {currentAction !== "beginners-luck" && currentAction !== "extraordinary-effort" && (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox className="mt-1" checked={confirmed} onCheckedChange={(state) => setConfirmed((state === true))} />
                {currentAction === "ultimate-effort" ? "Confirmo este teste antes da rolagem." : "Confirmo que os selecionados são aliados e conseguem interagir."}
              </label>
            )}
            <Button type="submit" size="sm" disabled={!ready} className="w-full sm:w-auto">Usar vantagem</Button>
          </form>
        )}
        {isGm && hasScene && (
          <div className="space-y-2 border-t pt-3">
            <label className="flex items-start gap-2 text-sm">
              <Checkbox className="mt-1" checked={closeConfirmed} onCheckedChange={(state) => setCloseConfirmed((state === true))} />
              A cena terminou. Encerrar seus efeitos de Fortuna.
            </label>
            <Button type="button" size="sm" variant="outline" disabled={!closeConfirmed || isApplying || !!encounter.state.interposeWindow}
              onClick={() => void apply({ type: "end-fortune-scene", expectedVersion: encounter.version }, "Efeitos de Fortuna encerrados.")}>
              Encerrar efeitos
            </Button>
          </div>
        )}
        {lastUltimate && (isGm || lastUltimate.actorId === actorId) && (
          <p className="rounded-md border px-2 py-2 text-sm">
            Último Esforço Supremo: 20 efetivo, total {lastUltimate.total} contra CD {lastUltimate.difficulty} ({lastUltimate.outcome === "success" ? "sucesso" : "falha"}).
          </p>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {result && <p role="status" className="text-sm">{result}</p>}
      </div>
    </details>
  );
}
