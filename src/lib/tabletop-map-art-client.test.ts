import { expect, it, vi } from "vitest";
import { watchMapArt } from "./tabletop-map-art-client";

type Snapshot = { metadata: { fromCache: boolean; hasPendingWrites: boolean }; data: () => unknown };
const state = vi.hoisted(() => ({ emit: undefined as ((snapshot: Snapshot) => void) | undefined }));
vi.mock("firebase/firestore", () => ({
  doc: vi.fn(),
  onSnapshot: vi.fn((_document, _options, listener: (snapshot: Snapshot) => void) => {
    state.emit = listener;
    return () => { state.emit = undefined; };
  }),
}));
vi.mock("./firebase", () => ({ db: {} }));

it("signals metadata-only cache fallback without reading cache or unconfirmed writes", async () => {
  const receive = vi.fn(), fail = vi.fn(), stale = vi.fn();
  const stop = await watchMapArt("table", "text", receive, fail, stale);
  const snapshot = (fromCache: boolean, hasPendingWrites = false) => ({
    metadata: { fromCache, hasPendingWrites },
    data: vi.fn(() => ({ texts: [] })),
  });
  try {
    state.emit!(snapshot(false));
    const cached = snapshot(true);
    state.emit!(cached);
    expect(cached.data).not.toHaveBeenCalled();
    expect(stale).toHaveBeenCalledOnce();
    const pending = snapshot(false, true);
    state.emit!(pending);
    expect(pending.data).not.toHaveBeenCalled();
    expect(receive).toHaveBeenCalledOnce();
    state.emit!(snapshot(false));
    expect(receive).toHaveBeenCalledTimes(2);
    expect(fail).not.toHaveBeenCalled();
  } finally {
    stop();
  }
});
