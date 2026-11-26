import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";

const firebase = vi.hoisted(() => ({
  password: vi.fn(),
  google: vi.fn(),
  credential: vi.fn(),
}));
vi.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: firebase.credential },
  GoogleAuthProvider: class {},
  reauthenticateWithCredential: firebase.password,
  reauthenticateWithPopup: firebase.google,
}));

import {
  getAccountErasureMethods,
  verifyAccountErasurePreflight,
} from "./account-erasure-auth";

const getIdToken = vi.fn();
const makeUser = (...providers: string[]) =>
  ({
    uid: "me",
    email: "test@example.com",
    providerData: providers.map((providerId) => ({ providerId })),
    getIdToken,
  }) as unknown as User;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  getIdToken.mockResolvedValue("fresh-token");
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        status: "execution-unavailable",
        requestCreated: false,
      }),
      { status: 200 },
    ),
  );
});

describe("preflight reauthentication", () => {
  it("sends only a newly refreshed own token; not password, user ID or a deletion request", async () => {
    const user = makeUser("password");
    expect(
      await verifyAccountErasurePreflight(
        () => user,
        "me",
        "password",
        "test-secret",
      ),
    ).toEqual({ ok: true, status: "execution-unavailable" });
    expect(firebase.credential).toHaveBeenCalledWith(
      "test@example.com",
      "test-secret",
    );
    expect(firebase.password).toHaveBeenCalled();
    expect(getIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/account/erasure-preflight", {
      method: "POST",
      headers: { Authorization: "Bearer fresh-token" },
      cache: "no-store",
    });
  });

  it("only offers linked methods and uses Google reauthentication without relinking", async () => {
    const user = makeUser("google.com", "facebook.com");
    expect(getAccountErasureMethods(user)).toEqual(["google"]);
    expect(
      (
        await verifyAccountErasurePreflight(
          () => user,
          "me",
          "password",
          "test-secret",
        )
      ).ok,
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      (await verifyAccountErasurePreflight(() => user, "me", "google", "")).ok,
    ).toBe(true);
    expect(firebase.google).toHaveBeenCalledWith(user, expect.anything());
    expect(firebase.password).not.toHaveBeenCalled();
  });

  it("asks to re-enter if the account changes during reauthentication", async () => {
    const user = makeUser("password");
    let current: User | null = user;
    firebase.password.mockImplementationOnce(async () => {
      current = null;
    });
    expect(
      (
        await verifyAccountErasurePreflight(
          () => current,
          "me",
          "password",
          "secret",
        )
      ).ok,
    ).toBe(false);
    expect(getIdToken).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports denied/closed Google verification without leaking SDK text", async () => {
    const user = makeUser("google.com");
    firebase.google.mockRejectedValueOnce({
      code: "auth/popup-closed-by-user",
      message: "secret data",
    });
    expect(
      await verifyAccountErasurePreflight(() => user, "me", "google", ""),
    ).toEqual({ ok: false, message: "A confirmação foi cancelada." });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a response that claims any operation was created", async () => {
    const user = makeUser("password");
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "execution-unavailable",
          requestCreated: true,
        }),
      ),
    );
    expect(
      (
        await verifyAccountErasurePreflight(
          () => user,
          "me",
          "password",
          "secret",
        )
      ).ok,
    ).toBe(false);
  });
});
