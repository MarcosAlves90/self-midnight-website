export function canReuseSelectedCharacter(
  selectedCharacterId: string | null | undefined,
  selectedCharacterUserId: string | null | undefined,
  characterId: string,
  activeContextId: string | null | undefined,
) {
  return Boolean(
    selectedCharacterId &&
    selectedCharacterUserId &&
    activeContextId &&
    selectedCharacterId === characterId &&
    selectedCharacterUserId === activeContextId,
  );
}
