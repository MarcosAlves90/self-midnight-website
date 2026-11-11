"use client";

import { useSyncExternalStore } from "react";

export function subscribePageVisibility(listener: () => void) {
  if (typeof document === "undefined") return () => {};

  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

export function getPageVisibilitySnapshot() {
  return (
    typeof document === "undefined" || document.visibilityState === "visible"
  );
}

export function getServerPageVisibilitySnapshot() {
  return true;
}

export function usePageVisibility() {
  return useSyncExternalStore(
    subscribePageVisibility,
    getPageVisibilitySnapshot,
    getServerPageVisibilitySnapshot,
  );
}
