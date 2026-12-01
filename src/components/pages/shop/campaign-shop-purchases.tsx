"use client";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "@/contexts/AuthContext";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import { shopRequest } from "@/lib/campaign-shop/client";
import { shopUnit, type ShopListing } from "@/lib/campaign-shop/contract";

type Summary = {
  credits: number;
  offers: ShopListing[];
  purchases: { id: string; name: string; kind: string; quantity: number; total: number }[];
  creditRecipients: string[];
};

function Checkout({ user, campaignId }: { user: User; campaignId: string }) {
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

  return (
    <section aria-label="Compras e inventário da loja" className="grid gap-3 rounded border p-3">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Carregando compras…</p>}
      {data && <>
        <p>Seu saldo: {data.credits} {shopUnit}</p>
        <button type="button" className="justify-self-start underline" disabled={busy} onClick={() => {
          setError("");
          void shopRequest<Summary>(user, path).then(setData, (e) => setError(String(e?.message ?? "Falha ao atualizar.")));
        }}>Atualizar compras e saldo</button>
        <form onSubmit={buy} className="grid gap-2">
          <label>Anúncio <NativeSelect value={listingId} disabled={busy} onChange={(e) => setListingId(e.target.value)}>
            <option value="">Selecione um item disponível</option>
            {data.offers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.price} {shopUnit}</option>)}
          </NativeSelect></label>
          <label>Quantidade <Input type="number" min={1} max={99} step={1} value={count} disabled={busy} onChange={(e) => setCount(Number(e.target.value))} /></label>
          <button type="submit" className="justify-self-start rounded border px-3 py-1" disabled={busy || !offer}>Confirmar aquisição</button>
        </form>
        <h3 className="font-semibold">Inventário da Loja</h3>
        {data.purchases.length === 0 ? <p>Nenhuma aquisição.</p> : <ul className="list-disc pl-5">
          {data.purchases.map((item) => <li key={item.id}>{item.quantity} × {item.name} · {item.kind === "service" ? "Serviço" : "Equipamento"} · {item.total} {shopUnit}</li>)}
        </ul>}
        {data.creditRecipients.length > 0 && <form className="grid gap-2 border-t pt-2" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void submit({ action: "credit", recipient: fields.get("recipient"), amount: Number(fields.get("amount")) }, "Créditos lançados.");
        }}>
          <strong>Créditos da campanha (mestre)</strong>
          <label>Integrante <NativeSelect name="recipient" required disabled={busy}>
            <option value="">Selecione</option>
            {data.creditRecipients.map((id) => <option key={id} value={id}>{id}</option>)}
          </NativeSelect></label>
          <label>Créditos <Input name="amount" required type="number" min={1} step={1} disabled={busy} /></label>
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
    {items && <label>Campanha de aquisição <NativeSelect value={campaign} onChange={(event) => setCampaign(event.target.value)}>
      <option value="">Selecione uma campanha</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </NativeSelect></label>}
    {campaign && <Checkout key={campaign} user={user} campaignId={campaign} />}
  </section>;
}

export function CampaignShopPurchases() {
  const { user } = useAuth();
  return user ? <PurchasesForMember key={user.uid} user={user} /> : null;
}
