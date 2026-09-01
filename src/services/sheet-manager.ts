export class SheetManager {
  /**
   * Consolida dirty fields com base nas mudanças detectadas.
   */
  static getNewDirtyFields(
    currentDirty: Set<string>,
    updates: Record<string, unknown>,
    prefix: string = "",
  ): Set<string> {
    const next = new Set(currentDirty);
    Object.keys(updates).forEach((k) => {
      const path = prefix ? `${prefix}.${k}` : k;
      next.add(path);

      const val = updates[k];
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.keys(val).forEach((subK) => next.add(`${path}.${subK}`));
      }
    });
    return next;
  }
}
