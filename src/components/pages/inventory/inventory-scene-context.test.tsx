// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InventorySceneContext } from "./inventory-scene-context";
import { EncounterEquipmentLifecycle } from "../encounter/encounter-equipment-lifecycle";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { expireSceneEquipment } from "@/modules/session-state/domain/session-state";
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
