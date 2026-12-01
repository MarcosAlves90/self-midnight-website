// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopRequestError } from "@/lib/campaign-shop/client";
import type { ShopListing } from "@/lib/campaign-shop/contract";
import { CampaignShopPage } from "./campaign-shop-page";
import type { ShopSummary } from "./campaign-shop-purchases";

// React DOM reads userAgent; the common test bootstrap replaces Navigator.
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      userAgent: "Node.js",
      get locks() {
        return navigator.locks;
      },
    },
  });
});

const { loadCampaigns, request, user } = vi.hoisted(() => ({
  loadCampaigns: vi.fn(),
  request: vi.fn(),
  user: { uid: "player" },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user }) }));
vi.mock("@/services/repository/lazy-campaign-repo", () => ({
  LazyCampaignRepository: class {
    listCampaigns = loadCampaigns;
  },
}));
vi.mock("@/lib/campaign-shop/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/campaign-shop/client")>()),
  shopRequest: request,
}));

const service: ShopListing = {
  id: "lifting",
  version: 1,
  name: "Resgate aéreo",
  description: "Serviço com helicóptero.",
  price: 5,
  kind: "service",
  stock: 3,
  limitPerMember: null,
  published: true,
};
const soldOut: ShopListing = {
  ...service,
  id: "radio",
  name: "Rádio",
  kind: "equipment",
  price: 2,
  stock: 0,
};

function mockStore() {
  let summary: ShopSummary = {
    credits: 12,
    offers: [service],
    purchases: [],
    creditRecipients: [],
  };
  let listings = [service, soldOut];
  request.mockImplementation(
    async (_actor, path: string, body?: { action: string }) => {
      if (path.startsWith("/api/campaigns/second/")) {
        return path.endsWith("shop-catalog")
          ? { listings: [] }
          : { ...summary, offers: [], credits: 4 };
      }
      if (body?.action === "buy") {
        const updated = { ...service, version: 2, stock: 2 };
        listings = [updated, soldOut];
        summary = {
          ...summary,
          credits: 7,
          offers: [updated],
          purchases: [
            {
              id: "receipt",
              name: service.name,
              kind: "service",
              quantity: 1,
              total: 5,
            },
          ],
        };
        return { receipt: {} };
      }
      return path.endsWith("shop-catalog") ? { listings } : summary;
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  loadCampaigns.mockResolvedValue([
    { id: "first", name: "Noite Azul" },
    { id: "second", name: "Outra Mesa" },
  ]);
  mockStore();
});
afterEach(cleanup);

describe("campaign shop workspace", () => {
  it("shares one campaign selector across catalogue, checkout and balance", async () => {
    render(<CampaignShopPage />);
    const chooser = await screen.findByRole("combobox", { name: "Campanha" });
    expect(screen.getAllByRole("combobox", { name: "Campanha" })).toHaveLength(
      1,
    );
    expect(
      await screen.findByRole("heading", { name: service.name }),
    ).toBeTruthy();
    expect(screen.getByText("12 créditos", { exact: true })).toBeTruthy();
    expect(loadCampaigns).toHaveBeenCalledOnce();

    fireEvent.change(chooser, { target: { value: "second" } });
    expect(screen.queryByRole("heading", { name: service.name })).toBeNull();
    expect(await screen.findByText("Catálogo vazio")).toBeTruthy();
    expect(screen.getByText("4 créditos", { exact: true })).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      user,
      "/api/campaigns/second/shop-catalog",
    );
    expect(request).toHaveBeenCalledWith(
      user,
      "/api/campaigns/second/shop-purchases",
    );
  });

  it("buys from the catalogue with version and idempotency, then refreshes inventory and stock", async () => {
    render(<CampaignShopPage />);
    const acquisition = await screen.findByRole("button", {
      name: "Adquirir Resgate aéreo",
    });
    expect(screen.queryByRole("button", { name: "Adquirir Rádio" })).toBeNull();
    fireEvent.click(acquisition);
    const checkout = await screen.findByRole("dialog", {
      name: "Adquirir Resgate aéreo",
    });
    const quantity = within(checkout).getByRole("spinbutton", {
      name: "Quantidade",
    });
    const confirm = within(checkout).getByRole<HTMLButtonElement>("button", {
      name: "Confirmar aquisição",
    });
    fireEvent.change(quantity, { target: { value: "3" } });
    expect(confirm.disabled).toBe(true);
    expect(
      within(checkout).getByText("Saldo insuficiente para esta quantidade."),
    ).toBeTruthy();
    fireEvent.change(quantity, { target: { value: "1" } });
    fireEvent.click(confirm);
    expect(await screen.findByText("Aquisição confirmada.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("1 × Resgate aéreo")).toBeTruthy();
    expect(screen.getByText("Em estoque: 2")).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      user,
      "/api/campaigns/first/shop-purchases",
      {
        action: "buy",
        listingId: service.id,
        quantity: 1,
        price: 5,
        version: 1,
        key: expect.any(String),
      },
    );
    expect(screen.queryByText("Conceder créditos")).toBeNull();
  });

  it("refreshes after a confirmed conflict and requires a fresh checkout at the new price", async () => {
    let current = service;
    request.mockImplementation(async (_actor, path: string, body?: { action: string }) => {
      if (body?.action === "buy") {
        current = { ...service, version: 2, price: 8 };
        throw new ShopRequestError(409, "O anúncio mudou. Atualize a loja.");
      }
      return path.endsWith("shop-catalog")
        ? { listings: [current] }
        : { credits: 12, offers: [current], purchases: [], creditRecipients: [] };
    });
    render(<CampaignShopPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Adquirir Resgate aéreo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar aquisição" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("alert").textContent).toContain("O anúncio mudou");
    await screen.findByText("8 créditos");
    fireEvent.click(await screen.findByRole("button", { name: "Adquirir Resgate aéreo" }));
    const checkout = await screen.findByRole("dialog");
    expect(within(checkout).getAllByText("8 créditos")).toHaveLength(2);
    expect(request.mock.calls.filter(([, , operation]) => operation?.action === "buy")).toHaveLength(1);
  });

  it("reuses the exact purchase payload and idempotency key after an uncertain response", async () => {
    const upstream = request.getMockImplementation()!;
    let lostResponse = true;
    request.mockImplementation(async (...args) => {
      const result = await upstream(...args);
      if (args[2]?.action === "buy" && lostResponse) {
        lostResponse = false;
        throw new Error("Conexão interrompida.");
      }
      return result;
    });
    render(<CampaignShopPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Adquirir Resgate aéreo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar aquisição" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Conexão interrompida");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aquisição" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const operations = request.mock.calls.filter(([, , operation]) => operation?.action === "buy");
    expect(operations).toHaveLength(2);
    expect(operations[0][2]).toEqual(operations[1][2]);
  });

  it("keeps a readable catalogue when acquisitions cannot load", async () => {
    request.mockImplementation(async (_actor, path: string) => {
      if (path.endsWith("shop-catalog")) return { listings: [service] };
      throw new Error("Saldo indisponível.");
    });
    render(<CampaignShopPage />);
    expect(
      await screen.findByRole("heading", { name: service.name }),
    ).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(
      "Saldo indisponível.",
    );
    expect(
      screen.queryByRole("button", { name: "Adquirir Resgate aéreo" }),
    ).toBeNull();
  });
});
