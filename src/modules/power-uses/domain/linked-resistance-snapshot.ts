import type { CheckModifier } from "@/modules/check-resolution";
import type { SessionState } from "@/modules/session-state";

/** Server-built view of one Linked save. Apply consequences to the live
 * session; read defense from the moment of the shared hit. Temporary
 * modifiers have already been consumed once by the compound resolver. */
export interface LinkedResistanceSnapshot {
  defenseSession: SessionState;
  temporaryModifiers: readonly CheckModifier[];
}
