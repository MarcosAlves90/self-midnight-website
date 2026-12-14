// Server-side only; used by the Node route handlers.
import { createHash } from "node:crypto";

/** Opaque optimistic precondition, not an authorization credential. */
export function appearanceEditTag(owner: string, sheet: string, generation: string, version: number): string {
  const digest = createHash("sha256")
    .update(JSON.stringify(["appearance-edit-v1", owner, sheet, generation, version]))
    .digest("hex");
  return `"${digest}"`;
}

export const APPEARANCE_EDIT_TAG_PATTERN = /^"[a-f0-9]{64}"$/;
