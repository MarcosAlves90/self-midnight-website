"use client";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import { shopRequest } from "@/lib/campaign-shop/client";
import { shopUnit, type ShopListing } from "@/lib/campaign-shop/contract";

import { filterShopListings } from "@/lib/campaign-shop/filter";
import type { User } from "firebase/auth";

type CampaignOption = { id: string; name: string };

export function CampaignShopCatalog() {
  const { user, loading } = useAuth();
  if (!user) return <p role="status">{loading ? "Carregando…" : "Entre para ver as lojas das suas campanhas."}</p>;
  return <MemberCatalog key={user.uid} user={user} />;
}

function MemberCatalog({ user }: { user: User }) {
  const [campaigns, setCampaigns] = useState<CampaignOption[]>();
  const [campaignId, setCampaignId] = useState("");
  const [catalog, setCatalog] = useState<{ id: string; listings: ShopListing[] }>();
  const [failure, setFailure] = useState<{ scope: string; message: string }>();
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [stock, setStock] = useState("all");

  useEffect(() => {
    let active = true;
    if (user) void new LazyCampaignRepository(user.uid).listCampaigns().then(
      (items) => {
        if (active) {
          setCampaigns(items.map(({ id, name }) => ({ id, name })));
          setCampaignId((current) => items.some(({ id }) => id === current) ? current : (items[0]?.id ?? ""));
        }
      },
      () => { if (active) setFailure({ scope: "", message: "Não foi possível consultar suas campanhas." }); },
    );
    return () => { active = false; };
  }, [user, reload]);

  useEffect(() => {
    let active = true;
    if (user && campaignId) void shopRequest<{ listings: ShopListing[] }>(
      user, `/api/campaigns/${encodeURIComponent(campaignId)}/shop-catalog`,
    ).then(
      (data) => { if (active) setCatalog({ id: campaignId, listings: data.listings }); },
      (error) => { if (active) setFailure({ scope: campaignId, message: String(error?.message ?? "Falha na loja.") }); },
    );
    return () => { active = false; };
  }, [user, campaignId, reload]);

  const error = failure?.scope === "" || failure?.scope === campaignId ? failure : undefined;
  const items = catalog?.id === campaignId ? filterShopListings(catalog.listings, query, kind, stock) : undefined;
  return (
    <section className="grid gap-4" aria-label="Catálogo de campanhas">
      {error && <div><p role="alert">{error.message}</p><button type="button" onClick={() => {
        setFailure(undefined); setCatalog(undefined); setReload(Number(reload) + 1);
      }}>Tentar novamente</button></div>}
      {!campaigns && !error && <p role="status">Carregando campanhas…</p>}
      {campaigns?.length === 0 && <p>Você ainda não participa de uma campanha.</p>}
      {!!campaigns?.length && <>
        <label>Campanha <NativeSelect value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
          {campaigns.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </NativeSelect></label>
        <div className="flex flex-wrap gap-4">
          <label>Pesquisar <Input className="rounded border p-1" type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <label>Tipo <NativeSelect value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">Todos</option><option value="equipment">Equipamento</option><option value="service">Serviço</option>
          </NativeSelect></label>
          <label>Disponibilidade <NativeSelect value={stock} onChange={(event) => setStock(event.target.value)}>
            <option value="all">Todos</option><option value="available">Disponíveis</option><option value="unavailable">Esgotados</option>
          </NativeSelect></label>
        </div>
        {!items && !error && <p role="status">Carregando itens da campanha…</p>}
        {items?.length === 0 && <p role="status">Nenhum anúncio encontrado para estes filtros.</p>}
        {!!items?.length && <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => <li key={item.id} className="space-y-1 rounded border p-3">
            <h2 className="font-semibold">{item.name}</h2>
            <p className="text-sm">{item.description}</p>
            <p>{item.price} {shopUnit} · {item.kind === "equipment" ? "Equipamento" : "Serviço"}</p>
            <p>{item.stock === 0 ? "Esgotado" : (item.stock === null ? "Disponível" : `${item.stock} disponível(is)`)}</p>
            {item.limitPerMember !== null && <p>Limite por integrante: {item.limitPerMember}</p>}
          </li>)}
        </ul>}
      </>}
    </section>
  );
}
