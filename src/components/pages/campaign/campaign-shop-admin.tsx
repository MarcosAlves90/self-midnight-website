"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState, type FormEvent } from "react";
import { shopRequest, type ShopActor } from "@/lib/campaign-shop/client";
import { readShopInput, type ShopListing } from "@/lib/campaign-shop/contract";

type Props = { actor: ShopActor; campaignId: string };

function Form({ listing, disabled, save }: {
  listing?: ShopListing;
  disabled: boolean;
  save: (body: object) => Promise<boolean>;
}) {
  return (
    <form key={listing?.version ?? 0} className="grid gap-2 rounded border p-3 text-sm" onSubmit={async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const optional = (key: string) => data.get(key) === "" ? null : Number(data.get(key));
      const success = await save({
        ...(listing ? { id: listing.id, version: listing.version } : {}),
        listing: {
          name: data.get("name"), description: data.get("description"), kind: data.get("kind"),
          price: Number(data.get("price")), stock: optional("stock"), limitPerMember: optional("limitPerMember"),
          published: data.has("published"),
        },
      });
      if (success && !listing) form.reset();
    }}>
      <strong>{listing ? listing.name : "Novo anúncio"}</strong>
      <label>Nome <Input name="name" required maxLength={100} defaultValue={listing?.name} className="block w-full rounded border bg-background p-1" /></label>
      <label>Descrição <Textarea name="description" required maxLength={1000} defaultValue={listing?.description} className="block w-full rounded border bg-background p-1" /></label>
      <label>Tipo <NativeSelect name="kind" defaultValue={listing?.kind ?? "equipment"}><option value="equipment">Equipamento</option><option value="service">Serviço</option></NativeSelect></label>
      <label>Preço em créditos <Input name="price" required min={0} step={1} type="number" defaultValue={listing?.price ?? 0} /></label>
      <label>Estoque (vazio = ilimitado) <Input name="stock" min={0} step={1} type="number" defaultValue={listing?.stock ?? ""} /></label>
      <label>Limite por integrante (vazio = nenhum) <Input name="limitPerMember" min={1} step={1} type="number" defaultValue={listing?.limitPerMember ?? ""} /></label>
      <label><Checkbox name="published" defaultChecked={listing?.published ?? false} /> Publicar para integrantes</label>
      <button type="submit" disabled={disabled} className="justify-self-start rounded border px-3 py-1">Salvar anúncio</button>
    </form>
  );
}

function Manager({ actor, campaignId }: Props) {
  const path = `/api/campaigns/${encodeURIComponent(campaignId)}/shop-admin`;
  const [listings, setListings] = useState<ShopListing[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void shopRequest<{ listings: ShopListing[] }>(actor, path).then(
      (data) => { if (active) setListings(data.listings); },
      (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Falha ao abrir o catálogo."); },
    );
    return () => { active = false; };
  }, [actor, path]);

  async function save(body: object) {
    setBusy(true);
    setError("");
    try {
      if ("listing" in body) readShopInput(body.listing);
      const { listing } = await shopRequest<{ listing: ShopListing }>(actor, path, body);
      setListings((current) => current?.some(({ id }) => id === listing.id)
        ? current.map((item) => item.id === listing.id ? listing : item)
        : [...(current ?? []), listing]);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar.");
      return false;
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Créditos fictícios desta campanha. Publicar ou retirar um anúncio não altera fichas nem custos de construção.</p>
      {error && <p role="alert">{error}</p>}
      {!listings && !error && <p role="status">Carregando catálogo…</p>}
      {listings && <>
        <Form disabled={busy} save={save} />
        {listings.map((listing) => <Form key={listing.id} listing={listing} disabled={busy} save={save} />)}
      </>}
    </div>
  );
}

export function CampaignShopAdmin(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Catálogo da campanha" className="space-y-2">
      <button type="button" aria-expanded={open} className="rounded border px-3 py-1 text-sm"
        onClick={() => setOpen(!open)}>Gerenciar catálogo da Loja</button>
      {open && <Manager {...props} />}
    </section>
  );
}
