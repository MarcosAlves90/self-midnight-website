"use client";

import React, { useRef, useCallback } from "react";
import { useIdentityContext } from "@/contexts/IdentityContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useCharacterUpload } from "@/hooks/use-character-upload";
import { IdentityCard } from "@/components/pages/individual/identity-card";
import {
  BiometricDataLazy,
  PersonalDataLazy,
  ConfidentialFileLazy,
  HistoryLazy,
  ComplicationsLazy,
} from "@/components/pages/individual/lazy-sections";
import { NoCharacterSelected } from "@/components/config/character";
import { PageHeading } from "@/components/ui/page-heading";
import { IndividualSkeleton } from "./individual-skeleton";

export default function Individual() {
  const { identity, updateIdentity } = useIdentityContext();
  const { selectedCharacter, isLoading: contextLoading } = useCharacter();
  const { isReady } = useCharacterSheet();
  const isLoading = contextLoading || (!!selectedCharacter && !isReady);
  const error =
    !selectedCharacter && !contextLoading ? "Nenhuma ficha selecionada" : null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const { uploadImage, uploading } = useCharacterUpload();

  const handleImageUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.currentTarget.value = "";
      try {
        const previous = identity.profileImage ?? null;
        const res = await uploadImage(file, previous);
        if (res) {
          updateIdentity("profileImage", res.secure_url);
        }
      } catch (err) {
        console.error("Falha no upload de imagem:", err);
      }
    },
    [uploadImage, updateIdentity, identity.profileImage],
  );

  const triggerImageUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleSaveImage = useCallback(async () => {
    if (!cardRef.current) return;
    try {
      const { captureElementAsPng } = await import("@/lib/image-utils");
      // Use idle-friendly capture helper
      const dataUrl = await captureElementAsPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "transparent",
        style: { transform: "none" },
        filter: (node: Node) => {
          if (node instanceof HTMLElement) {
            return !node.classList.contains("hide-on-capture");
          }
          return true;
        },
      });

      const link = document.createElement("a");
      link.download = "identity-card.png";
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Erro ao salvar imagem:", error);
    }
  }, []);

  if (isLoading) {
    return <IndividualSkeleton />;
  }

  if (error) {
    if (error === "Nenhuma ficha selecionada") {
      // Mostrar componente reutilizável quando não há ficha selecionada
      return <NoCharacterSelected />;
    }

    return (
      <div className="flex items-center justify-center p-8 text-red-500">
        {error}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6 pb-8">
      <PageHeading
        id="identity-heading"
        title="Identidade"
        description="Edite o retrato, os dados e a história do personagem."
      />
      <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="min-w-0">
          <div className="mx-auto w-full max-w-lg md:max-w-none lg:sticky lg:top-6">
            <IdentityCard
              cardRef={cardRef}
              fileInputRef={fileInputRef}
              onImageUpload={triggerImageUpload}
              onFileSelect={handleImageUpload}
              onSave={handleSaveImage}
              isUploading={uploading}
            />
          </div>
        </div>

        <div className="min-w-0">
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <div className="space-y-4">
              <BiometricDataLazy />
              <PersonalDataLazy />
            </div>

            <div className="space-y-4">
              <ConfidentialFileLazy />
            </div>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2 mt-4 items-start">
        <ComplicationsLazy />
        <HistoryLazy />
      </div>
    </div>
  );
}
