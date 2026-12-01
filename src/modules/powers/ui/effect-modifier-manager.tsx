"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  FC,
  memo,
  useState,
  useMemo,
  useCallback,
  useDeferredValue,
  useEffect,
} from "react";
import {
  ActionType,
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
} from "./types";
import { Tip } from "@/components/ui/tip";
import { Plus, Trash2, Search, X, ArrowRight, Minus } from "lucide-react";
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
          .filter(({ id }) => id !== REMOVABLE_MODIFIER_ID)
          .map((modifier) => ({
            ...modifier,
            searchName: modifier.name.toLowerCase(),
            searchDescription: modifier.description.toLowerCase(),
          })),
      [availableFlaws],
    );

    useEffect(() => {
      if (!isAdding) return;

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setIsAdding(false);
        }
      };

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [isAdding]);

    const handleCloseAdding = useCallback(() => {
      setIsAdding(false);
    }, []);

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

    const handleToggleAdding = useCallback(() => {
      setIsAdding((prev) => !prev);
    }, []);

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
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleToggleAdding}
          className="w-full h-10 px-3 border border-emerald-500/30 bg-emerald-950/30 hover:bg-emerald-900/40 hover:border-emerald-500/50 text-emerald-200 transition-all flex items-center justify-between group relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-linear-to-r from-emerald-500/0 via-emerald-500/10 to-emerald-500/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
          <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2 relative z-10">
            <Plus className="h-4 w-4 text-emerald-400 group-hover:text-emerald-300 transition-colors" />
            Adicionar Modificadores
          </span>
          <span className="text-[9px] text-emerald-400/70 group-hover:text-emerald-300 uppercase tracking-widest flex items-center gap-1 relative z-10 transition-colors">
            Abrir
            <ArrowRight className="h-3 w-3 opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all" />
          </span>
        </button>

        {isAdding && (
          <div
            className="fixed inset-0 z-120 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseAdding();
            }}
          >
            <div className="w-full max-w-5xl max-h-[90vh] overflow-hidden border border-emerald-500/30 bg-zinc-950 shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
              <div className="h-12 px-4 border-b border-emerald-500/20 bg-emerald-950/20 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="h-6 w-6 rounded-none bg-emerald-950/50 flex items-center justify-center border border-emerald-500/30">
                    <Plus className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-black uppercase tracking-[0.12em] text-emerald-100 leading-none">
                      Adicionar Modificadores
                    </h4>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseAdding}
                  className="h-7 w-7 border border-emerald-500/30 bg-emerald-950/30 text-emerald-400 hover:text-emerald-100 hover:bg-emerald-900/50 hover:border-emerald-500/50 transition-all flex items-center justify-center"
                  aria-label="Fechar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar bg-linear-to-b from-zinc-950 to-emerald-950/10">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Coluna da Esquerda: Catálogo */}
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

                  {/* Coluna da Direita: Modificadores Selecionados */}
                  <div className="space-y-4">
                    <div className="space-y-1.5 border-b border-emerald-500/20 pb-4">
                      <h5 className="text-[11px] font-black uppercase tracking-[0.15em] text-emerald-100 flex items-center gap-2">
                        <span className="w-1 h-3 bg-emerald-500 inline-block"></span>
                        Modificadores Ativos
                      </h5>
                      <p className="text-[10px] text-emerald-200/60 leading-relaxed max-w-2xl pl-3 border-l border-emerald-500/20">
                        Modificadores que estão aplicados a este efeito.
                      </p>
                    </div>
                    <div className="bg-background/40 border border-emerald-500/20 p-3 min-h-50">
                      <SelectedModifiersList
                        effect={effect}
                        effectRank={effectRank}
                        effectOptions={effectOptions}
                        modifiers={effectModifiers}
                        onRemove={onRemoveModifier}
                        onUpdateModifierOptions={onUpdateModifierOptions}
                        showEmpty={true}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-emerald-500/20 bg-emerald-950/20 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={handleCloseAdding}
                  className="h-9 px-6 bg-emerald-500 hover:bg-emerald-400 text-white text-[10px] font-black uppercase tracking-widest transition-colors flex items-center gap-2"
                >
                  Concluir
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);

EffectModifierManager.displayName = "EffectModifierManager";

interface ModifierPickButtonProps {
  effect: Effect;
  modifier: Modifier;
  onPick: (modifier: Modifier) => void;
  tone: "extra" | "falha";
  variant: "specific" | "common";
}

