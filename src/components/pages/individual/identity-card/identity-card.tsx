import React from "react";
import { Card } from "@/components/ui/card";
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

  return (
    <Card
      ref={cardRef}
      className="min-w-0 gap-0 overflow-hidden py-0"
      role="region"
      aria-label="Cartão do personagem"
    >
      <div
        aria-hidden="true"
        className="h-1"
        style={{ backgroundColor: favoriteColor }}
      />
      <IdentityCardHeader onSave={onSave} />
      <ImageArea
        onImageUpload={onImageUpload}
        onFileSelect={onFileSelect}
        fileInputRef={fileInputRef}
        isUploading={isUploading}
      />
      <IdentityCardContent />
    </Card>
  );
});
