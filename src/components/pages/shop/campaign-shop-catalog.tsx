import { Package, Search, Wrench } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { shopUnit, type ShopListing } from "@/lib/campaign-shop/contract";
import { filterShopListings } from "@/lib/campaign-shop/filter";

const number = new Intl.NumberFormat("pt-BR");

export function shopPrice(credits: number) {
  return `${number.format(credits)} ${shopUnit}`;
}

export function shopKind(kind: ShopListing["kind"]) {
  return kind === "equipment" ? "Equipamento" : "Serviço";
}

export function CampaignShopCatalog({
  listings,
  offers,
  disabled,
  onBuy,
}: {
  listings: ShopListing[];
  offers: ShopListing[];
  disabled: boolean;
  onBuy: (offer: ShopListing, trigger: HTMLElement) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [stock, setStock] = useState("all");
  const filtered = filterShopListings(listings, query, kind, stock);
  const offersById = new Map(offers.map((offer) => [offer.id, offer]));
  const hasFilters = !!query || kind !== "all" || stock !== "all";

  return (
    <section
      className="@container/shop min-w-0 space-y-4"
      aria-labelledby="shop-catalog-title"
    >
      <div className="space-y-1">
        <h2 id="shop-catalog-title" className="text-lg font-semibold">
          Catálogo
        </h2>
        <p className="text-sm text-muted-foreground">
          Consulte os itens publicados nesta campanha.
        </p>
      </div>
      {listings.length > 0 && (
        <div className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 @min-[32rem]/shop:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Field className="col-span-2 gap-1.5 @min-[32rem]/shop:col-span-1">
            <FieldLabel htmlFor="shop-search">Pesquisar</FieldLabel>
            <div className="relative">
              <Search
                className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="shop-search"
                className="h-11 ps-9"
                type="search"
                placeholder="Nome ou descrição"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="shop-kind">Tipo</FieldLabel>
            <NativeSelect
              id="shop-kind"
              className="h-11 w-full"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="all">Todos</option>
              <option value="equipment">Equipamentos</option>
              <option value="service">Serviços</option>
            </NativeSelect>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="shop-stock">Disponibilidade</FieldLabel>
            <NativeSelect
              id="shop-stock"
              className="h-11 w-full"
              value={stock}
              onChange={(event) => setStock(event.target.value)}
            >
              <option value="all">Todos</option>
              <option value="available">Disponíveis</option>
              <option value="unavailable">Esgotados</option>
            </NativeSelect>
          </Field>
        </div>
      )}
      {filtered.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {listings.length ? (
                <Search aria-hidden="true" />
              ) : (
                <Package aria-hidden="true" />
              )}
            </EmptyMedia>
            <EmptyTitle>
              {listings.length ? "Nenhum resultado" : "Catálogo vazio"}
            </EmptyTitle>
            <EmptyDescription>
              {listings.length
                ? "Tente outra busca ou limpe os filtros."
                : "Esta campanha ainda não publicou nenhum item."}
            </EmptyDescription>
          </EmptyHeader>
          {hasFilters && (
            <EmptyContent>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setQuery("");
                  setKind("all");
                  setStock("all");
                }}
              >
                Limpar filtros
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <ul className="grid gap-3 @min-[30rem]/shop:grid-cols-2">
          {filtered.map((listed) => {
            const offer = offersById.get(listed.id);
            const item = offer ?? listed;
            const Icon = item.kind === "equipment" ? Package : Wrench;
            const available = item.stock !== 0;
            return (
              <li key={item.id} className="min-w-0">
                <Card className="h-full gap-4 py-4">
                  <CardHeader className="px-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Icon className="size-4" aria-hidden="true" />{" "}
                      {shopKind(item.kind)}
                    </div>
                    <h3 className="wrap-anywhere font-semibold">{item.name}</h3>
                  </CardHeader>
                  <CardContent className="flex-1 space-y-3 px-4 text-sm">
                    <p className="wrap-anywhere whitespace-pre-line text-muted-foreground">
                      {item.description}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.stock === null
                        ? "Disponível"
                        : available
                          ? `Em estoque: ${number.format(item.stock)}`
                          : "Esgotado"}
                      {item.limitPerMember !== null &&
                        ` · Limite por integrante: ${number.format(item.limitPerMember)}`}
                    </p>
                  </CardContent>
                  <CardFooter className="flex-wrap justify-between gap-x-3 gap-y-2 border-t px-4 pt-3">
                    <p className="wrap-anywhere text-sm font-semibold tabular-nums">
                      {shopPrice(item.price)}
                    </p>
                    {offer && (
                      <Button
                        className="min-h-11"
                        disabled={disabled}
                        onClick={(event) => onBuy(offer, event.currentTarget)}
                        aria-label={`Adquirir ${item.name}`}
                      >
                        Adquirir
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
