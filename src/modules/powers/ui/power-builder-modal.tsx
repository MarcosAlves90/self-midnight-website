"use client";

import { memo, useEffect, useRef, useState } from "react";
import { X, Loader2, ChevronDown } from "lucide-react";
import { Power } from "./types";
import { RemovablePricingControls } from "./removable-pricing-controls";
import { PowerBuilderPreview } from "./power-builder-preview";
import { usePowerBuilder } from "./use-power-builder";
import { PowerCompositionHub } from "./power-composition-hub";
import { useAuth } from "@/contexts/AuthContext";
import { PowerService } from "@/services/power-service";
import { toast } from "@/lib/toast";

interface PowerBuilderModalProps {
  onClose: () => void;
  onSave: (power: Power) => void;
  editingPower?: Power;
}

function PowerBuilderModalContent({
  onClose,
  onSave,
  editingPower,
}: PowerBuilderModalProps) {
  const isEditing = !!editingPower;
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [isMobilePreviewOpen, setIsMobilePreviewOpen] = useState(true);
  const [previewWidth, setPreviewWidth] = useState(360);
  const [isResizingPreview, setIsResizingPreview] = useState(false);
  const layoutRef = useRef<HTMLDivElement>(null);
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
    toggleDescriptor,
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

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const root = document.documentElement;
    const hasStableGutter = getComputedStyle(root).scrollbarGutter === "stable";
    const scrollbarWidth = hasStableGutter ? 0 : window.innerWidth - root.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
    };
  }, []);

  useEffect(() => {
    if (!isResizingPreview) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = layoutRef.current?.getBoundingClientRect();
      if (!rect) return;

      const totalWidth = rect.width;
      const minMain = 420;
      const minPreview = 260;
      const maxPreview = Math.max(minPreview, totalWidth - minMain);

      const nextPreview = totalWidth - (e.clientX - rect.left);
      const clamped = Math.min(Math.max(nextPreview, minPreview), maxPreview);
      setPreviewWidth(clamped);
    };

    const handleMouseUp = () => setIsResizingPreview(false);

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizingPreview]);

  const handleSave = async () => {
    if (selectedEffects.length === 0 || !name.trim()) return;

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
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-md p-3 sm:p-4 animate-in fade-in duration-300"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-background w-full max-w-6xl h-[92vh] overflow-hidden flex flex-col ring-1 ring-white/10 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-3 z-60 p-2 hover:bg-white/10 text-zinc-500 hover:text-white transition-all border border-white/5 opacity-0 lg:opacity-100"
          title="Fechar (Esc)"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Composition Workbench */}
        <div
          ref={layoutRef}
          className="flex-1 overflow-hidden flex flex-col lg:flex-row"
        >
          {/* Main Workspace */}
          <div className="flex flex-col overflow-hidden w-full min-w-0 lg:flex-1 lg:border-r lg:border-white/5">
            <RemovablePricingControls
              power={previewPower}
              onChange={setRemovability}
            />
            <div className="flex-1 overflow-hidden">
              <PowerCompositionHub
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
                availableFlaws={filteredFlaws}
                selectedDescriptors={selectedDescriptors}
                onToggleDescriptor={toggleDescriptor}
                notes={notes}
                onNotesChange={setNotes}
                alternatives={alternatives}
                onAddAlternative={addAlternative}
                onRemoveAlternative={removeAlternative}
                onUpdateAlternative={updateAlternative}
                onSwapAlternativeWithPrimary={swapAlternativeWithPrimary}
                image={image}
                onImageChange={setImage}
                pendingImageFile={pendingImageFile}
                onPendingImageChange={setPendingImageFile}
              />
            </div>

            {/* Preview Mobile */}
            <div className="lg:hidden border-t border-white/5 bg-muted/40">
              <button
                type="button"
                onClick={() => setIsMobilePreviewOpen((prev) => !prev)}
                className="w-full px-3 py-2 flex items-center justify-between hover:bg-white/5 transition-colors"
              >
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">
                  Preview Operacional
                </h3>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-500 transition-transform ${
                    isMobilePreviewOpen ? "rotate-180" : "rotate-0"
                  }`}
                />
              </button>
              {isMobilePreviewOpen && (
                <div className="px-3 pb-3">
                  <PowerBuilderPreview
                    power={previewPower}
                    calculateCost={calculateCost}
                    selectedModifierInstances={selectedModifierInstances}
                    selectedEffects={selectedEffects}
                    compact
                  />
                </div>
              )}
            </div>

            {/* Global Actions Bar */}
            <div className="p-3 sm:p-4 bg-muted/60 border-t border-white/5 flex flex-row items-stretch sm:items-center gap-3 sm:gap-0 sm:justify-between">
              <button
                onClick={onClose}
                className="px-4 sm:px-6 py-2.5 text-[11px] sm:text-xs font-bold cursor-pointer text-zinc-500 hover:text-white transition-colors"
              >
                DESCARTAR ALTERAÇÕES
              </button>

              <button
                onClick={handleSave}
                disabled={!canProceed() || isSaving}
                className="px-6 sm:px-8 py-2.5 bg-blue-600 cursor-pointer hover:bg-blue-500 disabled:opacity-30 disabled:grayscale text-white text-[11px] sm:text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-500/20 active:scale-95 flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Salvando...
                  </>
                ) : isEditing ? (
                  "Atualizar Poder"
                ) : (
                  "Finalizar Construção"
                )}
              </button>
            </div>
          </div>

          {/* Resizer */}
          <div className="hidden lg:flex items-stretch">
            <div
              onMouseDown={() => setIsResizingPreview(true)}
              className="w-1 cursor-col-resize bg-white/5 hover:bg-blue-500/40 transition-colors"
              title="Arraste para ajustar o preview"
            />
          </div>

          {/* Right Column: Live Context & Preview */}
          <div
            className="hidden lg:flex flex-col overflow-hidden bg-muted/50"
            style={{ width: previewWidth, flex: "0 0 auto" }}
          >
            <div className="max-h-16 h-full px-2 flex items-center border-b border-white/5">
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">
                Preview Operacional
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
              <PowerBuilderPreview
                power={previewPower}
                calculateCost={calculateCost}
                selectedModifierInstances={selectedModifierInstances}
                selectedEffects={selectedEffects}
                className="hidden lg:flex"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const PowerBuilderModal = memo(PowerBuilderModalContent);
