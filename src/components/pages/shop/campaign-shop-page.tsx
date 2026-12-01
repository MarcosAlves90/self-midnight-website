"use client";

import { AlertCircle, Store } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { ShopRequestError, shopRequest } from "@/lib/campaign-shop/client";
import type { ShopListing } from "@/lib/campaign-shop/contract";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import { CampaignShopCatalog, shopPrice } from "./campaign-shop-catalog";
import {
  CampaignShopCheckout,
  CampaignShopPurchases,
  type ShopOperation,
  type ShopSummary,
} from "./campaign-shop-purchases";

type CampaignOption = { id: string; name: string };
type Load<T> = { value: T } | { error: string };

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function StoreError({
  children,
  retry,
}: {
  children: string;
  retry?: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertDescription className="gap-3 wrap-anywhere">
        <p>{children}</p>
        {retry && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={retry}
          >
            Tentar novamente
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

function StoreLoading({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}

function StoreEmpty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Store aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function CampaignShopPage() {
  const { user, loading } = useAuth();
  return (
    <div className="min-w-0 space-y-6">
      <PageHeading
        id="shop-title"
        title="Loja"
        description="Encontre equipamentos e serviços para a sua campanha."
      />
      {user ? (
        <MemberStore key={user.uid} user={user} />
      ) : loading ? (
        <StoreLoading label="Carregando a loja…" />
      ) : (
        <StoreEmpty
          title="Entre para acessar a loja"
          description="Os catálogos estão disponíveis para integrantes da campanha."
        />
      )}
    </div>
  );
}

function MemberStore({ user }: { user: User }) {
  const [campaigns, setCampaigns] = useState<Load<CampaignOption[]>>();
  const [campaign, setCampaign] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const uid = user.uid;

  useEffect(() => {
    let current = true;
    void new LazyCampaignRepository(uid).listCampaigns().then(
      (result) => {
        if (!current) return;
        setCampaigns({ value: result.map(({ id, name }) => ({ id, name })) });
        setCampaign((previous) =>
          result.some(({ id }) => id === previous)
            ? previous
            : (result[0]?.id ?? ""),
        );
      },
      () => {
        if (current)
          setCampaigns({ error: "Não foi possível consultar suas campanhas." });
      },
    );
    return () => {
      current = false;
    };
  }, [uid, attempt]);

  if (!campaigns) return <StoreLoading label="Carregando campanhas…" />;
  if ("error" in campaigns)
    return (
      <StoreError
        retry={() => {
          setCampaigns(undefined);
          setAttempt((value) => value + 1);
        }}
      >
        {campaigns.error}
      </StoreError>
    );
  if (!campaigns.value.length) {
    return (
      <StoreEmpty
        title="Nenhuma campanha disponível"
        description="Ao participar de uma campanha, você poderá consultar seu catálogo aqui."
      />
    );
  }

  return (
    <>
      <div className="max-w-sm">
        <Field className="gap-1.5">
          <FieldLabel htmlFor="shop-campaign">Campanha</FieldLabel>
          <NativeSelect
            id="shop-campaign"
            className="h-11 w-full"
            value={campaign}
            disabled={busy}
            onChange={(event) => setCampaign(event.target.value)}
          >
            {campaigns.value.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {campaign && (
        <CampaignStore
          key={campaign}
          user={user}
          campaignId={campaign}
          onBusy={setBusy}
        />
      )}
    </>
  );
}

function CampaignStore({
  user,
  campaignId,
  onBusy,
}: {
  user: User;
  campaignId: string;
  onBusy: (busy: boolean) => void;
}) {
  const path = `/api/campaigns/${encodeURIComponent(campaignId)}`;
  const [catalog, setCatalog] = useState<Load<ShopListing[]>>();
  const [summary, setSummary] = useState<Load<ShopSummary>>();
  const [refreshing, setRefreshing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<ShopListing>();
  const [checkoutError, setCheckoutError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const inflight = useRef(false);
  const generation = useRef(0);
  const nextGeneration = useCallback(() => ++generation.current, []);
  const retry = useRef<{ signature: string; key: string } | undefined>(
    undefined,
  );
  const buyTrigger = useRef<HTMLElement | null>(null);

  const loadSnapshots = useCallback(
    async (token: number) => {
      const [items, purchaseSummary] = await Promise.allSettled([
        shopRequest<{ listings: ShopListing[] }>(user, `${path}/shop-catalog`),
        shopRequest<ShopSummary>(user, `${path}/shop-purchases`),
      ]);
      if (token !== generation.current) return;
      setCatalog(
        items.status === "fulfilled"
          ? { value: items.value.listings }
          : {
              error: message(
                items.reason,
                "Não foi possível carregar o catálogo.",
              ),
            },
      );
      setSummary(
        purchaseSummary.status === "fulfilled"
          ? { value: purchaseSummary.value }
          : {
              error: message(
                purchaseSummary.reason,
                "Não foi possível carregar seu saldo e aquisições.",
              ),
            },
      );
      setRefreshing(false);
    },
    [path, user],
  );

  useEffect(() => {
    let current = true;
    const token = nextGeneration();
    // Give a dismissed/replaced campaign no opportunity to start a request.
    queueMicrotask(() => {
      if (current) void loadSnapshots(token);
    });
    return () => {
      current = false;
      nextGeneration();
    };
  }, [loadSnapshots, nextGeneration]);

  function refresh() {
    if (refreshing || inflight.current) return;
    setRefreshing(true);
    setActionError("");
    void loadSnapshots(nextGeneration());
  }

  function closeCheckout() {
    setDraft(undefined);
    setCheckoutError("");
    requestAnimationFrame(() => {
      const trigger = buyTrigger.current;
      (trigger?.isConnected
        ? trigger
        : document.getElementById("shop-campaign")
      )?.focus();
    });
  }

  async function submit(body: ShopOperation) {
    if (inflight.current || refreshing) return;
    const signature = JSON.stringify(body);
    if (retry.current?.signature !== signature)
      retry.current = { signature, key: crypto.randomUUID() };
    inflight.current = true;
    setBusy(true);
    onBusy(true);
    setNotice("");
    setActionError("");
    setCheckoutError("");
    try {
      await shopRequest(user, `${path}/shop-purchases`, {
        ...body,
        key: retry.current.key,
      });
      retry.current = undefined;
      setNotice(
        body.action === "buy" ? "Aquisição confirmada." : "Créditos lançados.",
      );
      setRefreshing(true);
      await loadSnapshots(nextGeneration());
      if (body.action === "buy") closeCheckout();
    } catch (error) {
      const failure = message(error, "A operação não foi confirmada.");
      if (
        body.action === "buy" &&
        error instanceof ShopRequestError &&
        error.status === 409
      ) {
        // The transaction rejected the exact request. Reopen from the new
        // catalogue instead of silently using a different price or version.
        retry.current = undefined;
        setRefreshing(true);
        await loadSnapshots(nextGeneration());
        setActionError(failure);
        closeCheckout();
      } else if (body.action === "buy") {
        // A network/server error may have occurred after the purchase committed.
        // Leave the draft and its original key in place for an exact replay.
        setCheckoutError(failure);
      } else {
        setActionError(failure);
      }
    } finally {
      inflight.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  const data = summary && "value" in summary ? summary.value : undefined;
  return (
    <div className="@container/store space-y-4">
      {data && (
        <Button
          asChild
          variant="outline"
          className="min-h-11 @min-[58rem]/store:hidden"
        >
          <a href="#shop-purchases-title">
            Saldo e aquisições · {shopPrice(data.credits)}
          </a>
        </Button>
      )}
      {actionError && <StoreError>{actionError}</StoreError>}
      {notice && (
        <p
          role="status"
          className="rounded-md border bg-card px-4 py-3 text-sm font-medium"
        >
          {notice}
        </p>
      )}
      <div className="grid min-w-0 items-start gap-6 @min-[58rem]/store:grid-cols-[minmax(0,1fr)_minmax(15rem,19rem)]">
        <div className="min-w-0">
          {catalog && "value" in catalog ? (
            <CampaignShopCatalog
              listings={catalog.value}
              offers={data?.offers ?? []}
              disabled={refreshing || busy}
              onBuy={(offer, trigger) => {
                buyTrigger.current = trigger;
                setCheckoutError("");
                setDraft(offer);
              }}
            />
          ) : catalog ? (
            <StoreError retry={refresh}>{catalog.error}</StoreError>
          ) : (
            <StoreLoading label="Carregando catálogo…" />
          )}
        </div>
        <div className="min-w-0">
          {data ? (
            <CampaignShopPurchases
              data={data}
              busy={busy}
              refreshing={refreshing}
              onRefresh={refresh}
              onCredit={(operation) => void submit(operation)}
            />
          ) : summary && "error" in summary ? (
            <StoreError retry={refresh}>{summary.error}</StoreError>
          ) : (
            <StoreLoading label="Carregando saldo e aquisições…" />
          )}
        </div>
      </div>
      {draft && data && (
        <CampaignShopCheckout
          offer={draft}
          credits={data.credits}
          busy={busy}
          refreshing={refreshing}
          error={checkoutError}
          onClose={closeCheckout}
          onBuy={(operation) => void submit(operation)}
        />
      )}
    </div>
  );
}
