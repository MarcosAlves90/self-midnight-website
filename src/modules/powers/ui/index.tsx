"use client";

import { useState, useCallback } from "react";
import { Power } from "./types";
import { PowerCard } from "./power-card";
import { PowerBuilderModal } from "./power-builder-modal";
import { EditToggle } from "@/components/ui/edit-toggle";
import { IconActionButton } from "@/components/ui/icon-action-button";
import {
  Pencil,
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Poderes</h2>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {powers.length > 0 && (
            <div
              role="group"
              aria-label="Exibição dos poderes"
              className="flex items-center gap-1 rounded-md border p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "blocos"}
                onClick={() => handleViewModeChange("blocos")}
                className={cn(
                  "grid size-10 place-items-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  viewMode === "blocos"
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
                title="Visão em Blocos"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "estendido"}
                onClick={() => handleViewModeChange("estendido")}
                className={cn(
                  "grid size-10 place-items-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  viewMode === "estendido"
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
                title="Visão Estendida"
              >
                <LayoutList className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "lista"}
                onClick={() => handleViewModeChange("lista")}
                className={cn(
                  "grid size-10 place-items-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  viewMode === "lista"
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:text-zinc-300",
                )}
                title="Visão em Lista"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          )}

          {isEditMode && (
            <IconActionButton
              icon={Pencil}
              label="Adicionar poder"
              onClick={() => setIsModalOpen(true)}
              className="bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600/30"
            />
          )}
          <EditToggle
            isActive={isEditMode}
            onToggle={toggleEditMode}
            activeTitle="Desativar edição de poderes"
            inactiveTitle="Editar poderes"
          />
        </div>
      </div>

      {powersExceedingLimit.length > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3"
        >
          <div className="p-1 bg-amber-500/20 rounded">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-amber-300">
              Poderes acima do limite
            </p>
            <p className="text-sm text-muted-foreground">
              {powersExceedingLimit.length} de {powers.length} acima do limite
              do nível de poder {powerLevel}.
            </p>
          </div>
        </div>
      )}

      <div
        className={cn(
          "grid gap-3",
          viewMode === "blocos" &&
            powers.length > 0 &&
            "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
          viewMode === "estendido" && "grid-cols-1",
          viewMode === "lista" && "grid-cols-1 gap-1",
        )}
      >
        {powers.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
            <Sparkles className="size-4 shrink-0" aria-hidden="true" />
            <p>Nenhum poder adicionado.</p>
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
