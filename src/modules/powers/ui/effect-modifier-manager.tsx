"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  FC,
  memo,
  useState,
  useMemo,
  useCallback,
  useDeferredValue,
  useId,
} from "react";
import {
  ActionType,
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
} from "./types";
import { Plus, Trash2, Search, Minus, X } from "lucide-react";
import { ENHANCED_TRAIT_ID, REDUCED_TRAIT_ID, findBuildTrait, readEnhancedBuildRows } from "../domain/enhanced-trait-build";
import { filterModifiersForEffectAction } from "../application/modifier-filter";
import {
  getModifierEffectPricingDomain,
  REMOVABLE_MODIFIER_ID,
  getPowerModifierCostPerRankDomain,
  getPowerModifierIsFlatDomain,
  getPowerModifierRankBasisDomain,
  getPowerModifierRankDomain,
} from "../domain/power-cost";

interface EffectModifierManagerProps {
  effectId: string;
  effect: Effect;
  effectRank: number;
  effectOptions: EffectOptions;
  effectiveAction?: ActionType;
  selectedModifierInstances: ModifierInstance[];
  onAddModifier: (modifier: Modifier, effectId: string) => void;
  onRemoveModifier: (id: string) => void;
  onUpdateModifierOptions: (id: string, opts: Record<string, unknown>) => void;
  availableExtras: Modifier[];
  availableFlaws: Modifier[];
}

type IndexedModifier = Modifier & {
  searchName: string;
  searchDescription: string;
};

