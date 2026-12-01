// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IdentityPortraitControls } from "./identity-portrait-controls";

const { fixture, updateIdentity } = vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
  return {
    fixture: { profileImage: "", imagePosition: 50 },
    updateIdentity: vi.fn(),
  };
});

vi.mock("@/contexts/IdentityContext", () => ({
  useIdentityActions: () => ({ updateIdentity }),
}));
vi.mock("@/hooks/use-identity-field", () => ({
  useIdentityField: (name: keyof typeof fixture) => fixture[name],
}));
afterEach(() => {
  cleanup();
  fixture.profileImage = "";
  fixture.imagePosition = 50;
  updateIdentity.mockReset();
});

function renderPortrait(isUploading = false) {
  const onImageUpload = vi.fn();
  const onSave = vi.fn();
  const view = render(
    <IdentityPortraitControls
      fileInputRef={{ current: null }}
      onFileSelect={vi.fn()}
      onImageUpload={onImageUpload}
      isUploading={isUploading}
      onSave={onSave}
    />,
  );
  return { ...view, onImageUpload, onSave };
}

describe("identity portrait actions", () => {
  it("keeps PNG download independent from the file chooser", () => {
    const { onSave, onImageUpload } = renderPortrait();
    fireEvent.click(screen.getByRole("button", { name: "Baixar cartão em PNG" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onImageUpload).not.toHaveBeenCalled();
  });
  it("offers the file chooser when there is no portrait", () => {
    const { onImageUpload } = renderPortrait();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar retrato" }));
    expect(onImageUpload).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole("button", { name: "Mover retrato para cima" }),
    ).toBeNull();
  });

  it("moves an existing portrait without also opening the file chooser", () => {
    fixture.profileImage = "qa.png";
    const { onImageUpload } = renderPortrait();
    const move = screen.getByRole("button", {
      name: "Mover retrato para baixo",
    });
    expect(move.tagName).toBe("BUTTON");
    expect(move.parentElement?.closest("button")).toBeNull();
    fireEvent.click(move);
    expect(updateIdentity).toHaveBeenCalledWith("imagePosition", 45);
    expect(onImageUpload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Trocar retrato" }));
    expect(onImageUpload).toHaveBeenCalledOnce();
  });

  it("disables movement at the boundary and prevents upload while processing", () => {
    fixture.profileImage = "qa.png";
    fixture.imagePosition = 0;
    const { unmount, onImageUpload } = renderPortrait();
    expect(
      (
        screen.getByRole("button", {
          name: "Mover retrato para baixo",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Mover retrato para baixo" }),
    );
    expect(updateIdentity).not.toHaveBeenCalled();
    expect(onImageUpload).not.toHaveBeenCalled();
    unmount();
    renderPortrait(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Trocar retrato",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(screen.getByRole("status").textContent).toContain(
      "Enviando retrato",
    );
  });
});
