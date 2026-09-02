import { describe, expect, it } from "vitest";
import { getRuntimeMode, hasFirebaseConfig } from "./runtime-mode";

const firebaseEnvironment = {
  NODE_ENV: "development",
  NEXT_PUBLIC_FIREBASE_API_KEY: "api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "example.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "example",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "example.firebasestorage.app",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123456",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456:web:abcdef",
};

describe("runtime mode", () => {
  it("uses local mode during development when Firebase is not configured", () => {
    expect(
      getRuntimeMode({ NODE_ENV: "development" }),
    ).toBe("local");
  });

  it("uses Firebase mode when all public Firebase values are available", () => {
    expect(hasFirebaseConfig(firebaseEnvironment)).toBe(true);
    expect(getRuntimeMode(firebaseEnvironment)).toBe("firebase");
  });

  it("does not silently enable local mode in production", () => {
    expect(getRuntimeMode({ NODE_ENV: "production" })).toBe("firebase");
  });

  it("allows an explicit local mode override in development", () => {
    expect(
      getRuntimeMode({
        ...firebaseEnvironment,
        NEXT_PUBLIC_LOCAL_MODE: "true",
      }),
    ).toBe("local");
  });
});
