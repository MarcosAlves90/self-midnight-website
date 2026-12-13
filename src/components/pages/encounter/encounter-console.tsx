"use client";

import railStyles from "./encounter-tabletop.module.css";

import { combatRoundNumber } from "@/modules/encounter-state/domain/combat-round";

import { canTakeInitiativeTurn } from "@/modules/encounter-state/domain/scene-summon-readiness";

import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeading } from "@/components/ui/page-heading";
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Clock3,
  Footprints,
  ListOrdered,
  Play,
  RotateCcw,
  Swords,
} from "lucide-react";
import type { UserProfile } from "@/services/user-service";
import type { EquipmentVehicleProfile } from "@/modules/character-assets";
import {
  createCharacterEncounterParticipantId,
  type ActionBudget,
  type EncounterActionType,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  INANIMATE_OBJECT_MATERIALS,
  INANIMATE_OBJECT_MATERIAL_TOUGHNESS,
  type InanimateObjectMaterial,
} from "@/modules/session-state";
import type {
  CreateEncounterInput,
  EncounterCharacterOption,
  EncounterDocument,
} from "@/services/repository/encounter-repo";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  canPlayEncounterParticipant,
  getEncounterActorParticipantId,
  getEncounterParticipantRole,
  getUserDisplayName,
  parseEncounterInitiative,
} from "./encounter-ui";

type SpendableAction = Extract<
  EncounterActionType,
  "standard" | "move" | "free"
>;

export interface EncounterConsoleProps {
  users: readonly UserProfile[];
  currentUserId: string;
  error?: string | null;
  isCreating?: boolean;
  onCreate: (input: CreateEncounterInput) => Promise<void>;
  onLoadCharacters?: (userId: string) => Promise<EncounterCharacterOption[]>;
  onCancel?: () => void;
}

export interface EncounterTurnViewProps {
  encounter: EncounterState;
  currentUserId: string;
  isAdministrator: boolean;
  onAdvance: () => void;
  onDelay: () => void;
  onReset?: () => void;
  onSpendAction: (actionType: SpendableAction) => void;
}

export interface EncounterTurnSidebarProps extends EncounterTurnViewProps {
  advanceDock?: HTMLElement | null;
  floating?: boolean;
  rail?: boolean;
  initiativeTools?: ReactNode;
  onPanelOpen?: () => void;
  onFocusFallback?: () => void;
  initiativeNote?: string;
  onConvertSurpriseMove?: () => void;
  surpriseMovementBlocked?: boolean;
  actionsRequireReferee?: boolean;
  canRefereeDirectedTurns?: boolean;
  extraActions?: ReactNode;
  scopedGmActions?: ReactNode;
}

function displayError(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Não foi possível atualizar o encontro.";
}

function vehicleSelectionKey(userId: string, characterId: string): string {
  return `${userId}:${characterId}`;
}

function vehicleSelectionValue(
  vehicle: EncounterCharacterOption["vehicles"][number],
): string {
  return vehicle.campaignId
    ? `campaign/${encodeURIComponent(vehicle.campaignId)}/${encodeURIComponent(vehicle.id)}`
    : `personal/${encodeURIComponent(vehicle.id)}`;
}

function vehicleSummary(profile: EquipmentVehicleProfile): string {
  return `Size ${profile.size} · Speed ${profile.speed
    .map((movement) => movement.mode)
    .join(", ")} · Defense ${profile.defense} · Toughness ${profile.toughness}`;
}

function vehicleContextSummary(
  participant: EncounterState["participants"][string],
): string {
  const context = participant.vehicleCampaignContext;
  const owner = context?.owner.label ?? participant.label;
  if (!context)
    return `Operador: ${participant.label} · Proprietário: ${owner}`;
  const custody =
    context.custody.kind === "member"
      ? context.custody.label
      : "armazenado pela campanha";
  return `Operador: ${participant.label} · Proprietário: ${owner} · Campanha: ${context.campaignName} · Custódia: ${custody}`;
}

