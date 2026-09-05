function normalizeDescriptor(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function matchesPowerDescriptors(
  sourceDescriptors: readonly string[],
  targetDescriptors: readonly string[] | undefined,
): boolean {
  if (targetDescriptors === undefined) return true;
  if (sourceDescriptors.length === 0 || targetDescriptors.length === 0) {
    return sourceDescriptors.length === targetDescriptors.length;
  }

  const normalizedSource = new Set(sourceDescriptors.map(normalizeDescriptor));
  return targetDescriptors.some((descriptor) =>
    normalizedSource.has(normalizeDescriptor(descriptor)),
  );
}
