import React from "react";
import { IdentityCardFrame, IdentityCardLegend } from "./identity-card-frame";
import { useIdentityField } from "@/hooks/use-identity-field";
import { IdentityCardHeader } from "./identity-card-header";
import { ImageArea } from "./image-area";
import { IdentityCardContent } from "./identity-card-content";

interface IdentityCardContainerProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onImageUpload: () => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSave: () => void;
  isUploading?: boolean;
}

export const IdentityCard = React.memo(function IdentityCard({
  fileInputRef,
  onImageUpload,
  onFileSelect,
  onSave,
  isUploading,
}: IdentityCardContainerProps) {
  const favoriteColor = useIdentityField("favoriteColor") || "#1e3a8a";

  return (
    <IdentityCardFrame
      favoriteColor={favoriteColor}
      role="region"
      aria-label="Cartão do personagem"
    >
      <IdentityCardHeader onSave={onSave} />
      <ImageArea
        onImageUpload={onImageUpload}
        onFileSelect={onFileSelect}
        fileInputRef={fileInputRef}
        isUploading={isUploading}
      />
      <IdentityCardLegend />
      <IdentityCardContent />
    </IdentityCardFrame>
  );
});