export const EffectModifierManager: FC<EffectModifierManagerProps> = memo(
  ({
    effectId,
    effect,
    effectRank,
    effectOptions,
    effectiveAction,
    selectedModifierInstances,
    onAddModifier,
    onRemoveModifier,
    onUpdateModifierOptions,
    availableExtras,
    availableFlaws,
  }) => {
    const [isAdding, setIsAdding] = useState(false);
    const [search, setSearch] = useState("");
    const [activeTab, setActiveTab] = useState<"extra" | "falha">("extra");
    const deferredSearch = useDeferredValue(search);
    const effectAction =
      effectiveAction ?? effectOptions.action ?? effect.action;

    const compatibleExtras = useMemo(
      () => filterModifiersForEffectAction(availableExtras, effectAction),
      [availableExtras, effectAction],
    );

    const indexedExtras = useMemo<IndexedModifier[]>(
      () =>
        compatibleExtras.map((modifier) => ({
          ...modifier,
          searchName: modifier.name.toLowerCase(),
          searchDescription: modifier.description.toLowerCase(),
        })),
      [compatibleExtras],
    );

    const indexedFlaws = useMemo<IndexedModifier[]>(
      () =>
        availableFlaws
          .filter(({ id }) => id !== REMOVABLE_MODIFIER_ID && id !== REDUCED_TRAIT_ID)
          .map((modifier) => ({
            ...modifier,
            searchName: modifier.name.toLowerCase(),
            searchDescription: modifier.description.toLowerCase(),
          })),
      [availableFlaws],
    );

    const effectModifiers = useMemo(
      () =>
        selectedModifierInstances.filter((inst) => {
          const targets = inst.appliesTo || inst.modifier.appliesTo;
          if (!targets || targets.length === 0) return false; // Modificadores gerais ficam no Step 3
          return targets.includes(effectId);
        }),
      [selectedModifierInstances, effectId],
    );

    const searchQuery = useMemo(
      () => deferredSearch.trim().toLowerCase(),
      [deferredSearch],
    );

    const activeList = activeTab === "extra" ? indexedExtras : indexedFlaws;

    const partitionedModifiers = useMemo(() => {
      const specific: Modifier[] = [];
      const normal: Modifier[] = [];

      for (const modifier of activeList) {
        const matchesSearch =
          !searchQuery ||
          modifier.searchName.includes(searchQuery) ||
          modifier.searchDescription.includes(searchQuery);

        if (!matchesSearch) continue;

        if (modifier.appliesTo?.includes(effectId)) {
          specific.push(modifier);
          continue;
        }

        normal.push(modifier);
      }

      return { specific, normal };
    }, [activeList, effectId, searchQuery]);

    const { specific, normal } = partitionedModifiers;

    const handleSelectTab = useCallback((tab: "extra" | "falha") => {
      setActiveTab(tab);
    }, []);

    const handleSearchChange = useCallback((value: string) => {
      setSearch(value);
    }, []);

    const handlePickModifier = useCallback(
      (modifier: Modifier) => {
        onAddModifier(modifier, effectId);
        setSearch("");
      },
      [onAddModifier, effectId],
    );

    return (
      <Dialog open={isAdding} onOpenChange={setIsAdding}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            className="w-full justify-start whitespace-normal"
          >
            <Plus aria-hidden="true" />
            Adicionar modificadores
            {effectModifiers.length > 0 && (
              <span className="ml-auto rounded-md bg-muted px-2 text-xs tabular-nums">
                {effectModifiers.length}
              </span>
            )}
          </Button>
        </DialogTrigger>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:max-w-4xl"
        >
          <DialogHeader className="flex-row items-start justify-between gap-2 border-b px-3 py-2 text-left sm:px-5">
            <div className="min-w-0 space-y-1 self-center">
              <DialogTitle>Adicionar modificadores</DialogTitle>
              <DialogDescription className="wrap-anywhere">
                Extras e falhas do efeito {effect.name}.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="toolbar-icon"
              aria-label="Fechar modificadores"
              onClick={() => setIsAdding(false)}
            >
              <X aria-hidden="true" />
            </Button>
          </DialogHeader>
          <div className="grid min-h-0 min-w-0 gap-3 overflow-y-auto overscroll-contain p-3 sm:p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card className="min-w-0 gap-2 self-start py-3">
              <CardHeader className="px-3">
                <CardTitle>Modificadores ativos</CardTitle>
              </CardHeader>
              <CardContent className="px-3">
                <SelectedModifiersList
                  effect={effect}
                  effectRank={effectRank}
                  effectOptions={effectOptions}
                  modifiers={effectModifiers}
                  onRemove={onRemoveModifier}
                  onUpdateModifierOptions={onUpdateModifierOptions}
                  showEmpty
                />
              </CardContent>
            </Card>
            <ModifierPickerPanel
              activeTab={activeTab}
              effect={effect}
              search={search}
              onSelectTab={handleSelectTab}
              onSearchChange={handleSearchChange}
              onPick={handlePickModifier}
              specific={specific}
              normal={normal}
            />
          </div>
          <DialogFooter className="shrink-0 border-t px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3">
            <Button
              type="button"
              size="toolbar"
              onClick={() => setIsAdding(false)}
            >
              Concluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  },
);

EffectModifierManager.displayName = "EffectModifierManager";

interface ModifierPickButtonProps {
  effect: Effect;
  modifier: Modifier;
  onPick: (modifier: Modifier) => void;
  tone: "extra" | "falha";
}

const ModifierPickButton = memo(
  ({ effect, modifier, onPick, tone }: ModifierPickButtonProps) => {
    const pricing = getModifierEffectPricingDomain(effect, modifier);
    const id = useId();

    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => onPick(modifier)}
        className="h-auto min-h-11 w-full min-w-0 items-start justify-between gap-2 px-3 py-2 text-left whitespace-normal"
        aria-labelledby={id + "-name " + id + "-price"}
        aria-describedby={id + "-description"}
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span id={id + "-name"} className="block wrap-anywhere">
            {modifier.name}
          </span>
          <span
            id={id + "-description"}
            className="block wrap-anywhere text-xs font-normal text-muted-foreground"
          >
            {modifier.description}
          </span>
        </span>
        <span
          id={id + "-price"}
          className={
            tone === "extra"
              ? "shrink-0 text-emerald-400 tabular-nums"
              : "shrink-0 text-rose-400 tabular-nums"
          }
        >
          {pricing.costPerRank > 0 ? "+" : ""}
          {pricing.costPerRank} {pricing.isFlat ? "PF" : "PP"}
        </span>
      </Button>
    );
  },
);

ModifierPickButton.displayName = "ModifierPickButton";

interface ModifierPickerPanelProps {
  activeTab: "extra" | "falha";
  effect: Effect;
  search: string;
  specific: Modifier[];
  normal: Modifier[];
  onSelectTab: (tab: "extra" | "falha") => void;
  onSearchChange: (value: string) => void;
  onPick: (modifier: Modifier) => void;
}

