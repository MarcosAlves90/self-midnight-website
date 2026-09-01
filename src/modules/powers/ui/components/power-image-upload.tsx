"use client";

import { useCallback, useRef } from "react";
import {
  Upload,
  Image as ImageIcon,
  Check,
  AlignVerticalSpaceAround,
  ArrowUpToLine,
  ArrowDownToLine,
  MoveHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
      <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-2">
        <ImageIcon className="h-3 w-3" /> Imagem de Capa
      </label>

      <div className="relative group space-y-2">
        {hasImage ? (
          <>
            <div
              className={`flex items-center justify-between h-11 px-3 border animate-in fade-in zoom-in-95 duration-200 ${
                pendingImageFile
                  ? "border-blue-500/30 bg-blue-500/5"
                  : "border-emerald-500/30 bg-emerald-500/5"
              }`}
            >
              <div className="flex items-center gap-2">
                <div
                  className={`h-6 w-6 flex items-center justify-center ${
                    pendingImageFile ? "bg-blue-500/20" : "bg-emerald-500/20"
                  }`}
                >
                  {pendingImageFile ? (
                    <Upload className="h-3 w-3 text-blue-500" />
                  ) : (
                    <Check className="h-3 w-3 text-emerald-500" />
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-widest ${
                    pendingImageFile
                      ? "text-blue-500/80"
                      : "text-emerald-500/80"
                  }`}
                >
                  {pendingImageFile
                    ? "Arquivo Selecionado"
                    : "Imagem Carregada"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className={`h-7 px-2 text-[9px] font-bold uppercase ${
                    pendingImageFile
                      ? "hover:bg-blue-500/10 text-blue-600"
                      : "hover:bg-emerald-500/10 text-emerald-600"
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Trocar
                </Button>
                <div className="w-px h-3 bg-white/10" />
                <Button
                  variant="ghost"
                  className="h-7 px-2 text-[9px] font-bold uppercase hover:bg-red-500/10 text-red-500"
                  onClick={removeImage}
                >
                  Remover
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1.5 bg-white/5 border border-white/10">
              <span className="text-[9px] text-zinc-500 uppercase font-black tracking-widest px-2 mr-1">
                Foco Visual:
              </span>
              <Button
                variant="ghost"
                type="button"
                className={`h-7 px-2 rounded-none ${currentPosition === "top" ? "bg-zinc-700/50 text-white" : "text-zinc-500"}`}
                onClick={() => setPosition("top")}
                title="Cima"
              >
                <ArrowUpToLine className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                type="button"
                className={`h-7 px-2 rounded-none ${currentPosition === "center" ? "bg-zinc-700/50 text-white" : "text-zinc-500"}`}
                onClick={() => setPosition("center")}
                title="Centro"
              >
                <AlignVerticalSpaceAround className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                type="button"
                className={`h-7 px-2 rounded-none ${currentPosition === "bottom" ? "bg-zinc-700/50 text-white" : "text-zinc-500"}`}
                onClick={() => setPosition("bottom")}
                title="Baixo"
              >
                <ArrowDownToLine className="h-3 w-3" />
              </Button>
              <div className="w-px h-4 bg-white/10 mx-1" />
              <Button
                variant="ghost"
                type="button"
                className={`h-7 px-2 rounded-none ${currentPosition === "left" ? "bg-zinc-700/50 text-white" : "text-zinc-500"}`}
                onClick={() => setPosition("left")}
                title="Esquerda"
              >
                <MoveHorizontal className="h-3 w-3 -scale-x-100" />
              </Button>
              <Button
                variant="ghost"
                type="button"
                className={`h-7 px-2 rounded-none ${currentPosition === "right" ? "bg-zinc-700/50 text-white" : "text-zinc-500"}`}
                onClick={() => setPosition("right")}
                title="Direita"
              >
                <MoveHorizontal className="h-3 w-3" />
              </Button>
            </div>
          </>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="h-11 border border-dashed border-white/10 bg-muted/20 flex items-center px-3 gap-3 cursor-pointer hover:bg-muted/30 hover:border-blue-500/30 transition-all group"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-500 group-hover:text-blue-500" />
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest group-hover:text-zinc-300">
              Adicionar Imagem de Capa
            </span>
            <span className="text-[9px] text-zinc-600 ml-auto">Máx 2MB</span>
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
    </div>
  );
}
