/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EncounterComplicationProposals } from "./encounter-complication-proposals";
import type { ComplicationProposal } from "@/modules/encounter-session-state/application/complication-proposals";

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

const existing: ComplicationProposal = {
  id: "proposal-one",
  participantId: "hero",
  participantLabel: "Hero",
  complicationId: "duty",
  complicationName: "Dever",
  complicationDescription: "Protege a vizinhança.",
  context: "Ajudou os civis.",
  proposerId: "player",
  proposedAt: "2026-11-26T00:00:00.000Z",
  status: "pending",
};
afterEach(cleanup);

describe("encounter complication proposal controls", () => {
  it("submits a proposal without exposing GM controls or promising a reward", async () => {
    const load = vi.fn(async () => ({
      canReview: false,
      targets: [
        {
          participantId: "hero",
          label: "Hero",
          complications: [
            { id: "duty", name: "Dever", description: "Protege a vizinhança." },
          ],
        },
      ],
      proposals: [],
    }));
    const apply = vi
      .fn()
      .mockImplementationOnce(async () => {
        throw new Error("Repita o envio.");
      })
      .mockImplementationOnce(async ({ id }) => ({ ...existing, id }));
    render(<EncounterComplicationProposals load={load} apply={apply} />);
    fireEvent.change(await screen.findByLabelText("Seu personagem"), {
      target: { value: "hero" },
    });
    fireEvent.change(screen.getByLabelText("Complicação da ficha"), {
      target: { value: "duty" },
    });
    fireEvent.change(screen.getByLabelText("O que aconteceu na cena?"), {
      target: { value: existing.context },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar sugestão" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Enviar sugestão" }));
    expect(await screen.findByText("Aguardando o mestre")).toBeTruthy();
    expect(apply.mock.calls[0][0]).toMatchObject({
      action: "propose",
      participantId: "hero",
      complicationId: "duty",
      context: existing.context,
    });
    expect(apply.mock.calls[1][0]).toEqual(apply.mock.calls[0][0]);
    expect(
      screen.queryByRole("button", { name: /Confirmar e conceder/ }),
    ).toBeNull();
  });

  it("allows the GM to confirm with a recorded decision and renders the new status", async () => {
    const load = vi.fn(async () => ({
      canReview: true,
      targets: [],
      proposals: [existing],
    }));
    const apply = vi.fn(
      async (): Promise<ComplicationProposal> => ({
        ...existing,
        status: "confirmed",
        reason: "Mudou a cena.",
        reviewerId: "gm",
        reviewedAt: existing.proposedAt,
      }),
    );
    render(<EncounterComplicationProposals load={load} apply={apply} />);
    const reason = await screen.findByLabelText("Justificativa da decisão");
    const button = screen.getByRole("button", { name: /Confirmar e conceder/ });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.change(reason, { target: { value: "Mudou a cena." } });
    fireEvent.click(button);
    expect(await screen.findByText("Confirmada · 1 Hero Point")).toBeTruthy();
    expect(apply).toHaveBeenCalledWith({
      action: "review",
      id: existing.id,
      decision: "confirmed",
      reason: "Mudou a cena.",
    });
    expect(screen.queryByRole("button", { name: "Recusar" })).toBeNull();
  });
});
