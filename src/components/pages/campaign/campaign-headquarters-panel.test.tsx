// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import type { Campaign } from "@/modules/campaigns";
import type { CampaignHeadquarters } from "@/modules/campaigns/domain/headquarters";
import { CampaignHeadquartersPanel } from "./campaign-headquarters-panel";

const session = vi.hoisted(() => {
  // The shared Web Locks polyfill copies navigator without its prototype getters.
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
  }
  return { uid: "gm" };
});
vi.mock("@/lib/firebase-auth", () => ({
  getClientAuth: () => ({
    currentUser: {
      uid: session.uid,
      getIdToken: async () => "mock-token",
    },
  }),
}));

const date = new Date("2026-01-01T00:00:00Z");
const campaign: Campaign = {
  id: "campaign-hq",
  name: "Campanha",
  ownerUserId: "gm",
  members: [
    {
      userId: "gm",
      role: "administrator",
      joinedAt: date,
      characterIds: ["sheet"],
    },
    { userId: "player", role: "member", joinedAt: date, characterIds: [] },
  ],
  invitations: [],
  vehicleAssetIds: [],
  version: 1,
  createdAt: date,
  updatedAt: date,
};
const base: CampaignHeadquarters = {
  id: "a".repeat(64),
  name: "HQ Azul",
  size: "medium",
  toughness: 8,
  descriptions: ["Rádio HQ", "Segurança"],
  communicationsFeature: "Rádio HQ",
  ownerId: "gm",
  ownerJoinedAt: date.toISOString(),
  characterId: "sheet",
  assetId: "asset",
  access: [],
  active: true,
  generation: 1,
};
const sheet: CharacterDocument = {
  id: "sheet",
  userId: "gm",
  createdAt: date,
  updatedAt: date,
  version: 1,
  identity: {
    name: "Jordan",
    heroName: "Vórtice",
  } as CharacterDocument["identity"],
  attributes: [],
  skills: [],
  powers: [],
  advantages: [],
  defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
  status: { powerLevel: 10, extraPoints: 0 },
  customDescriptors: [],
  assets: [
    {
      id: "asset",
      kind: "equipment",
      name: "HQ Azul",
      pointCost: 4,
      profile: {
        kind: "headquarters",
        size: "medium",
        toughness: 8,
        features: base.descriptions,
      },
    },
  ],
};

function view(isAdministrator: boolean) {
  session.uid = isAdministrator ? "gm" : "player";
  render(
    <CampaignHeadquartersPanel
      campaign={campaign}
      actorId={session.uid}
      isAdministrator={isAdministrator}
      characters={[sheet]}
      memberLabel={(id) => id}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("campaign Headquarters panel", () => {
  it("makes Communications opt-in and sends explicit GM grants", async () => {
    const fetcher = vi.fn(async () => Response.json({ bases: [base] }));
    vi.stubGlobal("fetch", fetcher);
    view(true);

    const select = screen.getByLabelText("Headquarters da sua ficha vinculada");
    fireEvent.change(select, {
      target: { value: JSON.stringify(["sheet", "asset"]) },
    });
    const feature = screen.getByLabelText(
      "Confirmar uma Feature comprada como Comunicações",
    ) as HTMLSelectElement;
    expect(feature.value).toBe("");
    fireEvent.change(feature, { target: { value: "Rádio HQ" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Salvar vínculo da base" }),
    );
    expect(
      await screen.findByText("Segurança: descritiva, sem efeito automático"),
    ).toBeTruthy();
    expect(fetcher.mock.calls[0]).toMatchObject([
      "/api/campaigns/campaign-hq/headquarters",
      {
        method: "POST",
        body: JSON.stringify({
          type: "link",
          characterId: "sheet",
          assetId: "asset",
          communicationsFeature: "Rádio HQ",
        }),
      },
    ]);
    fireEvent.change(screen.getByLabelText("Gerenciar acesso de jogador"), {
      target: { value: "player" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conceder acesso" }));
    await waitFor(() =>
      expect(fetcher.mock.calls[2]).toMatchObject([
        "/api/campaigns/campaign-hq/headquarters",
        {
          method: "POST",
          body: JSON.stringify({
            type: "grant",
            baseId: base.id,
            userId: "player",
          }),
        },
      ]),
    );
  });

  it("lets a player with access load the persisted team channel without exposing GM controls", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        bases: [base],
        transmissions: [
          {
            id: "tx-1",
            type: "communications",
            senderId: "gm",
            text: "Posição confirmada.",
            createdAt: date.toISOString(),
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    view(false);
    expect(
      screen.queryByText("Vincular ou configurar uma base sua"),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Carregar bases" }));
    fireEvent.change(await screen.findByLabelText("Abrir base disponível"), {
      target: { value: base.id },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Carregar transmissões" }),
    );
    expect(await screen.findByText("Posição confirmada.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Conceder acesso" }),
    ).toBeNull();
  });
});
