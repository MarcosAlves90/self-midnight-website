"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RuleViolation } from "@/modules/character-build";
import type { Skill } from "@/lib/types/character";
import {
  advantageCatalog,
  getAdvantageDefinition,
  getAdvantageRankLimit,
  type AdvantageCategory,
  type AdvantageDefinition,
  type AdvantageInstance,
} from "@/modules/advantages";
import AdvantageCard, { getAdvantageCategoryLabel } from "./advantage-card";

type CategoryFilter = AdvantageCategory | "all";

const allDefinitions = Object.values(advantageCatalog)
  .filter((definition): definition is AdvantageDefinition =>
    Boolean(definition),
  )
  .sort((left, right) => left.name.localeCompare(right.name));

const categoryOptions: Array<{ value: CategoryFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "combate", label: "Combate" },
  { value: "pericia", label: "Perícia" },
  { value: "sorte", label: "Sorte" },
  { value: "geral", label: "Geral" },
];

export function filterAdvantageDefinitions({
  category,
  searchTerm,
}: {
  category: CategoryFilter;
  searchTerm: string;
}): AdvantageDefinition[] {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("pt-BR");

  return allDefinitions.filter((definition) => {
    const matchesCategory =
      category === "all" || definition.category === category;
    const matchesSearch =
      normalizedSearch.length === 0 ||
      definition.name.toLocaleLowerCase("pt-BR").includes(normalizedSearch) ||
      definition.summary.toLocaleLowerCase("pt-BR").includes(normalizedSearch);

    return matchesCategory && matchesSearch;
  });
}

export function createAdvantageInstance(
  advantageId: string,
  makeId = createClientAdvantageId,
): AdvantageInstance {
  return {
    id: makeId(),
    advantageId,
    ranks: 1,
  };
}

export function reconcileVisibleAdvantageSelection(
  selectedDefinitionId: string,
  visibleDefinitions: AdvantageDefinition[],
): string {
  if (
    visibleDefinitions.some(
      (definition) => definition.id === selectedDefinitionId,
    )
  ) {
    return selectedDefinitionId;
  }

  return visibleDefinitions[0]?.id ?? "";
}

export function createVisibleAdvantageAddition({
  advantages,
  selectedDefinitionId,
  visibleDefinitions,
  powerLevel,
  makeId = createClientAdvantageId,
}: {
  advantages: AdvantageInstance[];
  selectedDefinitionId: string;
  visibleDefinitions: AdvantageDefinition[];
  powerLevel?: number;
  makeId?: () => string;
}): AdvantageInstance[] {
  const visibleSelectedDefinitionId = reconcileVisibleAdvantageSelection(
    selectedDefinitionId,
    visibleDefinitions,
  );

  if (!visibleSelectedDefinitionId) return advantages;

  const definition = getAdvantageDefinition(visibleSelectedDefinitionId);
  const existingIndex = advantages.findIndex(
    (advantage) => advantage.advantageId === visibleSelectedDefinitionId,
  );

  if (existingIndex === -1) {
    return [
      ...advantages,
      createAdvantageInstance(visibleSelectedDefinitionId, makeId),
    ];
  }

  return advantages.map((advantage, index) => {
    if (index !== existingIndex) return advantage;
    return {
      ...advantage,
      ranks: clampAdvantageRanks(advantage.ranks + 1, definition, powerLevel),
    };
  });
}

export function changeAdvantageRanks(
  advantages: AdvantageInstance[],
  instanceId: string,
  requestedRanks: number,
  powerLevel?: number,
): AdvantageInstance[] {
  return advantages.map((advantage) => {
    if (advantage.id !== instanceId) return advantage;

    const definition = getAdvantageDefinition(advantage.advantageId);
    const ranks = clampAdvantageRanks(requestedRanks, definition, powerLevel);
    return {
      ...advantage,
      ranks,
      ...(advantage.advantageId === "maestria_em_pericia"
        ? { masteredSkillIds: advantage.masteredSkillIds?.slice(0, ranks) }
        : {}),
    };
  });
}

