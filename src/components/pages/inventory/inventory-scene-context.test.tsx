// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InventorySceneContext } from "./inventory-scene-context";
import { EncounterEquipmentLifecycle } from "../encounter/encounter-equipment-lifecycle";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { expireSceneEquipment } from "@/modules/session-state/domain/session-state";
import { freezeDeviceLifecycleSource, adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") Object.defineProperty(navigator, "userAgent", { value: "Node.js/26", configurable: true });
});
afterEach(cleanup);

const subscription = vi.hoisted(() => ({ send: undefined as undefined | ((tables: EncounterDocument[]) => void) }));
vi.mock("@/services/repository/lazy-encounter-repo", () => ({
  LazyEncounterRepository: class {
    onAvailableEncounters(accept: (tables: EncounterDocument[]) => void) {
      subscription.send = accept;
      return () => { subscription.send = undefined; };
    }
  },
}));
function fixture(): EncounterDocument & { session: NonNullable<EncounterDocument["session"]> } {
  const { encounter, session } = disarmFixture();
  return { id: "loan-mesa", title: "Mesa sintética", tabletop: true, state: encounter, status: "active",
    version: 3, adminId: "gm", participantUserIds: ["actor", "holder"], createdAt: new Date(0), updatedAt: new Date(0),
    session: { ...session, deviceProtectionLoans: [{
      assetId: "loan-item", powerId: "power", borrowerId: "holder", lenderId: "actor", label: "Proteção sintética", rank: 3,
    }] },
  };
}

describe("scene Equipment controls and empty Inventory with a borrowed Device", () => {
  it("shows a read-only received loan with no acquired items and removes it on return/expiry", () => {
    const table = fixture();
    const stop = expireSceneEquipment(table.session);
    render(<InventorySceneContext owner="holder" sheet="char-holder" isAdmin={false} assets={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar estado em cena" }));
    act(() => subscription.send?.([table]));
    fireEvent.change(screen.getByLabelText("Mesa"), { target: { value: table.id } });
    expect(screen.getByText("Emprestado nesta cena, não adquirido")).toBeTruthy();
    expect(screen.getByText("Proteção sintética · Proteção 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /editar|excluir/i })).toBeNull();
    act(() => subscription.send?.([{ ...table, version: 4, session: stop }]));
    expect(screen.queryByText("Emprestado nesta cena, não adquirido")).toBeNull();
    expect(screen.getByRole("link", { name: "Abrir mesa" })).toBeTruthy();
  });

  it("distinguishes frozen Devices from new acquisitions and changed or missing power bindings", () => {
    const table = fixture();
    const owner = "holder";
    const source: CharacterAsset = { id: "device", kind: "device", name: "Device da Mesa", pointCost: 3, linkedPowerIds: ["p"] };
    const devicePower: Power = { id: "p", name: "Poder de teste", rank: 1, modifiers: [], effects: [], descriptors: [] };
    const frozen = freezeDeviceLifecycleSource(table.session, "holder", source);
    render(<InventorySceneContext owner={owner} sheet="char-holder" isAdmin={false} powers={[devicePower]}
      assets={[
        source, { ...source, id: "new", name: "Adquirido depois" },
        { ...source, id: "changed", name: "Vínculo alterado", linkedPowerIds: [] },
      ]} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar estado em cena" }));
    act(() => subscription.send?.([{ ...table, session: freezeDeviceLifecycleSource(frozen, "holder", {
      ...source, id: "changed",
    }) }]));
    fireEvent.change(screen.getByLabelText("Mesa"), { target: { value: table.id } });
    expect(screen.getByText("Disponível para a ficha").parentElement?.textContent).toContain("Device da Mesa");
    expect(screen.getByText("Disponibilidade não confirmada no registro desta Mesa").parentElement?.textContent).toContain("Adquirido depois");
    expect(screen.getByText("Vínculos da ficha não confirmados pelo registro desta Mesa").parentElement?.textContent).toContain("Vínculo alterado");
    const damaged = adjudicateDeviceLifecycle(frozen, [source], new Set(["p"]), {
      participantId: "holder", assetId: source.id, operation: "disabling-damage",
    }, [devicePower]);
    act(() => subscription.send?.([{ ...table, version: 4, session: damaged }]));
    expect(screen.queryByText("Disponível para a ficha")).toBeNull();
    expect(screen.getByText("Danificado").parentElement?.textContent).toContain("Device da Mesa");
  });

  it("provides GM scene expiry even when only Device loans exist", () => {
    const table = fixture();
    const apply = vi.fn(async () => {});
    render(<EncounterEquipmentLifecycle encounter={table} onApplyEvent={apply} />);
    fireEvent.click(screen.getByRole("button", { name: "Encerrar disponibilidade da cena" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Encerrar efeitos dos equipamentos" }));
    expect(apply).toHaveBeenCalledWith({ type: "expire-scene-equipment", expectedVersion: 3 });
  });
});
