// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } }, configurable: true,
  });
});
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CampaignShopCheckout } from "./campaign-shop-purchases";
import type { ShopServiceRecord } from "@/lib/campaign-shop/service-fulfillment";

const shopRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/campaign-shop/client", () => ({ shopRequest }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: undefined }) }));
vi.mock("@/services/repository/lazy-campaign-repo", () => ({ LazyCampaignRepository: vi.fn() }));
const actor = { getIdToken: async () => "test-token" };
const order: ShopServiceRecord = {
  id: "a".repeat(64), name: "Reparo", buyerId: "internal-user", quantity: 1,
  total: 6, createdAt: "2026-11-30T10:00:00Z", status: "pending",
};

beforeEach(() => shopRequest.mockReset());
afterEach(cleanup);

it("lets a buyer read the receipt without exposing campaign management controls", async () => {
  shopRequest.mockResolvedValueOnce({
    credits: 4, offers: [], purchases: [{ ...order, kind: "service" }],
    creditRecipients: [], serviceOrders: [],
  });
  render(<CampaignShopCheckout user={actor} campaignId="c" />);
  expect(await screen.findByText("Aguardando o mestre")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Pedidos de serviço" })).toBeNull();
  expect(screen.queryByText(/internal-user/)).toBeNull();
});

it("requires deliberate confirmation and refreshes the GM's panel after a refund", async () => {
  const summary = { credits: 0, offers: [], purchases: [], creditRecipients: ["internal-user"],
    serviceOrders: [{ ...order, buyerLabel: "Clara" }] };
  shopRequest.mockResolvedValueOnce(summary).mockResolvedValueOnce({ receipt: {} })
    .mockResolvedValueOnce({ ...summary, serviceOrders: [
      { ...order, buyerLabel: "Clara", status: "canceled", refundedCredits: 6 },
    ] });
  render(<CampaignShopCheckout user={actor} campaignId="c" />);
  fireEvent.click(await screen.findByRole("button", { name: "Cancelar e estornar" }));
  const dialog = screen.getByRole("alertdialog", { name: "Cancelar este serviço?" });
  expect(within(dialog).getByText(/6 créditos fictícios/)).toBeTruthy();
  expect(shopRequest).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar estorno" }));
  await waitFor(() => expect(shopRequest).toHaveBeenCalledTimes(3));
  expect(shopRequest).toHaveBeenNthCalledWith(2, actor, "/api/campaigns/c/shop-purchases", {
    action: "resolve-service", receiptId: order.id, decision: "cancel", key: expect.any(String),
  });
  expect(await screen.findByText("Cancelado · 6 créditos devolvidos")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Marcar concluído" })).toBeNull();
});
