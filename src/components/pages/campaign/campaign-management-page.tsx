"use client";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CampaignShopAdmin } from "./campaign-shop-admin";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { isLocalMode } from "@/lib/runtime-mode";
import { NarrativeReviewPanel } from "./narrative-review-panel";
import { CampaignHeadquartersPanel } from "./campaign-headquarters-panel";
import type { CharacterDocument } from "@/lib/types/character";
import { LazyCharacterRepository } from "@/services/repository/lazy-character-repo";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { LazyCampaignRepository } from "@/services/repository/lazy-campaign-repo";
import type { Campaign, CampaignInvitation } from "@/modules/campaigns";
import type {
  CampaignCommand,
  CampaignDetail,
  CampaignPowerPointGrantCommand,
  CampaignVehicleCommand,
} from "@/services/repository/campaign-repo";
import { hasRemoteControlVehicleFeature } from "@/modules/character-assets";
import type { CampaignVehicleRecord } from "@/modules/vehicle-sharing";
import type { CharacterAsset } from "@/modules/character-assets";

function errorMessage(cause: unknown): string {
  return cause instanceof Error && cause.message
    ? cause.message
    : "Não foi possível concluir a operação da campanha.";
}

function characterLabel(character: CharacterDocument): string {
  return (
    character.identity.heroName?.trim() ||
    character.identity.name ||
    character.id
  );
}

function memberName(campaign: Campaign, userId: string): string {
  const member = campaign.members.find(
    (candidate) => candidate.userId === userId,
  );
  return `${userId}${member?.role === "administrator" ? " · administrador" : ""}`;
}

function characterReference(userId: string, characterId: string): string {
  return `${userId}/${characterId}`;
}

function splitCharacterReference(value: string): {
  userId: string;
  characterId: string;
} | null {
  const separator = value.indexOf("/");
  if (separator < 1 || separator === value.length - 1) return null;
  return {
    userId: value.slice(0, separator),
    characterId: value.slice(separator + 1),
  };
}

function selectableMemberCharacters(campaign: Campaign) {
  return campaign.members.flatMap((member) =>
    member.characterIds.map((characterId) => ({
      value: characterReference(member.userId, characterId),
      label: `${memberName(campaign, member.userId)} · ${characterId}`,
      userId: member.userId,
      characterId,
    })),
  );
}

function vehicleLabel(asset: CharacterAsset | undefined): string {
  if (!asset) return "Veículo";
  return `${asset.name} · ${asset.pointCost} pontos`;
}

