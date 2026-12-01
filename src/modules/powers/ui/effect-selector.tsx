"use client";

import { Input } from "@/components/ui/input";
import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { Effect, EffectCategory } from "./types";
import { EFFECTS } from "@/lib/powers";
import {
  Search,
  X,
  Plus,
  Shield,
  Zap,
  Eye,
  Move,
  Crosshair,
  Layers,
  Sparkles,
  Info,
  SlidersHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EffectSelectorProps {
  onSelect: (effect: Effect) => void;
  onClose: () => void;
  excludeIds?: string[];
}

type SelectorCategory = EffectCategory | "todos";
type IndexedEffect = Effect & {
  searchName: string;
  searchDescription: string;
};

const CATEGORY_ICONS: Record<SelectorCategory, LucideIcon> = {
  todos: Layers,
  ataque: Crosshair,
  controle: Zap,
  defesa: Shield,
  movimento: Move,
  sensorial: Eye,
  geral: Sparkles,
};

const EFFECT_CATEGORIES: {
  id: SelectorCategory;
  label: string;
  description: string;
}[] = [
  { id: "todos", label: "Todos", description: "Todos os efeitos disponíveis" },
  {
    id: "ataque",
    label: "Ataque",
    description: "Efeitos focados em causar dano ou prejudicar",
  },
  {
    id: "controle",
    label: "Controle",
    description: "Efeitos que manipulam o ambiente ou inimigos",
  },
  {
    id: "defesa",
    label: "Defesa",
    description: "Efeitos para proteção e resistência",
  },
  {
    id: "movimento",
    label: "Movimento",
    description: "Efeitos de deslocamento e mobilidade",
  },
  {
    id: "sensorial",
    label: "Sensorial",
    description: "Efeitos relacionados a percepção e sentidos",
  },
  {
    id: "geral",
    label: "Geral",
    description: "Efeitos utilitários e diversos",
  },
];

const INDEXED_EFFECTS: IndexedEffect[] = EFFECTS.map((effect) => ({
  ...effect,
  searchName: effect.name.toLowerCase(),
  searchDescription: effect.description.toLowerCase(),
}));

const CategoryButton = memo(function CategoryButton({
  category,
  count,
  isSelected,
  onClick,
}: {
  category: (typeof EFFECT_CATEGORIES)[number];
  count: number;
  isSelected: boolean;
  onClick: (categoryId: SelectorCategory) => void;
}) {
  const Icon = CATEGORY_ICONS[category.id];

  return (
    <button
      type="button"
      onClick={() => onClick(category.id)}
      className={cn(
        "flex min-w-45 md:min-w-0 items-start gap-3 border px-3 py-3 text-left transition-all",
        isSelected
          ? "border-blue-500/30 bg-blue-500/10 text-blue-200"
          : "border-white/5 bg-white/2 text-zinc-400 hover:border-white/15 hover:bg-white/5 hover:text-zinc-200",
      )}
    >
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border",
          isSelected
            ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
            : "border-white/10 bg-black/20 text-zinc-500",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-widest">
            {category.label}
          </span>
          <span
            className={cn(
              "border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest",
              isSelected
                ? "border-blue-500/20 bg-blue-500/10 text-blue-300"
                : "border-white/10 bg-white/3 text-zinc-500",
            )}
          >
            {count}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 text-[10px] text-zinc-500">
          {category.description}
        </p>
      </div>
    </button>
  );
});

const EffectListCard = memo(function EffectListCard({
  effect,
  onSelect,
}: {
  effect: Effect;
  onSelect: (effect: Effect) => void;
}) {
  const CategoryIcon = CATEGORY_ICONS[effect.category];

  return (
    <button
      type="button"
      onClick={() => onSelect(effect)}
      className="group relative flex h-full flex-col overflow-hidden border border-white/5 bg-muted/20 p-4 text-left transition-all duration-200 hover:border-blue-500/30 hover:bg-white/4"
    >
      <div className="absolute inset-0 bg-linear-to-br from-blue-500/5 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />

      <div className="relative mb-3 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-white/10 bg-black/20 text-zinc-400 transition-colors group-hover:border-blue-500/20 group-hover:bg-blue-500/10 group-hover:text-blue-300">
            <CategoryIcon className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <h4 className="truncate text-sm font-black uppercase tracking-wide text-zinc-100 transition-colors group-hover:text-blue-300">
              {effect.name}
            </h4>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-500">
              {effect.category}
            </p>
          </div>
        </div>

        <span className="shrink-0 border border-blue-500/20 bg-blue-500/10 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-blue-300">
          {effect.baseCost} PP/Grad
        </span>
      </div>

      <p className="relative flex-1 text-sm leading-relaxed text-zinc-400 line-clamp-3">
        {effect.description}
      </p>

      <div className="relative mt-4 flex items-center justify-between border-t border-white/5 pt-3">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          <Info className="h-3.5 w-3.5" />
          <span>Adicionar ao arranjo</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-blue-400 opacity-0 transition-all duration-200 translate-x-2 group-hover:translate-x-0 group-hover:opacity-100">
          <span>Selecionar</span>
          <Plus className="h-3.5 w-3.5" />
        </div>
      </div>
    </button>
  );
});

export const EffectSelector = memo(
  ({ onSelect, onClose, excludeIds = [] }: EffectSelectorProps) => {
    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] =
      useState<SelectorCategory>("todos");
    const deferredSearch = useDeferredValue(search);

    const normalizedQuery = useMemo(
      () => deferredSearch.trim().toLowerCase(),
      [deferredSearch],
    );

    const excludedIdsSet = useMemo(() => new Set(excludeIds), [excludeIds]);

    const availableEffects = useMemo(
      () => INDEXED_EFFECTS.filter((effect) => !excludedIdsSet.has(effect.id)),
      [excludedIdsSet],
    );

    const categoryStats = useMemo(() => {
      const counts: Record<SelectorCategory, number> = {
        todos: availableEffects.length,
        ataque: 0,
        controle: 0,
        defesa: 0,
        movimento: 0,
        sensorial: 0,
        geral: 0,
      };

      availableEffects.forEach((effect) => {
        counts[effect.category] += 1;
      });

      return counts;
    }, [availableEffects]);

    const filtered = useMemo(() => {
      return availableEffects.filter((effect) => {
        const matchesSearch =
          normalizedQuery.length === 0 ||
          effect.searchName.includes(normalizedQuery) ||
          effect.searchDescription.includes(normalizedQuery);
        const matchesCategory =
          selectedCategory === "todos" || effect.category === selectedCategory;
        return matchesSearch && matchesCategory;
      });
    }, [availableEffects, normalizedQuery, selectedCategory]);

    const activeCategoryMeta = useMemo(
      () =>
        EFFECT_CATEGORIES.find(
          (category) => category.id === selectedCategory,
        ) ?? EFFECT_CATEGORIES[0],
      [selectedCategory],
    );

    const clearFilters = useCallback(() => {
      setSearch("");
      setSelectedCategory("todos");
    }, []);

    const handleCategoryChange = useCallback((categoryId: SelectorCategory) => {
      setSelectedCategory(categoryId);
    }, []);

    return (
      <div className="flex h-full flex-col overflow-hidden border border-white/10 bg-zinc-950 shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/5 bg-muted/20 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="border border-blue-500/20 bg-blue-500/10 p-2">
              <Sparkles className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-blue-400">
                Biblioteca Base
              </p>
              <h3 className="text-base font-black uppercase tracking-wide text-zinc-100">
                Catálogo de Efeitos
              </h3>
              <p className="text-xs text-zinc-400">
                Escolha um efeito base para compor seu poder
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-white/10 p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          {/* Sidebar Categories */}
          <aside className="flex w-full shrink-0 flex-col border-b border-white/5 bg-zinc-900/20 md:w-72 md:border-b-0 md:border-r">
            <div className="border-b border-white/5 p-4">
              <div className="mb-3 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.24em] text-zinc-500">
                <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
                Filtros
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <Input
                  autoFocus
                  type="text"
                  placeholder="Buscar efeitos..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full border border-white/10 bg-zinc-950 py-2 pl-9 pr-10 text-sm text-zinc-100 transition-all placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-blue-500/40"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-2 p-1 text-zinc-500 transition-colors hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="custom-scrollbar flex flex-row gap-2 overflow-x-auto px-4 py-4 md:flex-1 md:flex-col md:overflow-y-auto">
              {EFFECT_CATEGORIES.map((category) => (
                <CategoryButton
                  key={category.id}
                  category={category}
                  count={categoryStats[category.id]}
                  isSelected={selectedCategory === category.id}
                  onClick={handleCategoryChange}
                />
              ))}
            </div>
          </aside>

          {/* Main Content */}
          <section className="custom-scrollbar flex-1 overflow-y-auto bg-zinc-950/40 p-4 md:p-6">
            <div className="mb-4 border border-white/5 bg-muted/20 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-zinc-500">
                    Categoria ativa
                  </p>
                  <h4 className="text-sm font-black uppercase tracking-wider text-zinc-100">
                    {activeCategoryMeta.label}
                  </h4>
                  <p className="text-[11px] text-zinc-500">
                    {activeCategoryMeta.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-blue-300">
                    {filtered.length} resultado(s)
                  </span>
                  {(search || selectedCategory !== "todos") && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="border border-white/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-200"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {filtered.map((effect) => (
                <EffectListCard
                  key={effect.id}
                  effect={effect}
                  onSelect={onSelect}
                />
              ))}
            </div>

            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center space-y-4 border border-dashed border-white/10 bg-muted/10 py-20 text-center">
                <div className="border border-white/5 bg-zinc-900 p-4">
                  <Search className="h-8 w-8 text-zinc-600" />
                </div>
                <div>
                  <p className="text-base font-semibold text-zinc-300">
                    Nenhum efeito encontrado
                  </p>
                  <p className="text-sm text-zinc-500 mt-1">
                    Tente ajustar sua busca ou selecione outra categoria
                  </p>
                </div>
                {(search || selectedCategory !== "todos") && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="border border-white/10 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-zinc-300 transition-colors hover:bg-white/5"
                  >
                    Resetar filtros
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  },
);

EffectSelector.displayName = "EffectSelector";
