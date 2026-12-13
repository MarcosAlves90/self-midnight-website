// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
});
import React, { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CharacterAsset } from "@/modules/character-assets";
import { planAlternateEquipmentChange } from "@/modules/character-assets/domain/alternate-equipment";
import { InventoryEquipmentGroups } from "./inventory-equipment-groups";

it("returns keyboard focus to Create when the dissolved group's edit button disappears", async () => {
  const ordinary: CharacterAsset[] = [
    {
      id: "defense",
      name: "Proteção",
      kind: "equipment",
      pointCost: 2,
      profile: { kind: "armor", category: "archaic", protectionRank: 2 },
    },
    {
      id: "shield",
      name: "Escudo",
      kind: "equipment",
      pointCost: 4,
      profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 },
    },
  ];
  const staged = planAlternateEquipmentChange(ordinary, {
    groupId: "test-kit",
    label: "Cinto",
    memberIds: ["defense", "shield"],
  });
  if (staged.status !== "ready") throw Error("test group unavailable");

  function Harness() {
    const [assets, setAssets] = useState(
      staged.status === "ready" ? staged.assets : ordinary,
    );
    const [version, setVersion] = useState(1);
    return (
      <InventoryEquipmentGroups
        assets={assets}
        version={version}
        canEdit
        advantages={[{ id: "equipment", advantageId: "equipamento", ranks: 2 }]}
        onSave={async (_request, next) => {
          setAssets(next);
          setVersion((previous) => previous + 1);
        }}
      />
    );
  }

  const keyboard = userEvent.setup();
  render(<Harness />);
  screen.getByRole("button", { name: "Editar Cinto" }).focus();
  await keyboard.keyboard("{Enter}");
  screen.getByRole("button", { name: "Preparar dissolução" }).focus();
  await keyboard.keyboard("{Enter}");
  screen.getByRole("button", { name: "Confirmar dissolução" }).focus();
  await keyboard.keyboard("{Enter}");
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Editar Cinto" })).toBeNull();
    expect(document.activeElement).toEqual(
      screen.getByRole("button", { name: "Criar grupo de equipamentos" }),
    );
  });
});
