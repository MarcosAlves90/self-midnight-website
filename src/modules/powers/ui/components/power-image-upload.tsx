"use client";

import { useCallback, useId, useRef } from "react";
import { Image as ImageIcon, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { toast } from "@/lib/toast";
import type { PowerImage } from "@/modules/powers/domain/types";

interface PowerImageUploadProps {
  image?: PowerImage;
  onImageChange: (image: PowerImage | undefined) => void;
  pendingImageFile?: File;
  onPendingImageChange: (file: File | undefined) => void;
}

export function PowerImageUpload({
  image,
  onImageChange,
  pendingImageFile,
  onPendingImageChange,
}: PowerImageUploadProps) {
  const cropId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelectFile = useCallback(
    (file: File) => {
      // Validações básicas
      if (!file.type.startsWith("image/")) {
        toast.error("Por favor, selecione uma imagem.");
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        // 2MB limit
        toast.error("Imagem muito grande. Limite de 2MB.");
        return;
      }

      onPendingImageChange(file);
    },
    [onPendingImageChange],
  );

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) handleSelectFile(file);
  };

  const removeImage = () => {
    onImageChange(undefined);
    onPendingImageChange(undefined);
  };

  const setPosition = (pos: NonNullable<PowerImage["position"]>) => {
    if (image) {
      onImageChange({ ...image, position: pos });
    } else if (pendingImageFile) {
      // Create a dummy image state just to hold position until upload
      onImageChange({ url: "", publicId: "pending", position: pos });
    }
  };

  const hasImage = !!image || !!pendingImageFile;
  const currentPosition = image?.position || "center";

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-sm font-medium">
        <ImageIcon
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />{" "}
        Imagem de capa
      </p>
      {hasImage ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
            <p
              className="min-w-0 wrap-anywhere px-1 text-sm text-muted-foreground"
              role="status"
            >
              {pendingImageFile
                ? `Selecionada: ${pendingImageFile.name}`
                : "Imagem carregada"}
            </p>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                variant="outline"
                size="toolbar"
                onClick={() => fileInputRef.current?.click()}
              >
                Trocar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="toolbar"
                onClick={removeImage}
              >
                Remover
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={cropId}>Foco da imagem</Label>
            <NativeSelect
              id={cropId}
              className="h-11 w-full text-base sm:text-sm"
              value={currentPosition}
              onChange={(event) =>
                setPosition(
                  event.target.value as NonNullable<PowerImage["position"]>,
                )
              }
            >
              <NativeSelectOption value="center">Centro</NativeSelectOption>
              <NativeSelectOption value="top">
                Parte superior
              </NativeSelectOption>
              <NativeSelectOption value="bottom">
                Parte inferior
              </NativeSelectOption>
              <NativeSelectOption value="left">Esquerda</NativeSelectOption>
              <NativeSelectOption value="right">Direita</NativeSelectOption>
            </NativeSelect>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload aria-hidden="true" /> Adicionar imagem de capa
          </Button>
          <span className="text-xs text-muted-foreground">Até 2 MB</span>
        </div>
      )}
      <input
        type="file"
        className="hidden"
        ref={fileInputRef}
        onChange={onFileChange}
        accept="image/*"
      />
    </div>
  );
}
