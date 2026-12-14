"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HeadquartersProfileFields } from "../inventory/inventory-headquarters-fields";
import { buildHeadquartersProfile, headquartersProfileToDraft, type HeadquartersProfileDraft } from "../inventory/inventory-form";
import type { EquipmentHeadquartersProfile } from "@/modules/character-assets";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { getClientAuth } from "@/lib/firebase-auth";
import type { CharacterDocument } from "@/lib/types/character";
import {
  HQ_MESSAGE_LIMIT,
  type CampaignHeadquarters,
  type HeadquartersCommand,
  type HeadquartersContribution,
  type HeadquartersResponse,
  type HeadquartersTransmission,
} from "@/modules/campaigns/domain/headquarters";
import type { Campaign } from "@/modules/campaigns";
import { HQ_COMMUNICATIONS_KEY, quoteHeadquartersConstruction } from "@/modules/character-assets/domain/headquarters-construction";

type HeadquartersRequest = (
  command?: HeadquartersCommand,
  baseId?: string,
) => Promise<HeadquartersResponse>;
const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-2";

export function CampaignHeadquartersPanel({
  campaign,
  actorId,
  isAdministrator,
  characters,
  memberLabel,
}: {
  campaign: Campaign;
  actorId: string;
  isAdministrator: boolean;
  characters: readonly CharacterDocument[];
  memberLabel: (id: string) => string;
}) {
  const [bases, setBases] = useState<CampaignHeadquarters[] | null>(null);
  const [assetReference, setAssetReference] = useState("");
  const [communicationsFeature, setCommunicationsFeature] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const linked =
    campaign.members.find((member) => member.userId === actorId)
      ?.characterIds ?? [];
  const available = characters
    .filter((character) => linked.includes(character.id))
    .flatMap((character) =>
      (character.assets ?? []).flatMap((asset) =>
        asset.kind === "equipment" && asset.profile?.kind === "headquarters"
          ? [
              {
                reference: JSON.stringify([character.id, asset.id]),
                characterId: character.id,
                assetId: asset.id,
                label: `${asset.name} (${character.identity.heroName || character.identity.name || character.id})`,
                features: (() => {
                  const quote = quoteHeadquartersConstruction(asset.profile);
                  if (quote.status === "legacy") return asset.profile.features ?? [];
                  return quote.status === "priced" && quote.facilities.some(({ operation }) => operation === "communications")
                    ? [HQ_COMMUNICATIONS_KEY] : [];
                })(),
              },
            ]
          : [],
      ),
    );
  const selectedAsset = available.find(
    (entry) => entry.reference === assetReference,
  );
  const selectedBase = bases?.find((entry) => entry.id === selectedId);

  const request: HeadquartersRequest = async (command, baseId) => {
    const user = getClientAuth().currentUser;
    if (!user || user.uid !== actorId)
      throw new Error("Entre novamente para acessar as bases.");
    const token = await user.getIdToken();
    const url =
      `/api/campaigns/${encodeURIComponent(campaign.id)}/headquarters` +
      (baseId ? `?${new URLSearchParams({ baseId })}` : "");
    const response = await fetch(url, {
      method: command ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(command ? { body: JSON.stringify(command) } : {}),
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(
        payload.message ?? "Não foi possível acessar Headquarters.",
      );
    return payload as HeadquartersResponse;
  };

  async function reload(command?: HeadquartersCommand) {
    setBusy(true);
    setError("");
    try {
      if (command) {
        const result = await request(command);
        if (command.type === "link" && result.bases[0])
          setSelectedId(result.bases[0].id);
        if (command.type === "unlink") setSelectedId("");
      }
      setBases((await request()).bases);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível acessar Headquarters.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="space-y-3 border-t border-border pt-4"
      aria-label="Bases da campanha"
    >
      <h3 className="font-semibold">Bases da campanha (Headquarters)</h3>
      <p className="text-sm text-muted-foreground">
        O GM controla o acesso. Comunicações é a única instalação que usa
        um serviço da campanha. As demais ficam disponíveis para o GM consultar.
      </p>
      <Button
        variant="outline"
        type="button"
        disabled={busy}
        onClick={() => void reload()}
      >
        {bases ? "Atualizar bases" : "Carregar bases"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {isAdministrator && (
        <fieldset className="space-y-2 rounded-md bg-muted/40 p-3 text-sm">
          <legend className="font-semibold">
            Vincular ou configurar uma base sua
          </legend>
          <label className="block space-y-1">
            <span>Headquarters da sua ficha vinculada</span>
            <NativeSelect
              className={fieldClass}
              value={assetReference}
              onChange={(event) => {
                setAssetReference(event.target.value);
                setCommunicationsFeature("");
              }}
            >
              <option value="">Escolher base</option>
              {available.map((entry) => (
                <option key={entry.reference} value={entry.reference}>
                  {entry.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          {selectedAsset && (
            <label className="block space-y-1">
              <span>Confirmar uma Feature comprada como Comunicações</span>
              <NativeSelect
                className={fieldClass}
                value={communicationsFeature}
                onChange={(event) =>
                  setCommunicationsFeature(event.target.value)
                }
              >
                <option value="">Não habilitar Comunicações</option>
                {selectedAsset.features.map((feature) => (
                  <option key={feature} value={feature}>
                    {feature === HQ_COMMUNICATIONS_KEY ? "Comunicações" : feature}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!selectedAsset || busy}
            onClick={() => {
              if (selectedAsset)
                void reload({
                  type: "link",
                  characterId: selectedAsset.characterId,
                  assetId: selectedAsset.assetId,
                  communicationsFeature: communicationsFeature || null,
                });
            }}
          >
            Salvar vínculo da base
          </Button>
        </fieldset>
      )}
      {bases &&
        (bases.length ? (
          <label className="block space-y-1 text-sm">
            <span>Abrir base disponível</span>
            <NativeSelect
              className={fieldClass}
              value={selectedBase?.id ?? ""}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              <option value="">Escolher base</option>
              {bases.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.name}
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : (
          <p className="text-sm">Nenhuma base disponível para você.</p>
        ))}
      {selectedBase && (
        <HeadquartersDetail
          key={selectedBase.id + ":" + selectedBase.generation}
          base={selectedBase}
          campaign={campaign}
          actorId={actorId}
          ownedProfile={characters.find(({ id }) => id === selectedBase.characterId)?.assets?.find(({ id }) => id === selectedBase.assetId)?.profile}
          isAdministrator={isAdministrator}
          busyParent={busy}
          request={request}
          manage={reload}
          memberLabel={memberLabel}
        />
      )}
    </section>
  );
}

function HeadquartersDetail({
  base,
  campaign,
  actorId,
  ownedProfile,
  isAdministrator,
  busyParent,
  request,
  manage,
  memberLabel,
}: {
  base: CampaignHeadquarters;
  campaign: Campaign;
  actorId: string;
  ownedProfile?: NonNullable<CharacterDocument["assets"]>[number]["profile"];
  isAdministrator: boolean;
  busyParent: boolean;
  request: HeadquartersRequest;
  manage: (command: HeadquartersCommand) => Promise<void>;
  memberLabel: (id: string) => string;
}) {
  const [memberId, setMemberId] = useState("");
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [text, setText] = useState("");
  const [transmissions, setTransmissions] = useState<
    HeadquartersTransmission[] | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ id: string; text: string } | null>(null);
  const player = campaign.members.find(
    (member) => member.userId === memberId && member.role === "member",
  );
  const hasAccess =
    player &&
    base.access.some(
      (grant) =>
        grant.userId === player.userId &&
        grant.memberSince === player.joinedAt.toISOString(),
    );

  async function communicate(send: boolean) {
    setBusy(true);
    setError("");
    try {
      if (send) {
        const message = text.trim();
        if (!message) return;
        if (retry.current?.text !== message)
          retry.current = { id: crypto.randomUUID(), text: message };
        await request({
          type: "transmit",
          baseId: base.id,
          text: message,
          commandId: retry.current.id,
          ...(base.constructionPrice === undefined ? {} : { generation: base.generation }),
        });
        retry.current = null;
        setText("");
      }
      const response = await request(undefined, base.id);
      setTransmissions(response.transmissions ?? []);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível usar Comunicações.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-md bg-muted/40 p-3 text-sm">
      <h4 className="font-semibold">{base.name}</h4>
      <p>
        Tamanho: {base.size} · Toughness: {base.toughness}
      </p>
      <p>
        Comunicações:{" "}
        {base.communicationsFeature ? "confirmadas pelo GM" : "não habilitadas"}
      </p>
      {base.descriptions.length > 0 && (
        <ul className="space-y-1">
          {base.descriptions.map((feature) => (
            <li key={feature}>
              {feature}:{" "}
              {feature === base.communicationsFeature ||
                (feature === "Comunicações" && base.communicationsFeature === HQ_COMMUNICATIONS_KEY)
                ? "Comunicações operacionais"
                : "descritiva, sem efeito automático"}
            </li>
          ))}
        </ul>
      )}
      {isAdministrator && (
        <div className="space-y-2">
          <label className="block space-y-1">
            <span>Gerenciar acesso de jogador</span>
            <NativeSelect
              className={fieldClass}
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
            >
              <option value="">Escolher jogador</option>
              {campaign.members
                .filter((member) => member.role === "member")
                .map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {memberLabel(member.userId)}
                  </option>
                ))}
            </NativeSelect>
          </label>
          {player && <p>{hasAccess ? "Acesso concedido" : "Sem acesso"}</p>}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              type="button"
              disabled={!player || hasAccess || busyParent}
              onClick={() =>
                void manage({
                  type: "grant",
                  baseId: base.id,
                  userId: memberId,
                })
              }
            >
              Conceder acesso
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={!hasAccess || busyParent}
              onClick={() =>
                void manage({
                  type: "revoke",
                  baseId: base.id,
                  userId: memberId,
                })
              }
            >
              Retirar acesso
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={busyParent}
              onClick={() => setConfirmUnlink(!confirmUnlink)}
            >
              Desvincular base
            </Button>
          </div>
          {confirmUnlink && (
            <p>
              Desvincular retira todos os acessos e arquiva o histórico.{" "}
              <Button
                variant="destructive"
                type="button"
                disabled={busyParent}
                onClick={() => void manage({ type: "unlink", baseId: base.id })}
              >
                Confirmar desvínculo
              </Button>
            </p>
          )}
        </div>
      )}
      {isAdministrator && base.ownerId === actorId && base.constructionPrice !== undefined && (
        <HeadquartersFinance key={base.fundingRevision ?? 0} base={base} campaign={campaign}
          ownedProfile={ownedProfile?.kind === "headquarters" ? ownedProfile : undefined}
          memberLabel={memberLabel} manage={manage} busy={busyParent} />
      )}
      {base.communicationsFeature && (
        <div className="space-y-2 border-t border-border pt-3">
          <h5 className="font-semibold">Canal interno da equipe</h5>
          <p>
            Todas as pessoas com acesso à base veem as últimas transmissões do
            jogo; não aciona rádio real nem canais restritos.
          </p>
          <label className="block space-y-1">
            <span>Mensagem da equipe</span>
            <Textarea
              className={fieldClass}
              rows={3}
              maxLength={HQ_MESSAGE_LIMIT}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <div className="flex gap-3">
            <Button
              variant="outline"
              type="button"
              disabled={busy || !text.trim()}
              onClick={() => void communicate(true)}
            >
              Transmitir
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={() => void communicate(false)}
            >
              Carregar transmissões
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {transmissions?.length ? (
            <ol className="space-y-2" aria-label="Últimas transmissões">
              {transmissions.map((entry) => (
                <li className="whitespace-pre-wrap break-words" key={entry.id}>
                  <strong>
                    {memberLabel(entry.senderId)} ·{" "}
                    {new Date(entry.createdAt).toLocaleString("pt-BR")}:{" "}
                  </strong>
                  {entry.text}
                </li>
              ))}
            </ol>
          ) : (
            transmissions && <p>Nenhuma transmissão registrada.</p>
          )}
        </div>
      )}
    </div>
  );
}

function HeadquartersFinance({ base, campaign, ownedProfile, busy, manage, memberLabel }: {
  base: CampaignHeadquarters;
  campaign: Campaign;
  ownedProfile?: EquipmentHeadquartersProfile;
  busy: boolean;
  manage: (command: HeadquartersCommand) => Promise<void>;
  memberLabel: (id: string) => string;
}) {
  const [shares, setShares] = useState<Record<string, { characterId: string; points: string }>>(() =>
    Object.fromEntries((base.contributions ?? []).map(({ userId, characterId, equipmentPoints }) =>
      [userId, { characterId, points: String(equipmentPoints) }])));
  const [draft, setDraft] = useState<HeadquartersProfileDraft>();
  const [communications, setCommunications] = useState(base.communicationsFeature === HQ_COMMUNICATIONS_KEY);
  const choices = campaign.members.filter((member) => member.characterIds.length);
  const contributions: HeadquartersContribution[] = choices.flatMap(({ userId, characterIds }) => {
    const row = shares[userId];
    if (!row || !characterIds.includes(row.characterId) || !Number.isSafeInteger(Number(row.points)) ||
        Number(row.points) <= 0) return [];
    return [{ userId, characterId: row.characterId, equipmentPoints: Number(row.points) }];
  });
  const missing = Object.entries(shares).some(([userId, row]) =>
    row.points !== "" && (!Number.isSafeInteger(Number(row.points)) || Number(row.points) < 0 ||
      (Number(row.points) > 0 && !contributions.some((entry) => entry.userId === userId))));
  const total = contributions.reduce((sum, row) => sum + row.equipmentPoints, 0);
  const price = base.constructionPrice ?? 0;
  const shared = !!base.contributions?.length;
  const revision = base.fundingRevision ?? 0;
  const submitted = draft && buildHeadquartersProfile(draft);
  const rebuilt = quoteHeadquartersConstruction(submitted);
  const canCommunicate = rebuilt.status === "priced" &&
    rebuilt.facilities.some(({ operation }) => operation === "communications");
  const canRebuild = rebuilt.status === "priced" && (shared ? rebuilt.points === price : rebuilt.points <= price);

  return <div className="space-y-3 rounded-md border p-3">
    <details className="space-y-3">
      <summary className="cursor-pointer font-medium">Rateio da sede</summary>
      <p>O custo integral é {price} PE. Divida entre pelo menos dois membros ou deixe a sede pessoal. Contribuir não concede acesso.</p>
      {choices.map(({ userId, characterIds }) => {
        const selection = shares[userId] ?? { characterId: "", points: "" };
        const label = memberLabel(userId);
        return <div key={userId} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
          <label className="grid min-w-0 gap-1">{label}: ficha
            <NativeSelect value={selection.characterId} onChange={(event) => {
              const value = event.target.value;
              setShares((before) => ({ ...before,
                [userId]: { characterId: value, points: value ? selection.points : "" },
              }));
            }}>
              <option value="">Sem contribuição</option>
              {characterIds.map((id) => <option key={id} value={id}>{id}</option>)}
            </NativeSelect>
          </label>
          <label className="grid gap-1">PE de {label}
            <Input type="number" min={0} max={price} step={1} disabled={!selection.characterId}
              value={selection.points} onChange={(event) => {
                const value = event.target.value;
                setShares((before) => ({ ...before, [userId]: { ...selection, points: value } }));
              }} />
          </label>
        </div>;
      })}
      <p role="status">Total no rascunho: {total} de {price} PE.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy || missing || total !== price || contributions.length < 2}
          onClick={() => void manage({ type: "share", baseId: base.id, expectedRevision: revision, contributions })}>
          Confirmar rateio
        </Button>
        {shared && <Button type="button" variant="outline" disabled={busy}
          onClick={() => void manage({ type: "share", baseId: base.id, expectedRevision: revision, contributions: [] })}>
          Voltar a sede pessoal
        </Button>}
      </div>
    </details>
    {ownedProfile?.construction && !draft && <Button type="button" variant="outline" disabled={busy}
      onClick={() => setDraft(headquartersProfileToDraft(ownedProfile))}>Preparar reconstrução</Button>}
    {draft && <fieldset className="min-w-0 space-y-3 rounded-md border p-3" disabled={busy}>
      <legend className="font-medium">Reconstruir a sede</legend>
      <p>Preserva a ficha, a imagem e os acessos atuais e abre um novo histórico de Comunicações. {shared
        ? "O custo precisa continuar igual para manter o rateio."
        : "O novo custo não pode ultrapassar o da sede anterior."}</p>
      <HeadquartersProfileFields profile={draft} onChange={(update) => setDraft((old) => old ? update(old) : old)}
        onSizeChange={(size) => setDraft((old) => old ? { ...old, size } : old)}
        canStartSample previousCost={price} onAdopt={setDraft} />
      {canCommunicate && <label className="grid gap-1">Habilitar Comunicações após reconstruir
        <NativeSelect value={communications ? "yes" : "no"} onChange={(event) => setCommunications(event.target.value === "yes")}>
          <option value="yes">Sim</option><option value="no">Não</option>
        </NativeSelect>
      </label>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setDraft(undefined)}>Cancelar rascunho</Button>
        <Button type="button" disabled={!submitted || !canRebuild || busy} onClick={() => {
          if (submitted) void manage({ type: "rebuild", baseId: base.id, expectedRevision: revision,
            profile: submitted, communicationsFeature: communications && canCommunicate ? HQ_COMMUNICATIONS_KEY : null });
        }}>Confirmar reconstrução</Button>
      </div>
    </fieldset>}
  </div>;
}
