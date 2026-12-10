"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { EffectOptions } from "../types";
import {
  buildTraits,
  findBuildTrait,
  getReducedTraitDiscount,
  MAX_ENHANCED_ROWS,
  priceEnhancedRank,
  readEnhancedBuildRows,
  type BuildTraitKind,
  type EnhancedBuildRow,
} from "../../domain/enhanced-trait-build";

const labels: Record<BuildTraitKind, string> = {
  ability: "Habilidades",
  defense: "Defesas",
  skill: "Perícias",
  advantage: "Vantagens",
};
const pp = new Intl.NumberFormat("pt-BR");

function legacyRows(
  options: EffectOptions,
  rank: number,
): EnhancedBuildRow[] | undefined {
  const selections = Object.entries(options.selections ?? {});
  const entries = selections.length
    ? selections
    : Object.entries(options.sub ? { [options.sub]: rank } : {});
  const selected = entries.filter(
    ([, levels]) => typeof levels === "number" && levels > 0,
  );
  if (selected.some(([id]) => !findBuildTrait(id))) return;
  return selected.map(([traitId, levels]) => ({
    traitId,
    rank: Number(levels),
    reductions: [],
  }));
}

export function CaracteristicaOptions({
  options,
  rank,
  onChange,
}: {
  options: EffectOptions;
  rank: number;
  onChange: (options: EffectOptions) => void;
}) {
  const prefix = useId();
  const existing = legacyRows(options, rank);
  const configured =
    options.enhancedTraitRows === undefined
      ? existing
      : readEnhancedBuildRows(options, true);
  const rows = configured ?? [];
  const update = (next: readonly EnhancedBuildRow[]) => {
    const rest = { ...options };
    delete rest.sub;
    delete rest.ppCost;
    delete rest.selections;
    onChange({
      ...rest,
      enhancedTraitRows: next.map((row) =>
        row.id ? row : { ...row, id: crypto.randomUUID() },
      ),
      rank: next.reduce((total, row) => total + row.rank, 0),
    });
  };
  const allGains = new Set(rows.map(({ traitId }) => traitId));
  const allLosses = new Set(
    rows.flatMap(({ reductions }) => reductions.map(({ traitId }) => traitId)),
  );
  const addable =
    buildTraits.find(({ id }) => !allGains.has(id) && !allLosses.has(id)) ??
    buildTraits.find(({ specialty }) => specialty);
  if (!configured)
    return (
      <p className="text-sm text-muted-foreground">
        A configuração salva não identifica características válidas. Remova e
        adicione o efeito de novo para configurar as características.
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Adicione aumentos de categorias diferentes no mesmo poder. Quando uma
        característica tem especialidades, use uma linha para cada escolha. Cada
        redução fica ligada a um só aumento.
      </p>
      {rows.map((row, index) => {
        const trait = findBuildTrait(row.traitId);
        if (!trait) return null;
        const fieldId = prefix + "-" + index;
        const replace = (next: EnhancedBuildRow) =>
          update(rows.map((candidate, i) => (i === index ? next : candidate)));
        const lossOptions = buildTraits.filter(
          ({ id, specialty }) =>
            !specialty && !allGains.has(id) && !allLosses.has(id),
        );
        return (
          <fieldset
            className="min-w-0 space-y-2 rounded-md border p-3"
            key={row.id ?? fieldId}
          >
            <legend className="px-1 text-sm font-medium">
              Aumento {index + 1}
            </legend>
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
              <div className="min-w-0 space-y-1">
                <Label htmlFor={fieldId + "-trait"}>Característica</Label>
                <NativeSelect
                  id={fieldId + "-trait"}
                  className="h-11 w-full"
                  value={trait.id}
                  onChange={(e) => {
                    const next = findBuildTrait(e.target.value);
                    if (next)
                      replace({
                        ...(row.id ? { id: row.id } : {}),
                        traitId: next.id,
                        rank: Math.min(row.rank, next.maxRank),
                        reductions: row.reductions,
                      });
                  }}
                >
                  {Object.entries(labels).map(([kind, label]) => (
                    <optgroup key={kind} label={label}>
                      {buildTraits
                        .filter(
                          (item) =>
                            item.kind === kind &&
                            (item.id === trait.id ||
                              ((!allGains.has(item.id) || item.specialty) &&
                                !allLosses.has(item.id))),
                        )
                        .map(({ id, label }) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor={fieldId + "-rank"}>Graduação</Label>
                <Input
                  id={fieldId + "-rank"}
                  className="h-11"
                  type="number"
                  min={1}
                  max={trait.maxRank}
                  value={row.rank}
                  onChange={(e) =>
                    replace({
                      ...row,
                      rank: Math.min(
                        trait.maxRank,
                        Math.max(1, Math.trunc(Number(e.target.value)) || 1),
                      ),
                    })
                  }
                />
              </div>
            </div>
            {trait.specialty && (
              <div className="space-y-1">
                <Label htmlFor={fieldId + "-specialty"}>
                  Especialidade ou uso
                </Label>
                <Input
                  id={fieldId + "-specialty"}
                  value={row.specialty ?? ""}
                  maxLength={120}
                  required
                  aria-invalid={!row.specialty?.trim()}
                  onChange={(e) =>
                    replace({ ...row, specialty: e.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Na Mesa, combine com o mestre como aplicar esta
                  característica.
                </p>
              </div>
            )}
            {row.reductions.length > 0 && (
              <p className="text-sm font-medium">
                Reduções enquanto o poder está ativo
              </p>
            )}
            {row.reductions.map((loss, lossIndex) => {
              const lossTrait = findBuildTrait(loss.traitId);
              if (!lossTrait) return null;
              const lossId = fieldId + "-loss-" + lossIndex;
              const changeLoss = (next: { traitId: string; rank: number }) =>
                replace({
                  ...row,
                  reductions: row.reductions.map((item, i) =>
                    i === lossIndex ? next : item,
                  ),
                });
              return (
                <div className="flex flex-wrap items-end gap-2" key={lossId}>
                  <div className="min-w-0 flex-1 basis-40 space-y-1">
                    <Label htmlFor={lossId}>Característica diminuída</Label>
                    <NativeSelect
                      id={lossId}
                      className="h-11 w-full"
                      value={loss.traitId}
                      onChange={(e) => {
                        const next = findBuildTrait(e.target.value);
                        if (next)
                          changeLoss({
                            traitId: next.id,
                            rank: Math.min(loss.rank, next.maxRank),
                          });
                      }}
                    >
                      {[lossTrait, ...lossOptions].map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="w-24 space-y-1">
                    <Label htmlFor={lossId + "-rank"}>Graduações</Label>
                    <Input
                      id={lossId + "-rank"}
                      className="h-11"
                      type="number"
                      min={1}
                      max={lossTrait.maxRank}
                      value={loss.rank}
                      onChange={(e) =>
                        changeLoss({
                          ...loss,
                          rank: Math.min(
                            lossTrait.maxRank,
                            Math.max(
                              1,
                              Math.trunc(Number(e.target.value)) || 1,
                            ),
                          ),
                        })
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      replace({
                        ...row,
                        reductions: row.reductions.filter(
                          (_, i) => i !== lossIndex,
                        ),
                      })
                    }
                  >
                    Remover redução
                  </Button>
                </div>
              );
            })}
            <p className="text-sm tabular-nums text-muted-foreground">
              Base:{" "}
              {pp.format(Math.ceil(priceEnhancedRank(trait.cost, row.rank)))} PP
              {row.reductions.length > 0 &&
                " · Redução fixa: −" +
                  pp.format(getReducedTraitDiscount(row)) +
                  " PP"}
            </p>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                variant="outline"
                disabled={!lossOptions[0]}
                onClick={() => {
                  const first = lossOptions[0];
                  if (first)
                    replace({
                      ...row,
                      reductions: [
                        ...row.reductions,
                        { traitId: first.id, rank: 1 },
                      ],
                    });
                }}
              >
                Adicionar redução
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => update(rows.filter((_, i) => i !== index))}
              >
                Remover aumento
              </Button>
            </div>
          </fieldset>
        );
      })}
      <Button
        type="button"
        variant="outline"
        disabled={!addable || rows.length >= MAX_ENHANCED_ROWS}
        onClick={() => {
          if (addable)
            update([...rows, { traitId: addable.id, rank: 1, reductions: [] }]);
        }}
      >
        Adicionar característica
      </Button>
    </div>
  );
}
