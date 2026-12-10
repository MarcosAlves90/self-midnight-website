import type { EncounterEventCommand } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export async function applyEncounterPageEvent(
  command: EncounterEventCommand,
  hooks: {
    apply: (command: EncounterEventCommand) => Promise<EncounterDocument>;
    applying: (value: boolean) => void;
    error: (message: string | null) => void;
    accept: (updated: EncounterDocument) => void;
  },
): Promise<EncounterDocument | undefined> {
  hooks.applying(true);
  hooks.error(null);
  try {
    const updated = await hooks.apply(command);
    hooks.accept(updated);
    return updated;
  } catch (cause) {
    hooks.error(cause instanceof Error ? cause.message : "Não foi possível aplicar o evento.");
  } finally {
    hooks.applying(false);
  }
}
