/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InventionView } from "@/modules/encounter-session-state/application/invention-response";
import { EncounterInvention } from "./encounter-invention";

vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});
vi.mock("./encounter-invention-client", () => ({
  requestEncounterInvention: vi.fn(),
}));
afterEach(cleanup);

const props = {
  encounterId: "city",
  started: true,
  active: true,
  round: 9,
  version: 12,
  participants: [{ id: "hero", ownerId: "player", label: "Aurora" }],
};
const project = {
  id: "fictional",
  recipe: { id: "power", label: "Barreira de névoa", auditedPowerPointCost: 3 },
  phase: "working",
  method: "ritualista",
  work: { unit: "rounds", amount: 3 },
  step: "jury-rig",
} as const;
const offer: InventionView = {
  stage: "rush-offer",
  project,
  canAcceptRenew: false,
  canAcceptRush: true,
  thisScene: false,
};

function open() {
  fireEvent.click(screen.getByRole("button", { name: "Invenções e rituais" }));
}

describe("encounter inventions and rituals", () => {
  it("lets the GM offer a real library recipe without charging the owner", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        invention: null,
        options: {
          methods: ["ritualista"],
          recipes: [
            {
              id: "power",
              name: "Barreira de névoa",
              source: "gm-library",
              attackBonuses: [{ effectId: "dano", label: "Dano" }],
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        invention: {
          ...offer,
          ruling: {
            flaw: false,
            mayHaveMishap: false,
            clockStart: 0,
            difficulty: 18,
          },
        },
      });
    render(
      <EncounterInvention
        {...props}
        viewerId="gm"
        canReview
        request={request}
      />,
    );
    expect(request).not.toHaveBeenCalled();
    open();
    fireEvent.change(await screen.findByLabelText("Configuração de poder"), {
      target: { value: "gm-library:power" },
    });
    expect(
      screen.getByRole("button", { name: "Começar preparação" }),
    ).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Bônus de ataque: Dano"), {
      target: { value: "0" },
    });
    fireEvent.click(
      screen.getByLabelText(
        "Improvisar nesta cena (o jogador decide se gasta 1 Hero Point)",
      ),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Oferecer improvisação" }),
    );
    await screen.findByText(
      "A proposta de improvisação aguarda autorização do jogador.",
    );
    expect(request.mock.calls[1]).toEqual([
      "city",
      {
        action: "approve-rush",
        actorId: "hero",
        expectedVersion: 12,
        clock: 9,
        method: "ritualista",
        source: "gm-library",
        powerId: "power",
        approvedAttackBonuses: { dano: 0 },
      },
    ]);
    expect(
      screen.queryByRole("button", { name: "Improvisar por 1 Hero Point" }),
    ).toBeNull();
  });

  it("requires a deliberate click by the linked owner and keeps GM details hidden", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({ invention: offer })
      .mockResolvedValueOnce({
        invention: { ...offer, stage: "active", canAcceptRush: false },
      });
    render(
      <EncounterInvention
        {...props}
        viewerId="player"
        canReview={false}
        request={request}
      />,
    );
    open();
    const button = await screen.findByRole("button", {
      name: "Improvisar por 1 Hero Point",
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("city", {
      actorId: "hero",
      includeOptions: false,
    });
    expect(screen.queryByText(/possível contratempo/)).toBeNull();
    fireEvent.click(button);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Improvisar por 1 Hero Point" }),
      ).toBeNull(),
    );
    expect(request.mock.calls[1]).toEqual([
      "city",
      {
        action: "accept-rush",
        actorId: "hero",
        expectedVersion: 12,
        projectId: "fictional",
      },
    ]);
  });

  it("does not allow the GM to settle the roll before the real round deadline", async () => {
    const request = vi
      .fn()
      .mockResolvedValue({
        invention: {
          ...offer,
          stage: "active",
          canAcceptRush: false,
          ruling: {
            flaw: false,
            mayHaveMishap: false,
            clockStart: 8,
            difficulty: 18,
          },
        },
      });
    const { rerender } = render(
      <EncounterInvention
        {...props}
        viewerId="gm"
        canReview
        request={request}
      />,
    );
    open();
    const complete = await screen.findByRole("button", {
      name: "Concluir etapa e testar",
    });
    expect(complete).toHaveProperty("disabled", true);
    rerender(
      <EncounterInvention
        {...props}
        round={11}
        version={13}
        viewerId="gm"
        canReview
        request={request}
      />,
    );
    expect(complete).toHaveProperty("disabled", false);
    fireEvent.click(complete);
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith("city", {
        action: "complete",
        actorId: "hero",
        expectedVersion: 13,
        projectId: "fictional",
        clock: 11,
        rollMode: "rolled",
      }),
    );
    expect(screen.queryByLabelText("Tipo de teste")).toBeNull();
  });
});
