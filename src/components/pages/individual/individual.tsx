"use client";

import React, { useRef, useCallback, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "@/lib/toast";
import { IdentityExportCard } from "./identity-card/identity-export-card";
import { useIdentityContext } from "@/contexts/IdentityContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useCharacterUpload } from "@/hooks/use-character-upload";
import { IdentityCard } from "@/components/pages/individual/identity-card";
import { IdentityNameField } from "./identity-card/identity-card-content";
import { IdentityPortraitControls } from "./identity-card/identity-portrait-controls";
import {
  BiometricDataLazy,
  PersonalDataLazy,
  ConfidentialFileLazy,
  HistoryLazy,
  ComplicationsLazy,
} from "@/components/pages/individual/lazy-sections";
import { NoCharacterSelected } from "@/components/config/character";
import { PageHeading } from "@/components/ui/page-heading";
import { IdentityLayout } from "./identity-layout";
import { IndividualSkeleton } from "./individual-skeleton";

export default function Individual() {
  const { identity, updateIdentity } = useIdentityContext();
  const { selectedCharacter, isLoading: contextLoading } = useCharacter();
  const { isReady, state: sheetState } = useCharacterSheet();
  const powerLevel = sheetState?.status.powerLevel ?? 0;
  const isLoading = contextLoading || (!!selectedCharacter && !isReady);
  const error =
    !selectedCharacter && !contextLoading ? "Nenhuma ficha selecionada" : null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportCardRef = useRef<HTMLElement>(null);
  const exportInProgress = useRef(false);
  const [exportCard, setExportCard] = useState<{
    identity: typeof identity;
    powerLevel: number;
  } | null>(null);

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
    if (exportInProgress.current) return;
    exportInProgress.current = true;
    try {
      flushSync(() => setExportCard({ identity, powerLevel }));
      const card = exportCardRef.current;
      if (!card) throw new Error("Cartão indisponível");
      await card.querySelector("img")?.decode();
      const { captureElementAsPng } = await import("@/lib/image-utils");
      const dataUrl = await captureElementAsPng(card, { pixelRatio: 2 });

      const link = document.createElement("a");
      link.download = "identity-card.png";
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Erro ao salvar imagem:", error);
      toast.error("Não foi possível baixar o cartão. Tente novamente.");
    } finally {
      setExportCard(null);
      exportInProgress.current = false;
    }
  }, [identity, powerLevel]);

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
      <IdentityLayout
        portrait={<IdentityCard />}
        personal={
          <PersonalDataLazy
            nameFields={
              <>
                <IdentityNameField field="heroName" label="Codinome" example="Ex.: Sentinela" />
                <IdentityNameField field="name" label="Nome civil" example="Ex.: Ana Costa" />
              </>
            }
            portraitControls={
              <IdentityPortraitControls
                fileInputRef={fileInputRef}
                onImageUpload={triggerImageUpload}
                onFileSelect={handleImageUpload}
                onSave={handleSaveImage}
                isUploading={uploading}
              />
            }
          />
        }
        biometrics={<BiometricDataLazy />}
        origin={<ConfidentialFileLazy />}
        history={<HistoryLazy />}
        complications={<ComplicationsLazy />}
      />
      {exportCard && (
        <IdentityExportCard {...exportCard} cardRef={exportCardRef} />
      )}
    </div>
  );
}
