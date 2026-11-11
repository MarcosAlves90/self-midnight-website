"use client";

import { useState, useCallback } from "react";
import { Power } from "./types";
import { PowerCard } from "./power-card";
import { PowerBuilderModal } from "./power-builder-modal";
import { EditToggle } from "@/components/ui/edit-toggle";
import {
  Plus,
  AlertTriangle,
  Sparkles,
  LayoutGrid,
  LayoutList,
  List,
} from "lucide-react";
import { useStatusContext } from "@/contexts/StatusContext";
import { usePowersContext } from "@/contexts/PowersContext";
import { checkPowerLimit } from "@/modules/powers";
import { cn } from "@/lib/utils";

export type ViewMode = "blocos" | "estendido" | "lista";

export default function PowersSection() {
  const { powerLevel } = useStatusContext();
  const { powers, addPower, updatePower, deletePower } = usePowersContext();
  const [isEditMode, setIsEditMode] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPower, setEditingPower] = useState<Power | undefined>();
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "estendido";

    const saved = localStorage.getItem("powers:viewMode");
    return saved === "blocos" || saved === "estendido" || saved === "lista"
      ? saved
      : "estendido";
  });

  // Save to localStorage when changed
  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem("powers:viewMode", mode);
  };

  const toggleEditMode = useCallback(() => {
    setIsEditMode((prev) => !prev);
  }, []);

  const handleAddPower = (power: Power) => {
    if (editingPower) {
      updatePower(power);
      setEditingPower(undefined);
    } else {
      addPower(power);
    }
  };

  const handleEditPower = useCallback((power: Power) => {
    setEditingPower(power);
    setIsModalOpen(true);
  }, []);

  const handleDeletePower = (id: string) => {
    deletePower(id);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingPower(undefined);
  };

  // Check for powers that exceed power level limits
  const powersExceedingLimit = powers.filter((power) =>
    checkPowerLimit(power, powerLevel),
  );

  return (
    <>
      <div className="flex items-center justify-between mb-6 gap-3">
        <h2 className="text-lg font-semibold">Poderes</h2>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-zinc-900/50 p-1 border border-white/5">
            <button
              onClick={() => handleViewModeChange("blocos")}
              className={cn(
                "p-1.5 transition-all",
                viewMode === "blocos"
                  ? "bg-white/10 text-white"
                  : "text-zinc-500 hover:text-zinc-300",
              )}
              title="Visão em Blocos"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleViewModeChange("estendido")}
              className={cn(
                "p-1.5 transition-all",
                viewMode === "estendido"
                  ? "bg-white/10 text-white"
                  : "text-zinc-500 hover:text-zinc-300",
              )}
              title="Visão Estendida"
            >
              <LayoutList className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleViewModeChange("lista")}
              className={cn(
                "p-1.5 transition-all",
                viewMode === "lista"
                  ? "bg-white/10 text-white"
                  : "text-zinc-500 hover:text-zinc-300",
              )}
              title="Visão em Lista"
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {isEditMode && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600/20 text-blue-400 border border-blue-500/30 text-[10px] font-black uppercase tracking-widest hover:bg-blue-600/30 transition-all active:scale-95"
            >
              <Plus className="h-3 w-3" />
              Injetar
            </button>
          )}
          <EditToggle
            isActive={isEditMode}
            onToggle={toggleEditMode}
            activeTitle="Trancar Modificações"
            inactiveTitle="Hackear Poderes"
          />
        </div>
      </div>

      {powersExceedingLimit.length > 0 && (
        <div className="mb-6 p-3 bg-amber-500/5 border border-amber-500/20 rounded flex items-start gap-3">
          <div className="p-1 bg-amber-500/20 rounded">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-500/80">
              Protocolo de Segurança Violado
            </p>
            <p className="text-[11px] text-amber-200/60 leading-tight">
              {powersExceedingLimit.length} entradas estão operando acima do
              limite nominal (NP {powerLevel}).
            </p>
          </div>
        </div>
      )}

      <div
        className={cn(
          "grid gap-3",
          viewMode === "blocos" && "grid-cols-2 md:grid-cols-3",
          viewMode === "estendido" && "grid-cols-1",
          viewMode === "lista" && "grid-cols-1 gap-1",
        )}
      >
        {powers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 border border-dashed border-white/5 bg-zinc-900/20 backdrop-blur-sm rounded-lg">
            <Sparkles className="h-8 w-8 text-zinc-700 mb-3" />
            <p className="text-zinc-500 text-[10px] font-black uppercase tracking-[0.3em]">
              Nenhuma Habilidade Detectada
            </p>
          </div>
        ) : (
          powers.map((power, index) => (
            <PowerCard
              key={`${power.id}-${index}`}
              power={power}
              onDelete={handleDeletePower}
              onEdit={handleEditPower}
              isEditMode={isEditMode}
              viewMode={viewMode}
            />
          ))
        )}
      </div>

      {isModalOpen && (
        <PowerBuilderModal
          onClose={handleCloseModal}
          onSave={handleAddPower}
          editingPower={editingPower}
        />
      )}
    </>
  );
}