export function changeAdvantageMasteredSkillIds(
  advantages: AdvantageInstance[],
  instanceId: string,
  masteredSkillIds: Array<string | null>,
): AdvantageInstance[] {
  return advantages.map((advantage) =>
    advantage.id === instanceId
      ? {
          ...advantage,
          masteredSkillIds: masteredSkillIds.slice(0, advantage.ranks),
        }
      : advantage,
  );
}

export function changeAdvantageNotes(
  advantages: AdvantageInstance[],
  instanceId: string,
  notes: string,
): AdvantageInstance[] {
  return advantages.map((advantage) => {
    if (advantage.id !== instanceId) return advantage;
    const trimmedNotes = notes.trim();
    if (!trimmedNotes) {
      const { notes: _notes, ...withoutNotes } = advantage;
      return withoutNotes;
    }
    return { ...advantage, notes: trimmedNotes };
  });
}

export function changeAdvantageDefinition(
  advantages: AdvantageInstance[],
  instanceId: string,
  advantageId: string,
): AdvantageInstance[] {
  return advantages.map((advantage) => {
    if (advantage.id !== instanceId) return advantage;
    const definition = getAdvantageDefinition(advantageId);
    return {
      ...advantage,
      advantageId,
      ranks: clampAdvantageRanks(advantage.ranks, definition),
    };
  });
}

export function removeAdvantage(
  advantages: AdvantageInstance[],
  instanceId: string,
): AdvantageInstance[] {
  return advantages.filter((advantage) => advantage.id !== instanceId);
}

function clampAdvantageRanks(
  requestedRanks: number,
  definition: AdvantageDefinition | undefined,
  powerLevel?: number,
): number {
  if (definition && !definition.ranked) return 1;

  const integerRanks = Number.isInteger(requestedRanks)
    ? requestedRanks
    : Math.trunc(requestedRanks);
  const lowerBounded = Math.max(
    1,
    Number.isFinite(integerRanks) ? integerRanks : 1,
  );

  const rankLimit = definition
    ? getAdvantageRankLimit(definition, powerLevel)
    : undefined;
  if (rankLimit === undefined) return lowerBounded;
  return Math.min(lowerBounded, rankLimit);
}

