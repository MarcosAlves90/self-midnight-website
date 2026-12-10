"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

type Piece = { id: string; label: string };
type Stack = Piece & { quantity: number; version: number };
type Offer = { id: string; version: number; item: string; quantity: number; from: string; to: string; incoming: boolean };
type InventoryView = {
  selected: string | null; owned: Piece[]; recipients: Piece[];
  items: Stack[]; scene: Stack[]; canManageScene: boolean; offers: Offer[];
};

export function TabletopNarrativeItems({ encounterId, user }: {
  encounterId: string;
  user: { getIdToken: () => Promise<string> };
}) {
  const [view, setView] = useState<InventoryView>();
  const [sheet, setSheet] = useState("");
  const [stack, setStack] = useState("");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("1");
  const [label, setLabel] = useState("");
  const [newAmount, setNewAmount] = useState("1");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const epoch = useRef(0);
  const url = "/api/encounters/" + encodeURIComponent(encounterId) + "/narrative-items";
  const call = useCallback(async (path: string, body?: object, signal?: AbortSignal) => {
    const token = await user.getIdToken();
    const res = await fetch(path, {
      method: body ? "POST" : "GET", signal,
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(typeof json.message === "string" ? json.message : "Não foi possível consultar os itens.");
    return json;
  }, [user]);
  const reload = useCallback(async (signal?: AbortSignal, quiet = false) => {
    const request = ++epoch.current;
    try {
      const items = await call(url + (sheet ? "?sheet=" + encodeURIComponent(sheet) : ""), undefined, signal);
      if (!signal?.aborted && request === epoch.current) setView(items);
    } catch (cause) {
      if (!signal?.aborted && request === epoch.current && !quiet)
        setError(cause instanceof Error ? cause.message : "Não foi possível consultar os itens.");
    }
  }, [call, sheet, url]);
  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    const timer = window.setInterval(() => {
      if (!pending.current && !document.hidden) void reload(controller.signal, true);
    }, 12000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [reload]);

  const send = async (command: object, noticeFor: (result: Record<string, unknown>) => string) => {
    if (pending.current) return;
    pending.current = true;
    epoch.current += 1;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await call(url, command);
      setNotice(noticeFor(result));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível alterar os itens.");
      await reload(undefined, true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const canShow = view && (!sheet || view.selected === sheet);
  const available = canShow ? view : undefined;
  const scene = stack.startsWith("scene:");
  const stackId = stack.slice(stack.indexOf(":") + 1);
  const current = (scene ? available?.scene : available?.items)?.find(({id}) => id === stackId);
  const myIds = new Set(available?.owned.map(({id}) => id));
  const targets = available?.recipients.filter(({id}) => scene || !myIds.has(id)) ?? [];
  const count = Number(amount);
  const ready = !!current && targets.some(({id}) => id === recipient) && Number.isSafeInteger(count) && count > 0 && count <= current.quantity;
  function offer(event: FormEvent) {
    event.preventDefault();
    if (!ready || !current) return;
    void send({
      type: scene ? "handoff" : "offer", stackId, sourceVersion: current.version,
      destinationId: recipient, quantity: count,
      ...(scene ? {} : { sourceId: available?.selected, nonce: crypto.randomUUID() }),
    }, (result) => scene
      ? `${result.quantity} × ${result.item} entregue para ${result.to}.`
      : `Oferta de ${result.quantity} × ${result.item} enviada para ${result.to}.`);
  }

  return <section className="grid min-w-0 gap-4 text-sm" aria-label="Itens da mesa">
    {!available && !error && <p role="status">Carregando itens…</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {available && <>
      <p className="text-muted-foreground">Itens da história, separados dos Pontos de Equipamento. Só as contas envolvidas veem uma oferta.</p>
      {!!available.owned.length && <label className="grid gap-1">Minha ficha
        <NativeSelect value={available.selected ?? ""} disabled={busy} onChange={(event) => {
          setError(""); setSheet(event.currentTarget.value); setStack(""); setRecipient("");
        }}>
          {available.owned.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </NativeSelect>
      </label>}
      {!available.owned.length && !available.canManageScene && <p>Adicione sua ficha à mesa para receber ou oferecer itens.</p>}
      {!!available.owned.length && !available.items.length && <p>Sua ficha ainda não tem itens da história.</p>}
      {available.canManageScene && <form className="grid gap-2 rounded-md border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send({ type: "stock", label, quantity: Number(newAmount) }, () => "Item guardado no cenário.");
        }}>
        <h3 className="font-medium">Adicionar ao cenário</h3>
        <label className="grid gap-1">Nome do item<Input required maxLength={80} value={label} onChange={(event) => setLabel(event.currentTarget.value)} /></label>
        <label className="grid gap-1">Quantidade no cenário<Input type="number" min={1} max={9999} step={1} required
          value={newAmount} onChange={(event) => setNewAmount(event.currentTarget.value)} /></label>
        <Button disabled={busy} type="submit">Guardar no cenário</Button>
      </form>}
      {(available.items.length > 0 || available.scene.length > 0) && <form onSubmit={offer} className="grid gap-2 rounded-md border p-3">
        <h3 className="font-medium">Transferir item</h3>
        <label className="grid gap-1">Item
          <NativeSelect value={stack} disabled={busy} onChange={(event) => {
            setStack(event.currentTarget.value); setAmount("1"); setRecipient("");
          }}>
            <option value="">Selecione o item</option>
            {available.items.length > 0 && <optgroup label="Minha ficha">
              {available.items.map((item) => <option key={item.id} value={"personal:" + item.id}>{item.label} × {item.quantity}</option>)}
            </optgroup>}
            {available.scene.length > 0 && <optgroup label="Cenário">
              {available.scene.map((item) => <option key={item.id} value={"scene:" + item.id}>{item.label} × {item.quantity}</option>)}
            </optgroup>}
          </NativeSelect>
        </label>
        <label className="grid gap-1">Destino
          <NativeSelect value={recipient} disabled={busy || !current} onChange={(event) => setRecipient(event.currentTarget.value)}>
            <option value="">Escolha quem recebe</option>
            {targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </NativeSelect>
        </label>
        <label className="grid gap-1">Quantidade a transferir
          <Input type="number" min={1} max={current?.quantity ?? 1} step={1} value={amount}
            onChange={(event) => setAmount(event.currentTarget.value)} disabled={busy || !current} />
        </label>
        <Button type="submit" disabled={!ready || busy}>{scene ? "Entregar item do cenário" : "Enviar oferta"}</Button>
      </form>}
      {!!available.offers.length && <section aria-label="Ofertas pendentes" className="grid gap-2">
        <h3 className="font-medium">Ofertas pendentes</h3>
        <ul className="grid gap-2">
          {available.offers.map((entry) => {
            const respond = (decision: "accept" | "decline" | "cancel") =>
              void send({ type: "respond", offerId: entry.id, version: entry.version, decision },
                (result) => decision === "accept" ? `${result.from} entregou ${result.quantity} × ${result.item} para ${result.to}.`
                  : decision === "cancel" ? "Oferta cancelada." : "Oferta recusada.");
            return <li key={entry.id} className="grid gap-2 rounded-md border p-3">
              <p>{entry.quantity} × {entry.item} <span className="text-muted-foreground">de {entry.from} para {entry.to}</span></p>
              <div className="flex flex-wrap gap-2">
                {entry.incoming ? <>
                  <Button type="button" size="sm" disabled={busy} onClick={() => respond("accept")}>Aceitar</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => respond("decline")}>Recusar</Button>
                </> : <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => respond("cancel")}>Cancelar oferta</Button>}
              </div>
            </li>;
          })}
        </ul>
      </section>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => { setError(""); void reload(); }}>Atualizar lista</Button>
    </>}
  </section>;
}
