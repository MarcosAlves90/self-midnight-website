"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { BENEFIT_KINDS, getBenefitSelections, isBenefitKind, type BenefitSelection } from "@/modules/advantages/domain/benefit-profile";
import type { AdvantageInstance } from "@/modules/advantages";

export function BenefitProfileEditor({
  advantage, editing, update,
}: {
  advantage: AdvantageInstance; editing: boolean; update?: (values: BenefitSelection[]) => void;
}) {
  const id = useId();
  const values = getBenefitSelections(advantage);
  const paid = values.reduce((sum, selection) => sum + selection.ranks, 0);
  const unallocated = advantage.ranks - paid;
  const available = Object.keys(BENEFIT_KINDS).filter(isBenefitKind).filter((kind) => !values.some((entry) => entry.kind === kind));
  return (
    <fieldset className="min-w-0 space-y-2 text-xs">
      <legend className="font-semibold">Benefícios escolhidos</legend>
      <p className="text-muted-foreground">
        {paid} de {advantage.ranks} grau(s) distribuídos{editing ? ". Combine com o mestre o que cada escolha oferece." : "."}
      </p>
      {values.length > 0 && <ul className="space-y-1">
        {values.map((entry) => (
          <li key={entry.kind} className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
            <span className="break-words">{BENEFIT_KINDS[entry.kind]} · {entry.ranks}</span>
            {editing && <div className="flex max-w-full flex-wrap gap-1">
              <Button type="button" size="sm" variant="ghost" aria-label={`Diminuir graus: ${BENEFIT_KINDS[entry.kind]}`}
                onClick={() => update?.(values.flatMap((value) => value.kind !== entry.kind ? [value] :
                  value.ranks > 1 ? [{ ...value, ranks: value.ranks - 1 }] : []))}>−</Button>
              <Button type="button" size="sm" variant="ghost" aria-label={`Aumentar graus: ${BENEFIT_KINDS[entry.kind]}`}
                disabled={unallocated < 1} onClick={() => {
                  if (unallocated > 0) update?.(values.map((value) => value.kind === entry.kind
                    ? { ...value, ranks: value.ranks + 1 } : value));
                }}>+</Button>
            </div>}
          </li>
        ))}
      </ul>}
      {editing && unallocated > 0 && available.length > 0 && <label htmlFor={id} className="grid gap-1">
        Adicionar benefício
        <NativeSelect id={id} value="" className="border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm"
          onChange={(event) => {
            const kind = event.target.value;
            if (isBenefitKind(kind) && available.includes(kind)) update?.([...values, { kind, ranks: 1 }]);
          }}>
          <option value="">Selecione</option>
          {available.map((kind) => <option key={kind} value={kind}>{BENEFIT_KINDS[kind]}</option>)}
        </NativeSelect>
      </label>}
    </fieldset>
  );
}
