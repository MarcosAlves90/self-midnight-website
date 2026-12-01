import { History, RefreshCw, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { ShopListing } from "@/lib/campaign-shop/contract";
import { shopKind, shopPrice } from "./campaign-shop-catalog";

export type ShopSummary = {
  credits: number;
  offers: ShopListing[];
  purchases: {
    id: string;
    name: string;
    kind: ShopListing["kind"];
    quantity: number;
    total: number;
  }[];
  creditRecipients: string[];
};

export type ShopOperation =
  | {
      action: "buy";
      listingId: string;
      price: number;
      version: number;
      quantity: number;
    }
  | { action: "credit"; recipient: string; amount: number };

export function CampaignShopPurchases({
  data,
  busy,
  refreshing,
  onRefresh,
  onCredit,
}: {
  data: ShopSummary;
  busy: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onCredit: (operation: Extract<ShopOperation, { action: "credit" }>) => void;
}) {
  function credit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const recipient = String(fields.get("recipient") ?? "");
    const amount = Number(fields.get("amount"));
    if (
      !data.creditRecipients.includes(recipient) ||
      !Number.isSafeInteger(amount) ||
      amount < 1
    )
      return;
    onCredit({ action: "credit", recipient, amount });
  }

  return (
    <section
      aria-labelledby="shop-purchases-title"
      className="min-w-0 space-y-4"
    >
      <Card className="gap-4 py-4">
        <CardHeader className="px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <h2
                id="shop-purchases-title"
                tabIndex={-1}
                className="scroll-mt-20 font-semibold"
              >
                Seu saldo
              </h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              disabled={busy || refreshing}
              onClick={onRefresh}
              aria-label="Atualizar loja e saldo"
              title="Atualizar loja e saldo"
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </div>
          <p className="wrap-anywhere text-xl font-semibold tabular-nums">
            {shopPrice(data.credits)}
          </p>
          <p className="text-xs text-muted-foreground">
            Créditos da campanha. Não é dinheiro real.
          </p>
        </CardHeader>
        <CardContent className="space-y-3 border-t px-4 pt-4">
          <h3 className="flex items-center gap-2 font-medium">
            <History
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />{" "}
            Aquisições
          </h3>
          {data.purchases.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Você ainda não adquiriu nenhum item.
            </p>
          ) : (
            <ul className="divide-y rounded-md border">
              {data.purchases.map((item) => (
                <li key={item.id} className="space-y-0.5 px-3 py-2 text-sm">
                  <p className="wrap-anywhere font-medium">
                    {item.quantity} × {item.name}
                  </p>
                  <p className="wrap-anywhere text-xs text-muted-foreground">
                    {shopKind(item.kind)} · {shopPrice(item.total)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {data.creditRecipients.length > 0 && (
        <Card className="gap-0 py-0">
          <details className="group">
            <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
              Conceder créditos
            </summary>
            <form className="grid gap-3 border-t p-4" onSubmit={credit}>
              <Field className="gap-1.5">
                <FieldLabel htmlFor="credit-member">Integrante</FieldLabel>
                <NativeSelect
                  id="credit-member"
                  className="h-11 w-full"
                  name="recipient"
                  required
                  disabled={busy || refreshing}
                >
                  <option value="">Selecione</option>
                  {data.creditRecipients.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field className="gap-1.5">
                <FieldLabel htmlFor="credit-amount">Créditos</FieldLabel>
                <Input
                  id="credit-amount"
                  className="h-11"
                  name="amount"
                  required
                  type="number"
                  min={1}
                  step={1}
                  disabled={busy || refreshing}
                />
              </Field>
              <Button
                className="min-h-11 justify-self-start"
                type="submit"
                variant="outline"
                disabled={busy || refreshing}
              >
                Conceder
              </Button>
            </form>
          </details>
        </Card>
      )}
    </section>
  );
}

export function CampaignShopCheckout({
  offer,
  credits,
  busy,
  refreshing,
  error,
  onClose,
  onBuy,
}: {
  offer: ShopListing;
  credits: number;
  busy: boolean;
  refreshing: boolean;
  error: string;
  onClose: () => void;
  onBuy: (operation: Extract<ShopOperation, { action: "buy" }>) => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const count = Number(quantity);
  const max = Math.min(99, offer.stock ?? 99, offer.limitPerMember ?? 99);
  const total = offer.price * count;
  const valid =
    Number.isSafeInteger(count) &&
    count > 0 &&
    count <= max &&
    Number.isSafeInteger(total);
  const affordable = valid && total <= credits;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">
            Adquirir {offer.name}
          </DialogTitle>
          <DialogDescription>
            Use os créditos fictícios desta campanha.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && !refreshing && affordable)
              onBuy({
                action: "buy",
                listingId: offer.id,
                price: offer.price,
                version: offer.version,
                quantity: count,
              });
          }}
        >
          <Field className="gap-1.5">
            <FieldLabel htmlFor="shop-purchase-quantity">Quantidade</FieldLabel>
            <Input
              id="shop-purchase-quantity"
              className="h-11"
              type="number"
              min={1}
              max={max}
              step={1}
              required
              value={quantity}
              disabled={busy || refreshing}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </Field>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
            <dt className="text-muted-foreground">Preço unitário</dt>
            <dd>{shopPrice(offer.price)}</dd>
            <dt className="text-muted-foreground">Seu saldo</dt>
            <dd>{shopPrice(credits)}</dd>
            <dt className="font-medium">Total</dt>
            <dd className="font-semibold tabular-nums">
              {valid ? shopPrice(total) : "—"}
            </dd>
          </dl>
          {valid && !affordable && (
            <p role="status" className="text-sm text-destructive">
              Saldo insuficiente para esta quantidade.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="min-h-11"
              disabled={busy || refreshing || !affordable}
            >
              {busy ? "Confirmando…" : "Confirmar aquisição"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