const ModifierPickerPanel = memo(
  ({
    activeTab,
    effect,
    search,
    specific,
    normal,
    onSelectTab,
    onSearchChange,
    onPick,
  }: ModifierPickerPanelProps) => (
    <Card className="min-w-0 gap-3 self-start py-3">
      <CardHeader className="px-3">
        <CardTitle>Catálogo</CardTitle>
      </CardHeader>
      <CardContent className="min-w-0 space-y-3 px-3">
        <div
          role="group"
          aria-label="Tipo de modificador"
          className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
        >
          <Button
            type="button"
            onClick={() => onSelectTab("extra")}
            variant={activeTab === "extra" ? "default" : "ghost"}
            size="toolbar"
            className="min-w-0"
            aria-pressed={activeTab === "extra"}
          >
            Extras
          </Button>
          <Button
            type="button"
            onClick={() => onSelectTab("falha")}
            variant={activeTab === "falha" ? "default" : "ghost"}
            size="toolbar"
            className="min-w-0"
            aria-pressed={activeTab === "falha"}
          >
            Falhas
          </Button>
        </div>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Buscar modificador"
            placeholder="Buscar modificador…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-11 w-full pl-9"
          />
        </div>
        {(
          [
            ["Específicos do efeito", specific],
            ["Modificadores comuns", normal],
          ] as const
        ).map(([heading, modifiers]) =>
          modifiers.length > 0 ? (
            <section key={heading} className="space-y-1.5">
              <h3 className="text-sm font-medium">{heading}</h3>
              {modifiers.map((modifier) => (
                <ModifierPickButton
                  key={modifier.id}
                  effect={effect}
                  modifier={modifier}
                  onPick={onPick}
                  tone={activeTab}
                />
              ))}
            </section>
          ) : null,
        )}
        {specific.length === 0 && normal.length === 0 && (
          <p role="status" className="py-3 text-sm text-muted-foreground">
            Nenhum modificador encontrado.
          </p>
        )}
      </CardContent>
    </Card>
  ),
);

ModifierPickerPanel.displayName = "ModifierPickerPanel";

interface SelectedModifiersListProps {
  effect: Effect;
  effectRank: number;
  effectOptions: EffectOptions;
  modifiers: ModifierInstance[];
  onRemove: (id: string) => void;
  onUpdateModifierOptions: (id: string, opts: Record<string, unknown>) => void;
  showEmpty: boolean;
}

interface SelectedModifierRowProps {
  effect: Effect;
  effectRank: number;
  effectOptions: EffectOptions;
  inst: ModifierInstance;
  onRemove: (id: string) => void;
  onUpdateModifierOptions: (id: string, opts: Record<string, unknown>) => void;
}

