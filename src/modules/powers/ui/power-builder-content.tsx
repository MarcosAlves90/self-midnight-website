"use client";

import type { EffectPickerFocusScopeChange } from "./effect-selector";
import { PowerCompositionHub } from "./power-composition-hub";
import { PowerBuilderPreview } from "./power-builder-preview";
import { RemovablePricingControls } from "./removable-pricing-controls";
import type { usePowerBuilder } from "./use-power-builder";

interface PowerBuilderContentProps {
  builder: ReturnType<typeof usePowerBuilder>;
  isDraft: boolean;
  draftTarget: "device" | "equipment" | "invention";
  equipmentQuote?: number | null;
  draftError?: string;
  onEffectPickerFocusScopeChange?: EffectPickerFocusScopeChange;
}

/** Controlled editor and preview. The host owns focus, confirmation and persistence. */
export function PowerBuilderContent({
  builder,
  isDraft,
  draftTarget,
  equipmentQuote,
  draftError,
  onEffectPickerFocusScopeChange,
}: PowerBuilderContentProps) {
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
    image,
    setImage,
    pendingImageFile,
    setPendingImageFile,
  } = builder;

  return (
    <>
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,29%)]">
        <div className="min-h-0 min-w-0">
          <PowerCompositionHub
            previewPower={previewPower}
            hideCover={isDraft}
            equipmentQuote={equipmentQuote}
            onEffectPickerFocusScopeChange={onEffectPickerFocusScopeChange}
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
    </>
  );
}
