"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "@/contexts/AuthContext";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { shopRequest, type ShopActor } from "@/lib/campaign-shop/client";
import { shopUnit, type ShopListing } from "@/lib/campaign-shop/contract";
import type { ShopServiceDecision, ShopServiceRecord } from "@/lib/campaign-shop/service-fulfillment";

type Summary = {
  credits: number;
  offers: ShopListing[];
  purchases: ({
    id: string; name: string; kind: "equipment"; quantity: number; total: number;
  } | (ShopServiceRecord & { kind: "service" }))[];
  serviceOrders: (ShopServiceRecord & { buyerLabel?: string })[];
  serviceRecordsNeedReview?: boolean;
  creditRecipients: string[];
};

const serviceStatus = { pending: "Aguardando o mestre", completed: "Concluído", canceled: "Cancelado" } as const;

function ServiceStatus({ order }: { order: ShopServiceRecord }) {
  return <span className="block text-sm text-muted-foreground">
    {serviceStatus[order.status]}
    {order.status === "canceled" && ` · ${order.refundedCredits ?? 0} ${shopUnit} devolvidos`}
  </span>;
}

function ServiceDecision({ order, decision, busy, onApply }: {
  order: ShopServiceRecord;
  decision: ShopServiceDecision;
  busy: boolean;
  onApply: (order: ShopServiceRecord, decision: ShopServiceDecision) => void;
}) {
  const cancel = decision === "cancel";
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button type="button" variant={cancel ? "outline" : "secondary"} disabled={busy}>
        {cancel ? "Cancelar e estornar" : "Marcar concluído"}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader className="min-w-0 break-words">
        <AlertDialogTitle>{cancel ? "Cancelar este serviço?" : "Confirmar serviço realizado?"}</AlertDialogTitle>
        <AlertDialogDescription>
          {order.name}. {cancel
            ? `O comprador recebe de volta ${order.total} ${shopUnit} fictícios. O serviço não será realizado.`
            : "Isso registra o que já aconteceu na campanha. Não altera fichas nem executa um efeito de jogo."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Voltar</AlertDialogCancel>
        <AlertDialogAction onClick={() => onApply(order, decision)} disabled={busy}>
          {cancel ? "Confirmar estorno" : "Confirmar conclusão"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

export function CampaignShopCheckout({ user, campaignId }: { user: ShopActor; campaignId: string }) {
  const path = `/api/campaigns/${encodeURIComponent(campaignId)}/shop-purchases`;
  const [data, setData] = useState<Summary>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [listingId, setListingId] = useState("");
  const [count, setCount] = useState(1);
  const inflight = useRef(false);
  const request = useRef<{ signature: string; key: string } | undefined>(undefined);
  const offer = data?.offers.find((item) => item.id === listingId);

  useEffect(() => {
    let active = true;
    void shopRequest<Summary>(user, path).then(
      (value) => { if (active) setData(value); },
      (reason) => { if (active) setError(String(reason?.message ?? "Não foi possível abrir a loja.")); },
    );
    return () => { active = false; };
  }, [user, path]);

  async function submit(body: object, success: string) {
    if (inflight.current) return;
    const signature = JSON.stringify(body);
    if (request.current?.signature !== signature) {
      request.current = { signature, key: crypto.randomUUID() };
    }
    inflight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await shopRequest(user, path, { ...body, key: request.current.key });
      request.current = undefined;
      setNotice(success);
      try { setData(await shopRequest<Summary>(user, path)); }
      catch { setError("Operação confirmada. Atualize para ver o saldo e o histórico."); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "A operação não foi confirmada."); }
    finally { inflight.current = false; setBusy(false); }
  }

  function buy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!offer || busy || !Number.isSafeInteger(count) || count < 1 || count > 99) return;
    if (!window.confirm(`Confirmar ${count} × ${offer.name} por ${offer.price * count} ${shopUnit} fictícios?`)) return;
    void submit({ action: "buy", listingId: offer.id, price: offer.price, version: offer.version, quantity: count }, "Compra confirmada.");
  }

  function resolveService(order: ShopServiceRecord, decision: ShopServiceDecision) {
    if (busy || order.status !== "pending") return;
    void submit({ action: "resolve-service", receiptId: order.id, decision },
      decision === "complete" ? "Serviço marcado como concluído." : "Serviço cancelado e créditos devolvidos.");
  }

  return (
    <section aria-label="Compras e inventário da loja" className="grid gap-3 rounded border p-3">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Carregando compras…</p>}
      {data && <>
        <p>Seu saldo: {data.credits} {shopUnit}</p>
        {data.serviceRecordsNeedReview && <p role="status" className="text-sm text-muted-foreground">
          Há registros de serviço que precisam de conferência. As outras compras continuam disponíveis.
        </p>}
        <button type="button" className="justify-self-start underline" disabled={busy} onClick={() => {
          setError("");
          void shopRequest<Summary>(user, path).then(setData, (e) => setError(String(e?.message ?? "Falha ao atualizar.")));
        }}>Atualizar compras e saldo</button>
        <form onSubmit={buy} className="grid gap-2">
          <label>Anúncio <select value={listingId} disabled={busy} onChange={(e) => setListingId(e.target.value)}>
            <option value="">Selecione um item disponível</option>
            {data.offers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.price} {shopUnit}</option>)}
          </select></label>
          <label>Quantidade <input type="number" min={1} max={99} step={1} value={count} disabled={busy} onChange={(e) => setCount(Number(e.target.value))} /></label>
          <button type="submit" className="justify-self-start rounded border px-3 py-1" disabled={busy || !offer}>Confirmar aquisição</button>
        </form>
        <div>
          <h3 className="font-semibold">Histórico de compras</h3>
          {data.purchases.length === 0 ? <p>Nenhuma aquisição.</p> : <ul className="mt-2 grid gap-2">
            {data.purchases.map((item) => <li key={item.id} className="min-w-0 break-words">
              {item.quantity} × {item.name} · {item.kind === "service" ? "Serviço" : "Equipamento"} · {item.total} {shopUnit}
              {item.kind === "service" && <ServiceStatus order={item} />}
            </li>)}
          </ul>}
        </div>
        {data.creditRecipients.length > 0 && <section aria-label="Pedidos de serviço da campanha" className="grid min-w-0 gap-2 border-t pt-3">
          <div>
            <h3 className="font-semibold">Pedidos de serviço</h3>
            <p className="text-sm text-muted-foreground">Confirme quando o serviço for realizado na campanha ou cancele para devolver os créditos.</p>
          </div>
          {data.serviceOrders.length === 0 ? <p>Nenhum serviço solicitado.</p> : <ul className="grid gap-2">
            {data.serviceOrders.map((order) => <li key={order.id} className="grid min-w-0 gap-2 rounded-md border p-3">
              <div className="min-w-0 break-words">
                <p className="font-medium">{order.quantity} × {order.name}</p>
                <p className="text-sm text-muted-foreground">
                  Comprador: {order.buyerLabel ?? `Integrante · pedido ${order.id.slice(0, 8)}`}
                </p>
                <ServiceStatus order={order} />
                {order.stockNeedsReview && <p className="text-sm">O estoque anterior não pôde ser confirmado. Confira o anúncio.</p>}
              </div>
              {order.status === "pending" && <div className="flex flex-wrap gap-2">
                <ServiceDecision order={order} decision="complete" busy={busy} onApply={resolveService} />
                <ServiceDecision order={order} decision="cancel" busy={busy} onApply={resolveService} />
              </div>}
            </li>)}
          </ul>}
        </section>}
        {data.creditRecipients.length > 0 && <form className="grid gap-2 border-t pt-2" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void submit({ action: "credit", recipient: fields.get("recipient"), amount: Number(fields.get("amount")) }, "Créditos lançados.");
        }}>
          <strong>Créditos da campanha (mestre)</strong>
          <label>Integrante <select name="recipient" required disabled={busy}>
            <option value="">Selecione</option>
            {data.creditRecipients.map((id) => <option key={id} value={id}>{id}</option>)}
          </select></label>
          <label>Créditos <input name="amount" required type="number" min={1} step={1} disabled={busy} /></label>
          <button type="submit" className="justify-self-start rounded border px-3 py-1" disabled={busy}>Conceder créditos</button>
        </form>}
      </>}
    </section>
  );
}

function PurchasesForMember({ user }: { user: User }) {
  const [items, setItems] = useState<{ id: string; name: string }[]>();
  const [campaign, setCampaign] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void new LazyCampaignRepository(user.uid).listCampaigns().then(
      (result) => { if (active) setItems(result.map(({ id, name }) => ({ id, name }))); },
      () => { if (active) setError("Não foi possível consultar suas campanhas."); },
    );
    return () => { active = false; };
  }, [user.uid]);
  return <section className="space-y-3" aria-label="Aquisições">
    <h2 className="font-semibold">Aquisições da Loja</h2>
    {error && <p role="alert">{error}</p>}
    {items && <label>Campanha de aquisição <select value={campaign} onChange={(event) => setCampaign(event.target.value)}>
      <option value="">Selecione uma campanha</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>}
    {campaign && <CampaignShopCheckout key={campaign} user={user} campaignId={campaign} />}
  </section>;
}

export function CampaignShopPurchases() {
  const { user } = useAuth();
  return user ? <PurchasesForMember key={user.uid} user={user} /> : null;
}
