"use client";

import { memo, useState, useMemo } from "react";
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
  Info
} from "lucide-react";
import { cn } from "@/lib/utils";

interface EffectSelectorProps {
  onSelect: (effect: Effect) => void;
  onClose: () => void;
  excludeIds?: string[];
}

const CATEGORY_ICONS: Record<string, any> = {
  todos: Layers,
  ataque: Crosshair,
  controle: Zap,
  defesa: Shield,
  movimento: Move,
  sensorial: Eye,
  geral: Sparkles,
};

const EFFECT_CATEGORIES: { id: EffectCategory | "todos"; label: string; description: string }[] = [
  { id: "todos", label: "Todos", description: "Todos os efeitos disponíveis" },
  { id: "ataque", label: "Ataque", description: "Efeitos focados em causar dano ou prejudicar" },
  { id: "controle", label: "Controle", description: "Efeitos que manipulam o ambiente ou inimigos" },
  { id: "defesa", label: "Defesa", description: "Efeitos para proteção e resistência" },
  { id: "movimento", label: "Movimento", description: "Efeitos de deslocamento e mobilidade" },
  { id: "sensorial", label: "Sensorial", description: "Efeitos relacionados a percepção e sentidos" },
  { id: "geral", label: "Geral", description: "Efeitos utilitários e diversos" },
];

export const EffectSelector = memo(
  ({ onSelect, onClose, excludeIds = [] }: EffectSelectorProps) => {
    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<
      EffectCategory | "todos"
    >("todos");

    const filtered = useMemo(() => {
      return EFFECTS.filter((e) => {
        if (excludeIds.includes(e.id)) return false;
        const matchesSearch =
          e.name.toLowerCase().includes(search.toLowerCase()) ||
          e.description.toLowerCase().includes(search.toLowerCase());
        const matchesCategory =
          selectedCategory === "todos" || e.category === selectedCategory;
        return matchesSearch && matchesCategory;
      });
    }, [search, selectedCategory, excludeIds]);

    return (
      <div className="flex flex-col h-full bg-zinc-950 border border-white/10 rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 border-b border-white/5 flex items-center justify-between bg-zinc-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 rounded-lg border border-blue-500/20">
              <Sparkles className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-100">
                Catálogo de Efeitos
              </h3>
              <p className="text-xs text-zinc-400">
                Escolha um efeito base para compor seu poder
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden flex-col md:flex-row">
          {/* Sidebar Categories */}
          <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-white/5 bg-zinc-900/30 flex flex-col flex-shrink-0">
            <div className="p-4">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  autoFocus
                  type="text"
                  placeholder="Buscar efeitos..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all"
                />
              </div>
            </div>
            
            <div className="overflow-x-auto md:overflow-y-auto md:flex-1 custom-scrollbar px-4 md:px-2 pb-4 flex flex-row md:flex-col gap-2 md:gap-1">
              {EFFECT_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id];
                const isSelected = selectedCategory === cat.id;
                
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left whitespace-nowrap md:whitespace-normal flex-shrink-0 md:flex-shrink",
                      isSelected
                        ? "bg-blue-500/10 text-blue-300 border border-blue-500/20"
                        : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200 border border-transparent"
                    )}
                  >
                    <Icon className={cn("h-4 w-4", isSelected ? "text-blue-400" : "text-zinc-500")} />
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{cat.label}</span>
                      <span className="text-[10px] text-zinc-500 hidden md:block line-clamp-1">
                        {cat.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 overflow-y-auto custom-scrollbar bg-zinc-950/50 p-4 md:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filtered.map((effect) => {
                const CategoryIcon = CATEGORY_ICONS[effect.category] || Sparkles;
                
                return (
                  <button
                    key={effect.id}
                    onClick={() => onSelect(effect)}
                    className="group relative flex flex-col text-left bg-zinc-900/50 hover:bg-zinc-800/80 border border-white/5 hover:border-blue-500/30 rounded-xl p-4 transition-all duration-200 overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    
                    <div className="relative flex items-start justify-between gap-4 mb-2">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-zinc-800 rounded-lg group-hover:bg-blue-500/20 group-hover:text-blue-300 transition-colors text-zinc-400">
                          <CategoryIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-bold text-zinc-100 group-hover:text-blue-300 transition-colors">
                            {effect.name}
                          </h4>
                          <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                            {effect.category}
                          </span>
                        </div>
                      </div>
                      
                      <div className="flex flex-col items-end">
                        <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-1 rounded-md border border-blue-500/20">
                          {effect.baseCost} PP/Grad
                        </span>
                      </div>
                    </div>

                    <p className="relative text-sm text-zinc-400 line-clamp-2 leading-relaxed mb-4 flex-1">
                      {effect.description}
                    </p>

                    <div className="relative flex items-center justify-between mt-auto pt-3 border-t border-white/5">
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                        <Info className="h-3.5 w-3.5" />
                        <span>Clique para adicionar</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-blue-400 opacity-0 group-hover:opacity-100 transition-all translate-x-2 group-hover:translate-x-0">
                        <span>Selecionar</span>
                        <Plus className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                <div className="p-4 rounded-full bg-zinc-900 border border-white/5">
                  <Search className="h-8 w-8 text-zinc-600" />
                </div>
                <div>
                  <p className="text-base font-medium text-zinc-300">
                    Nenhum efeito encontrado
                  </p>
                  <p className="text-sm text-zinc-500 mt-1">
                    Tente ajustar sua busca ou selecione outra categoria
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  },
);

EffectSelector.displayName = "EffectSelector";
