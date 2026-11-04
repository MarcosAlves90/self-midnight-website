import { afterEach, describe, expect, it, vi } from "vitest";
import type { Power } from "@/modules/powers/domain/types";

const { firebaseModuleLoaded } = vi.hoisted(() => ({
  firebaseModuleLoaded: vi.fn(),
}));

vi.mock("@/lib/firebase", () => {
  firebaseModuleLoaded();
  throw new Error("Firebase must not load in local mode");
});

const localPower: Power = {
  id: "local-power",
  name: "Poder Local",
  rank: 1,
  descriptors: [],
  modifiers: [],
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  firebaseModuleLoaded.mockClear();
});

describe("PowerService local mode", () => {
  it("saves without importing Firebase when development has no Firebase env", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_LOCAL_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "");
    vi.resetModules();

    const { PowerService } = await import("./power-service");

    await expect(
      PowerService.savePowerToLibrary("local-user", localPower),
    ).resolves.toEqual({ success: true, powerId: "local-power" });
    expect(firebaseModuleLoaded).not.toHaveBeenCalled();
  });
});