const SelectedModifierRow = memo(
  ({
    effect,
    effectRank,
    effectOptions,
    inst,
    onRemove,
    onUpdateModifierOptions,
  }: SelectedModifierRowProps) => {
    const traitRows = effect.id === ENHANCED_TRAIT_ID ? readEnhancedBuildRows(effectOptions, true) : undefined;
    const traitScope = typeof inst.options?.enhancedTraitId === "string" ? inst.options.enhancedTraitId : "";
    const scopedRow = traitRows?.find(({ traitId }) => traitId === traitScope);
    const condition = typeof inst.options?.enhancedTraitCondition === "string" ? inst.options.enhancedTraitCondition : "";
    const isExtra = inst.modifier.type === "extra";
    const isPerRank = !getPowerModifierIsFlatDomain(effect, inst);
    const isEffectRankPriced =
      getPowerModifierRankBasisDomain(effect, inst) === "effect";
    const baseModifierRank = getPowerModifierRankDomain(
      effect,
      effectOptions,
      inst,
      effectRank,
    );
    const modifierRank = traitRows?.length
      ? scopedRow ? Math.min(scopedRow.rank, baseModifierRank) : traitRows.reduce((sum, row) => sum + row.rank, 0)
      : baseModifierRank;
    const areaShape =
      inst.options?.areaShape === "line" ||
      inst.options?.areaShape === "cone" ||
      inst.options?.areaShape === "cylinder" ||
      inst.options?.areaShape === "cloud" ||
      inst.options?.areaShape === "perception" ||
      inst.options?.areaShape === "shapeable"
        ? inst.options.areaShape
        : "burst";
    const perceptionSense =
      typeof inst.options?.perceptionSense === "string"
        ? inst.options.perceptionSense
        : "";
    const rangePerception =
      effectOptions?.range === "percepcao" ||
      (effectOptions?.range === undefined && effect.range === "percepcao");
    const perceptionBlockMode =
      inst.options?.perceptionBlockMode === "cover" ? "cover" : "concealment";
    const source =
      typeof inst.options?.source === "string" ? inst.options.source : "";
    const lineWidthRankBudget = Number.isSafeInteger(modifierRank)
      ? Math.max(0, modifierRank - 1)
      : 0;
    const configuredLineWidthRank = Number(inst.options?.widthRank ?? 0);
    const lineWidthRank =
      Number.isSafeInteger(configuredLineWidthRank) &&
      configuredLineWidthRank >= 0 &&
      configuredLineWidthRank <= lineWidthRankBudget
        ? configuredLineWidthRank
        : 0;
    const displayedCost =
      getPowerModifierCostPerRankDomain(effect, effectOptions, inst) *
      modifierRank;

    const handleDecrease = useCallback(() => {
      const nextRank = Math.max(1, modifierRank - 1);
      onUpdateModifierOptions(inst.id, {
        ...(inst.options || {}),
        rank: nextRank,
        ...(inst.modifierId === "area" && areaShape === "line"
          ? { widthRank: Math.min(lineWidthRank, Math.max(0, nextRank - 1)) }
          : {}),
      });
    }, [
      areaShape,
      inst.id,
      inst.modifierId,
      inst.options,
      lineWidthRank,
      modifierRank,
      onUpdateModifierOptions,
    ]);

    const handleIncrease = useCallback(() => {
      onUpdateModifierOptions(inst.id, {
        ...(inst.options || {}),
        rank: scopedRow ? Math.min(scopedRow.rank, modifierRank + 1) : modifierRank + 1,
      });
    }, [inst.id, inst.options, modifierRank, onUpdateModifierOptions, scopedRow]);

    const handleRemove = useCallback(() => {
      onRemove(inst.id);
    }, [inst.id, onRemove]);

    return (
      <Card className="min-w-0 gap-2 px-2 py-2 shadow-none">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="min-w-0 text-sm font-medium wrap-anywhere">
              {inst.modifier.name}
            </span>
            <span className="text-xs text-muted-foreground">
              {isPerRank ? "Por graduação" : "Ponto fixo"}
            </span>
          </div>
          {traitRows?.length && inst.modifierId !== REDUCED_TRAIT_ID ? <>
            <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Aplicar modificador a
              <NativeSelect value={traitScope} className="h-11 w-full min-w-0"
                onChange={(event) => {
                  const next = traitRows.find(({ traitId }) => traitId === event.target.value);
                  onUpdateModifierOptions(inst.id, { ...inst.options, enhancedTraitId: event.target.value,
                    rank: next?.rank ?? effectRank });
                }}>
                <option value="">{isPerRank ? "Todos os aumentos" : "Primeiro aumento (uma vez)"}</option>
                {traitScope && !scopedRow && <option value={traitScope}>Aumento removido — escolha outro</option>}
                {traitRows.map(({ traitId }) => <option key={traitId} value={traitId}>{findBuildTrait(traitId)?.label ?? traitId}</option>)}
              </NativeSelect>
            </label>
            {inst.modifierId === "limitado" && <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Condição de uso
              <Input value={condition} maxLength={120} placeholder="Ex.: apenas à noite"
                onChange={(event) => onUpdateModifierOptions(inst.id, { ...inst.options, enhancedTraitCondition: event.target.value })} />
              <span className="text-xs">O mestre decide se a limitação é significativa e como aplicá-la na Mesa.</span>
            </label>}
          </> : null}
          {traitRows?.length && inst.modifierId === REDUCED_TRAIT_ID ? <p className="text-sm text-muted-foreground">
            Remova esta falha antiga e registre a perda real em Configurações específicas para salvar.
          </p> : null}
          {inst.modifierId === "fonte" && (
            <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Fonte
              <Input
                aria-label="Fonte da Regeneração"
                required
                aria-invalid={source.trim() === ""}
                placeholder="ex.: sangue"
                className="h-11 w-full min-w-0"
                value={source}
                onChange={(event) => {
                  onUpdateModifierOptions(inst.id, {
                    ...(inst.options || {}),
                    source: event.target.value,
                  });
                }}
              />
            </label>
          )}
          {inst.modifierId === "area" && (
            <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Forma
              <NativeSelect
                aria-label="Forma da Área"
                className="h-11 w-full min-w-0"
                value={areaShape}
                onChange={(event) => {
                  onUpdateModifierOptions(inst.id, {
                    ...(inst.options || {}),
                    areaShape:
                      event.target.value === "line" ||
                      event.target.value === "cone" ||
                      event.target.value === "cylinder" ||
                      event.target.value === "cloud" ||
                      event.target.value === "perception" ||
                      event.target.value === "shapeable"
                        ? event.target.value
                        : "burst",
                  });
                }}
              >
                <option value="burst">Burst</option>
                <option value="line">Line</option>
                <option value="cone">Cone</option>
                <option value="cylinder">Cylinder</option>
                <option value="cloud">Cloud</option>
                <option value="perception">Perception</option>
                <option value="shapeable">Shapeable</option>
              </NativeSelect>
            </label>
          )}
          {inst.modifierId === "area" && areaShape === "shapeable" && (
            <span className="text-xs text-muted-foreground">
              30 cubic feet · ground-level participant projection
            </span>
          )}
          {inst.modifierId === "area" &&
            (areaShape === "perception" || rangePerception) && (
              <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
                Sentido
                <Input
                  aria-label={
                    rangePerception
                      ? "Sentido da Range Perception"
                      : "Sentido da Perception"
                  }
                  className="h-11 w-full min-w-0"
                  value={perceptionSense}
                  onChange={(event) => {
                    onUpdateModifierOptions(inst.id, {
                      ...(inst.options || {}),
                      perceptionSense: event.target.value,
                    });
                  }}
                />
              </label>
            )}
          {inst.modifierId === "area" && rangePerception && (
            <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Bloqueio da Range Perception
              <NativeSelect
                aria-label="Bloqueio da Range Perception"
                className="h-11 w-full min-w-0"
                value={perceptionBlockMode}
                onChange={(event) => {
                  onUpdateModifierOptions(inst.id, {
                    ...(inst.options || {}),
                    perceptionBlockMode:
                      event.target.value === "cover" ? "cover" : "concealment",
                  });
                }}
              >
                <option value="concealment">Ocultação</option>
                <option value="cover">Cobertura total</option>
              </NativeSelect>
            </label>
          )}
          {inst.modifierId === "area" && areaShape === "line" && (
            <label className="grid min-w-0 gap-1 text-sm text-muted-foreground">
              Largura
              <NativeSelect
                aria-label="Graduações de largura da Line"
                className="h-11 w-full min-w-0"
                value={lineWidthRank}
                disabled={lineWidthRankBudget === 0}
                onChange={(event) => {
                  onUpdateModifierOptions(inst.id, {
                    ...(inst.options || {}),
                    widthRank: Number(event.target.value),
                  });
                }}
              >
                {Array.from({ length: lineWidthRankBudget + 1 }, (_, rank) => (
                  <option key={rank} value={rank}>
                    G {rank}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          {isPerRank && (isEffectRankPriced || (traitRows && !scopedRow)) && (
            <span
              className="text-sm text-muted-foreground"
              title="Calculado pela graduação do efeito"
            >
              G {modifierRank}
            </span>
          )}
          {isPerRank && !isEffectRankPriced && (!traitRows || !!scopedRow) && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="toolbar-icon"
                onClick={handleDecrease}
                disabled={modifierRank <= 1}
                aria-label="Diminuir graduação do modificador"
              >
                <Minus aria-hidden="true" />
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums">
                G {modifierRank}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="toolbar-icon"
                onClick={handleIncrease}
                aria-label="Aumentar graduação do modificador"
              >
                <Plus aria-hidden="true" />
              </Button>
            </div>
          )}
          <span
            aria-label="Custo do modificador"
            className={`ml-auto text-sm font-medium tabular-nums ${isExtra ? "text-emerald-400" : "text-rose-400"}`}
          >
            {displayedCost > 0 ? "+" : ""}
            {displayedCost}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="toolbar-icon"
            onClick={handleRemove}
            aria-label={`Remover ${inst.modifier.name}`}
            className="text-destructive"
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </Card>
    );
  },
);

SelectedModifierRow.displayName = "SelectedModifierRow";

const SelectedModifiersList = memo(
  ({
    effect,
    effectRank,
    effectOptions,
    modifiers,
    onRemove,
    onUpdateModifierOptions,
    showEmpty,
  }: SelectedModifiersListProps) => (
    <div className="grid grid-cols-1 gap-1.5">
      {modifiers.map((inst) => (
        <SelectedModifierRow
          key={inst.id}
          effect={effect}
          effectRank={effectRank}
          effectOptions={effectOptions}
          inst={inst}
          onRemove={onRemove}
          onUpdateModifierOptions={onUpdateModifierOptions}
        />
      ))}
      {modifiers.length === 0 && showEmpty && (
        <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          Nenhum modificador neste efeito.
        </p>
      )}
    </div>
  ),
);

SelectedModifiersList.displayName = "SelectedModifiersList";
