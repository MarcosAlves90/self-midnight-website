// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterSpatialPosition } from "./encounter-spatial-position";
import { acceptTabletopCommit, reconcileTabletopSnapshot } from "./tabletop-live-state";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

const piece = { id: "scout", label: "Batedor" };
const encounter: EncounterDocument = {
  id: "map", version: 1, title: "Mesa", tabletop: true, adminId: "gm", status: "active",
  state: createEncounterState("map"), participantUserIds: [],
  createdAt: new Date(0), updatedAt: new Date(0),
};

it("preserves the pending destination, retries a rejected placement and displays the confirmed token despite a stale snapshot", async () => {
  const slow = vi.fn<(position: { x: number; y: number }) => Promise<EncounterDocument>>();
  let reject!: (reason: Error) => void;
  let resolve!: (data: EncounterDocument) => void;
  slow
    .mockImplementationOnce(() => new Promise((_resolve, rejectRequest) => { reject = rejectRequest; }))
    .mockImplementationOnce(() => new Promise((resolveRequest) => { resolve = resolveRequest; }));
  function Table() {
    const [loaded, setLoaded] = useState([encounter]);
    const [source] = useState(() => ({
      load: async () => [piece],
      place: async (id: string, position: { x: number; y: number }, existing: boolean, version: number) => {
        expect([id, existing, version]).toEqual([piece.id, false, 1]);
        const committed = await slow(position);
        setLoaded((current) => acceptTabletopCommit(current, committed));
      },
    }));
    return <>
      <button type="button" onClick={() => setLoaded((current) => reconcileTabletopSnapshot(current, [encounter]))}>
        Receber snapshot anterior
      </button>
      <EncounterSpatialPosition encounter={loaded[0]} tabletopPieces={source}
        currentUserId="gm" isAdministrator onApplyEvent={async () => {}} />
    </>;
  }
  render(<Table />);
  const board = screen.getByRole("group", { name: /interativa do mapa/ });
  vi.spyOn(board, "getBoundingClientRect").mockReturnValue({
    width: 1280, height: 720, x: 0, y: 0, left: 0, top: 0, right: 1280, bottom: 720,
  } as DOMRect);
  const tray = screen.getByRole("button", { name: "Peças da mesa" });
  fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
  await screen.findByRole("button", { name: "Posicionar Batedor" });
  const search = screen.getByRole("textbox", { name: "Buscar peças" });
  search.focus();
  fireEvent.click(screen.getByRole("button", { name: "Posicionar Batedor" }));
  expect(document.activeElement).toBe(board);
  const cancel = screen.getByRole("button", { name: "Cancelar" });
  cancel.focus();
  fireEvent.keyDown(cancel, { key: "Escape" });
  await act(async () => { await new Promise<void>((resolve) => requestAnimationFrame(() => resolve())); });
  expect(document.activeElement).toBe(tray);
  expect(slow).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();

  fireEvent.click(tray);
  fireEvent.click(screen.getByRole("button", { name: "Personagens" }));
  fireEvent.click(await screen.findByRole("button", { name: "Posicionar Batedor" }));
  fireEvent.keyDown(board, { key: "Enter" });
  expect(screen.getByText(/Posicionando peça/)).toBeTruthy();
  expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.keyDown(board, { key: "Escape" });
  fireEvent.keyDown(board, { key: "Enter" });
  expect(slow).toHaveBeenCalledTimes(1);
  expect(slow).toHaveBeenCalledWith({ x: 0, y: 0 });
  await act(async () => reject(new Error("Posição recusada pelo servidor.")));
  expect(screen.getByRole("alert").textContent).toBe("Posição recusada pelo servidor.");
  expect(screen.queryByText("Peça posicionada.")).toBeNull();
  expect((screen.getByRole("button", { name: "Cancelar" }) as HTMLButtonElement).disabled).toBe(false);

  fireEvent.keyDown(board, { key: "Enter" });
  expect(slow).toHaveBeenCalledTimes(2);
  const next = applyEncounterEvent(encounter.state, { type: "add-participant", participant: {
    id: piece.id, label: piece.label, initiative: 10, position: { x: 0, y: 0 },
  } }).state;
  await act(async () => resolve({ ...encounter, state: next, version: 2 }));
  expect(screen.getByText("Peça posicionada.")).toBeTruthy();
  expect(within(board).getByRole("button", { name: /Batedor/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Receber snapshot anterior" }));
  expect(within(board).getByRole("button", { name: /Batedor/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
});
