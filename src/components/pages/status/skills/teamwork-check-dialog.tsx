"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rollDice } from "@/lib/dice-system";
import type { Attribute, Skill } from "@/lib/types/character";
import {
  resolveTeamworkCheck,
  type TeamworkCheckResolution,
} from "@/modules/check-resolution";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

type Helper = { id: number; label: string; bonus: string; eligible: boolean };
type TeamworkResult = {
  check: TeamworkCheckResolution;
  leader: string;
  excluded: string[];
};
type Props = {
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  leaderName?: string;
};

function integer(raw: string): number | null {
  const value = raw.trim();
  if (!/^[+-]?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function TeamworkForm({ skills, attributes, leaderName }: Props) {
  const id = useId();
  const [leader, setLeader] = useState(leaderName ?? "");
  const [skillId, setSkillId] = useState("");
  const availableSkills = skills.filter((skill) => !skill.isTemplate);
  const [difficulty, setDifficulty] = useState("");
  const [limit, setLimit] = useState("");
  const [helpers, setHelpers] = useState<Helper[]>([]);
  const [nextId, setNextId] = useState(1);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<TeamworkResult>();

  function clearResult() {
    setError(undefined);
    setResult(undefined);
  }

  function changeHelper(id: number, patch: Partial<Omit<Helper, "id">>) {
    setHelpers((previous) =>
      previous.map((helper) =>
        helper.id === id ? { ...helper, ...patch } : helper,
      ),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();

    const skill = availableSkills.find((candidate) => candidate.id === skillId);
    if (!skill || (skill.onlyTrained && (skill.value ?? 0) <= 0)) {
      setError("Selecione uma perícia que o líder possa testar.");
      return;
    }
    const name = leader.trim();
    const dc = integer(difficulty);
    if (name === "" || dc === null || dc < 0) {
      setError("Informe o nome do líder e uma CD inteira não negativa.");
      return;
    }
    const max = integer(limit);
    const accepted = helpers.filter((helper) => helper.eligible);
    if (
      (limit.trim() !== "" || accepted.length > 0) &&
      (max === null || max < 0)
    ) {
      setError("Informe o limite inteiro de ajudantes definido pelo mestre.");
      return;
    }
    if (max !== null && accepted.length > max) {
      setError(
        `Há ${accepted.length} ajudantes aptos, acima do limite ${max}. Remova ou desmarque os excedentes antes de rolar.`,
      );
      return;
    }
    const participantNames = new Set([name.toLocaleLowerCase("pt-BR")]);
    const prepared: Array<{ label: string; bonus: number }> = [];
    const excluded: string[] = [];
    for (const helper of helpers) {
      const label = helper.label.trim();
      if (!helper.eligible) {
        excluded.push(label || `Ajudante ${helper.id}`);
        continue;
      }
      const bonus = integer(helper.bonus);
      if (!label || bonus === null) {
        setError("Informe nome e bônus inteiro para cada ajudante apto.");
        return;
      }
      const key = label.toLocaleLowerCase("pt-BR");
      if (participantNames.has(key)) {
        setError(
          "Identifique cada participante de forma distinta; o líder não pode auxiliar a si próprio.",
        );
        return;
      }
      participantNames.add(key);
      prepared.push({ label, bonus });
    }

    try {
      const modifiers = getCharacterSkillCheckModifiers({ skill, attributes });
      const check = resolveTeamworkCheck(
        {
          leader: {
            kind: "pericia",
            modifiers,
            target: { label: `CD ${dc}`, value: dc, kind: "cd" },
          },
          helpers: prepared.map(({ label, bonus }) => ({
            label,
            kind: "pericia",
            modifiers: [{ label: skill.name, value: bonus }],
          })),
        },
        () => rollDice({ count: 1, faces: 20 }).selected,
      );
      setResult({ check, leader: name, excluded });
    } catch {
      setError("Não foi possível executar o teste com os valores informados.");
    }
  }

  return (
    <form onSubmit={submit} onChange={clearResult} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={id + "-leader"}>Líder (ficha aberta)</Label>
        <Input
          id={id + "-leader"}
          value={leader}
          onChange={(e) => setLeader(e.target.value)}
        />
        <Label htmlFor={id + "-skill"}>Perícia compartilhada</Label>
        <NativeSelect
          id={id + "-skill"}
          className="border-input bg-background text-foreground h-9 rounded-md border px-3"
          value={skillId}
          onChange={(e) => setSkillId(e.target.value)}
        >
          <option value="">Selecione uma perícia</option>
          {availableSkills.map((skill) => {
            const requiresTraining =
              skill.onlyTrained && (skill.value ?? 0) <= 0;
            return (
              <option
                key={skill.id}
                value={skill.id}
                disabled={requiresTraining}
              >
                {skill.name}
                {requiresTraining ? " (líder sem treinamento)" : ""}
              </option>
            );
          })}
        </NativeSelect>
        <Label htmlFor={id + "-dc"}>CD do teste do líder</Label>
        <Input
          id={id + "-dc"}
          inputMode="numeric"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
        />
        <Label htmlFor={id + "-limit"}>Limite de ajudantes do mestre</Label>
        <Input
          id={id + "-limit"}
          inputMode="numeric"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
      </div>
      {helpers.map((helper) => (
        <fieldset
          key={helper.id}
          className="grid gap-2 rounded-md border border-border p-3"
        >
          <legend className="px-1 text-sm">Ajudante {helper.id}</legend>
          <Label htmlFor={`${id}-helper-${helper.id}`}>
            Nome do ajudante {helper.id}
          </Label>
          <Input
            id={`${id}-helper-${helper.id}`}
            value={helper.label}
            onChange={(e) => changeHelper(helper.id, { label: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={helper.eligible}
              onCheckedChange={(state) => changeHelper(helper.id, { eligible: (state === true) })
              }
            />
            Ajudante {helper.id} está apto para o mesmo teste
          </label>
          {helper.eligible ? (
            <>
              <Label htmlFor={`${id}-bonus-${helper.id}`}>
                Bônus do ajudante {helper.id}
              </Label>
              <Input
                id={`${id}-bonus-${helper.id}`}
                value={helper.bonus}
                onChange={(e) =>
                  changeHelper(helper.id, { bonus: e.target.value })
                }
              />
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Não vai rolar nem contribuir sem confirmação de elegibilidade.
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-end"
            onClick={() => {
              setHelpers((previous) =>
                previous.filter(({ id }) => id !== helper.id),
              );
              clearResult();
            }}
          >
            Remover ajudante {helper.id}
          </Button>
        </fieldset>
      ))}
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={() => {
          setHelpers((previous) => [
            ...previous,
            { id: nextId, label: "", bonus: "", eligible: false },
          ]);
          setNextId(nextId + 1);
          clearResult();
        }}
      >
        Adicionar ajudante
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <div
          role="status"
          className="grid gap-2 rounded-md border border-border p-3 text-sm"
        >
          <strong>
            {result.check.effectiveLeader.outcome === "success"
              ? "Sucesso"
              : "Falha"}{" "}
            · {result.leader}: {result.check.effectiveLeader.total}
          </strong>
          <p>
            CD do líder: {result.check.effectiveLeader.request.target.value} ·
            d20: {result.check.leader.request.d20} · Total sem auxílio:{" "}
            {result.check.leader.total}
          </p>
          <p>Modificador de auxílio: {signed(result.check.totalHelperBonus)}</p>
          {result.check.helpers.length > 0 && (
            <ul className="list-inside list-disc">
              {result.check.helpers.map(({ request, check }, index) => (
                <li key={index}>
                  {request.label}: d20 {check.request.d20}, total {check.total}{" "}
                  contra CD 10, graus {signed(check.degree)}.
                </li>
              ))}
            </ul>
          )}
          {result.excluded.length > 0 && (
            <p>
              Sem rolagem por falta de elegibilidade:{" "}
              {result.excluded.join(", ")}.
            </p>
          )}
        </div>
      )}
      <Button type="submit" className="justify-self-end">
        Resolver teste de equipe
      </Button>
    </form>
  );
}

export function TeamworkCheckDialog(props: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="toolbar" variant="outline">
          Teste de equipe
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Teste de equipe</DialogTitle>
          <DialogDescription>
            A ficha aberta lidera. Informe o bônus total de cada ajudante na
            mesma perícia, incluindo os modificadores de auxílio aplicáveis. Só
            inclua quem puder fazer o mesmo teste, com o treinamento exigido e
            dentro do limite do mestre. Os ajudantes testam contra CD 10.
          </DialogDescription>
        </DialogHeader>
        <TeamworkForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