const ModifierPickButton = memo(
  ({ effect, modifier, onPick, tone, variant }: ModifierPickButtonProps) => {
    const pricing = getModifierEffectPricingDomain(effect, modifier);

    return (
      <Tip
        content={
          <div className="max-w-xs text-[10px]">{modifier.description}</div>
        }
        side="right"
      >
        <button
          onClick={() => onPick(modifier)}
          className={
            variant === "specific"
              ? "w-full text-left p-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition-all group"
              : "w-full text-left p-2 bg-muted/20 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/20 transition-all group"
          }
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-widest group-hover:text-emerald-300 cursor-help underline decoration-dotted underline-offset-2">
              {modifier.name}
            </span>
            <div className="flex flex-col items-end">
              <span
                className={`text-[10px] font-mono font-black leading-none ${
                  tone === "extra" ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {pricing.costPerRank > 0 ? "+" : ""}
                {pricing.costPerRank}
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest opacity-50 text-white">
                {pricing.isFlat ? "PF" : "PP"}
              </span>
            </div>
          </div>
        </button>
      </Tip>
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
    <div className="space-y-4">
      <div className="space-y-1.5 border-b border-emerald-500/20 pb-4">
        <h5 className="text-[11px] font-black uppercase tracking-[0.15em] text-emerald-100 flex items-center gap-2">
          <span className="w-1 h-3 bg-emerald-500 inline-block"></span>
          Catálogo de Modificadores
        </h5>
        <p className="text-[10px] text-emerald-200/60 leading-relaxed max-w-2xl pl-3 border-l border-emerald-500/20">
          Selecione extras para melhorar o efeito ou falhas para reduzir seu
          custo.
        </p>
      </div>

      <div className="p-3 bg-background/40 border border-emerald-500/20 space-y-3">
        <div className="flex gap-1">
          <button
            onClick={() => onSelectTab("extra")}
            className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest transition-colors ${
              activeTab === "extra"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-muted/20 text-muted-foreground border border-transparent hover:bg-muted/30"
            }`}
          >
            Extras
          </button>
          <button
            onClick={() => onSelectTab("falha")}
            className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest transition-colors ${
              activeTab === "falha"
                ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                : "bg-muted/20 text-muted-foreground border border-transparent hover:bg-muted/30"
            }`}
          >
            Falhas
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Buscar modificador..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-background/50 border border-border/30 text-xs focus:outline-none focus:border-emerald-500/50 transition-colors"
          />
        </div>
        <div className="max-h-64 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
          {specific.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] text-emerald-400 font-black uppercase tracking-widest px-1">
                Específicos do Efeito
              </p>
              <div className="space-y-1">
                {specific.map((m) => (
                  <ModifierPickButton
                    key={m.id}
                    effect={effect}
                    modifier={m}
                    onPick={onPick}
                    tone={activeTab === "extra" ? "extra" : "falha"}
                    variant="specific"
                  />
                ))}
              </div>
            </div>
          )}

          {normal.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest px-1 pt-2">
                Modificadores Comuns
              </p>
              <div className="space-y-1">
                {normal.map((m) => (
                  <ModifierPickButton
                    key={m.id}
                    effect={effect}
                    modifier={m}
                    onPick={onPick}
                    tone={activeTab === "extra" ? "extra" : "falha"}
                    variant="common"
                  />
                ))}
              </div>
            </div>
          )}

          {specific.length === 0 && normal.length === 0 && (
            <div className="text-center py-6 text-[11px] font-medium text-muted-foreground">
              Nenhum modificador encontrado
            </div>
          )}
        </div>
      </div>
    </div>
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
    const isExtra = inst.modifier.type === "extra";
    const isPerRank = !getPowerModifierIsFlatDomain(effect, inst);
    const isEffectRankPriced =
      getPowerModifierRankBasisDomain(effect, inst) === "effect";
    const modifierRank = getPowerModifierRankDomain(
      effect,
      effectOptions,
      inst,
      effectRank,
    );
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
        rank: modifierRank + 1,
      });
    }, [inst.id, inst.options, modifierRank, onUpdateModifierOptions]);

    const handleRemove = useCallback(() => {
      onRemove(inst.id);
    }, [inst.id, onRemove]);

    return (
      <div
        className={`flex items-center justify-between gap-3 p-2-lg border transition-all hover:bg-white/2 ${
          isExtra
            ? "border-emerald-500/20 bg-emerald-500/3"
            : "border-rose-500/20 bg-rose-500/3"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-1 h-4-full shadow-[0_0_8px] ${isExtra ? "bg-emerald-500 shadow-emerald-500/50" : "bg-rose-500 shadow-rose-500/50"}`}
          />
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-black uppercase tracking-tight truncate text-zinc-200">
              {inst.modifier.name}
            </span>
            <span className="text-[8px] text-zinc-500 font-medium truncate uppercase">
              {isPerRank ? "PP (Por Graduação)" : "PF (Ponto Fixo)"}
            </span>
            {inst.modifierId === "fonte" && (
              <label className="mt-1 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-zinc-500">
                Fonte
                <Input
                  aria-label="Fonte da Regeneração"
                  required
                  aria-invalid={source.trim() === ""}
                  placeholder="ex.: sangue"
                  className="h-6 min-w-0 border border-rose-500/20 bg-black/30 px-1.5 text-[8px] font-bold normal-case tracking-normal text-amber-100 placeholder:text-zinc-600"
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
              <label className="mt-1 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-zinc-500">
                Forma
                <NativeSelect
                  aria-label="Forma da Área"
                  className="h-6 border border-emerald-500/20 bg-black/30 px-1.5 text-[8px] font-bold uppercase tracking-widest text-emerald-200"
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
              <span className="mt-1 text-[8px] font-bold uppercase tracking-widest text-emerald-200">
                30 cubic feet · ground-level participant projection
              </span>
            )}
            {inst.modifierId === "area" &&
              (areaShape === "perception" || rangePerception) && (
                <label className="mt-1 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-zinc-500">
                  Sentido
                  <Input
                    aria-label={
                      rangePerception
                        ? "Sentido da Range Perception"
                        : "Sentido da Perception"
                    }
                    className="h-6 min-w-0 border border-emerald-500/20 bg-black/30 px-1.5 text-[8px] font-bold uppercase tracking-widest text-emerald-200"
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
              <label className="mt-1 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-zinc-500">
                Bloqueio da Range Perception
                <NativeSelect
                  aria-label="Bloqueio da Range Perception"
                  className="h-6 border border-emerald-500/20 bg-black/30 px-1.5 text-[8px] font-bold uppercase tracking-widest text-emerald-200"
                  value={perceptionBlockMode}
                  onChange={(event) => {
                    onUpdateModifierOptions(inst.id, {
                      ...(inst.options || {}),
                      perceptionBlockMode:
                        event.target.value === "cover"
                          ? "cover"
                          : "concealment",
                    });
                  }}
                >
                  <option value="concealment">Ocultação</option>
                  <option value="cover">Cobertura total</option>
                </NativeSelect>
              </label>
            )}
            {inst.modifierId === "area" && areaShape === "line" && (
              <label className="mt-1 flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-widest text-zinc-500">
                Largura
                <NativeSelect
                  aria-label="Graduações de largura da Line"
                  className="h-6 border border-emerald-500/20 bg-black/30 px-1.5 text-[8px] font-bold uppercase tracking-widest text-emerald-200"
                  value={lineWidthRank}
                  disabled={lineWidthRankBudget === 0}
                  onChange={(event) => {
                    onUpdateModifierOptions(inst.id, {
                      ...(inst.options || {}),
                      widthRank: Number(event.target.value),
                    });
                  }}
                >
                  {Array.from(
                    { length: lineWidthRankBudget + 1 },
                    (_, rank) => (
                      <option key={rank} value={rank}>
                        G {rank}
                      </option>
                    ),
                  )}
                </NativeSelect>
              </label>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isPerRank && isEffectRankPriced && (
            <span
              className="min-w-7 text-center text-[9px] font-black uppercase tracking-widest text-zinc-300"
              title="Calculado pela graduação do efeito"
            >
              G {modifierRank}
            </span>
          )}
          {isPerRank && !isEffectRankPriced && (
            <div className="flex items-center gap-1 border border-white/10 bg-black/20 px-1 py-0.5">
              <button
                type="button"
                onClick={handleDecrease}
                disabled={modifierRank <= 1}
                className="flex h-5 w-5 items-center justify-center text-zinc-500 transition-colors hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="Diminuir graduação do modificador"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="min-w-7 text-center text-[9px] font-black uppercase tracking-widest text-zinc-300">
                G {modifierRank}
              </span>
              <button
                type="button"
                onClick={handleIncrease}
                className="flex h-5 w-5 items-center justify-center text-zinc-500 transition-colors hover:text-zinc-200"
                aria-label="Aumentar graduação do modificador"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          )}
          <span
            className={`text-[10px] font-mono font-black ${isExtra ? "text-emerald-400" : "text-rose-400"}`}
          >
            {displayedCost > 0 ? "+" : ""}
            {displayedCost}
          </span>
          <div className="w-px h-4 bg-white/5" />
          <button
            type="button"
            onClick={handleRemove}
            className="p-1 text-zinc-600 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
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
        <div className="flex flex-col items-center justify-center py-6 px-4 bg-white/2 border border-dashed border-white/5 opacity-40">
          <Plus className="h-4 w-4 mb-2 text-zinc-500" />
          <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">
            Ajuste o efeito com modificadores
          </p>
        </div>
      )}
    </div>
  ),
);

SelectedModifiersList.displayName = "SelectedModifiersList";
