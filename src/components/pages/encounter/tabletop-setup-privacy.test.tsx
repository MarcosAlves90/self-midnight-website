// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreateTabletopForm } from "./tabletop-setup";

vi.hoisted(() => {
  if (typeof navigator !== "undefined" && !navigator.userAgent)
    Object.defineProperty(navigator, "userAgent", { value: "Node.js/26", configurable: true });
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("table creation privacy", () => {
  it("does not expose or send the opt-in when staged UI is disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED", "false");
    const create = vi.fn(async () => {});
    render(<CreateTabletopForm busy={false} onCreate={create} />);
    expect(screen.queryByRole("checkbox", { name: /Ocultar/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Nome da mesa"), { target: { value: "Mesa normal" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar mesa" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ title: "Mesa normal", participants: [], tabletop: true }));
  });

  it("defaults to shared and explicitly creates a private table when selected", async () => {
    vi.stubEnv("NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED", "true");
    const create = vi.fn(async () => {});
    render(<CreateTabletopForm busy={false} onCreate={create} />);
    const optIn = screen.getByRole("checkbox", { name: "Ocultar de outros administradores" }) as HTMLInputElement;
    expect(optIn.checked).toBe(false);
    fireEvent.click(optIn);
    fireEvent.change(screen.getByLabelText("Nome da mesa"), { target: { value: "Mesa da noite" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar mesa" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      title: "Mesa da noite", participants: [], tabletop: true, hiddenFromOtherAdmins: true,
    }));
  });
});