export function EncounterConsole({
  users,
  currentUserId,
  error,
  isCreating = false,
  onCreate,
  onLoadCharacters,
  onCancel,
}: EncounterConsoleProps) {
  const [title, setTitle] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [initiativeInputs, setInitiativeInputs] = useState<
    Record<string, string>
  >({});
  const [characterOptionsByUser, setCharacterOptionsByUser] = useState<
    Record<string, EncounterCharacterOption[]>
  >({});
  const [characterStatusByUser, setCharacterStatusByUser] = useState<
    Record<string, "loading" | "ready" | "error">
  >({});
  const [characterErrorByUser, setCharacterErrorByUser] = useState<
    Record<string, string>
  >({});
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<
    Record<string, string[]>
  >({});
  const [selectedNpcCampaignIds, setSelectedNpcCampaignIds] = useState<
    Record<string, string>
  >({});
  const [selectedVehicleAssetIds, setSelectedVehicleAssetIds] = useState<
    Record<string, string>
  >({});
  const [objectEnabled, setObjectEnabled] = useState(false);
  const [objectParticipantId, setObjectParticipantId] = useState("object-1");
  const [objectLabel, setObjectLabel] = useState("Objeto inanimado");
  const [objectInitiative, setObjectInitiative] = useState("0");
  const [objectMaterial, setObjectMaterial] =
    useState<InanimateObjectMaterial>("stone");
  const [objectBaseToughness, setObjectBaseToughness] = useState("5");
  const [objectThicknessRankAdjustment, setObjectThicknessRankAdjustment] =
    useState("0");
  const [objectHeldByParticipantId, setObjectHeldByParticipantId] =
    useState("");
  const [objectAttachment, setObjectAttachment] = useState<"held" | "worn">(
    "held",
  );
  const [formError, setFormError] = useState<string | null>(null);
  const characterMode = onLoadCharacters !== undefined;
  const objectHolderOptions = selectedUserIds.flatMap((userId) => {
    const user = users.find((candidate) => candidate.id === userId);
    if (!user || !characterMode) return [];
    return (selectedCharacterIds[userId] ?? []).map((characterId) => {
      const character = (characterOptionsByUser[userId] ?? []).find(
        (option) => option.id === characterId,
      );
      return {
        participantId: createCharacterEncounterParticipantId(
          userId,
          characterId,
        ),
        label: `${getUserDisplayName(user)} · ${character?.label ?? "Ficha"}`,
      };
    });
  });

  const loadCharacters = async (userId: string) => {
    if (!onLoadCharacters) return;
    setCharacterStatusByUser((current) => ({
      ...current,
      [userId]: "loading",
    }));
    setCharacterErrorByUser((current) => {
      const next = { ...current };
      delete next[userId];
      return next;
    });

    try {
      const options = await onLoadCharacters(userId);
      setCharacterOptionsByUser((current) => ({
        ...current,
        [userId]: options,
      }));
      setCharacterStatusByUser((current) => ({
        ...current,
        [userId]: "ready",
      }));
      setSelectedCharacterIds((current) => {
        const selected = current[userId] ?? [];
        const validSelected = selected.filter((characterId) =>
          options.some((option) => option.id === characterId),
        );
        if (validSelected.length > 0) {
          return { ...current, [userId]: validSelected };
        }
        const next = { ...current };
        if (options.length === 1) next[userId] = [options[0].id];
        else delete next[userId];
        return next;
      });
      setSelectedVehicleAssetIds((current) => {
        const prefix = `${userId}:`;
        return Object.fromEntries(
          Object.entries(current).filter(([key, assetId]) => {
            if (!key.startsWith(prefix)) return true;
            const characterId = key.slice(prefix.length);
            return options.some(
              (option) =>
                option.id === characterId &&
                option.vehicles.some(
                  (vehicle) => vehicleSelectionValue(vehicle) === assetId,
                ),
            );
          }),
        );
      });
    } catch (cause) {
      setCharacterStatusByUser((current) => ({
        ...current,
        [userId]: "error",
      }));
      setCharacterErrorByUser((current) => ({
        ...current,
        [userId]: displayError(cause),
      }));
    }
  };

  const toggleUser = (userId: string) => {
    const selecting = !selectedUserIds.includes(userId);
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
    if (!selecting) {
      const prefix = `${userId}:`;
      setSelectedVehicleAssetIds((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([key]) => !key.startsWith(prefix)),
        ),
      );
    }
    if (
      selecting &&
      characterMode &&
      characterStatusByUser[userId] === undefined
    ) {
      void loadCharacters(userId);
    }
    setFormError(null);
  };

  const submit = async () => {
    try {
      if (!title.trim()) throw new Error("Informe um título para o encontro.");
      if (selectedUserIds.length === 0 && !objectEnabled) {
        throw new Error("Selecione ao menos um participante.");
      }

      const userById = new Map(users.map((user) => [user.id, user]));
      const participants: Array<CreateEncounterInput["participants"][number]> =
        characterMode
          ? selectedUserIds.flatMap((userId) => {
              const user = userById.get(userId);
              if (!user) {
                throw new Error("Um participante selecionado não existe mais.");
              }

              const characterIds = selectedCharacterIds[userId] ?? [];
              if (characterIds.length === 0) {
                throw new Error(
                  `Selecione ao menos uma ficha para ${getUserDisplayName(user)}.`,
                );
              }
              return characterIds.map((characterId) => {
                const selectedVehicleValue =
                  selectedVehicleAssetIds[
                    vehicleSelectionKey(userId, characterId)
                  ];
                const characterOption = (
                  characterOptionsByUser[userId] ?? []
                ).find((option) => option.id === characterId);
                const npcCampaignId = characterOption?.npcCampaigns?.find(
                  (candidate) =>
                    candidate.id ===
                    selectedNpcCampaignIds[
                      vehicleSelectionKey(userId, characterId)
                    ],
                )?.id;
                const vehicle = characterOption?.vehicles.find(
                  (candidate) =>
                    vehicleSelectionValue(candidate) === selectedVehicleValue,
                );
                return {
                  userId,
                  characterId,
                  ...(npcCampaignId === undefined ? {} : { npcCampaignId }),
                  ...(vehicle === undefined
                    ? {}
                    : {
                        vehicleAssetId: vehicle.id,
                        ...(vehicle.campaignId === undefined
                          ? {}
                          : { vehicleCampaignId: vehicle.campaignId }),
                      }),
                };
              });
            })
          : selectedUserIds.map((userId) => {
              const user = userById.get(userId);
              if (!user) {
                throw new Error("Um participante selecionado não existe mais.");
              }

              const initiative = parseEncounterInitiative(
                initiativeInputs[userId] ?? "0",
              );
              if (initiative === null) {
                throw new Error(
                  `Informe uma iniciativa inteira para ${getUserDisplayName(user)}.`,
                );
              }
              return {
                userId,
                label: getUserDisplayName(user),
                initiative,
              };
            });

      if (objectEnabled) {
        const initiative = parseEncounterInitiative(objectInitiative);
        if (initiative === null) {
          throw new Error("Informe uma iniciativa inteira para o objeto.");
        }
        const baseToughness = parseEncounterInitiative(objectBaseToughness);
        if (baseToughness === null) {
          throw new Error("Informe uma Toughness-base inteira para o objeto.");
        }
        const thicknessRankAdjustment = parseEncounterInitiative(
          objectThicknessRankAdjustment,
        );
        if (thicknessRankAdjustment === null) {
          throw new Error(
            "Informe um ajuste de espessura inteiro para o objeto.",
          );
        }
        const objectParticipant = {
          kind: "object",
          participantId: objectParticipantId.trim(),
          label: objectLabel.trim(),
          initiative,
          objectProfile: {
            material: objectMaterial,
            baseToughness,
            thicknessRankAdjustment,
          },
          ...(objectHeldByParticipantId === ""
            ? {}
            : {
                heldByParticipantId: objectHeldByParticipantId,
                objectAttachment,
              }),
        } satisfies CreateEncounterInput["participants"][number];
        if (
          objectHeldByParticipantId !== "" &&
          !objectHolderOptions.some(
            (option) => option.participantId === objectHeldByParticipantId,
          )
        ) {
          throw new Error("Selecione um portador válido para o objeto.");
        }
        participants.push(objectParticipant);
      }

      await onCreate({ title, participants });
      setTitle("");
      setSelectedUserIds([]);
      setInitiativeInputs({});
      setSelectedCharacterIds({});
      setSelectedVehicleAssetIds({});
      setObjectEnabled(false);
      setObjectHeldByParticipantId("");
      setObjectAttachment("held");
      setFormError(null);
    } catch (cause) {
      setFormError(displayError(cause));
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="encounter-setup-title">
      <PageHeading
        id="encounter-setup-title"
        title="Configurar e publicar encontro"
        description="Dê um nome ao encontro e escolha quem vai participar."
        actions={
          onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Voltar ao mapa
            </Button>
          )
        }
      />

      {(error || formError) && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {formError ?? error}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados do encontro</CardTitle>
          <p className="text-sm text-muted-foreground">
            {characterMode
              ? "A iniciativa é calculada a partir das fichas escolhidas."
              : "Informe a iniciativa de cada participante."}
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="encounter-title">Título</Label>
            <Input
              id="encounter-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setFormError(null);
              }}
              placeholder="Ex.: Invasão ao laboratório"
            />
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Participantes</h2>
              <p className="text-sm text-muted-foreground">
                {characterMode
                  ? "Marque os participantes e escolha as fichas que vão usar."
                  : "Selecione as contas que receberão este encontro."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {users.map((user) => {
                const selected = selectedUserIds.includes(user.id);
                const initiativeId = `encounter-initiative-${user.id}`;
                const characterId = `encounter-character-${user.id}`;
                const isCurrentAdmin = user.id === currentUserId;
                const characterStatus = characterStatusByUser[user.id];
                const characterOptions = characterOptionsByUser[user.id] ?? [];
                const selectedCharacterOptions = (
                  selectedCharacterIds[user.id] ?? []
                )
                  .map((characterId) =>
                    characterOptions.find(
                      (option) => option.id === characterId,
                    ),
                  )
                  .filter(
                    (option): option is EncounterCharacterOption =>
                      option !== undefined,
                  );

                return (
                  <div
                    key={user.id}
                    className={`rounded-lg border p-4 transition-colors ${
                      selected
                        ? "border-primary/50 bg-primary/5"
                        : "border-border"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        checked={selected}
                        onCheckedChange={() => toggleUser(user.id)}
                        className="mt-1 size-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium">
                          {getUserDisplayName(user)}
                        </span>
                        <span className="block break-all text-xs text-muted-foreground">
                          {user.email ?? ""}
                          {isCurrentAdmin ? " · administrador" : ""}
                        </span>
                      </span>
                    </label>

                    {selected && characterMode && (
                      <fieldset
                        id={characterId}
                        className="mt-4 min-w-0 space-y-2"
                      >
                        <legend className="text-sm font-medium">
                          Fichas dos personagens
                        </legend>
                        {characterStatus === "loading" && (
                          <p
                            className="text-sm text-muted-foreground"
                            role="status"
                          >
                            Carregando fichas…
                          </p>
                        )}
                        {characterStatus === "error" && (
                          <div className="space-y-2">
                            <p
                              className="text-sm text-destructive"
                              role="alert"
                            >
                              {characterErrorByUser[user.id] ??
                                "Não foi possível carregar as fichas."}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void loadCharacters(user.id)}
                            >
                              Tentar novamente
                            </Button>
                          </div>
                        )}
                        {characterStatus === "ready" &&
                          characterOptions.length === 0 && (
                            <p className="text-sm text-muted-foreground">
                              Nenhuma ficha disponível para este encontro.
                            </p>
                          )}
                        {characterStatus === "ready" &&
                          characterOptions.length > 0 && (
                            <div className="grid gap-1">
                              {characterOptions.map((option) => (
                                <label
                                  key={option.id}
                                  className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted"
                                >
                                  <Checkbox
                                    className="size-4 shrink-0 accent-primary"
                                    checked={(
                                      selectedCharacterIds[user.id] ?? []
                                    ).includes(option.id)}
                                    onCheckedChange={(state) => {
                                      const checked =
                                        (state === true);
                                      setSelectedCharacterIds((current) => {
                                        const selected = current[user.id] ?? [];
                                        return {
                                          ...current,
                                          [user.id]: checked
                                            ? characterOptions
                                                .filter(
                                                  (item) =>
                                                    item.id === option.id ||
                                                    selected.includes(item.id),
                                                )
                                                .map((item) => item.id)
                                            : selected.filter(
                                                (id) => id !== option.id,
                                              ),
                                        };
                                      });
                                      if (!checked) {
                                        const key = vehicleSelectionKey(
                                          user.id,
                                          option.id,
                                        );
                                        setSelectedVehicleAssetIds((current) =>
                                          Object.fromEntries(
                                            Object.entries(current).filter(
                                              ([id]) => id !== key,
                                            ),
                                          ),
                                        );
                                      }
                                      setFormError(null);
                                    }}
                                  />
                                  <span className="min-w-0 break-words">
                                    {option.label}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        {selectedCharacterOptions.map((option) => {
                          const selectionKey = vehicleSelectionKey(
                            user.id,
                            option.id,
                          );
                          const canChooseNpcRole =
                            user.id === currentUserId &&
                            Boolean(option.npcCampaigns?.length);
                          if (!canChooseNpcRole && option.vehicles.length === 0)
                            return null;
                          const vehicleSelectId = `encounter-vehicle-${user.id}-${option.id}`;
                          return (
                            <div
                              key={selectionKey}
                              className="space-y-2 rounded-md border border-primary/20 bg-background/60 p-3"
                            >
                              {canChooseNpcRole && (
                                <div className="space-y-2">
                                  <Label
                                    htmlFor={`encounter-role-${selectionKey}`}
                                  >
                                    Papel de {option.label}
                                  </Label>
                                  <NativeSelect
                                    id={`encounter-role-${selectionKey}`}
                                    value={
                                      selectedNpcCampaignIds[selectionKey] ?? ""
                                    }
                                    onChange={(event) => {
                                      const campaignId =
                                        event.currentTarget.value;
                                      setSelectedNpcCampaignIds((current) => ({
                                        ...current,
                                        [selectionKey]: campaignId,
                                      }));
                                      setFormError(null);
                                    }}
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                                  >
                                    <option value="">
                                      Personagem de usuário
                                    </option>
                                    {option.npcCampaigns?.map((campaign) => (
                                      <option
                                        key={campaign.id}
                                        value={campaign.id}
                                      >
                                        NPC (GM) · {campaign.name}
                                      </option>
                                    ))}
                                  </NativeSelect>
                                </div>
                              )}
                              {option.vehicles.length > 0 && (
                                <div className="space-y-2">
                                  <Label htmlFor={vehicleSelectId}>
                                    Veículo operado por {option.label}
                                  </Label>
                                  <NativeSelect
                                    id={vehicleSelectId}
                                    value={
                                      selectedVehicleAssetIds[selectionKey] ??
                                      ""
                                    }
                                    onChange={(event) => {
                                      const vehicleAssetId = event.target.value;
                                      setSelectedVehicleAssetIds((current) => {
                                        const next = { ...current };
                                        if (vehicleAssetId === "") {
                                          delete next[selectionKey];
                                        } else {
                                          next[selectionKey] = vehicleAssetId;
                                        }
                                        return next;
                                      });
                                      setFormError(null);
                                    }}
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  >
                                    <option value="">Sem veículo</option>
                                    {option.vehicles.map((vehicle) => (
                                      <option
                                        key={vehicleSelectionValue(vehicle)}
                                        value={vehicleSelectionValue(vehicle)}
                                      >
                                        {vehicle.campaignId
                                          ? "Campanha · "
                                          : "Pessoal · "}
                                        {vehicle.label} · {vehicle.profile.size}
                                      </option>
                                    ))}
                                  </NativeSelect>
                                  <p className="text-xs text-muted-foreground">
                                    Este personagem será o operador. O perfil
                                    ficará congelado no encontro e as manobras
                                    consumirão a ação dele. Selecione novamente
                                    em cada encontro para alternar veículos.
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </fieldset>
                    )}

                    {selected && !characterMode && (
                      <div className="mt-4 space-y-2">
                        <Label htmlFor={initiativeId}>Iniciativa</Label>
                        <Input
                          id={initiativeId}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={initiativeInputs[user.id] ?? "0"}
                          onChange={(event) =>
                            setInitiativeInputs((current) => ({
                              ...current,
                              [user.id]: event.target.value,
                            }))
                          }
                          aria-label={`Iniciativa de ${getUserDisplayName(user)}`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="rounded-lg border p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox
                  checked={objectEnabled}
                  onCheckedChange={(state) => {
                    setObjectEnabled((state === true));
                    setFormError(null);
                  }}
                  className="mt-1 size-4 accent-primary"
                />
                <span>
                  <span className="block font-medium">
                    Adicionar objeto inanimado
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Adicione um objeto ao mapa para o mestre controlar.
                  </span>
                </span>
              </label>
              {objectEnabled && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-label">Nome</Label>
                    <Input
                      id="encounter-object-label"
                      value={objectLabel}
                      onChange={(event) => setObjectLabel(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-id">
                      Código do objeto
                    </Label>
                    <Input
                      id="encounter-object-id"
                      value={objectParticipantId}
                      onChange={(event) =>
                        setObjectParticipantId(event.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-initiative">
                      Iniciativa
                    </Label>
                    <Input
                      id="encounter-object-initiative"
                      type="number"
                      step="1"
                      inputMode="numeric"
                      value={objectInitiative}
                      onChange={(event) =>
                        setObjectInitiative(event.target.value)
                      }
                    />
                  </div>
                  {characterMode && (
                    <div className="space-y-2">
                      <Label htmlFor="encounter-object-holder">
                        Personagem que segura ou veste o objeto
                      </Label>
                      <NativeSelect
                        id="encounter-object-holder"
                        value={objectHeldByParticipantId}
                        onChange={(event) =>
                          setObjectHeldByParticipantId(event.target.value)
                        }
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">Objeto sem portador</option>
                        {objectHolderOptions.map((option) => (
                          <option
                            key={option.participantId}
                            value={option.participantId}
                          >
                            {option.label}
                          </option>
                        ))}
                      </NativeSelect>
                      {objectHeldByParticipantId !== "" && (
                        <div className="space-y-2">
                          <Label htmlFor="encounter-object-attachment">
                            Como o objeto é usado
                          </Label>
                          <NativeSelect
                            id="encounter-object-attachment"
                            value={objectAttachment}
                            onChange={(event) =>
                              setObjectAttachment(
                                event.target.value === "worn" ? "worn" : "held",
                              )
                            }
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          >
                            <option value="held">Segurado</option>
                            <option value="worn">Vestido</option>
                          </NativeSelect>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Smash usa a defesa do portador. A penalidade de −5 se
                        aplica apenas ao objeto segurado, salvo Smash
                        Aprimorado. Objetos sem portador usam Finishing Attack.
                      </p>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-material">Material</Label>
                    <NativeSelect
                      id="encounter-object-material"
                      value={objectMaterial}
                      onChange={(event) => {
                        const material = event.target
                          .value as InanimateObjectMaterial;
                        setObjectMaterial(material);
                        if (material !== "super-alloy") {
                          setObjectBaseToughness(
                            String(
                              INANIMATE_OBJECT_MATERIAL_TOUGHNESS[material],
                            ),
                          );
                        } else {
                          setObjectBaseToughness("20");
                        }
                      }}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {INANIMATE_OBJECT_MATERIALS.map((material) => (
                        <option key={material} value={material}>
                          {material}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-toughness">
                      Toughness-base
                    </Label>
                    <Input
                      id="encounter-object-toughness"
                      type="number"
                      step="1"
                      inputMode="numeric"
                      value={objectBaseToughness}
                      onChange={(event) =>
                        setObjectBaseToughness(event.target.value)
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      A API valida a tabela canônica para o material
                      selecionado.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="encounter-object-thickness">
                      Ajuste de espessura
                    </Label>
                    <Input
                      id="encounter-object-thickness"
                      type="number"
                      step="1"
                      inputMode="numeric"
                      value={objectThicknessRankAdjustment}
                      onChange={(event) =>
                        setObjectThicknessRankAdjustment(event.target.value)
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Use +1 por duplicação e -1 por redução à metade da
                      espessura de referência.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
        <div className="flex flex-col gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Apenas os participantes selecionados terão acesso ao encontro.
          </p>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              isCreating ||
              (!objectEnabled && selectedUserIds.length === 0) ||
              (characterMode &&
                selectedUserIds.some(
                  (userId) =>
                    characterStatusByUser[userId] !== "ready" ||
                    (selectedCharacterIds[userId] ?? []).length === 0,
                ))
            }
          >
            <Play className="size-4" aria-hidden="true" />
            {isCreating ? "Publicando…" : "Publicar encontro"}
          </Button>
        </div>
      </Card>
    </section>
  );
}

export function EncounterTurnView({
  encounter,
  currentUserId,
  isAdministrator,
  onAdvance,
  onDelay,
  onReset,
  onSpendAction,
}: EncounterTurnViewProps) {
  const activeParticipantId = encounter.activeParticipantId;
  const activeParticipant = activeParticipantId
    ? encounter.participants[activeParticipantId]
    : undefined;
  const activeBudget = activeParticipantId
    ? encounter.actionsByParticipant[activeParticipantId]
    : undefined;
  const actorParticipantId = getEncounterActorParticipantId(
    encounter,
    currentUserId,
  );
  const canControlTurn = isAdministrator || actorParticipantId !== null;
  const turnOrder = encounter.initiativeOrder.filter((id) => canTakeInitiativeTurn(encounter, id));
  const canDelay =
    canControlTurn &&
    activeBudget !== undefined &&
    activeBudget.standard === 1 &&
    activeBudget.move === 1 &&
    turnOrder.length > 1;
  const [actionsExpanded, setActionsExpanded] = useState(false);

  return (
    <section className="space-y-6" aria-labelledby="encounter-turn-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <Swords className="size-5" aria-hidden="true" />
            <p className="text-xs font-mono uppercase tracking-[0.2em]">
              Encontro em andamento
            </p>
          </div>
          <h1 id="encounter-turn-title" className="text-2xl font-semibold">
            Rodada {combatRoundNumber(encounter)}
          </h1>
          <p className="text-sm text-muted-foreground">
            Turno de{" "}
            <span className="font-medium text-foreground">
              {activeParticipant?.label ?? "Participante"}
            </span>
          </p>
          {activeParticipant?.vehicleProfile &&
            activeParticipant.vehicleLabel && (
              <p className="text-xs text-muted-foreground">
                Veículo: {activeParticipant.vehicleLabel} ·{" "}
                {vehicleSummary(activeParticipant.vehicleProfile)}
              </p>
            )}
          {activeParticipant?.vehicleProfile && (
            <p className="text-xs text-muted-foreground">
              {vehicleContextSummary(activeParticipant)}
            </p>
          )}
        </div>
        {onReset && (
          <Button type="button" variant="outline" onClick={onReset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Configurar outro encontro
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ordem de iniciativa</CardTitle>
            <p className="text-sm text-muted-foreground">
              A ordem é mantida pelo `EncounterState` e atualizada em tempo
              real.
            </p>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2" aria-label="Ordem de iniciativa">
              {turnOrder.map((participantId, index) => {
                const participant = encounter.participants[participantId];
                const isActive = participantId === activeParticipantId;
                const delayed =
                  encounter.delayedTurnsByParticipant?.[participantId] !==
                  undefined;

                return (
                  <li
                    key={participantId}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-3 ${
                      isActive
                        ? "border-primary/50 bg-primary/5"
                        : "border-border"
                    }`}
                  >
                    <span className="w-6 text-center font-mono text-xs text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {participant?.label ?? participantId}
                        {participant?.npcCampaignId ? " · NPC (GM)" : ""}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Iniciativa {participant?.initiative ?? "—"}
                        {delayed ? " · aguardando ação" : ""}
                      </span>
                      {participant?.vehicleProfile &&
                        participant.vehicleLabel && (
                          <span className="block text-[11px] text-muted-foreground">
                            Veículo: {participant.vehicleLabel} ·{" "}
                            {vehicleSummary(participant.vehicleProfile)}
                          </span>
                        )}
                      {participant?.vehicleProfile && (
                        <span className="block text-[11px] text-muted-foreground">
                          {vehicleContextSummary(participant)}
                        </span>
                      )}
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-primary/15 px-2 py-1 text-[10px] font-mono uppercase text-primary">
                        ativo
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Ações do turno</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {canControlTurn
                    ? "O motor controla o saldo do participante ativo."
                    : "Aguarde o turno da sua conta."}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={actionsExpanded}
                aria-controls="encounter-turn-actions"
                onClick={() => setActionsExpanded((expanded) => !expanded)}
              >
                {actionsExpanded ? "Recolher" : "Mostrar ações"}
              </Button>
            </div>
          </CardHeader>
          <CardContent
            id="encounter-turn-actions"
            className="space-y-3"
            hidden={!actionsExpanded}
          >
            <TurnActionControls
              activeBudget={activeBudget}
              canControlTurn={canControlTurn}
              canDelay={canDelay}
              onAdvance={onAdvance}
              onDelay={onDelay}
              onSpendAction={onSpendAction}
            />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

interface TurnActionControlsProps {
  activeBudget: ActionBudget | undefined;
  canControlTurn: boolean;
  canDelay: boolean;
  showTurnNavigation?: boolean;
  showSpendActions?: boolean;
  onAdvance: () => void;
  onDelay: () => void;
  onSpendAction: (actionType: SpendableAction) => void;
}

function TurnActionControls({
  activeBudget,
  canControlTurn,
  canDelay,
  onAdvance,
  onDelay,
  onSpendAction,
  showTurnNavigation = true,
  showSpendActions = true,
}: TurnActionControlsProps) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <ActionBalance label="Padrão" value={activeBudget?.standard ?? 0} />
        <ActionBalance label="Movimento" value={activeBudget?.move ?? 0} />
        <ActionBalance label="Livre" value={activeBudget?.free ?? 0} />
      </div>
      {showSpendActions && <div className="space-y-2 pt-2">
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start"
          disabled={
            !canControlTurn || !activeBudget || activeBudget.standard < 1
          }
          onClick={() => onSpendAction("standard")}
        >
          Ação padrão
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start"
          disabled={!canControlTurn || !activeBudget || activeBudget.move < 1}
          onClick={() => onSpendAction("move")}
        >
          Ação de movimento
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start"
          disabled={!canControlTurn || !activeBudget}
          onClick={() => onSpendAction("free")}
        >
          Ação livre
        </Button>
      </div>}
      {showTurnNavigation && (
        <div className="space-y-2 border-t pt-3">
          <Button
            type="button"
            variant="secondary"
            className="w-full justify-start"
            disabled={!canDelay}
            onClick={onDelay}
          >
            <Clock3 className="size-4" aria-hidden="true" />
            Adiar turno
          </Button>
          <Button
            type="button"
            className="w-full justify-start"
            disabled={!canControlTurn}
            onClick={onAdvance}
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            Próximo turno
          </Button>
        </div>
      )}
    </>
  );
}

export function EncounterTurnSidebar({
  advanceDock,
  floating = false,
  rail = false,
  initiativeTools,
  onPanelOpen,
  onFocusFallback,
  initiativeNote,
  encounter,
  currentUserId,
  isAdministrator,
  onAdvance,
  onDelay,
  onReset,
  onSpendAction,
  onConvertSurpriseMove,
  surpriseMovementBlocked = false,
  actionsRequireReferee = false,
  canRefereeDirectedTurns = false,
  extraActions,
  scopedGmActions,
}: EncounterTurnSidebarProps) {
  const [openPanel, setOpenPanel] = useState<"initiative" | "actions" | null>(
    null,
  );
  const activeParticipantId = encounter.activeParticipantId;
  const activeParticipant = activeParticipantId
    ? encounter.participants[activeParticipantId]
    : undefined;
  const activeBudget = activeParticipantId
    ? encounter.actionsByParticipant[activeParticipantId]
    : undefined;
  const canPlayTurn = canPlayEncounterParticipant(activeParticipant, currentUserId, isAdministrator);
  const canChooseAction = canPlayTurn && !actionsRequireReferee;
  const canAdvanceTurn = (isAdministrator || canPlayTurn) &&
    (!actionsRequireReferee || canRefereeDirectedTurns);
  const turnOrder = encounter.initiativeOrder.filter((id) => canTakeInitiativeTurn(encounter, id));
  const canDelay =
    canChooseAction &&
    activeBudget !== undefined &&
    activeBudget.standard === 1 &&
    activeBudget.move === 1 &&
    turnOrder.length > 1;
  const control = rail ? "min-h-11 min-w-11 justify-start px-3" : floating ? "min-h-11 min-w-11 px-2" : "min-h-11 min-w-0 px-2";
  const panelTrigger = useRef<HTMLButtonElement>(null);
  const showPanel = (panel: "initiative" | "actions", trigger: HTMLButtonElement) => {
    onPanelOpen?.();
    panelTrigger.current = trigger;
    setOpenPanel(panel);
  };

  const deferredTurnControl = encounter.surpriseRound && onConvertSurpriseMove ? (
          <Button
            type="button"
            variant="outline"
            className={floating ? control : "min-h-11 whitespace-normal"}
            aria-label="Trocar por movimento"
            title="Trocar por movimento"
            disabled={!canChooseAction || surpriseMovementBlocked || (activeBudget?.standard ?? 0) < 1}
            aria-describedby={surpriseMovementBlocked ? "surprise-move-blocked" : undefined}
            onClick={onConvertSurpriseMove}
          >
            {floating && <Footprints className="size-4" aria-hidden="true" />}
            {floating && !rail ? <span className="hidden lg:inline">Trocar por movimento</span> : "Trocar por movimento"}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className={control}
            data-turn-control="true"
            title="Adiar turno"
            aria-label="Adiar turno"
            disabled={!canDelay}
            onClick={onDelay}
          >
            <Clock3 className="size-4" aria-hidden="true" />
            {floating && !rail ? <span className="hidden lg:inline">Adiar turno</span> : "Adiar turno"}
          </Button>
        );

  const advanceButton = <Button
          type="button"
          className={advanceDock ? "min-h-11 min-w-11 shrink-0 px-2" : control}
          data-turn-control="true"
          data-tabletop-advance=""
          title="Próximo turno"
          aria-label="Próximo turno"
          disabled={!canAdvanceTurn}
          onClick={onAdvance}
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          {!advanceDock && (floating ? <span className={rail ? railStyles.playDestinationLabel : "hidden lg:inline"}>Próximo turno</span> : "Próximo turno")}
        </Button>;

  return (
    <aside className="min-w-0 space-y-3" aria-label="Controles do turno">
      <div className={rail ? "grid w-full gap-1 [&>button]:w-full [&>button]:justify-start" : floating ? "flex flex-wrap gap-1" : "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"}>
        {encounter.surpriseRound && surpriseMovementBlocked && canPlayTurn && (
          <p id="surprise-move-blocked" className={floating ? "sr-only" : "col-span-2 basis-full text-sm text-muted-foreground"}>
            A condição atual impede trocar a ação por movimento.
          </p>
        )}
        <span className="sr-only">
          Turno de {activeParticipant?.label ?? "participante"} · Rodada{" "}
          {combatRoundNumber(encounter)}
        </span>
        <Button
          type="button"
          variant={rail ? "ghost" : "outline"}
          className={control}
          data-turn-control="true"
          title="Ordem de iniciativa"
          aria-label="Mostrar ordem de iniciativa"
          aria-haspopup="dialog"
          aria-expanded={openPanel === "initiative"}
          onClick={(event) => showPanel("initiative", event.currentTarget)}
        >
          <ListOrdered className="size-4" aria-hidden="true" />
          {floating ? <span className={rail ? railStyles.playDestinationLabel : "hidden lg:inline"}>Iniciativa</span> : "Iniciativa"}
        </Button>
        <Button
          type="button"
          variant={rail ? "ghost" : "outline"}
          className={control}
          data-turn-control="true"
          title="Ações do turno"
          aria-label="Mostrar ações do turno"
          aria-haspopup="dialog"
          aria-expanded={openPanel === "actions"}
          onClick={(event) => showPanel("actions", event.currentTarget)}
        >
          <Swords className="size-4" aria-hidden="true" />
          {floating ? <span className={rail ? railStyles.playDestinationLabel : "hidden lg:inline"}>Ações</span> : "Ações"}
        </Button>
        {!rail && deferredTurnControl}
        {advanceDock ? canAdvanceTurn && createPortal(advanceButton, advanceDock) : advanceButton}
        {onReset && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            data-turn-control="true"
            title="Configurar outro encontro"
            aria-label="Configurar outro encontro"
            onClick={onReset}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {floating ? <span className={rail ? railStyles.playDestinationLabel : "hidden lg:inline"}>Novo encontro</span> : "Novo encontro"}
          </Button>
        )}
      </div>

      <Sheet open={openPanel !== null} onOpenChange={(open) => !open && setOpenPanel(null)}>
        <SheetContent
          side={rail ? "left" : "right"}
          closeLabel="Fechar painel do turno"
          className={(rail ? railStyles.railSheet + " " : "") + "w-full overflow-y-auto sm:max-w-md"}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = panelTrigger.current;
            if (trigger?.isConnected && !trigger.closest("[inert]")) trigger.focus({ preventScroll: true });
            if (!trigger || trigger.ownerDocument.activeElement !== trigger || trigger.closest("[inert]")) onFocusFallback?.();
          }}
        >
          <SheetHeader className="pr-14">
            <SheetTitle>
              {openPanel === "initiative" ? "Ordem de iniciativa" : "Ações do turno"}
            </SheetTitle>
            <SheetDescription>
              {openPanel === "initiative"
                ? `Rodada ${combatRoundNumber(encounter)} · Turno de ${activeParticipant?.label ?? "participante"}`
                : actionsRequireReferee
                  ? "Ações impostas são confirmadas pelo mestre no painel Controle e transformação."
                  : canPlayTurn
                    ? "Veja as ações disponíveis neste turno."
                    : scopedGmActions
                      ? "Consulte as ações disponíveis para o mestre neste turno."
                      : isAdministrator
                        ? "Este turno é de outro jogador. O mestre pode avançar o turno."
                      : "Aguarde a vez do seu personagem."}
            </SheetDescription>
          </SheetHeader>
          {openPanel === "initiative" && (
            <div className="px-4 pb-6">
              {floating && encounter.surpriseRound && (
                <p className="text-sm text-muted-foreground">
                  Quem percebeu a ameaça pode usar uma ação padrão ou trocá-la por movimento, além de ações livres.
                </p>
              )}
              {initiativeNote && <p className="mt-2 text-sm text-muted-foreground">{initiativeNote}</p>}
              {rail && (canPlayTurn || initiativeTools) && (
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Gerenciar combate">
                  {canPlayTurn && deferredTurnControl}
                  {initiativeTools}
                </div>
              )}
              <ol className="mt-3 space-y-2">
                {turnOrder.map((participantId, index) => {
                  const participant = encounter.participants[participantId];
                  const delayed =
                    encounter.delayedTurnsByParticipant?.[participantId] !==
                    undefined;
                  const isActive = participantId === activeParticipantId;
                  return (
                    <li
                      key={participantId}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm ${
                        isActive
                          ? "border-primary/50 bg-primary/10"
                          : "border-border"
                      }`}
                    >
                      <span className="w-5 text-center font-mono text-xs text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {participant?.label ?? participantId}
                          {participant?.npcCampaignId ? " · NPC (GM)" : ""}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          Iniciativa {participant?.initiative ?? "—"}
                          {delayed ? " · aguardando ação" : ""}
                          {getEncounterParticipantRole(participant, currentUserId) === "own" && (
                            <span className="font-medium text-primary"> · Sua ficha</span>
                          )}
                        </span>
                        {participant?.vehicleProfile &&
                          participant.vehicleLabel && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              Veículo: {participant.vehicleLabel} ·{" "}
                              {vehicleSummary(participant.vehicleProfile)}
                            </span>
                          )}
                        {participant?.vehicleProfile && (
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {vehicleContextSummary(participant)}
                          </span>
                        )}
                      </span>
                      {isActive && (
                        <span className="rounded-full bg-primary/15 px-2 py-1 text-[10px] font-semibold uppercase text-primary">
                          ativo
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
              <p className="mt-3 flex justify-between gap-2 border-t pt-3 text-sm text-muted-foreground">
                <span>Participantes</span>
                <span className="tabular-nums">{turnOrder.length}</span>
              </p>
            </div>
          )}
          {openPanel === "actions" && (
            <div className="px-4 pb-6">
              <TurnActionControls
                showTurnNavigation={false}
                showSpendActions={!scopedGmActions || actionsRequireReferee}
                activeBudget={activeBudget}
                canControlTurn={canChooseAction}
                canDelay={canDelay}
                onAdvance={onAdvance}
                onDelay={onDelay}
                onSpendAction={onSpendAction}
              />
              {extraActions && canChooseAction && (
                <div className="mt-3 grid gap-2">{extraActions}</div>
              )}
              {!actionsRequireReferee && scopedGmActions}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </aside>
  );
}

function ActionBalance({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-muted/20 px-2 py-2">
      <span className="block text-[10px] uppercase text-muted-foreground">
        {label}
      </span>
      <span className="block pt-1 font-mono text-lg">{value}</span>
    </div>
  );
}

export type { SpendableAction };
