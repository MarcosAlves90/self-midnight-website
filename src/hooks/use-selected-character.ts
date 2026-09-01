import { useCharacter } from "@/contexts/CharacterContext";

/** Retorna a ficha selecionada e um erro explícito quando não há seleção. */
export function useSelectedCharacter() {
  const { selectedCharacter, isLoading } = useCharacter();

  return {
    character: selectedCharacter,
    isLoading,
    error:
      !selectedCharacter && !isLoading ? "Nenhuma ficha selecionada" : null,
  };
}
