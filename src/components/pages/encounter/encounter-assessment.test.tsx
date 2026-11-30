/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AssessmentView } from "@/modules/encounter-session-state/application/assessment-response";
import { EncounterAssessment } from "./encounter-assessment";

vi.mock("./encounter-assessment-client", () => ({
  requestEncounterAssessment: vi.fn(),
}));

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

const participants = [
  { id: "actor", ownerId: "player", label: "Aurora" },
  { id: "target", ownerId: "rival", label: "Fumaça" },
];
const scene = {
  encounterId: "city",
  participants,
  activeParticipantId: "actor",
  version: 8,
  active: true,
};
const pending = {
  status: "pending",
  assessmentId: "assessment",
  targetId: "target",
  outcome: "success",
  degree: 2,
  comparisons: [
    { id: "defense-esquiva", label: "Esquiva", own: 2, opponent: 6 },
    { id: "attack-close", label: "Ataque", own: 4, opponent: 5 },
  ],
} satisfies AssessmentView;
const published = {
  status: "published",
  assessmentId: "assessment",
  targetId: "target",
  report: {
    kind: "comparison",
    bonuses: [
      { id: "defense-esquiva", label: "Esquiva", relative: "higher", exact: 6 },
    ],
  },
} satisfies AssessmentView;

afterEach(cleanup);
function open() {
  fireEvent.click(
    screen.getByRole("button", { name: "Avaliação de oponente" }),
  );
}

describe("private Assessment encounter panel", () => {
  it("loads only when opened; player receives their published projection but no GM controls", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(published);
    render(
      <EncounterAssessment
        {...scene}
        viewerId="player"
        canReview={false}
        request={request}
      />,
    );
    expect(request).not.toHaveBeenCalled();
    open();
    expect(
      await screen.findByText("Ainda não há resultado privado compartilhado."),
    ).toBeTruthy();
    expect(request).toHaveBeenCalledWith("city", { actorId: "actor" });
    expect(screen.queryByRole("option", { name: "Fumaça" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Atualizar resultado" }),
    );
    expect(await screen.findByText("Maior que o seu · +6")).toBeTruthy();
    expect(screen.queryByText("Resultado secreto")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Rolar em segredo" }),
    ).toBeNull();
  });

  it("requires target and confirmed accurate perception, rolls exact version, and caps exact disclosures", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(published);
    render(
      <EncounterAssessment
        {...scene}
        viewerId="gm"
        canReview
        request={request}
      />,
    );
    open();
    fireEvent.change(await screen.findByLabelText("Oponente"), {
      target: { value: "target" },
    });
    fireEvent.change(screen.getByLabelText("Ataque 1"), {
      target: { value: "Corpo a corpo" },
    });
    fireEvent.change(screen.getByLabelText("Bônus próprio 1"), {
      target: { value: "0" },
    });
    fireEvent.change(screen.getByLabelText("Bônus do oponente 1"), {
      target: { value: "7" },
    });
    const roll = screen.getByRole("button", { name: "Rolar em segredo" });
    expect(roll).toHaveProperty("disabled", true);
    fireEvent.click(
      screen.getByLabelText("O personagem percebe o oponente com precisão."),
    );
    fireEvent.click(roll);
    expect(await screen.findByText("Resultado secreto")).toBeTruthy();
    expect(request.mock.calls[1]).toEqual([
      "city",
      {
        action: "roll",
        actorId: "actor",
        targetId: "target",
        expectedVersion: 8,
        accuratelyPerceived: true,
        attacks: [
          { id: "bonus-1", label: "Corpo a corpo", own: 0, opponent: 7 },
        ],
      },
    ]);
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Revelar valor de Esquiva" }),
    );
    expect(
      screen.getByRole("checkbox", { name: "Revelar valor de Ataque" }),
    ).toHaveProperty("disabled", true);
    fireEvent.click(
      screen.getByRole("button", { name: "Compartilhar com o jogador" }),
    );
    await screen.findByText("Maior que o seu · +6");
    expect(request.mock.calls[2][1]).toEqual({
      action: "publish",
      actorId: "actor",
      assessmentId: "assessment",
      exactBonusIds: ["defense-esquiva"],
      misdirection: [],
    });
  });

  it("ignores a late response for the previous participant", async () => {
    let finish: (value: AssessmentView) => void = () => {};
    const request = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<AssessmentView>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(null);
    render(
      <EncounterAssessment
        {...scene}
        viewerId="gm"
        canReview
        request={request}
      />,
    );
    open();
    fireEvent.change(screen.getByLabelText("Personagem que avalia"), {
      target: { value: "target" },
    });
    expect(
      await screen.findByText(
        "Só o personagem do turno pode fazer uma nova Avaliação.",
      ),
    ).toBeTruthy();
    finish(pending);
    await waitFor(() =>
      expect(screen.queryByText("Resultado secreto")).toBeNull(),
    );
  });
});
