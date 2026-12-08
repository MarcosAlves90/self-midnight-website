// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { SheetQuicknessOption } from "@/modules/power-uses/domain/quickness-sheet-profile";
import { QuicknessTaskFields } from "./quickness-task-fields";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});

afterEach(cleanup);

const purchased: SheetQuicknessOption = {
  powerId: "speed-reader", label: "Speed reader", effectiveRank: 7,
  scope: { kind: "type", type: "mental" },
};

function select(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it("takes the baseline and routine status from the caller, not a custom bonus", () => {
  const { rerender } = render(<QuicknessTaskFields options={[purchased]} routineEligible movement={false} />);
  select("Poder usado", purchased.powerId);
  select("Tipo de tarefa", "mental");
  expect(screen.queryByRole("status")).toBeNull();
  select("Duração normal", "9");
  expect(screen.getByRole("status").textContent).toContain("Confirme que a tarefa");
  const attest = () => fireEvent.click(screen.getByRole("checkbox", { name: /mestre confirmou/ }));
  attest();
  expect(screen.getByRole("status").textContent).toContain("30 s");
  select("Tipo de tarefa", "physical");
  attest();
  expect(screen.getByRole("status").textContent).toContain("não está no escopo");
  select("Tipo de tarefa", "mental");
  attest();
  select("Duração normal", "30");
  expect(screen.getByRole("status").textContent).toContain("1,5 ano");
  select("Duração normal", "4");
  expect(screen.getByRole("status").textContent).toContain("mestre pode tratar como ação livre");
  rerender(<QuicknessTaskFields options={[purchased]} routineEligible={false} movement={false} />);
  expect(screen.getByRole("status").textContent).toContain("não pode ser rotineiro");
  rerender(<QuicknessTaskFields options={[purchased]} routineEligible movement />);
  expect(screen.getByRole("status").textContent).toContain("não acelera deslocamento");
});
