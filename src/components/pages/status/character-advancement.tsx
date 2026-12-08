"use client";
import { ChevronsUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { useAuth } from "@/contexts/AuthContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import type { AdvancementLine } from "@/lib/character-advancement";
import { PURCHASABLE_DEFENSE_IDS } from "@/modules/character-defense/domain/types";

type Trait = { id: string; name: string };
type Summary = { approved: boolean; version: number; awardedRemaining: number;
  history: { id: string; cost: number; availableAfter: number; createdAt: string; lines: AdvancementLine[] }[];
  attributes: Trait[]; skills: Trait[] };
const defenseOptions = PURCHASABLE_DEFENSE_IDS.map((id) => ({ id, name: id }));

async function request<T>(user: User, path: string, body?: object): Promise<T> {
  const token = await user.getIdToken();
  const response = await fetch(path, {
    cache: "no-store", method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) throw new Error(json?.message ?? "Avanço indisponível.");
  return json as T;
}

function AdvancementForm({ user, characterId, campaignId }: { user: User; characterId: string; campaignId: string }) {
  const route = `/api/campaigns/${encodeURIComponent(campaignId)}/advancements`;
  const view = `${route}?characterId=${encodeURIComponent(characterId)}`;
  const [summary, setSummary] = useState<Summary>();
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [lines, setLines] = useState<AdvancementLine[]>([]);
  const [kind, setKind] = useState<AdvancementLine["kind"]>("ability");
  const [trait, setTrait] = useState("");
  const [ranks, setRanks] = useState(1);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const replay = useRef<{ key: string; signature: string } | undefined>(undefined);
  const traitOptions = kind === "ability" ? summary?.attributes : kind === "skill" ? summary?.skills : defenseOptions;

  useEffect(() => {
    let live = true;
    void request<Summary>(user, view).then(
      (data) => { if (live) setSummary(data); },
      (cause) => { if (live) setFailure(String(cause?.message ?? "Não foi possível carregar o avanço.")); },
    );
    return () => { live = false; };
  }, [user, view]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!summary?.approved || !lines.length || active.current) return;
    active.current = true;
    setBusy(true);
    setFailure("");
    setNotice("");
    const data = { characterId, version: summary.version, lines };
    const signature = JSON.stringify(data);
    if (replay.current?.signature !== signature) replay.current = { key: crypto.randomUUID(), signature };
    try {
      const { receipt } = await request<{ receipt: { cost: number; availableAfter: number } }>(
        user, route, { ...data, key: replay.current.key },
      );
      replay.current = undefined;
      setLines([]);
      setNotice(`Avanço registrado: ${receipt.cost} Power Point(s) gastos; ${receipt.availableAfter} disponíveis.`);
      try { setSummary(await request<Summary>(user, view)); }
      catch { setSummary(undefined); setFailure("Avanço confirmado. Reabra o painel para atualizar."); }
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Não foi possível confirmar o avanço.");
    } finally { active.current = false; setBusy(false); }
  }

  return <div className="grid gap-2">
    {failure && <p role="alert">{failure}</p>}
    {notice && <p role="status">{notice}</p>}
    {!summary && !failure && <p role="status">Carregando avanço…</p>}
    {summary && <>
      <p>Power Points concedidos ainda não registrados como gastos: {summary.awardedRemaining}.</p>
      {!summary.approved ? <p>O mestre precisa aprovar a revisão atual.</p> : <form onSubmit={submit} className="grid gap-2">
        <p>Adicione todas as melhorias juntas. Uma edição inicia nova revisão narrativa.</p>
        <label>Tipo <NativeSelect value={kind} disabled={busy} onChange={(e) => { setKind(e.target.value as AdvancementLine["kind"]); setTrait(""); }}>
          <option value="ability">Atributo</option><option value="skill">Perícia</option><option value="defense">Defesa</option>
        </NativeSelect></label>
        <label>Característica <NativeSelect value={trait} disabled={busy} onChange={(e) => setTrait(e.target.value)}>
          <option value="">Selecione</option>{traitOptions?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
        </NativeSelect></label>
        <label>Graduações <Input type="number" min={1} max={20} step={1} value={ranks} disabled={busy} onChange={(e) => setRanks(Number(e.target.value))} /></label>
        <button type="button" disabled={busy || !trait || !Number.isSafeInteger(ranks) || ranks < 1 || ranks > 20 ||
          lines.length >= 24 || lines.some((item) => item.kind === kind && item.id === trait)}
          onClick={() => setLines((rows) => [...rows, { kind, id: trait, ranks }])}>Adicionar melhoria</button>
        {lines.length > 0 && <ul>{lines.map((line, i) => <li key={line.kind + ":" + line.id}>
          {line.id}: +{line.ranks} <button type="button" disabled={busy} onClick={() => setLines((old) => old.filter((_, ix) => i !== ix))}>Remover {line.id}</button>
        </li>)}</ul>}
        <button type="submit" disabled={busy || !lines.length} className="justify-self-start rounded border px-3 py-1">Confirmar avanço</button>
      </form>}
      {summary.history.length > 0 && <div>
        <strong>Histórico de avanço</strong>
        <ul>{summary.history.map((entry) => <li key={entry.id}>
          {entry.lines.map((line) => `${line.id} +${line.ranks}`).join(", ")}: {entry.cost} PP, saldo {entry.availableAfter}
        </li>)}</ul>
      </div>}
    </>}
  </div>;
}

function CampaignOptions({ user, characterId }: { user: User; characterId: string }) {
  const [campaigns, setCampaigns] = useState<Trait[]>();
  const [campaignId, setCampaignId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void new LazyCampaignRepository(user.uid).listCampaigns().then(
      (items) => { if (live) setCampaigns(items.filter((c) => c.members.some((m) => m.userId === user.uid && m.characterIds.includes(characterId)))
        .map(({ id, name }) => ({ id, name }))); },
      () => { if (live) setError("Não foi possível consultar campanhas."); },
    );
    return () => { live = false; };
  }, [user.uid, characterId]);
  return <>
    {error && <p role="alert">{error}</p>}
    {campaigns?.length === 0 && <p>Vincule esta ficha a uma campanha antes de avançar.</p>}
    {!!campaigns?.length && <label>Campanha do avanço <NativeSelect value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
      <option value="">Selecione</option>{campaigns.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </NativeSelect></label>}
    {campaignId && <AdvancementForm key={campaignId} user={user} characterId={characterId} campaignId={campaignId} />}
  </>;
}

function AdvancementPanel({ user, characterId }: { user: User; characterId: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className="min-w-0 rounded-lg border bg-card" aria-label="Avanço da ficha">
      <Button
        type="button"
        variant="ghost"
        size="toolbar"
        className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronsUp aria-hidden="true" className="text-muted-foreground" />
        Avançar com Power Points
        <ChevronDown aria-hidden="true" className={open ? "ml-auto rotate-180" : "ml-auto"} />
      </Button>
      <div id={panelId} hidden={!open} className="space-y-2 border-t p-3">
        {open && <CampaignOptions user={user} characterId={characterId} />}
      </div>
    </section>
  );
}
export function CharacterAdvancement() {
  const { user } = useAuth();
  const { selectedCharacter } = useCharacter();
  return user && selectedCharacter ? <AdvancementPanel key={user.uid + ":" + selectedCharacter.id} user={user} characterId={selectedCharacter.id} /> : null;
}
