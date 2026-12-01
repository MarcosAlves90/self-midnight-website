"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { getClientAuth } from "@/lib/firebase-auth";
import type { CharacterDocument } from "@/lib/types/character";
import {
  HQ_MESSAGE_LIMIT,
  type CampaignHeadquarters,
  type HeadquartersCommand,
  type HeadquartersResponse,
  type HeadquartersTransmission,
} from "@/modules/campaigns/domain/headquarters";
import type { Campaign } from "@/modules/campaigns";

type HeadquartersRequest = (
  command?: HeadquartersCommand,
  baseId?: string,
) => Promise<HeadquartersResponse>;
const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-2";
const actionClass = "text-primary underline disabled:opacity-50";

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
                features: asset.profile.features ?? [],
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
        O GM controla o acesso. Apenas Comunicações confirmadas funcionam no
        sistema; as demais Features são descrições.
      </p>
      <Button
        className={actionClass}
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
                    {feature}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <Button
            type="button"
            className={actionClass}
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
  isAdministrator,
  busyParent,
  request,
  manage,
  memberLabel,
}: {
  base: CampaignHeadquarters;
  campaign: Campaign;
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
              {feature === base.communicationsFeature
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
              className={actionClass}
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
              className={actionClass}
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
              className={actionClass}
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
                className={actionClass}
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
              className={actionClass}
              type="button"
              disabled={busy || !text.trim()}
              onClick={() => void communicate(true)}
            >
              Transmitir
            </Button>
            <Button
              className={actionClass}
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
