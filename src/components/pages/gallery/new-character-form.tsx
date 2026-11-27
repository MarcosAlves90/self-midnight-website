"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/contexts/AdminContext";
import { useCharacterPersistence } from "@/hooks/use-character-persistence";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertCircle, ImagePlus, Loader2 } from "lucide-react";
import type { CharacterData } from "@/lib/types/character";
import { Label } from "@/components/ui/label";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { useCharacterUpload } from "@/hooks/use-character-upload";

const INITIAL_CHARACTER_NAME = "";

interface NewCharacterFormProps {
  onSuccess?: (characterId: string) => void;
  onCancel?: () => void;
}

export function NewCharacterForm({
  onSuccess,
  onCancel,
}: NewCharacterFormProps) {
  const router = useRouter();
  const { activeContextId } = useAdmin();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const field = useId();

  // Usamos activeContextId para garantir que a ficha seja criada no contexto correto (Admin ou Próprio)
  const { createCharacter, selectCharacter } =
    useCharacterPersistence(activeContextId);

  const [formData, setFormData] = useState({
    name: INITIAL_CHARACTER_NAME,
    heroName: "",
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const { uploadImage, uploading } = useCharacterUpload();

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleInputChange = (field: "name" | "heroName", value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setError(null);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!activeContextId) {
      setError(
        "Não foi possível identificar a conta. Recarregue a página e tente de novo.",
      );
      return;
    }

    if (!formData.name.trim()) {
      setError("Informe o nome do personagem.");
      return;
    }

    if (!formData.heroName.trim()) {
      setError("Informe um codinome.");
      return;
    }

    setIsLoading(true);

    try {
      let profileImage = "";

      if (imageFile) {
        const uploadedImage = await uploadImage(imageFile);
        if (!uploadedImage) {
          setError("Não foi possível enviar a imagem. Tente novamente.");
          return;
        }
        profileImage = uploadedImage.secure_url;
      }

      // Criar dados iniciais do personagem (Single Responsibility Principle)
      const newCharacterData: CharacterData = {
        userId: activeContextId,
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
        identity: {
          name: formData.name.trim(),
          heroName: formData.heroName.trim(),
          alternateIdentity: "",
          gender: "",
          age: "",
          height: "",
          weight: "",
          eyes: "",
          hair: "",
          groupAffiliation: "",
          baseOfOperations: "",
          powerOrigin: "",
          motivation: "",
          placeOfBirth: "",
          occupation: "",
          favoriteColor: "#1e3a8a",
          profileImage,
          imagePosition: 50,
          history: "",
          complications: [],
        },
        attributes: INITIAL_ATTRIBUTES.map((attr) => ({
          ...attr,
          value: attr.value,
        })),
        skills: INITIAL_SKILLS.map((skill) => ({
          ...skill,
          value: skill.value ?? 0,
          others: skill.others ?? 0,
        })),
        powers: [],
        advantages: [],
        status: {
          powerLevel: 10,
          extraPoints: 0,
          defenses: {
            apararPoints: 0,
            esquivaPoints: 0,
            fortitudePoints: 0,
            resistenciaPoints: 0,
            vontadePoints: 0,
            deslocamento: 8,
          },
        },
        customDescriptors: [],
      };

      // Criar personagem no repositório configurado (Firebase ou modo local)
      const characterId = await createCharacter(newCharacterData);

      // Sincronizar com o perfil do usuário alvo
      await selectCharacter(characterId);

      onSuccess?.(characterId);

      // Se não houver callback, redireciona para a visão individual
      if (!onSuccess) {
        router.push(`/dashboard/personagem/individual/${characterId}`);
      }
    } catch (err) {
      console.error("[NewCharacterForm] Erro ao criar:", err);
      setError(
        err instanceof Error ? err.message : "Não foi possível criar a ficha.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid min-w-0 gap-4">
      <div className="grid gap-2">
        <Label htmlFor={field + "-name"}>Nome do personagem</Label>
        <Input
          id={field + "-name"}
          value={formData.name}
          onChange={(event) => handleInputChange("name", event.target.value)}
          placeholder="Ex.: Ana Costa"
          required
          className="min-h-11"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={field + "-alias"}>Codinome</Label>
        <Input
          id={field + "-alias"}
          value={formData.heroName}
          onChange={(event) =>
            handleInputChange("heroName", event.target.value)
          }
          placeholder="Ex.: Sentinela"
          required
          className="min-h-11"
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border px-3 py-2">
        {imagePreview && (
          <div
            aria-hidden="true"
            className="size-11 shrink-0 rounded-md bg-cover bg-center"
            style={{ backgroundImage: 'url("' + imagePreview + '")' }}
          />
        )}
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 h-auto min-w-0 justify-start whitespace-normal text-left"
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading || uploading}
        >
          <ImagePlus aria-hidden="true" />
          {imagePreview ? "Trocar imagem" : "Adicionar imagem (opcional)"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageChange}
          hidden
        />
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 border-t pt-4">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isLoading || uploading}
            className="min-h-11"
          >
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={isLoading || uploading}
          className="min-h-11"
        >
          {isLoading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isLoading ? "Criando…" : "Criar ficha"}
        </Button>
      </div>
    </form>
  );
}
