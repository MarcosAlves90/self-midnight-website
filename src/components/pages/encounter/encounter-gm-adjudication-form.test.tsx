// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterGmAdjudicationAction } from "./encounter-live-console";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: navigator.userAgent ?? "Vitest" },
    configurable: true,
  });
});

afterEach(cleanup);

it("submits the GM's actual checked or unchecked approval with the adjudication", () => {
  const { encounter: state, session } = disarmFixture();
  const encounter: EncounterDocument = {
    id: state.id,
    state,
    session,
    status: "active",
    version: 4,
    title: "Teste",
    adminId: "gm",
    participantUserIds: ["actor", "holder"],
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  const onApplyEvent = vi.fn();
  render(
    <EncounterGmAdjudicationAction
      encounter={encounter}
      selectedParticipantId="actor"
      onApplyEvent={onApplyEvent}
    />,
  );
  const inputs = {
    Perícia: "ESPECIALIDADE",
    Especialização: "Direito",
    "Contexto da tarefa": "Interpretar a regra local",
    "Resumo do resultado": "Encontrou o parágrafo",
    "Decisão do GM": "Confirmado",
  };
  for (const [name, value] of Object.entries(inputs)) {
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  }
  const approval = screen.getByRole("checkbox", { name: "Aprovado pelo GM" });
  const submit = screen.getByRole("button", { name: "Aplicar" });
  const expected = {
    type: "gm-adjudicate-skill-check",
    participantId: "actor",
    skillId: "ESPECIALIDADE",
    specialization: "Direito",
    taskContext: inputs["Contexto da tarefa"],
    resultSummary: inputs["Resumo do resultado"],
    gmDecision: inputs["Decisão do GM"],
  };
  fireEvent.click(submit);
  expect(onApplyEvent).toHaveBeenLastCalledWith({
    ...expected,
    gmApproved: false,
  });

  fireEvent.click(approval);
  expect(approval.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(submit);
  expect(onApplyEvent).toHaveBeenLastCalledWith({
    ...expected,
    gmApproved: true,
  });

  fireEvent.click(approval);
  fireEvent.click(submit);
  expect(onApplyEvent).toHaveBeenLastCalledWith({
    ...expected,
    gmApproved: false,
  });
  expect(onApplyEvent).toHaveBeenCalledTimes(3);
});