function createClientAdvantageId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `advantage-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

interface AdvantageListProps {
  advantages: AdvantageInstance[];
  skills: readonly Skill[];
  onAdvantagesChange: (
    updater:
      | AdvantageInstance[]
      | ((previous: AdvantageInstance[]) => AdvantageInstance[]),
  ) => void;
  violations: RuleViolation[];
  isEditMode: boolean;
  advantagePointCost: number | null;
  powerLevel: number;
}

export default function AdvantageList({
  advantages,
  skills,
  onAdvantagesChange,
  violations,
  isEditMode,
  advantagePointCost,
  powerLevel,
}: AdvantageListProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [selectedDefinitionId, setSelectedDefinitionId] = useState(
    allDefinitions[0]?.id ?? "",
  );

  const filteredDefinitions = useMemo(
    () => filterAdvantageDefinitions({ category, searchTerm }),
    [category, searchTerm],
  );

  const visibleSelectedDefinitionId = reconcileVisibleAdvantageSelection(
    selectedDefinitionId,
    filteredDefinitions,
  );

  const handleSearchChange = (nextSearchTerm: string) => {
    setSearchTerm(nextSearchTerm);
    setSelectedDefinitionId((currentSelection) =>
      reconcileVisibleAdvantageSelection(
        currentSelection,
        filterAdvantageDefinitions({
          category,
          searchTerm: nextSearchTerm,
        }),
      ),
    );
  };

  const handleCategoryChange = (nextCategory: CategoryFilter) => {
    setCategory(nextCategory);
    setSelectedDefinitionId((currentSelection) =>
      reconcileVisibleAdvantageSelection(
        currentSelection,
        filterAdvantageDefinitions({
          category: nextCategory,
          searchTerm,
        }),
      ),
    );
  };

  const handleAddAdvantage = () => {
    if (!visibleSelectedDefinitionId) return;
    onAdvantagesChange((previous) =>
      createVisibleAdvantageAddition({
        advantages: previous,
        selectedDefinitionId: visibleSelectedDefinitionId,
        visibleDefinitions: filteredDefinitions,
        powerLevel,
      }),
    );
  };

  return (
    <div className="min-w-0 space-y-4">
      {isEditMode && (
        <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-600" />
            <input
              id="advantage-search"
              value={searchTerm}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Buscar no catálogo…"
              aria-label="Buscar vantagens"
              className="min-h-11 w-full rounded-md border border-input bg-background pl-8 pr-8 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="Limpar busca de vantagens"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-600 transition-colors hover:text-red-400"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <select
            id="advantage-category"
            value={category}
            onChange={(event) =>
              handleCategoryChange(event.target.value as CategoryFilter)
            }
            aria-label="Filtrar categoria"
            className="min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
          >
            {categoryOptions.map((option) => (
              <option
                key={option.value}
                value={option.value}
                className="bg-zinc-950 text-zinc-400"
              >
                {option.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {isEditMode && (
        <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
          <label className="sr-only" htmlFor="advantage-definition">
            Selecionar vantagem
          </label>
          <select
            id="advantage-definition"
            value={visibleSelectedDefinitionId}
            onChange={(event) => setSelectedDefinitionId(event.target.value)}
            aria-label="Selecionar vantagem"
            className="h-9 min-w-0 max-w-full w-full border border-white/5 bg-zinc-900/50 px-3 text-xs text-zinc-300 outline-none transition-colors focus:border-blue-500/50"
          >
            {filteredDefinitions.map((definition) => (
              <option
                key={definition.id}
                value={definition.id}
                className="bg-zinc-950 text-zinc-300"
              >
                {definition.name} -{" "}
                {getAdvantageCategoryLabel(definition.category)}
              </option>
            ))}
          </select>
          <Button
            type="button"
            onClick={handleAddAdvantage}
            disabled={!visibleSelectedDefinitionId}
            className="h-9 rounded-none bg-blue-600/20 text-[10px] font-black uppercase tracking-widest text-blue-300 hover:bg-blue-600/30"
          >
            <Plus className="h-3 w-3" />
            Adicionar
          </Button>
        </div>
      )}

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border border-white/5 bg-background/30 px-3 py-2 text-xs">
        <span className="text-muted-foreground">Total em vantagens</span>
        <span className="font-mono font-bold text-foreground">
          {advantagePointCost !== null
            ? `${advantagePointCost} PP`
            : "Orçamento indisponível"}
        </span>
      </div>

      {advantages.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
          <Star className="size-4 shrink-0" aria-hidden="true" />
          <p>Nenhuma vantagem adicionada.</p>
        </div>
      ) : (
        <div className="min-w-0 space-y-3">
          {advantages.map((advantage, index) => {
            const definition = getAdvantageDefinition(advantage.advantageId);
            const instanceViolations = violations.filter((violation) =>
              violation.path.startsWith(`advantages[${index}]`),
            );

            return (
              <AdvantageCard
                key={advantage.id}
                advantage={advantage}
                skills={skills}
                definition={definition}
                violations={instanceViolations}
                isEditMode={isEditMode}
                rankLimit={
                  definition
                    ? getAdvantageRankLimit(definition, powerLevel)
                    : undefined
                }
                onRanksChange={(ranks) =>
                  onAdvantagesChange((previous) =>
                    changeAdvantageRanks(
                      previous,
                      advantage.id,
                      ranks,
                      powerLevel,
                    ),
                  )
                }
                onNotesChange={(notes) =>
                  onAdvantagesChange((previous) =>
                    changeAdvantageNotes(previous, advantage.id, notes),
                  )
                }
                onAdditionalLanguagesChange={(additionalLanguages) =>
                  onAdvantagesChange((previous) =>
                    previous.map((item) =>
                      item.id === advantage.id &&
                      item.advantageId === "linguista"
                        ? { ...item, additionalLanguages }
                        : item,
                    ),
                  )
                }
                onMasteredSkillIdsChange={(skillIds) =>
                  onAdvantagesChange((previous) =>
                    changeAdvantageMasteredSkillIds(
                      previous,
                      advantage.id,
                      skillIds,
                    ),
                  )
                }
                onRemove={() =>
                  onAdvantagesChange((previous) =>
                    removeAdvantage(previous, advantage.id),
                  )
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
