// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTabletopPersonalPreferences } from "./use-tabletop-personal-preferences";

const auth = vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" }, configurable: true,
  });
  return { currentUser: null as null | { uid: string; getIdToken: () => Promise<string> } };
});
vi.mock("firebase/auth", () => ({ getAuth: () => auth }));
function login(uid: string) {
  auth.currentUser = { uid, getIdToken: async () => "token-" + uid };
}
function transport() {
  const calls: { path: string; init: RequestInit; resolve: (response: Response) => void }[] = [];
  vi.stubGlobal("fetch", vi.fn((path: string, init: RequestInit) =>
    new Promise<Response>((resolve) => calls.push({ path, init, resolve }))));
  return calls;
}
const json = (show: boolean) => Response.json({ showObjectActionButtons: show });
const requestFor = (token: string, method: string) =>
  (call: { init: RequestInit }) => new Headers(call.init.headers).get("Authorization") === "Bearer token-" + token &&
    call.init.method === method;
beforeEach(() => login("a"));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("loads the account-wide default, applies locally, and restores the old value on a failed save", async () => {
  const calls = transport();
  const { result } = renderHook(() => useTabletopPersonalPreferences("a"));
  expect(result.current.loading).toBe(true);
  expect(result.current.showObjectActionButtons).toBe(true);
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(calls[0].path).toBe("/api/account/tabletop-preferences");
  expect(requestFor("a", "GET")(calls[0])).toBe(true);
  await act(async () => calls[0].resolve(json(false)));
  expect(result.current.showObjectActionButtons).toBe(false);

  act(() => { void result.current.change(true); void result.current.change(true); });
  expect(result.current.showObjectActionButtons).toBe(true);
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(JSON.parse(String(calls[1].init.body))).toEqual({ showObjectActionButtons: true });
  expect(requestFor("a", "PATCH")(calls[1])).toBe(true);
  await act(async () => calls[1].resolve(Response.json({ message: "Erro controlado" }, { status: 503 })));
  expect(result.current.showObjectActionButtons).toBe(false);
  expect(result.current.error).toBe("Erro controlado");
  expect(calls).toHaveLength(2);
});

it("does not render an old account's committed or pending setting after switching", async () => {
  const calls = transport();
  const { result, rerender } = renderHook(({ uid }) => useTabletopPersonalPreferences(uid), { initialProps: { uid: "a" } });
  await waitFor(() => expect(calls).toHaveLength(1));
  await act(async () => calls[0].resolve(json(true)));
  act(() => { void result.current.change(false); });
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(result.current.showObjectActionButtons).toBe(false);
  login("b");
  rerender({ uid: "b" });
  expect(result.current.value).toBeUndefined();
  expect(result.current.showObjectActionButtons).toBe(true);
  expect(calls[1].init.signal?.aborted).toBe(true);
  await waitFor(() => expect(calls).toHaveLength(3));
  await act(async () => calls[2].resolve(json(true)));
  await act(async () => calls[1].resolve(json(false)));
  expect(result.current.showObjectActionButtons).toBe(true);
  expect(calls.filter(requestFor("b", "PATCH"))).toHaveLength(0);
});

it("binds the Firebase session to the console account before sending any request", async () => {
  const calls = transport();
  login("b");
  const { result } = renderHook(() => useTabletopPersonalPreferences("a"));
  await waitFor(() => expect(result.current.error).toMatch(/sessão mudou/));
  expect(calls).toHaveLength(0);
  login("a");
  act(() => { result.current.retry(); });
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(requestFor("a", "GET")(calls[0])).toBe(true);
});