function initialVehicleCostShares(
  campaign: Campaign,
  record: CampaignVehicleRecord,
): Record<string, { characterId: string; equipmentPoints: string }> {
  const shares: Record<
    string,
    { characterId: string; equipmentPoints: string }
  > = {};
  for (const member of campaign.members) {
    const existing = record.costShares.find(
      (share) => share.userId === member.userId,
    );
    const characterId = existing?.characterId ?? member.characterIds[0] ?? "";
    if (!characterId) continue;
    shares[member.userId] = {
      characterId,
      equipmentPoints: String(existing?.equipmentPoints ?? 0),
    };
  }
  return shares;
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

interface VehiclePanelProps {
  campaign: Campaign;
  record: CampaignVehicleRecord;
  assets: readonly CharacterAsset[];
  currentUserId: string;
  isAdministrator: boolean;
  canDeployRemote: boolean;
  pending: boolean;
  onCommand: (command: CampaignVehicleCommand) => Promise<void>;
}

function CampaignVehiclePanel({
  campaign,
  record,
  assets,
  currentUserId,
  isAdministrator,
  canDeployRemote,
  pending,
  onCommand,
}: VehiclePanelProps) {
  const baseAsset = assets.find((asset) => asset.id === record.assetId);
  const members = selectableMemberCharacters(campaign);
  const [custodian, setCustodian] = useState("");
  const [deployRemote, setDeployRemote] = useState(false);
  const [remoteEncounters, setRemoteEncounters] = useState<EncounterDocument[]>(
    [],
  );
  const [encounterError, setEncounterError] = useState("");
  const [remoteEncounterId, setRemoteEncounterId] = useState("");
  useEffect(() => {
    if (!deployRemote || !canDeployRemote) return;
    const repository = new LazyEncounterRepository(currentUserId, true);
    return repository.onAvailableEncounters(
      (encounters) => {
        setEncounterError("");
        setRemoteEncounters(
          encounters.filter(
            (encounter) =>
              encounter.adminId === currentUserId &&
              encounter.status === "active" &&
              !encounter.state.started &&
              encounter.session !== undefined,
          ),
        );
      },
      () => setEncounterError("Não foi possível carregar os encontros."),
    );
  }, [canDeployRemote, currentUserId, deployRemote]);
  const [remoteX, setRemoteX] = useState("0");
  const [remoteY, setRemoteY] = useState("0");
  const remoteVehicles = assets.filter(
    (asset) =>
      asset.kind === "equipment" &&
      asset.profile?.kind === "vehicle" &&
      hasRemoteControlVehicleFeature(asset.profile),
  );
  const [remoteVehicleId, setRemoteVehicleId] = useState(
    record.remoteControl?.vehicleAssetId ?? remoteVehicles[0]?.id ?? "",
  );
  const [remoteSessionId, setRemoteSessionId] = useState(
    record.remoteControl?.sessionId ?? "",
  );
  const [recipient, setRecipient] = useState("");
  const [shares, setShares] = useState(() =>
    initialVehicleCostShares(campaign, record),
  );
  const canManageOwnerActions = record.owner.userId === currentUserId;
  const isCurrentCustodian =
    record.custody.kind === "member" && record.custody.userId === currentUserId;

  const updateShare = (
    userId: string,
    patch: Partial<{ characterId: string; equipmentPoints: string }>,
  ) => {
    setShares((current) => ({
      ...current,
      [userId]: { ...current[userId], ...patch },
    }));
  };

  const saveShares = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.entries(shares).map(([userId, share]) => ({
      userId,
      characterId: share.characterId,
      equipmentPoints: Number(share.equipmentPoints),
    }));
    await onCommand({
      type: "cost-shares",
      assetId: record.assetId,
      shares: values,
      expectedVersion: record.version,
    });
  };

  const returnVehicle = () =>
    onCommand({
      type: "return",
      assetId: record.assetId,
      expectedVersion: record.version,
    });

  return (
    <article className="space-y-4 rounded-xl border border-border bg-card p-4">
      <header>
        <h3 className="text-lg font-semibold">
          {vehicleLabel(baseAsset)}
          {record.groupAssetIds.length > 1
            ? ` · ${record.groupAssetIds.length} veículos alternativos`
            : ""}
        </h3>
        <p className="text-sm text-muted-foreground">
          Proprietário: {memberName(campaign, record.owner.userId)} · ficha{" "}
          {record.owner.characterId}
        </p>
        <p className="text-sm text-muted-foreground">
          Custódia:{" "}
          {record.custody.kind === "campaign-storage"
            ? "armazenado pela campanha"
            : `${memberName(campaign, record.custody.userId)} · ficha ${record.custody.characterId} desde ${formatDate(record.custody.since)}`}
        </p>
        <p className="text-sm text-muted-foreground">
          Custo de Equipment do grupo: {record.equipmentCost} · registro v
          {record.version}
        </p>
      </header>

      {(remoteVehicles.length > 0 || record.remoteControl) && (
        <section className="space-y-2 rounded border border-border p-3">
          <h4 className="font-medium">Controle remoto</h4>
          {record.remoteControl && (
            <p className="text-sm text-muted-foreground">
              Sessão: {record.remoteControl.sessionId} · Veículo:{" "}
              {vehicleLabel(
                assets.find(
                  ({ id }) => id === record.remoteControl?.vehicleAssetId,
                ),
              )}{" "}
              · Operador:{" "}
              {memberName(campaign, record.remoteControl.operatorUserId)} /{" "}
              {record.remoteControl.operatorCharacterId}
            </p>
          )}
          {isAdministrator && (
            <>
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void onCommand({
                    type: "set-remote-control",
                    assetId: record.assetId,
                    expectedVersion: record.version,
                    selection: {
                      vehicleAssetId: remoteVehicleId,
                      sessionId: deployRemote
                        ? remoteEncounterId
                        : remoteSessionId,
                      ...(deployRemote
                        ? {
                            initialPosition: {
                              x: Number(remoteX),
                              y: Number(remoteY),
                            },
                          }
                        : {}),
                    },
                  });
                }}
              >
                <p className="text-sm text-muted-foreground">
                  A ficha proprietária é a operadora. Não precisa estar
                  posicionada num encontro.
                </p>
                <label className="block text-sm">
                  Veículo com Remote Control
                  <NativeSelect
                    className="block rounded border border-border bg-background p-2"
                    value={remoteVehicleId}
                    onChange={(event) => setRemoteVehicleId(event.target.value)}
                  >
                    {remoteVehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.name}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                {deployRemote ? (
                  <label className="block text-sm">
                    Encontro ainda não iniciado
                    <NativeSelect
                      className="block rounded border border-border bg-background p-2"
                      value={remoteEncounterId}
                      onChange={(event) =>
                        setRemoteEncounterId(event.target.value)
                      }
                      required
                    >
                      <option value="">
                        {encounterError || "Selecione um encontro"}
                      </option>
                      {remoteEncounters.map((encounter) => (
                        <option key={encounter.id} value={encounter.id}>
                          {encounter.title}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                ) : (
                  <label className="block text-sm">
                    Identificador da sessão de jogo
                    <Input
                      className="block rounded border border-border bg-background p-2"
                      value={remoteSessionId}
                      onChange={(event) =>
                        setRemoteSessionId(event.target.value)
                      }
                      maxLength={120}
                      required
                    />
                  </label>
                )}
                {canDeployRemote && (
                  <label className="block text-sm">
                    <input
                      type="checkbox"
                      checked={deployRemote}
                      onChange={(event) =>
                        setDeployRemote(event.target.checked)
                      }
                    />{" "}
                    Posicionar veículo no encontro, sem implantar o operador
                  </label>
                )}
                {deployRemote && (
                  <div className="flex gap-2">
                    <label className="text-sm">
                      X inicial (pés)
                      <Input
                        type="number"
                        step={1}
                        required
                        value={remoteX}
                        onChange={(event) => setRemoteX(event.target.value)}
                        className="block w-28 rounded border border-border p-2"
                      />
                    </label>
                    <label className="text-sm">
                      Y inicial (pés)
                      <Input
                        type="number"
                        step={1}
                        required
                        value={remoteY}
                        onChange={(event) => setRemoteY(event.target.value)}
                        className="block w-28 rounded border border-border p-2"
                      />
                    </label>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={
                    pending ||
                    (deployRemote
                      ? !remoteEncounters.some(
                          ({ id }) => id === remoteEncounterId,
                        )
                      : !remoteSessionId.trim()) ||
                    !remoteVehicles.some(({ id }) => id === remoteVehicleId)
                  }
                >
                  {record.remoteControl
                    ? "Atualizar controle remoto"
                    : "Ativar controle remoto"}
                </button>
              </form>
              {record.remoteControl && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    void onCommand({
                      type: "set-remote-control",
                      assetId: record.assetId,
                      expectedVersion: record.version,
                      selection: null,
                    })
                  }
                >
                  Revogar controle remoto
                </button>
              )}
            </>
          )}
        </section>
      )}

      <section aria-label="Contribuições de Equipment" className="space-y-2">
        <h4 className="font-medium">Divisão do custo</h4>
        {record.costShares.map((share) => (
          <p key={share.userId} className="text-sm text-muted-foreground">
            {memberName(campaign, share.userId)} · ficha {share.characterId}:{" "}
            {share.equipmentPoints} pontos
          </p>
        ))}
        {canManageOwnerActions && (
          <form
            onSubmit={(event) => void saveShares(event)}
            className="space-y-3 rounded-md bg-muted/40 p-3"
          >
            {campaign.members.map((member) => {
              const share = shares[member.userId];
              if (!share) {
                return (
                  <p
                    key={member.userId}
                    className="text-sm text-muted-foreground"
                  >
                    {memberName(campaign, member.userId)} ainda não vinculou uma
                    ficha para contribuir.
                  </p>
                );
              }
              return (
                <div
                  key={member.userId}
                  className="grid gap-2 sm:grid-cols-[1fr_9rem]"
                >
                  <label className="space-y-1 text-sm">
                    <span>
                      {memberName(campaign, member.userId)} · ficha contribuinte
                    </span>
                    <NativeSelect
                      value={share.characterId}
                      onChange={(event) =>
                        updateShare(member.userId, {
                          characterId: event.target.value,
                        })
                      }
                      className="h-10 w-full rounded-md border border-input bg-background px-3"
                    >
                      {member.characterIds.map((characterId) => (
                        <option key={characterId} value={characterId}>
                          {characterId}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  <label className="space-y-1 text-sm">
                    <span>Pontos de Equipment</span>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={share.equipmentPoints}
                      onChange={(event) =>
                        updateShare(member.userId, {
                          equipmentPoints: event.target.value,
                        })
                      }
                      className="h-10 w-full rounded-md border border-input bg-background px-3"
                    />
                  </label>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">
              As contribuições precisam totalizar {record.equipmentCost} pontos.
              O servidor rejeita totais divergentes.
            </p>
            <button
              type="submit"
              disabled={pending}
              className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
            >
              Salvar divisão
            </button>
          </form>
        )}
      </section>

      <section className="grid gap-3 border-t border-border pt-4 md:grid-cols-2">
        {canManageOwnerActions &&
          record.custody.kind === "campaign-storage" && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const selected = splitCharacterReference(custodian);
                if (!selected) return;
                void onCommand({
                  type: "lend",
                  assetId: record.assetId,
                  custodianUserId: selected.userId,
                  custodianCharacterId: selected.characterId,
                  expectedVersion: record.version,
                });
              }}
            >
              <label className="min-w-48 flex-1 space-y-1 text-sm">
                <span>Emprestar a um membro</span>
                <NativeSelect
                  required
                  value={custodian}
                  onChange={(event) => setCustodian(event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">Escolher personagem</option>
                  {members
                    .filter((member) => member.userId !== record.owner.userId)
                    .map((member) => (
                      <option key={member.value} value={member.value}>
                        {member.label}
                      </option>
                    ))}
                </NativeSelect>
              </label>
              <button
                type="submit"
                disabled={pending || !custodian}
                className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
              >
                Emprestar
              </button>
            </form>
          )}

        {record.custody.kind === "member" &&
          (isCurrentCustodian || isAdministrator) && (
            <button
              type="button"
              disabled={pending}
              onClick={() => void returnVehicle()}
              className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
            >
              Devolver ao armazenamento da campanha
            </button>
          )}

        {canManageOwnerActions &&
          record.custody.kind === "campaign-storage" && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const selected = splitCharacterReference(recipient);
                if (!selected) return;
                void onCommand({
                  type: "offer-transfer",
                  assetId: record.assetId,
                  recipientUserId: selected.userId,
                  recipientCharacterId: selected.characterId,
                  expectedVersion: record.version,
                });
              }}
            >
              <label className="min-w-48 flex-1 space-y-1 text-sm">
                <span>Oferecer transferência de propriedade</span>
                <NativeSelect
                  required
                  value={recipient}
                  onChange={(event) => setRecipient(event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">Escolher personagem</option>
                  {members
                    .filter((member) => member.userId !== record.owner.userId)
                    .map((member) => (
                      <option key={member.value} value={member.value}>
                        {member.label}
                      </option>
                    ))}
                </NativeSelect>
              </label>
              <button
                type="submit"
                disabled={pending || !recipient}
                className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
              >
                Enviar oferta
              </button>
            </form>
          )}

        {record.transferOffer && (
          <div
            className="space-y-2 text-sm"
            role="group"
            aria-label="Oferta de transferência"
          >
            <p>
              Oferta para{" "}
              {memberName(campaign, record.transferOffer.recipientUserId)} ·
              ficha {record.transferOffer.recipientCharacterId}, válida até{" "}
              {formatDate(record.transferOffer.expiresAt)}.
            </p>
            {record.transferOffer.recipientUserId === currentUserId && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  void onCommand({
                    type: "accept-transfer",
                    assetId: record.assetId,
                    expectedVersion: record.version,
                  })
                }
                className="rounded-md border px-3 py-2 disabled:opacity-50"
              >
                Aceitar transferência
              </button>
            )}
          </div>
        )}

        {canManageOwnerActions &&
          record.custody.kind === "campaign-storage" && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                void onCommand({
                  type: "unregister",
                  assetId: record.assetId,
                  expectedVersion: record.version,
                })
              }
              className="rounded-md border px-3 py-2 text-sm text-destructive disabled:opacity-50"
            >
              Retirar o veículo do registro da campanha
            </button>
          )}
      </section>
    </article>
  );
}

export function CampaignManagementPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const userId = user?.uid ?? "";
  const campaignRepository = useMemo(
    () => (userId ? new LazyCampaignRepository(userId) : null),
    [userId],
  );
  const characterRepository = useMemo(
    () => (userId ? new LazyCharacterRepository(userId) : null),
    [userId],
  );
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [characters, setCharacters] = useState<CharacterDocument[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [linkCharacterId, setLinkCharacterId] = useState("");
  const [vehicleChoice, setVehicleChoice] = useState("");
  const [grantAmount, setGrantAmount] = useState("");
  const [grantSource, setGrantSource] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [grantRecipientReferences, setGrantRecipientReferences] = useState<
    string[]
  >([]);
  const grantIdempotencyKey = useRef<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [invitationPreview, setInvitationPreview] = useState<{
    campaignId: string;
    campaignName: string;
    token: string;
    expiresAt: Date;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(
    async (preferredId?: string) => {
      if (!campaignRepository || !characterRepository) return;
      const [nextCampaigns, nextCharacters] = await Promise.all([
        campaignRepository.listCampaigns(),
        characterRepository.listCharacters(),
      ]);
      setCampaigns(nextCampaigns);
      setCharacters(nextCharacters);
      const nextId =
        preferredId && nextCampaigns.some((item) => item.id === preferredId)
          ? preferredId
          : nextCampaigns.some((item) => item.id === selectedCampaignId)
            ? selectedCampaignId
            : (nextCampaigns[0]?.id ?? "");
      setSelectedCampaignId(nextId);
      setDetail(nextId ? await campaignRepository.getCampaign(nextId) : null);
    },
    [campaignRepository, characterRepository, selectedCampaignId],
  );

  useEffect(() => {
    if (!userId || !campaignRepository || !characterRepository) return;
    let active = true;
    void Promise.all([
      campaignRepository.listCampaigns(),
      characterRepository.listCharacters(),
    ])
      .then(async ([nextCampaigns, nextCharacters]) => {
        if (!active) return;
        setCampaigns(nextCampaigns);
        setCharacters(nextCharacters);
        const params = new URLSearchParams(window.location.search);
        const campaignId = params.get("campaignId") ?? "";
        const token = params.get("invite") ?? "";
        if (campaignId && token) {
          try {
            const preview = await campaignRepository.previewInvitation(
              campaignId,
              token,
            );
            if (!active) return;
            setInvitationPreview({ ...preview, token });
            setSelectedCampaignId(campaignId);
            setDetail(
              nextCampaigns.some((item) => item.id === campaignId)
                ? await campaignRepository.getCampaign(campaignId)
                : null,
            );
            return;
          } catch (cause) {
            if (active) setError(errorMessage(cause));
          }
        }
        const nextId = nextCampaigns[0]?.id ?? "";
        setSelectedCampaignId(nextId);
        setDetail(nextId ? await campaignRepository.getCampaign(nextId) : null);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [campaignRepository, characterRepository, userId]);

  const performCampaignCommand = async (command: CampaignCommand) => {
    if (!campaignRepository || !selectedCampaignId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await campaignRepository.runCampaignCommand(
        selectedCampaignId,
        command,
      );
      if (result.detail) setDetail(result.detail);
      if (result.invitationUrl) setInviteUrl(result.invitationUrl);
      if (
        command.type === "accept-invitation" ||
        command.type === "decline-invitation"
      ) {
        setInvitationPreview(null);
        window.history.replaceState({}, "", "/campaigns");
      }
      if (result.detail) setNotice("Alteração salva.");
      await reload(selectedCampaignId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const performVehicleCommand = async (command: CampaignVehicleCommand) => {
    if (!campaignRepository || !selectedCampaignId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await campaignRepository.runVehicleCommand(
        selectedCampaignId,
        command,
      );
      setDetail(updated);
      setNotice("Alteração salva.");
      await reload(selectedCampaignId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const grantPowerPoints = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaignRepository || !selectedCampaignId) return;
    const recipients = grantRecipientReferences.flatMap((reference) => {
      const recipient = splitCharacterReference(reference);
      return recipient ? [recipient] : [];
    });
    if (recipients.length !== grantRecipientReferences.length) {
      setError("Selecione personagens válidos da campanha.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const command: CampaignPowerPointGrantCommand = {
        idempotencyKey:
          grantIdempotencyKey.current ?? globalThis.crypto.randomUUID(),
        amount: Number(grantAmount),
        source: grantSource,
        reason: grantReason,
        recipients,
      };
      grantIdempotencyKey.current = command.idempotencyKey;
      const updated = await campaignRepository.runPowerPointGrant(
        selectedCampaignId,
        command,
      );
      setDetail(updated);
      await reload(selectedCampaignId);
      setGrantAmount("");
      setGrantSource("");
      setGrantReason("");
      setGrantRecipientReferences([]);
      grantIdempotencyKey.current = null;
      setNotice("Power Points concedidos e registrados.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const createCampaign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaignRepository) return;
    setBusy(true);
    setError(null);
    try {
      const created = await campaignRepository.createCampaign(campaignName);
      setCampaignName("");
      await reload(created.campaign.id);
      setNotice("Campanha criada.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const createInvitation = () => {
    if (!detail) return;
    void performCampaignCommand({
      type: "create-invitation",
      expectedVersion: detail.campaign.version,
    });
  };

  const registerVehicle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const separator = vehicleChoice.indexOf("/");
    const characterId = vehicleChoice.slice(0, separator);
    const assetId = vehicleChoice.slice(separator + 1);
    if (!detail || separator < 1 || !characterId || !assetId) return;
    await performVehicleCommand({ type: "register", characterId, assetId });
    setVehicleChoice("");
  };

  const isAdministrator =
    detail?.campaign.members.some(
      (member) => member.userId === userId && member.role === "administrator",
    ) ?? false;
  const linkedCharacterIds = new Set(
    detail?.campaign.members.flatMap((member) =>
      member.userId === userId ? member.characterIds : [],
    ) ?? [],
  );
  const registeredAssetIds = new Set(
    detail?.vehicles.flatMap((vehicle) => vehicle.record.groupAssetIds) ?? [],
  );
  const vehicleChoices = characters.flatMap((character) =>
    linkedCharacterIds.has(character.id)
      ? (character.assets ?? [])
          .filter(
            (asset) =>
              asset.profile?.kind === "vehicle" &&
              !registeredAssetIds.has(asset.id),
          )
          .map((asset) => ({
            value: `${character.id}/${asset.id}`,
            label: `${characterLabel(character)} · ${asset.name} · ${asset.pointCost} pontos`,
          }))
      : [],
  );
  const grantRecipientChoices = detail
    ? selectableMemberCharacters(detail.campaign)
    : [];

  if (authLoading)
    return (
      <main className="mx-auto max-w-5xl p-6" role="status">
        Carregando usuário…
      </main>
    );
  if (!userId)
    return (
      <main className="mx-auto max-w-5xl p-6">
        Entre na sua conta para acessar campanhas.
      </main>
    );

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Midnight · coordenação
        </p>
        <h1 className="mt-2 text-3xl font-bold">Campanhas e veículos</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">
          Propriedade, armazenamento/ empréstimo e operador de encontro são
          estados separados. A custódia permanece até a devolução; o operador
          pode variar por encontro.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"
        >
          {notice}
        </p>
      )}

      {invitationPreview && (
        <section
          className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4"
          aria-label="Convite de campanha"
        >
          <h2 className="text-xl font-semibold">
            Convite para {invitationPreview.campaignName}
          </h2>
          <p className="text-sm text-muted-foreground">
            Válido até {formatDate(invitationPreview.expiresAt)}. Aceitar
            adiciona sua conta à campanha; vincule uma ficha depois para
            habilitar uso e contribuições.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void performCampaignCommand({
                  type: "accept-invitation",
                  token: invitationPreview.token,
                })
              }
              className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
            >
              Aceitar convite
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void performCampaignCommand({
                  type: "decline-invitation",
                  token: invitationPreview.token,
                })
              }
              className="rounded-md border px-4 py-2 disabled:opacity-50"
            >
              Recusar
            </button>
          </div>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.5fr)]">
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          <h2 className="text-lg font-semibold">Minhas campanhas</h2>
          {campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Você ainda não participa de uma campanha.
            </p>
          ) : (
            <div className="space-y-2">
              {campaigns.map((campaign) => (
                <button
                  key={campaign.id}
                  type="button"
                  onClick={() => {
                    setSelectedCampaignId(campaign.id);
                    setError(null);
                    void campaignRepository
                      ?.getCampaign(campaign.id)
                      .then(setDetail)
                      .catch((cause) => setError(errorMessage(cause)));
                  }}
                  aria-pressed={selectedCampaignId === campaign.id}
                  className="block w-full rounded-md border px-3 py-2 text-left aria-pressed:border-primary aria-pressed:bg-primary/5"
                >
                  <span className="block font-medium">{campaign.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {campaign.members.length} membros
                  </span>
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(event) => void createCampaign(event)}
            className="space-y-2 border-t border-border pt-4"
          >
            <label className="block space-y-1 text-sm">
              <span>Criar campanha</span>
              <Input
                value={campaignName}
                onChange={(event) => setCampaignName(event.target.value)}
                maxLength={80}
                required
                placeholder="Nome da campanha"
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
            >
              Criar campanha
            </button>
          </form>
        </div>

        {detail ? (
          <section className="space-y-5 rounded-xl border border-border bg-card p-4 sm:p-5">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold">
                  {detail.campaign.name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Administrada por{" "}
                  {memberName(detail.campaign, detail.campaign.ownerUserId)} ·
                  campanha v{detail.campaign.version}
                </p>
              </div>
              {isAdministrator && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={createInvitation}
                  className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
                >
                  Criar convite de 7 dias
                </button>
              )}
            </header>

            {inviteUrl && isAdministrator && (
              <label className="block space-y-1 text-sm">
                <span>
                  Convite de uso único · copie e envie ao participante
                </span>
                <Input
                  readOnly
                  value={inviteUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                />
              </label>
            )}

            {isAdministrator && user && (
              <CampaignShopAdmin
                key={detail.campaign.id}
                actor={user}
                campaignId={detail.campaign.id}
              />
            )}

            <section className="space-y-2" aria-label="Membros da campanha">
              <h3 className="font-semibold">Membros</h3>
              {detail.campaign.members.map((member) => (
                <div
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm"
                >
                  <span>
                    {memberName(detail.campaign, member.userId)} · fichas
                    vinculadas:{" "}
                    {member.characterIds.length
                      ? member.characterIds.join(", ")
                      : "nenhuma"}
                  </span>
                  {isAdministrator &&
                    member.userId !== detail.campaign.ownerUserId && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void performCampaignCommand({
                            type: "remove-member",
                            userId: member.userId,
                            expectedVersion: detail.campaign.version,
                          })
                        }
                        className="text-destructive underline disabled:opacity-50"
                      >
                        Remover membro
                      </button>
                    )}
                </div>
              ))}
              {isAdministrator &&
                detail.campaign.invitations
                  .filter(
                    (invitation: CampaignInvitation) =>
                      !invitation.revokedAt &&
                      !invitation.acceptedAt &&
                      !invitation.declinedAt,
                  )
                  .map((invitation) => (
                    <div
                      key={invitation.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                    >
                      <span>
                        Convite pendente · expira{" "}
                        {formatDate(invitation.expiresAt)}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void performCampaignCommand({
                            type: "revoke-invitation",
                            invitationId: invitation.id,
                            expectedVersion: detail.campaign.version,
                          })
                        }
                        className="underline disabled:opacity-50"
                      >
                        Revogar
                      </button>
                    </div>
                  ))}
            </section>

            <NarrativeReviewPanel
              key={`${userId}/${detail.campaign.id}`}
              campaignId={detail.campaign.id}
              actorId={userId}
              isAdministrator={isAdministrator}
              targets={selectableMemberCharacters(detail.campaign)
                .filter((target) => isAdministrator || target.userId === userId)
                .map((target) => {
                  const ownSheet =
                    target.userId === userId
                      ? characters.find(
                          (character) => character.id === target.characterId,
                        )
                      : undefined;
                  return ownSheet
                    ? { ...target, label: characterLabel(ownSheet) }
                    : target;
                })}
            />

            <CampaignHeadquartersPanel
              key={`headquarters:${userId}/${detail.campaign.id}`}
              campaign={detail.campaign}
              actorId={userId}
              isAdministrator={isAdministrator}
              characters={characters}
              memberLabel={(id) => memberName(detail.campaign, id)}
            />

            {detail.campaign.members.some(
              (member) => member.userId === userId,
            ) && (
              <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_auto]">
                <label className="space-y-1 text-sm">
                  <span>Vincular uma ficha sua à campanha</span>
                  <NativeSelect
                    value={linkCharacterId}
                    onChange={(event) => setLinkCharacterId(event.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3"
                  >
                    <option value="">Escolher ficha</option>
                    {characters
                      .filter(
                        (character) => !linkedCharacterIds.has(character.id),
                      )
                      .map((character) => (
                        <option key={character.id} value={character.id}>
                          {characterLabel(character)}
                        </option>
                      ))}
                  </NativeSelect>
                </label>
                <button
                  type="button"
                  disabled={busy || !linkCharacterId}
                  onClick={() =>
                    void performCampaignCommand({
                      type: "link-character",
                      characterId: linkCharacterId,
                      expectedVersion: detail.campaign.version,
                    }).then(() => setLinkCharacterId(""))
                  }
                  className="self-end rounded-md border px-3 py-2 text-sm disabled:opacity-50"
                >
                  Vincular ficha
                </button>
              </div>
            )}

            {isAdministrator && (
              <form
                onSubmit={(event) => void grantPowerPoints(event)}
                className="space-y-3 border-t border-border pt-4"
              >
                <h3 className="font-semibold">Conceder Power Points</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span>Quantidade por personagem</span>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={grantAmount}
                      onChange={(event) => {
                        grantIdempotencyKey.current = null;
                        setGrantAmount(event.target.value);
                      }}
                      className="h-10 w-full rounded-md border border-input bg-background px-3"
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span>Origem / sessão</span>
                    <Input
                      type="text"
                      maxLength={200}
                      required
                      value={grantSource}
                      onChange={(event) => {
                        grantIdempotencyKey.current = null;
                        setGrantSource(event.target.value);
                      }}
                      className="h-10 w-full rounded-md border border-input bg-background px-3"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-sm">
                  <span>Motivo</span>
                  <Textarea
                    maxLength={1000}
                    required
                    value={grantReason}
                    onChange={(event) => {
                      grantIdempotencyKey.current = null;
                      setGrantReason(event.target.value);
                    }}
                    className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Personagens contemplados</span>
                  <select
                    multiple
                    required
                    value={grantRecipientReferences}
                    onChange={(event) => {
                      grantIdempotencyKey.current = null;
                      setGrantRecipientReferences(
                        Array.from(
                          event.currentTarget.selectedOptions,
                          (option) => option.value,
                        ),
                      );
                    }}
                    className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2"
                  >
                    {grantRecipientChoices.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={busy || grantRecipientReferences.length === 0}
                  className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
                >
                  Conceder Power Points
                </button>
              </form>
            )}

            <section
              className="space-y-3 border-t border-border pt-4"
              aria-label="Histórico de concessões de Power Points"
            >
              <h3 className="font-semibold">Histórico de concessões</h3>
              {!detail.powerPointGrants?.length ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma concessão registrada.
                </p>
              ) : (
                detail.powerPointGrants.map((grant) => (
                  <article
                    key={grant.id}
                    className="space-y-1 rounded-md bg-muted/40 px-3 py-2 text-sm"
                  >
                    <p className="font-medium">
                      +{grant.amount} PP por personagem · {grant.source} ·{" "}
                      {formatDate(grant.createdAt)}
                    </p>
                    <p className="text-muted-foreground">
                      {grant.reason} · concedido por{" "}
                      {memberName(detail.campaign, grant.createdBy)}
                    </p>
                    {grant.recipients.map((recipient) => (
                      <p
                        key={`${grant.id}:${recipient.userId}:${recipient.characterId}`}
                        className="text-muted-foreground"
                      >
                        {memberName(detail.campaign, recipient.userId)} · ficha{" "}
                        {recipient.characterId} · +{grant.amount} PP ·{" "}
                        <span className="font-medium">
                          Saldo após concessão: {recipient.balanceAfter} PP
                        </span>
                      </p>
                    ))}
                  </article>
                ))
              )}
            </section>

            <form
              onSubmit={(event) => void registerVehicle(event)}
              className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_auto]"
            >
              <label className="space-y-1 text-sm">
                <span>Registrar um veículo seu na campanha</span>
                <NativeSelect
                  value={vehicleChoice}
                  onChange={(event) => setVehicleChoice(event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">Escolher veículo</option>
                  {vehicleChoices.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <button
                type="submit"
                disabled={busy || !vehicleChoice}
                className="self-end rounded-md border px-3 py-2 text-sm disabled:opacity-50"
              >
                Registrar veículo
              </button>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Registrar mantém a ficha canônica no proprietário. Um veículo
                emprestado continua custando integralmente ao proprietário, a
                menos que seja configurado como veículo de equipe com rateio.
              </p>
            </form>

            <section
              className="space-y-3 border-t border-border pt-4"
              aria-label="Registro de veículos da campanha"
            >
              <h3 className="font-semibold">Veículos disponíveis</h3>
              {detail.vehicles.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum veículo foi registrado.
                </p>
              ) : (
                detail.vehicles.map((vehicle) => (
                  <CampaignVehiclePanel
                    key={`${detail.campaign.id}:${detail.campaign.version}:${vehicle.record.assetId}:${vehicle.record.version}`}
                    campaign={detail.campaign}
                    record={vehicle.record}
                    assets={vehicle.assets}
                    currentUserId={userId}
                    isAdministrator={isAdministrator}
                    canDeployRemote={isAdmin && !isLocalMode}
                    pending={busy}
                    onCommand={performVehicleCommand}
                  />
                ))
              )}
            </section>

            {!isAdministrator && detail.campaign.ownerUserId !== userId && (
              <div className="border-t border-border pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void performCampaignCommand({
                      type: "leave",
                      expectedVersion: detail.campaign.version,
                    })
                  }
                  className="rounded-md border px-3 py-2 text-sm text-destructive disabled:opacity-50"
                >
                  Sair da campanha
                </button>
                <p className="mt-1 text-xs text-muted-foreground">
                  Antes de sair, devolva veículos emprestados e resolva ofertas
                  ou contribuições pendentes.
                </p>
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            {invitationPreview
              ? "Aceite o convite para abrir a campanha."
              : "Crie uma campanha ou aceite um convite para começar."}
          </section>
        )}
      </section>
    </main>
  );
}
