"use client";

import { memo, useRef, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { Power } from "./types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RemovablePricingControls } from "./removable-pricing-controls";
import { PowerBuilderPreview } from "./power-builder-preview";
import { usePowerBuilder } from "./use-power-builder";
import { PowerCompositionHub } from "./power-composition-hub";
import { selectInventoryProtectionComponent } from "@/lib/canonical-power-selection";
import { useAuth } from "@/contexts/AuthContext";
import { PowerService } from "@/services/power-service";
import { toast } from "@/lib/toast";

interface PowerBuilderModalProps {
  onClose: () => void;
  onSave: (power: Power) => void | boolean;
  mode?: "sheet" | "inventory-draft";
  draftError?: string;
  draftTarget?: "device" | "equipment" | "invention";
  editingPower?: Power;
}

function PowerBuilderModalContent({
  onClose,
  onSave,
  editingPower,
  mode = "sheet",
  draftError,
  draftTarget = "device",
}: PowerBuilderModalProps) {
  const isEditing = !!editingPower;
  const isDraft = mode === "inventory-draft";
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const saving = useRef(false);
  const {
    name,
    setName,
    primaryArrangementName,
    setPrimaryArrangementName,
    selectedEffects,
    toggleEffect,
    rank,
    selectedModifierInstances,
    addModifierInstance,
    setRemovability,
    removeModifierInstance,
    updateModifierOptions,
    selectedDescriptors,
    setSelectedDescriptors,
    updateEffectDescriptors,
    notes,
    setNotes,
    effectOptions,
    updateEffectOptions,
    alternatives,
    addAlternative,
    removeAlternative,
    updateAlternative,
    swapAlternativeWithPrimary,
    filteredExtras,
    filteredFlaws,
    calculateCost,
    previewPower,
    canProceed,
    image,
    setImage,
    pendingImageFile,
    setPendingImageFile,
  } = usePowerBuilder(editingPower);

  const equipmentQuote = isDraft && draftTarget === "equipment"
    ? selectInventoryProtectionComponent(previewPower)?.points ?? null
    : undefined;

  const handleSave = async () => {
    if (
      saving.current ||
      !canProceed() ||
      equipmentQuote === null ||
      !selectedEffects.length ||
      !name.trim()
    )
      return;

    if (isDraft) {
      // Inventory owns the only persistence boundary for this mode. Building
      // or cancelling a draft never touches sheet, library or managed media.
      try {
        const draft = { ...previewPower, id: editingPower?.id || crypto.randomUUID() };
        if (onSave(draft) !== false) onClose();
      } catch {
        toast.error("Não foi possível preparar o poder no rascunho.");
      }
      return;
    }

    saving.current = true;
    setIsSaving(true);
    try {
      let finalImage = image;

      // 1. Lógica de Imagem (Cloudinary)
      // Se há um novo arquivo pendente, faz upload dele (e deleta o antigo se existir)
      if (pendingImageFile) {
        const uploadResult = await PowerService.uploadPowerCover(
          pendingImageFile,
          editingPower?.image?.publicId,
        );
        if (uploadResult) {
          finalImage = { ...uploadResult, position: image?.position };
        }
      }
      // Se não há novo arquivo, mas o usuário removeu a imagem existente
      else if (!image && editingPower?.image?.publicId) {
        await PowerService.rollbackImage(editingPower.image.publicId);
      }

      // 2. Garantir que um novo poder tenha um ID único
      const powerToSave: Power = {
        ...previewPower,
        id: editingPower?.id || crypto.randomUUID(),
        image: finalImage,
      };

      // 3. Se o usuário está logado, tenta salvar na biblioteca
      if (user) {
        const result = await PowerService.savePowerToLibrary(
          user.uid,
          powerToSave,
        );
        if (!result.success) {
          console.warn(
            "Poder salvo na ficha, mas falhou ao salvar na biblioteca:",
            result.error,
          );
        }
      }

      onSave(powerToSave);
      onClose();
    } catch (error) {
      console.error("Erro ao salvar poder:", error);
      toast.error("Erro ao finalizar a construção do poder.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving.current) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[100dvh] max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[min(90dvh,56rem)] sm:w-[calc(100%-2rem)] sm:max-w-6xl sm:rounded-xl"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (saving.current) event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const active = document.activeElement;
          returnFocus.current = active instanceof HTMLElement ? active : null;
          closeButton.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (!returnFocus.current?.isConnected) return;
          event.preventDefault();
          returnFocus.current.focus();
        }}
      >
        <DialogHeader className="flex-row items-start justify-between gap-3 border-b px-3 py-2 text-left sm:px-5 sm:py-3">
          <div className="min-w-0 space-y-1 self-center">
            <DialogTitle>
              {isDraft
                ? draftTarget === "equipment" ? "Compor componente de proteção"
                  : draftTarget === "invention" ? "Compor receita de criação"
                  : (isEditing ? "Editar poder do dispositivo" : "Compor poder do dispositivo")
                : (isEditing ? "Editar poder" : "Novo poder")}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Defina a base, configure os efeitos e revise o custo antes de
              salvar.
            </DialogDescription>
          </div>
          <Button
            ref={closeButton}
            type="button"
            variant="ghost"
            size="toolbar-icon"
            aria-label="Fechar editor de poder"
            disabled={isSaving}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,29%)]">
          <div className="min-h-0 min-w-0">
            <PowerCompositionHub
              previewPower={previewPower}
              hideCover={isDraft}
              equipmentQuote={equipmentQuote}
              name={name}
              onNameChange={setName}
              primaryArrangementName={primaryArrangementName}
              onPrimaryArrangementNameChange={setPrimaryArrangementName}
              selectedEffects={selectedEffects}
              onToggleEffect={toggleEffect}
              effectOptions={effectOptions}
              onUpdateEffectOptions={updateEffectOptions}
              rank={rank}
              selectedModifierInstances={selectedModifierInstances}
              onAddModifier={addModifierInstance}
              onRemoveModifier={removeModifierInstance}
              onUpdateModifierOptions={updateModifierOptions}
              availableExtras={filteredExtras}
              availableFlaws={draftTarget === "invention"
                ? filteredFlaws.filter(({ id }) => id !== "removivel") : filteredFlaws}
              selectedDescriptors={selectedDescriptors}
              onDescriptorsChange={setSelectedDescriptors}
              onUpdateEffectDescriptors={updateEffectDescriptors}
              notes={notes}
              onNotesChange={setNotes}
              alternatives={alternatives}
              onAddAlternative={addAlternative}
              onRemoveAlternative={removeAlternative}
              onUpdateAlternative={updateAlternative}
              onSwapAlternativeWithPrimary={swapAlternativeWithPrimary}
              image={image}
              onImageChange={setImage}
              deviceSettings={
                draftTarget !== "device" ? undefined : <RemovablePricingControls
                  power={previewPower}
                  onChange={setRemovability}
                />
              }
              pendingImageFile={pendingImageFile}
              onPendingImageChange={setPendingImageFile}
            />
          </div>

          <aside
            aria-label="Prévia do poder"
            className="hidden min-h-0 min-w-0 overflow-y-auto overscroll-contain border-l bg-muted/20 p-4 lg:block"
          >
            <h2 className="mb-3 text-sm font-semibold">Prévia do poder</h2>
            {equipmentQuote === undefined ? <PowerBuilderPreview
              power={previewPower}
              calculateCost={calculateCost}
              selectedModifierInstances={selectedModifierInstances}
              selectedEffects={selectedEffects}
              compact
            /> : <p role="status" className="text-sm text-muted-foreground">{
              equipmentQuote === null ? "Componente sem preço confirmado." : `Preço do componente: ${equipmentQuote} PE.`
            }</p>}
          </aside>
        </div>

        {isDraft && draftTarget === "equipment" && !draftError && (
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">O custo confirmado aqui é só para Proteção simples, sem condições ou modificadores.</p>
        )}
        {draftError && <p role="alert" className="border-t px-4 py-2 text-sm text-destructive">{draftError}</p>}
        <DialogFooter className="grid shrink-0 grid-cols-2 gap-2 border-t bg-background px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:flex sm:px-5 sm:py-3">
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            disabled={isSaving}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="toolbar"
            onClick={handleSave}
            disabled={!canProceed() || equipmentQuote === null || isSaving}
          >
            {isSaving && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            {isSaving ? "Salvando…" : isDraft ? "Usar no rascunho" : "Salvar poder"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const PowerBuilderModal = memo(PowerBuilderModalContent);
