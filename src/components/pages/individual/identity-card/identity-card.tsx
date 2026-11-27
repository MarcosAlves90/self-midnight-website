import React from "react";
import { getOptimalCardBackground } from "@/lib/colors";
import { useIdentityField } from "@/hooks/use-identity-field";
import { IdentityCardHeader } from "./identity-card-header";
import { ImageArea } from "./image-area";
import { IdentityCardContent } from "./identity-card-content";

interface IdentityCardContainerProps {
  cardRef: React.RefObject<HTMLDivElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onImageUpload: () => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSave: () => void;
  isUploading?: boolean;
}

export const IdentityCard = React.memo(function IdentityCard({
  cardRef,
  fileInputRef,
  onImageUpload,
  onFileSelect,
  onSave,
  isUploading,
}: IdentityCardContainerProps) {
  const favoriteColor = useIdentityField("favoriteColor") || "#1e3a8a";

  const clipPath =
    "polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%)";
  return (
    <div
      ref={cardRef}
      className="relative mx-auto w-full max-w-[320px] overflow-hidden p-0.5"
      style={{ backgroundColor: favoriteColor, clipPath }}
      role="region"
      aria-label="Cartão do personagem"
    >
      <div
        className="relative overflow-hidden"
        style={{
          clipPath,
          backgroundColor: getOptimalCardBackground(favoriteColor),
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 z-10 size-4"
          style={{
            backgroundColor: favoriteColor,
            clipPath: "polygon(100% 0, 100% 100%, 0 100%)",
          }}
        />
        <IdentityCardHeader onSave={onSave} />
        <ImageArea
          onImageUpload={onImageUpload}
          onFileSelect={onFileSelect}
          fileInputRef={fileInputRef}
          isUploading={isUploading}
        />
        <div
          aria-hidden="true"
          className="flex items-center justify-between gap-1 border-y border-white/10 bg-black/15 px-3 py-1 text-[8px] tracking-wider text-muted-foreground"
        >
          <span className="font-mono">MIDNIGHT</span>
          <span className="font-mono">FICHA DE PERSONAGEM</span>
        </div>
        <IdentityCardContent />
      </div>
    </div>
  );
});
