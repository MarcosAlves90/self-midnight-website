"use client";

import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/lib/toast";
import { selectInventoryProtectionComponent } from "@/lib/canonical-power-selection";
import type { EffectPickerFocusScopeChange } from "@/modules/powers/ui/effect-selector";
import { PowerBuilderContent } from "@/modules/powers/ui/power-builder-content";
import { usePowerBuilder } from "@/modules/powers/ui/use-power-builder";
import type { Power } from "@/modules/powers/domain/types";

export function InventoryDraftPowerEditor({
  target,
  editingPower,
  error,
  onCancel,
  onStage,
  onEffectPickerFocusScopeChange,
}: {
  target: "device" | "equipment";
  editingPower?: Power;
  error: string;
  onCancel: () => void;
  onStage: (power: Power) => boolean;
  onEffectPickerFocusScopeChange: EffectPickerFocusScopeChange;
}) {
  const builder = usePowerBuilder(editingPower);
  const equipmentQuote = target === "equipment"
    ? selectInventoryProtectionComponent(builder.previewPower)?.points ?? null
    : undefined;
  const title = target === "equipment"
    ? "Compor componente de proteção"
    : editingPower ? "Editar poder do dispositivo" : "Compor poder do dispositivo";
  const closeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { closeButton.current?.focus(); }, []);

  const stage = () => {
    if (!builder.canProceed() || equipmentQuote === null || !builder.selectedEffects.length || !builder.name.trim()) return;
    try {
      if (onStage({
        ...builder.previewPower,
        id: editingPower?.id || crypto.randomUUID(),
      })) onCancel();
    } catch {
      toast.error("Não foi possível preparar o poder no rascunho.");
    }
  };

  return (
    <>
      <DialogHeader className="flex-row items-start justify-between gap-3 border-b px-3 py-2 text-left sm:px-5 sm:py-3">
        <div className="min-w-0 space-y-1 self-center">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Defina a base, configure os efeitos e revise o custo antes de usar no rascunho.
          </DialogDescription>
        </div>
        <Button ref={closeButton} type="button" variant="ghost" size="toolbar-icon"
          aria-label="Fechar editor de poder" onClick={onCancel}>
          <X aria-hidden="true" />
        </Button>
      </DialogHeader>
      <PowerBuilderContent builder={builder} isDraft draftTarget={target} equipmentQuote={equipmentQuote} draftError={error}
        onEffectPickerFocusScopeChange={onEffectPickerFocusScopeChange} />
      <DialogFooter className="grid shrink-0 grid-cols-2 gap-2 border-t bg-background px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:flex sm:px-5 sm:py-3">
        <Button type="button" variant="outline" size="toolbar" onClick={onCancel}>Cancelar</Button>
        <Button type="button" size="toolbar" disabled={!builder.canProceed() || equipmentQuote === null} onClick={stage}>Usar no rascunho</Button>
      </DialogFooter>
    </>
  );
}
