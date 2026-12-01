"use client";

import { Textarea } from "@/components/ui/textarea";
import { memo, useMemo, useState } from "react";
import { BookOpen, Tag, Sliders } from "lucide-react";
import { PowerImageUpload } from "./power-image-upload";

interface HubGlobalConfigProps {
  selectedDescriptors: string[];
  onToggleDescriptor: (d: string) => void;
  notes: string;
  onNotesChange: (n: string) => void;
  customDescriptors: string[];
  image?: { url: string; publicId: string };
  onImageChange: (image: { url: string; publicId: string } | undefined) => void;
  pendingImageFile?: File;
  onPendingImageChange: (file: File | undefined) => void;
}

export const HubGlobalConfig = memo(
  ({
    selectedDescriptors,
    onToggleDescriptor,
    notes,
    onNotesChange,
    customDescriptors,
    image,
    onImageChange,
    pendingImageFile,
    onPendingImageChange,
  }: HubGlobalConfigProps) => {
    const [showAdvanced, setShowAdvanced] = useState(false);

    const descriptorSummary = useMemo(() => {
      if (selectedDescriptors.length === 0)
        return "Nenhum descritor selecionado.";
      if (selectedDescriptors.length <= 3)
        return selectedDescriptors.join(", ");
      return `${selectedDescriptors.slice(0, 3).join(", ")} +${
        selectedDescriptors.length - 3
      }`;
    }, [selectedDescriptors]);

    return (
      <section className="border border-white/5 bg-muted/20 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-zinc-400">
              <Sliders className="h-3.5 w-3.5" />
              Identidade do Poder
            </div>
            <p className="text-[11px] text-zinc-500">
              Configure imagem, descritores e notas de narrativa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="text-[10px] font-bold uppercase tracking-widest text-blue-400 hover:text-blue-300 transition-colors"
          >
            {showAdvanced ? "Ocultar detalhes" : "Detalhes avançados"}
          </button>
        </div>

        <PowerImageUpload
          image={image}
          onImageChange={onImageChange}
          pendingImageFile={pendingImageFile}
          onPendingImageChange={onPendingImageChange}
        />

        {!showAdvanced && (
          <div className="text-[11px] text-zinc-500">
            <span className="font-bold text-zinc-400">Descritores:</span>{" "}
            {descriptorSummary}
          </div>
        )}

        {showAdvanced && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                <Tag className="h-3 w-3" /> Descritores Narrativos
              </label>
              <div className="flex flex-wrap gap-1.5">
                {customDescriptors.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onToggleDescriptor(d)}
                    className={`px-3 py-1 text-[10px] font-bold border transition-all ${
                      selectedDescriptors.includes(d)
                        ? "bg-blue-500/20 border-blue-500 text-blue-300 shadow-sm"
                        : "bg-white/5 border-white/10 text-zinc-500 hover:border-white/30"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                <BookOpen className="h-3 w-3" /> Notas de Execução
              </label>
              <Textarea
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="Instruções adicionais ou flavor text..."
                className="w-full bg-muted/40 border border-white/10 p-3 text-[12px] min-h-[80px] resize-none focus:border-blue-500/30 focus:ring-1 focus:ring-blue-500/20 transition-colors"
              />
            </div>
          </div>
        )}
      </section>
    );
  },
);

HubGlobalConfig.displayName = "HubGlobalConfig";
