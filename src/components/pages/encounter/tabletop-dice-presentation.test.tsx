// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabletopDiceOptions, useTabletopDice } from "./tabletop-dice-presentation";
import { DICE_READING_MS, DICE_STAGE_TIMEOUT_MS, type TabletopDiceStageProps } from "./tabletop-dice-timing";

const mocked = vi.hoisted(() => {
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...original, userAgent: "Node.js/26", get onLine() { return original.onLine; } },
    configurable: true,
  });
  return { renderer: vi.fn(), onSettled: new Map<string, () => void>() };
});
vi.mock("./tabletop-dice-stage", () => {
  mocked.renderer();
  return { default: ({ faces, onSettled }: TabletopDiceStageProps) => {
    const value = faces.join(",");
    if (onSettled) mocked.onSettled.set(value, onSettled);
    return <output aria-label="Faces">{value}</output>;
  } };
});
function json(data: unknown) { return new Response(JSON.stringify(data), { status: 200 }); }
const getToken = async () => "fixture-token";

function Fixture({ version = 1, mayManage = false }: { version?: number; mayManage?: boolean }) {
  const dice = useTabletopDice({ tableId: "table", getToken, version, mayManage, settingsOpen: true });
  return <>
    <TabletopDiceOptions {...dice} />
    <button type="button" onClick={() => dice.presentAuthorizedOwnRoll([17])}>Receber resultado privado</button>
    {dice.shown && <dice.shown.Stage key={dice.shown.receipt.id} faces={dice.shown.receipt.faces} onSettled={dice.shown.onSettled} />}
  </>;
}
const prefs = { viewerEnabled: false, ownSharing: false, canManage: false, eligible: true };
const fetchMock = vi.fn<typeof fetch>();
let reduced = false;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  reduced = false;
  vi.stubGlobal("matchMedia", () => ({ matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mocked.onSettled.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tabletop dice presentation client", () => {
  it("does not request receipts or load a renderer when off or reduced-motion is requested", async () => {
    fetchMock.mockImplementation(async () => json(prefs));
    const off = render(<Fixture />);
    await screen.findByLabelText("Mostrar animações para mim");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/encounters/table/dice-settings", expect.objectContaining({
      headers: { Authorization: "Bearer fixture-token" }, cache: "no-store",
    }));
    expect(mocked.renderer).not.toHaveBeenCalled();
    off.unmount();
    reduced = true;
    fetchMock.mockReset().mockImplementation(async () => json({ ...prefs, viewerEnabled: true }));
    render(<Fixture />);
    await screen.findByLabelText("Mostrar animações para mim");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocked.renderer).not.toHaveBeenCalled();
  });

  it("loads the renderer only for fresh authenticated faces and never replays on reconnection", async () => {
    let cursorReads = 0;
    fetchMock.mockImplementation(async (input, options) => {
      const name = String(input);
      if (options?.method === "PATCH") return new Response(null, { status: 204 });
      if (name.endsWith("/dice-settings")) return json({ ...prefs, viewerEnabled: true });
      const hasCursor = name.includes("after=");
      if (hasCursor) cursorReads++;
      return json({ after: "100.000000000", eligible: true, receipts: hasCursor && cursorReads <= 2 ? [{ id: "r1", faces: [8, 19] }] : [] });
    });
    const view = render(<Fixture />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByLabelText("Faces")).toBeNull();
    view.rerender(<Fixture version={2} />);
    expect((await screen.findByLabelText("Faces")).textContent).toBe("8,19");
    const stage = screen.getByLabelText("Faces");
    view.rerender(<Fixture version={3} />);
    await waitFor(() => expect(cursorReads).toBe(2));
    expect(screen.getByLabelText("Faces")).toBe(stage);
    fireEvent(window, new Event("offline"));
    await waitFor(() => expect(screen.queryByLabelText("Faces")).toBeNull());
    fireEvent(window, new Event("online"));
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)?.[0]).toBe("/api/encounters/table/dice-receipts"));
    expect(screen.queryByLabelText("Faces")).toBeNull();
    fireEvent.click(screen.getByLabelText("Mostrar animações para mim"));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) => options?.method === "PATCH")).toBe(true));
    expect(screen.queryByLabelText("Faces")).toBeNull();
  });

  it("presents a source-authorized local check without a version change or sending its face", async () => {
    let eligible = false;
    fetchMock.mockImplementation(async (input) => String(input).endsWith("/dice-settings")
      ? json({ ...prefs, viewerEnabled: true }) : json({ after: "100.000000000", eligible, receipts: [] }));
    render(<Fixture version={8} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByText("Receber resultado privado"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(screen.queryByLabelText("Faces")).toBeNull();
    eligible = true;
    fireEvent.click(screen.getByText("Receber resultado privado"));
    expect((await screen.findByLabelText("Faces")).textContent).toBe("17");
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe("/api/encounters/table/dice-receipts");
    expect(fetchMock.mock.calls.at(-1)?.[1]?.body).toBeUndefined();
  });

  it("starts reading time on final paint and ignores stale and duplicate completion", async () => {
    let packet = { after: "1", eligible: true, receipts: [] as { id: string; faces: number[] }[] };
    fetchMock.mockImplementation(async (input) => String(input).endsWith("/dice-settings")
      ? json({ ...prefs, viewerEnabled: true }) : json(packet));
    const view = render(<Fixture />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const deliver = async (version: number, face: number) => {
      packet = { ...packet, after: String(version), receipts: [{ id: String(version), faces: [face] }] };
      view.rerender(<Fixture version={version} />);
      await act(async () => { await vi.dynamicImportSettled(); });
      expect(screen.getByLabelText("Faces").textContent).toBe(String(face));
    };
    const advance = async (ms: number) => {
      await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    };
    await deliver(2, 11);
    await advance(1_400); // delayed renderer: reading time has not started yet
    const stale = mocked.onSettled.get("11")!;
    stale();
    await advance(DICE_READING_MS - 1);
    expect(screen.getByLabelText("Faces").textContent).toBe("11");
    stale(); // duplicate must not extend it
    await advance(1);
    expect(screen.queryByLabelText("Faces")).toBeNull();

    await deliver(3, 12);
    await advance(700);
    await deliver(4, 13);
    mocked.onSettled.get("12")!(); // stale completion cannot start a timer for 13
    await advance(DICE_READING_MS + 1);
    expect(screen.getByLabelText("Faces").textContent).toBe("13");
    await advance(DICE_STAGE_TIMEOUT_MS - DICE_READING_MS - 1);
    expect(screen.queryByLabelText("Faces")).toBeNull(); // watchdog if 13 never paints
  });

  it("requests an admin-only participant list only when permitted and writes eligibility separately", async () => {
    fetchMock.mockImplementation(async (_input, options) => options?.method === "PATCH"
      ? new Response(null, { status: 204 }) : json({
        ...prefs, canManage: true, participants: [{ userId: "player", displayName: "Jogadora A", eligible: true }],
      }));
    render(<Fixture mayManage />);
    await screen.findByLabelText("Mostrar minhas rolagens públicas em 3D para outras pessoas");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/encounters/table/dice-settings?participants=1");
    fireEvent.click(screen.getByLabelText("Jogadora A"));
    await waitFor(() => expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({
      type: "eligibility", userId: "player", enabled: false,
    })));
  });
});
