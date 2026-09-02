import { describe, expect, it, vi } from "vitest";
import type { CharacterImportPlan } from "@/lib/character-exchange";

vi.mock("react", () => ({
  useCallback: <T>(callback: T) => callback,
  useEffect: () => undefined,
  useRef: <T>(initial: T) => ({ current: initial }),
}));

import { useCharacterPersistence } from "./use-character-persistence";

const plan: CharacterImportPlan = {
  folders: [],
  characters: [],
};

describe("useCharacterPersistence import boundary", () => {
  it("rejects an import without an authenticated user", async () => {
    const persistence = useCharacterPersistence(null);

    await expect(persistence.importCharacterPack(plan)).rejects.toThrow(
      "Usuário não autenticado",
    );
  });
});
