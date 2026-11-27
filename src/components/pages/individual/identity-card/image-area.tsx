import React from "react";
import { Camera, ChevronDown, ChevronUp, Loader2, Upload } from "lucide-react";
import { useIdentityActions } from "@/contexts/IdentityContext";
import { useIdentityField } from "@/hooks/use-identity-field";
import { Button } from "@/components/ui/button";
import { CharacterImage } from "@/components/ui/custom/character-image";

interface ImageAreaProps {
  onImageUpload: () => void;
  onFileSelect: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  isUploading?: boolean;
}

export const ImageArea = React.memo(function ImageArea({
  onImageUpload,
  onFileSelect,
  fileInputRef,
  isUploading = false,
}: ImageAreaProps) {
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
    <div role="region" aria-label="Retrato do personagem">
      {profileImage ? (
        <div className="relative aspect-[4/3] overflow-hidden bg-muted/40">
          <CharacterImage
            src={profileImage}
            alt="Retrato do personagem"
            imagePosition={imagePosition}
            fill
            priority
            sizes="(max-width: 767px) 100vw, (max-width: 1279px) 45vw, 33vw"
            className="h-full w-full"
          />
        </div>
      ) : (
        <button
          type="button"
          disabled={isUploading}
          onClick={onImageUpload}
          className="flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center gap-2 border-y bg-muted/30 p-4 text-sm font-medium text-muted-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-wait"
        >
          <Camera className="size-6" aria-hidden="true" />
          Adicionar retrato
        </button>
      )}
      {profileImage && (
        <div className="hide-on-capture flex flex-wrap items-center gap-1 border-b px-3 py-1">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={isUploading}
            onClick={onImageUpload}
          >
            <Upload aria-hidden="true" /> Trocar retrato
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="Mover retrato para cima"
            disabled={imagePosition <= 0 || isUploading}
            onClick={() => moveImage(-5)}
          >
            <ChevronUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="Mover retrato para baixo"
            disabled={imagePosition >= 100 || isUploading}
            onClick={() => moveImage(5)}
          >
            <ChevronDown aria-hidden="true" />
          </Button>
        </div>
      )}
      {isUploading && (
        <p
          role="status"
          className="hide-on-capture flex items-center gap-2 px-4 py-2 text-sm text-muted-foreground"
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
