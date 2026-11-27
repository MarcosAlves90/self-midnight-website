// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getAdvantageDefinition, type AdvantageInstance } from "@/modules/advantages";
import AdvantageCard from "./advantage-card";

vi.hoisted(() => {
  // The shared Web Locks shim replaces Navigator with a plain object.
  // React DOM requires userAgent when loading in a browser environment.
  Object.defineProperty(navigator, "userAgent", {
    value: "jsdom",
    configurable: true,
  });
});

afterEach(cleanup);

function Example({ isEditMode }: { isEditMode: boolean }) {
  const [advantage, setAdvantage] = useState<AdvantageInstance>({
    id: "languages",
    advantageId: "linguista",
    ranks: 2,
    notes: "Notas antigas de idiomas legados",
  });
  return (
    <AdvantageCard
      advantage={advantage}
      skills={[]}
      definition={getAdvantageDefinition("linguista")}
      violations={[]}
      isEditMode={isEditMode}
      rankLimit={undefined}
      onRanksChange={(ranks) => setAdvantage({ ...advantage, ranks })}
      onNotesChange={() => {}}
      onMasteredSkillIdsChange={() => {}}
      onAdditionalLanguagesChange={(additionalLanguages) => setAdvantage({ ...advantage, additionalLanguages })}
      onRemove={() => {}}
    />
  );
}

it("adds, guards duplicates and capacity, and keeps selections after lowering rank", () => {
  const { rerender } = render(<Example isEditMode />);
  const input = screen.getByRole("textbox", { name: "Novo idioma adicional" });
  const add = screen.getByRole<HTMLButtonElement>("button", { name: "Adicionar idioma" });
  fireEvent.change(input, { target: { value: "Libras" } });
  fireEvent.click(add);
  fireEvent.change(input, { target: { value: "  LIBRAS " } });
  expect(add.disabled).toBe(true);
  fireEvent.change(input, { target: { value: "Klingon" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.change(input, { target: { value: "Francês" } });
  expect(add.disabled).toBe(true);
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: 1 } });
  expect(screen.getByText(/2 de 1 registrados/)).toBeTruthy();

  rerender(<Example isEditMode={false} />);
  expect(screen.getByText("Klingon")).toBeTruthy();
  expect(screen.getByText("Notas antigas de idiomas legados")).toBeTruthy();
  rerender(<Example isEditMode />);
  fireEvent.click(screen.getByRole("button", { name: "Remover idioma Libras" }));
  expect(screen.getByText(/1 de 1 registrados/)).toBeTruthy();
});
