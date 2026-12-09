"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { StatusHeader } from "@/components/ui/status-controls";
import { useState, useCallback } from "react";
import { Power } from "./types";
import { PowerCard } from "./power-card";
import { PowerBuilderModal } from "./power-builder-modal";
import { EditToggle } from "@/components/ui/edit-toggle";
import { IconActionButton } from "@/components/ui/icon-action-button";
import { AlertTriangle, Pencil, Sparkles } from "lucide-react";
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
              <NativeSelect
                aria-label="Visualização dos poderes"
                className="h-11"
                value={viewMode}
                onChange={(event) =>
                  handleViewModeChange(event.target.value as ViewMode)
                }
              >
                <NativeSelectOption value="estendido">
                  Com capas
                </NativeSelectOption>
                <NativeSelectOption value="blocos">Em grade</NativeSelectOption>
                <NativeSelectOption value="lista">Em lista</NativeSelectOption>
              </NativeSelect>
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
        <Alert role="status" className="mb-4 border-amber-500/30">
          <AlertTriangle aria-hidden="true" className="!text-amber-500" />
          <AlertTitle>Poderes acima do limite</AlertTitle>
          <AlertDescription>
            {powersExceedingLimit.length} de {powers.length} acima do limite do
            nível de poder {powerLevel}.
          </AlertDescription>
        </Alert>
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
          <Empty className="border py-5 md:p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Sparkles aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>Nenhum poder adicionado.</EmptyTitle>
              <EmptyDescription>
                {isEditMode
                  ? "Use Adicionar poder para começar."
                  : "Ative a edição de poderes para adicionar um."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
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
