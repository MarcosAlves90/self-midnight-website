import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { EncounterMovementTerrain } from "./encounter-movement-terrain";

const zones = [{ id: "agua", medium: "water", min: { x: 0, y: 2 }, max: { x: 40, y: 50 } }] as const;

it("lets the GM set terrain but only presents confirmed information to a player", () => {
  const admin = renderToStaticMarkup(<EncounterMovementTerrain zones={zones} canConfirm isApplying={false} onApply={vi.fn()} />);
  expect(admin).toContain("Confirmar terreno");
  expect(admin).toContain("Remover Água");
  expect(admin).toContain("Y final (pés)");
  const player = renderToStaticMarkup(<EncounterMovementTerrain zones={zones} canConfirm={false} isApplying={false} onApply={vi.fn()} />);
  expect(player).toContain("(0, 2) a (40, 50) pés");
  expect(player).not.toContain("<form");
  expect(player).not.toContain("Remover");
});
