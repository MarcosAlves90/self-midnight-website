"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Power } from "@/modules/powers";

import { STATUS_FIELD } from "@/components/ui/status-controls";
import { useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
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
import { getFascinateSkillIds } from "@/modules/advantages/domain/fascinate-focus";
import { parseFavoredEnvironmentFocus } from "@/modules/advantages/domain/favored-environment";
import { parseFavoredFoeFocus } from "@/modules/advantages/domain/favored-foe";
import { getBenefitSelections, isBenefitSelection, resizeBenefitSelections } from "@/modules/advantages/domain/benefit-profile";
import { getSecondChanceFocuses, isSecondChanceFocusSelection } from "@/modules/advantages/domain/second-chance";
import { isDazeFocusSelection } from "@/modules/advantages/domain/daze-focus";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getAdvantageCategoryLabel } from "./advantage-details";
import AdvantageRow from "./advantage-row";

function normalizeAcquiredSearch(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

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

  if (existingIndex === -1 || visibleSelectedDefinitionId === "critico_aprimorado") {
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
      ...(advantage.advantageId === "esforco_supremo"
        ? { ultimateEffortFocuses: Array.isArray(advantage.ultimateEffortFocuses) ? advantage.ultimateEffortFocuses.slice(0, ranks) : [] }
        : {}),
      ...(advantage.advantageId === "ataque_preciso"
        ? { preciseAttackFocuses: Array.isArray(advantage.preciseAttackFocuses) ? advantage.preciseAttackFocuses.slice(0, ranks) : [] }
        : {}),
      ...(advantage.advantageId === "beneficio"
        ? { benefitSelections: resizeBenefitSelections(getBenefitSelections(advantage), ranks) }
        : {}),
      ...(advantage.advantageId === "segunda_chance"
        ? { secondChanceFocuses: getSecondChanceFocuses(advantage).slice(0, ranks) }
        : {}),
      ...(advantage.advantageId === "fascinar"
        ? { fascinateSkillIds: Array.isArray(advantage.fascinateSkillIds) ? advantage.fascinateSkillIds.slice(0, ranks) : [] }
        : {}),
      ...(advantage.advantageId === "atordoar"
        ? { dazeSkillIds: isDazeFocusSelection(advantage.dazeSkillIds, advantage.ranks) ? advantage.dazeSkillIds.slice(0, ranks) : [] }
        : {}),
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
  powers?: readonly Power[];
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
  powers,
  onAdvantagesChange,
  violations,
  isEditMode,
  advantagePointCost,
  powerLevel,
}: AdvantageListProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [ownedSearch, setOwnedSearch] = useState("");
  const ownedSearchInput = useRef<HTMLInputElement>(null);
  const ownedQuery = normalizeAcquiredSearch(ownedSearch);
  const visibleAdvantages = advantages
    .map((advantage, index) => ({ advantage, index, definition: getAdvantageDefinition(advantage.advantageId) }))
    .filter(({ advantage, definition }) =>
      normalizeAcquiredSearch(definition?.name ?? advantage.advantageId).includes(ownedQuery),
    );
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
            <Input
              id="advantage-search"
              value={searchTerm}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Buscar no catálogo…"
              aria-label="Buscar vantagens"
              className={cn(STATUS_FIELD, "pl-8 pr-11")}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="Limpar busca de vantagens"
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <NativeSelect
            id="advantage-category"
            value={category}
            onChange={(event) =>
              handleCategoryChange(event.target.value as CategoryFilter)
            }
            aria-label="Filtrar categoria"
            className={STATUS_FIELD}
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
          </NativeSelect>
        </div>
      )}

      {isEditMode && (
        <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
          <label className="sr-only" htmlFor="advantage-definition">
            Selecionar vantagem
          </label>
          <NativeSelect
            id="advantage-definition"
            value={visibleSelectedDefinitionId}
            onChange={(event) => setSelectedDefinitionId(event.target.value)}
            aria-label="Selecionar vantagem"
            className={STATUS_FIELD}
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
          </NativeSelect>
          <Button
            type="button"
            onClick={handleAddAdvantage}
            disabled={!visibleSelectedDefinitionId}
            size="toolbar"
            variant="outline"
          >
            <Plus className="h-3 w-3" />
            Adicionar
          </Button>
        </div>
      )}

      <div className="relative min-w-0">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={ownedSearchInput}
          type="search"
          aria-label="Buscar vantagens adquiridas"
          placeholder="Buscar vantagens adquiridas..."
          value={ownedSearch}
          onChange={(event) => setOwnedSearch(event.target.value)}
          className={cn(STATUS_FIELD, "pl-8")}
        />
      </div>
      {ownedQuery && (
        <p role="status" className="text-xs text-muted-foreground">
          {visibleAdvantages.length} de {advantages.length} vantagens
        </p>
      )}
      <Table
        aria-label="Vantagens adquiridas"
        className="table-fixed"
        containerProps={{
          role: "region",
          "aria-label": "Lista de vantagens adquiridas",
          tabIndex: 0,
          className: "max-h-[min(52svh,20rem)] scroll-pt-10 scroll-pb-9 overflow-auto rounded-md focus-visible:outline-2 focus-visible:outline-ring",
        }}
      >
        <TableHeader className="sticky top-0 z-10 bg-background">
          <TableRow className="border-muted/20 text-xs text-muted-foreground">
            <TableHead scope="col" className="w-[72%] sm:w-[53%]">Vantagem</TableHead>
            <TableHead scope="col" className="hidden w-[19%] sm:table-cell">Tipo</TableHead>
            <TableHead scope="col" className="w-[14%] px-1 text-center">Graus</TableHead>
            <TableHead scope="col" className="w-[14%] px-1 text-center">PP</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-muted/10">
          {visibleAdvantages.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="whitespace-normal py-3 text-center text-xs text-muted-foreground">
                {advantages.length ? "Nenhuma vantagem encontrada." : "Nenhuma vantagem adicionada."}
              </TableCell>
            </TableRow>
          )}
          {visibleAdvantages.map(({ advantage, definition, index }) => {
            const instanceViolations = violations.filter((violation) =>
              violation.path.startsWith(`advantages[${index}]`),
            );

            return (
              <AdvantageRow
                key={advantage.id}
                advantage={advantage}
                skills={skills}
                powers={powers}
                onCriticalAttack={(attack) => onAdvantagesChange((previous) =>
                  previous.map((item) => {
                    if (item.id !== advantage.id || item.advantageId !== "critico_aprimorado") return item;
                    if (attack) return { ...item, improvedCriticalAttack: attack };
                    const { improvedCriticalAttack: _removed, ...rest } = item;
                    return rest;
                  }),
                )}
                onUltimateFocuses={(ultimateEffortFocuses) => onAdvantagesChange((previous) =>
                  previous.map((item) => item.id === advantage.id && item.advantageId === "esforco_supremo"
                    ? { ...item, ultimateEffortFocuses: ultimateEffortFocuses.slice(0, item.ranks) }
                    : item),
                )}
                onFascinateSkills={(fascinateSkillIds) => onAdvantagesChange((previous) => previous.map((item) => {
                  if (item.id !== advantage.id || item.advantageId !== "fascinar") return item;
                  const next = { ...item, fascinateSkillIds };
                  return getFascinateSkillIds(next, skills).length === fascinateSkillIds.length ? next : item;
                }))}
                onFavoredEnvironment={(focus) => onAdvantagesChange((previous) => previous.map((item) => {
                  if (item.id !== advantage.id || item.advantageId !== "ambiente_favorito") return item;
                  const next = parseFavoredEnvironmentFocus(focus);
                  if (next) return { ...item, favoredEnvironmentFocus: next };
                  const { favoredEnvironmentFocus: _discarded, ...rest } = item;
                  return rest;
                }))}
                onFavoredFoe={(focus) => onAdvantagesChange((previous) => previous.map((item) => {
                  if (item.id !== advantage.id || item.advantageId !== "inimigo_favorito") return item;
                  const next = parseFavoredFoeFocus(focus);
                  if (next) return { ...item, favoredFoeFocus: next };
                  const { favoredFoeFocus: _discarded, ...rest } = item;
                  return rest;
                }))}
                onBenefitSelections={(benefitSelections) => onAdvantagesChange((previous) =>
                  previous.map((item) => item.id === advantage.id && item.advantageId === "beneficio" &&
                    isBenefitSelection(benefitSelections, item.ranks) ? { ...item, benefitSelections } : item),
                )}
                onSecondChanceFocuses={(secondChanceFocuses) => onAdvantagesChange((previous) =>
                  previous.map((item) => item.id === advantage.id && item.advantageId === "segunda_chance" &&
                    isSecondChanceFocusSelection(secondChanceFocuses, item.ranks) ? { ...item, secondChanceFocuses } : item),
                )}
                onDazeSkills={(dazeSkillIds) => onAdvantagesChange((previous) =>
                  previous.map((item) => item.id === advantage.id && item.advantageId === "atordoar" &&
                    isDazeFocusSelection(dazeSkillIds, item.ranks) ? { ...item, dazeSkillIds } : item),
                )}
                onPreciseFocuses={(preciseAttackFocuses) => onAdvantagesChange((previous) =>
                  previous.map((item) => item.id === advantage.id && item.advantageId === "ataque_preciso"
                    ? { ...item, preciseAttackFocuses: preciseAttackFocuses.slice(0, item.ranks) }
                    : item),
                )}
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
                onRemove={() => {
                  onAdvantagesChange((previous) =>
                    removeAdvantage(previous, advantage.id),
                  );
                  ownedSearchInput.current?.focus({ preventScroll: true });
                }}
              />
            );
          })}
        </TableBody>
        <TableFooter aria-label="Total de vantagens da ficha inteira" className="sticky bottom-0 bg-background">
          <TableRow className="bg-muted/50">
            <th scope="row" className="whitespace-normal px-2 py-2 text-left text-xs">Total em vantagens</th>
            <TableCell className="hidden sm:table-cell" />
            <TableCell />
            <TableCell
              aria-label={advantagePointCost === null ? "Orçamento indisponível" : `${advantagePointCost} PP`}
              className="whitespace-normal wrap-anywhere px-1 py-2 text-center text-xs tabular-nums"
            >
              {advantagePointCost ?? "—"}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
