"use client";

import { createContext } from "react";

/** The workspace owns the mobile layout; the active editor owns the contents. */
export const TabletopTextEditingSurface = createContext<{
  mobile: boolean;
  dock: HTMLElement | null;
  setActive: (editor: string, active: boolean) => void;
} | null>(null);
