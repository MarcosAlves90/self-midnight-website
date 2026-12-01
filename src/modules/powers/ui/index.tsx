"use client";

import { StatusHeader } from "@/components/ui/status-controls";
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
      <StatusHeader
        className="mb-3"
        title="Poderes"
        actions={
          <>
            {powers.length > 0 && (
              <div
                role="group"
                aria-label="Exibição dos poderes"
                className="flex flex-wrap items-center gap-2"
              >
                <IconActionButton
                  icon={LayoutGrid}
                  label="Visão em blocos"
                  aria-pressed={viewMode === "blocos"}
                  onClick={() => handleViewModeChange("blocos")}
                />
                <IconActionButton
                  icon={LayoutList}
                  label="Visão estendida"
                  aria-pressed={viewMode === "estendido"}
                  onClick={() => handleViewModeChange("estendido")}
                />
                <IconActionButton
                  icon={List}
                  label="Visão em lista"
                  aria-pressed={viewMode === "lista"}
                  onClick={() => handleViewModeChange("lista")}
                />
              </div>
            )}
            {isEditMode && (
              <IconActionButton
                icon={Pencil}
                label="Adicionar poder"
                onClick={() => setIsModalOpen(true)}
              />
            )}
            <EditToggle
              isActive={isEditMode}
              onToggle={toggleEditMode}
              activeTitle="Desativar edição de poderes"
              inactiveTitle="Editar poderes"
            />
          </>
        }
      />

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
            "grid-cols-1 @min-[30rem]:grid-cols-2 @min-[46rem]:grid-cols-3",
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
