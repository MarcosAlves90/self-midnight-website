"use client";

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
import {
  resolveComparativeCheck,
  type ComparativeCheckResolution,
} from "@/modules/check-resolution";

function parseComparisonValue(raw: string): number | null {
  const value = raw.trim();
  if (!/^[+-]?\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function ComparativeCheckForm() {
  const id = useId();
  const [firstLabel, setFirstLabel] = useState("");
  const [secondLabel, setSecondLabel] = useState("");
  const [firstValue, setFirstValue] = useState("");
  const [secondValue, setSecondValue] = useState("");
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<ComparativeCheckResolution>();

  function update(setValue: (value: string) => void, value: string) {
    setValue(value);
    setResult(undefined);
    setError(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(undefined);
    if (!firstLabel.trim() || !secondLabel.trim()) {
      setError("Informe o nome dos dois participantes.");
      return;
    }
    const first = parseComparisonValue(firstValue);
    const second = parseComparisonValue(secondValue);
    if (first === null || second === null) {
      setError("Informe um valor inteiro válido para cada participante.");
      return;
    }

    try {
      setResult(
        resolveComparativeCheck(
          {
            first: { label: firstLabel.trim(), rank: first },
            second: { label: secondLabel.trim(), rank: second },
          },
          () => rollDice({ count: 1, faces: 20 }).selected,
        ),
      );
      setError(undefined);
    } catch {
      setError("Não foi possível resolver a comparação.");
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={id + "-first"}>Primeiro participante</Label>
        <Input
          id={id + "-first"}
          value={firstLabel}
          onChange={(event) => update(setFirstLabel, event.target.value)}
        />
        <Label htmlFor={id + "-first-value"}>
          Valor do primeiro participante
        </Label>
        <Input
          id={id + "-first-value"}
          type="text"
          value={firstValue}
          onChange={(event) => update(setFirstValue, event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-second"}>Segundo participante</Label>
        <Input
          id={id + "-second"}
          value={secondLabel}
          onChange={(event) => update(setSecondLabel, event.target.value)}
        />
        <Label htmlFor={id + "-second-value"}>
          Valor do segundo participante
        </Label>
        <Input
          id={id + "-second-value"}
          type="text"
          value={secondValue}
          onChange={(event) => update(setSecondValue, event.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <div
          role="status"
          className="rounded-md border border-border p-3 text-sm"
        >
          <strong>{result.request[result.winner].label} vence</strong>
          <p>
            {result.request.first.label}: {result.request.first.rank} ·{" "}
            {result.request.second.label}: {result.request.second.rank}
          </p>
          <p>
            {result.tieBreak
              ? `Desempate: d20 = ${result.tieBreak.d20}.`
              : "Maior valor, sem rolagem."}
          </p>
        </div>
      )}
      <Button type="submit" className="justify-self-end">
        Comparar
      </Button>
    </form>
  );
}

export function ComparativeCheckDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="toolbar" variant="outline">
          Teste comparativo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Teste comparativo</DialogTitle>
          <DialogDescription>
            Informe graduações ou bônus comparáveis, sem somar um d20. O maior
            valor vence. Se os valores forem iguais, um d20 decide: 1 a 10
            favorece o primeiro participante; 11 a 20, o segundo.
          </DialogDescription>
        </DialogHeader>
        <ComparativeCheckForm />
      </DialogContent>
    </Dialog>
  );
}
