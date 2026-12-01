import React from "react";
import { Camera, ChevronDown, ChevronUp, Download, Loader2 } from "lucide-react";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useIdentityField } from "@/hooks/use-identity-field";
import { Button } from "@/components/ui/button";

interface IdentityPortraitControlsProps {
  onImageUpload: () => void;
  onFileSelect: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  isUploading?: boolean;
  onSave: () => void;
}

export const IdentityPortraitControls = React.memo(function IdentityPortraitControls({
  onImageUpload,
  onFileSelect,
  fileInputRef,
  isUploading = false,
  onSave,
}: IdentityPortraitControlsProps) {
  const { updateIdentity } = useIdentityActions();
  const profileImage = useIdentityField("profileImage");
  const imagePosition = useIdentityField("imagePosition") ?? 50;
  function moveImage(delta: number) {
    updateIdentity(
      "imagePosition",
      Math.min(100, Math.max(0, imagePosition + delta)),
    );
  }

  return (
    <div role="group" aria-label="Retrato do personagem" className="space-y-2">
      <p className="text-sm font-medium">Retrato</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="toolbar" disabled={isUploading} onClick={onImageUpload}>
          <Camera aria-hidden="true" /> {profileImage ? "Trocar retrato" : "Adicionar retrato"}
        </Button>
        <Button type="button" variant="outline" size="toolbar-icon" onClick={onSave} aria-label="Baixar cartão em PNG" title="Baixar cartão em PNG">
          <Download aria-hidden="true" />
        </Button>
        {profileImage && (
          <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="Posição do retrato">
            <Button
              type="button"
              variant="outline"
              size="toolbar-icon"
              aria-label="Mover retrato para cima"
              disabled={imagePosition >= 100 || isUploading}
              onClick={() => moveImage(5)}
            >
              <ChevronUp aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="toolbar-icon"
              aria-label="Mover retrato para baixo"
              disabled={imagePosition <= 0 || isUploading}
              onClick={() => moveImage(-5)}
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {isUploading && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2
            className="size-4 motion-safe:animate-spin"
            aria-hidden="true"
          />{" "}
          Enviando retrato…
        </p>
      )}
      <input
        type="file"
        ref={fileInputRef}
        hidden
        accept="image/*"
        onChange={onFileSelect}
      />
    </div>
  );
});
