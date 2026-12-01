"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useMemo, useState } from "react";
import {
  Building2,
  CarFront,
  Cpu,
  Package,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import type {
  CharacterAsset,
  CharacterAssetKind,
  EquipmentHeadquartersSize,
  EquipmentVehicleMovementMode,
  EquipmentVehicleSize,
} from "@/modules/character-assets";
import {
  getHeadquartersSizeEquipmentCost,
  getVehicleSizeBaseline,
} from "@/modules/character-assets/domain/asset-budget";
import {
  assetToDraft,
  createCharacterAssetFromDraft,
  createEmptyAssetDraft,
  createEmptyHeadquartersProfileDraft,
  createEmptyVehicleProfileDraft,
  validateAssetDraft,
  type AssetDraft,
  type AssetDraftErrors,
  type HeadquartersProfileDraft,
  type VehicleProfileDraft,
} from "./inventory-form";
import {
  SESSION_EQUIPMENT_IDS,
  SESSION_EQUIPMENT_PRESETS,
  type SessionEquipmentPreset,
} from "@/modules/character-assets/domain/session-equipment";
import { InventorySkeleton } from "./inventory-skeleton";

const VEHICLE_SIZE_OPTIONS: readonly {
  value: EquipmentVehicleSize;
  label: string;
}[] = [
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
  { value: "gargantuan", label: "Gargantuan" },
  { value: "colossal", label: "Colossal" },
  { value: "awesome", label: "Awesome" },
];

const VEHICLE_MOVEMENT_MODES: readonly {
  value: EquipmentVehicleMovementMode;
  label: string;
}[] = [
  { value: "ground", label: "Ground" },
  { value: "water", label: "Water" },
  { value: "air", label: "Air" },
  { value: "space", label: "Space" },
  { value: "special", label: "Special" },
];

const HEADQUARTERS_SIZE_OPTIONS: readonly {
  value: EquipmentHeadquartersSize;
  label: string;
}[] = [
  { value: "miniscule", label: "Miniscule" },
  { value: "fine", label: "Fine" },
  { value: "diminutive", label: "Diminutive" },
  { value: "tiny", label: "Tiny" },
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
  { value: "gargantuan", label: "Gargantuan" },
  { value: "colossal", label: "Colossal" },
  { value: "awesome", label: "Awesome" },
];

export default function Inventory() {
  const { state, buildReport, isReady, isSyncing, updateAssets } =
    useCharacterSheet();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssetDraft>(() => createEmptyAssetDraft());
  const [errors, setErrors] = useState<AssetDraftErrors>({});

  const assets = useMemo(() => state?.assets ?? [], [state?.assets]);
  const powers = useMemo(() => state?.powers ?? [], [state?.powers]);
  const powerNames = useMemo(
    () => new Map(powers.map((power) => [power.id, power.name || power.id])),
    [powers],
  );
  const equipmentAssets = assets.filter((asset) => asset.kind === "equipment");
  const assetNames = useMemo(
    () => new Map(assets.map((asset) => [asset.id, asset.name])),
    [assets],
  );
  const campaignManagedAssetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const asset of assets) {
      if (asset.campaignVehicleContribution) ids.add(asset.id);
      asset.campaignVehicleCostShare?.groupAssetIds.forEach((id) =>
        ids.add(id),
      );
    }
    return ids;
  }, [assets]);
  const equipmentBudget = buildReport?.equipmentBudget;

  if (!isReady || !state) return <InventorySkeleton />;

  const resetForm = () => {
    setEditingId(null);
    setDraft(createEmptyAssetDraft());
    setErrors({});
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editingId && campaignManagedAssetIds.has(editingId)) {
      setErrors({
        name: "Este ativo está gerenciado pelo rateio de uma campanha.",
      });
      return;
    }
    const nextErrors = validateAssetDraft(
      draft,
      assets,
      editingId ?? undefined,
    );
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const asset = createCharacterAssetFromDraft(
      draft,
      editingId ?? createClientAssetId(),
    );
    updateAssets((previous) =>
      editingId
        ? previous.map((item) => (item.id === editingId ? asset : item))
        : [...previous, asset],
    );
    resetForm();
  };

  const handleEdit = (asset: CharacterAsset) => {
    if (campaignManagedAssetIds.has(asset.id)) return;
    setEditingId(asset.id);
    setDraft(assetToDraft(asset));
    setErrors({});
  };

  const handleRemove = (assetId: string) => {
    if (campaignManagedAssetIds.has(assetId)) return;
    if (
      assets.some(
        (asset) => asset.alternateVehicle?.baseVehicleAssetId === assetId,
      )
    ) {
      return;
    }
    updateAssets((previous) =>
      previous.filter((asset) => asset.id !== assetId),
    );
    if (editingId === assetId) resetForm();
  };

  const togglePower = (powerId: string) => {
    setDraft((previous) => ({
      ...previous,
      linkedPowerIds: previous.linkedPowerIds.includes(powerId)
        ? previous.linkedPowerIds.filter((id) => id !== powerId)
        : [...previous.linkedPowerIds, powerId],
    }));
    setErrors((previous) => ({ ...previous, linkedPowerIds: undefined }));
  };

  const handleProfileKindChange = (value: string) => {
    setDraft((previous) => {
      if ((SESSION_EQUIPMENT_IDS as readonly string[]).includes(value)) {
        const preset =
          SESSION_EQUIPMENT_PRESETS[value as SessionEquipmentPreset];
        return {
          ...previous,
          name: previous.name || preset.label,
          pointCost: String(preset.pointCost),
          vehicleProfile: null,
          headquartersProfile: null,
          alternateVehicleBaseAssetId: "",
          alternateVehicleFullPointCost: "",
          preservedProfile: preset.profile,
        };
      }
      if (value === "vehicle") {
        return {
          ...previous,
          vehicleProfile:
            previous.vehicleProfile ?? createEmptyVehicleProfileDraft(),
          headquartersProfile: null,
          preservedProfile: undefined,
        };
      }

      if (value === "headquarters") {
        return {
          ...previous,
          pointCost: previous.alternateVehicleBaseAssetId
            ? (previous.alternateVehicleFullPointCost ?? previous.pointCost)
            : previous.pointCost,
          vehicleProfile: null,
          alternateVehicleBaseAssetId: "",
          alternateVehicleFullPointCost: "",
          headquartersProfile:
            previous.headquartersProfile ??
            createEmptyHeadquartersProfileDraft(),
          preservedProfile: undefined,
        };
      }

      if (value === "preserved") return previous;

      return {
        ...previous,
        pointCost: previous.alternateVehicleBaseAssetId
          ? (previous.alternateVehicleFullPointCost ?? previous.pointCost)
          : previous.pointCost,
        vehicleProfile: null,
        alternateVehicleBaseAssetId: "",
        alternateVehicleFullPointCost: "",
        headquartersProfile: null,
        preservedProfile: undefined,
      };
    });
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const updateVehicleProfile = (
    updater: (profile: VehicleProfileDraft) => VehicleProfileDraft,
  ) => {
    setDraft((previous) =>
      previous.vehicleProfile === null || previous.vehicleProfile === undefined
        ? previous
        : { ...previous, vehicleProfile: updater(previous.vehicleProfile) },
    );
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const changeVehicleSize = (size: EquipmentVehicleSize) => {
    const baseline = getVehicleSizeBaseline(size);
    updateVehicleProfile((profile) => ({
      ...profile,
      size,
      strength: String(baseline.strength),
      defense: String(baseline.defense),
      toughness: String(baseline.toughness),
    }));
  };

  const updateHeadquartersProfile = (
    updater: (profile: HeadquartersProfileDraft) => HeadquartersProfileDraft,
  ) => {
    setDraft((previous) =>
      previous.headquartersProfile === null ||
      previous.headquartersProfile === undefined
        ? previous
        : {
            ...previous,
            headquartersProfile: updater(previous.headquartersProfile),
          },
    );
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const changeHeadquartersSize = (size: EquipmentHeadquartersSize) => {
    updateHeadquartersProfile((profile) => ({ ...profile, size }));
  };

  const addVehicleMovement = () => {
    updateVehicleProfile((profile) => {
      const nextMode = VEHICLE_MOVEMENT_MODES.find(
        (option) =>
          !profile.speed.some((movement) => movement.mode === option.value),
      )?.value;
      if (nextMode === undefined) return profile;
      return {
        ...profile,
        speed: [...profile.speed, { mode: nextMode, effectId: "", rank: "0" }],
      };
    });
  };

  const profileChoice = draft.vehicleProfile
    ? "vehicle"
    : draft.headquartersProfile
      ? "headquarters"
      : draft.preservedProfile
        ? (draft.preservedProfile.sessionPreset ?? "preserved")
        : "none";

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">
            Ficha selecionada
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Inventário</h1>
          <p className="mt-1 text-muted-foreground">
            Equipamentos comuns e dispositivos vinculados aos poderes desta
            ficha.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/campaigns"
            className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
          >
            <Users className="size-4" aria-hidden="true" />
            Campanhas e veículos compartilhados
          </Link>
          <div className="text-sm text-muted-foreground" aria-live="polite">
            {isSyncing
              ? "Salvando alterações…"
              : "Alterações salvas automaticamente"}
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader className="border-b">
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Package className="size-5" aria-hidden="true" />
                  Bens registrados
                </CardTitle>
                <CardDescription>
                  {assets.length === 0
                    ? "Nenhum item foi registrado ainda."
                    : `${assets.length} ${assets.length === 1 ? "item registrado" : "itens registrados"}.`}
                </CardDescription>
              </div>
              <Button type="button" variant="outline" onClick={resetForm}>
                <Plus aria-hidden="true" /> Novo ativo
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-6">
            {assets.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Use o formulário ao lado para adicionar um equipamento ou
                dispositivo.
              </div>
            ) : (
              assets.map((asset) => (
                <AssetRow
                  key={asset.id}
                  asset={asset}
                  powerNames={powerNames}
                  alternateBaseName={
                    asset.alternateVehicle
                      ? assetNames.get(
                          asset.alternateVehicle.baseVehicleAssetId,
                        )
                      : undefined
                  }
                  onEdit={() => handleEdit(asset)}
                  onRemove={() => handleRemove(asset.id)}
                  readOnly={campaignManagedAssetIds.has(asset.id)}
                  removeDisabled={assets.some(
                    (candidate) =>
                      candidate.alternateVehicle?.baseVehicleAssetId ===
                      asset.id,
                  )}
                />
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle>
              {editingId ? "Editar ativo" : "Adicionar ativo"}
            </CardTitle>
            <CardDescription>
              {editingId
                ? "Atualize os dados e salve a alteração."
                : "Registre um item comprado ou um dispositivo com poderes."}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="asset-name">Nome</Label>
                <Input
                  id="asset-name"
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Ex.: Kit médico"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <FieldError message={errors.name} />}
              </div>

              {draft.kind === "device" && (
                <div className="space-y-2">
                  <Label htmlFor="asset-device-removability">
                    Removibilidade da sessão
                  </Label>
                  <NativeSelect
                    id="asset-device-removability"
                    value={draft.deviceRemovability ?? "removable"}
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    onChange={(event) => {
                      const mode =
                        event.target.value === "easily-removable"
                          ? "easily-removable"
                          : "removable";
                      setDraft((previous) => ({
                        ...previous,
                        deviceRemovability: mode,
                      }));
                    }}
                  >
                    <option value="removable">Removível</option>
                    <option value="easily-removable">
                      Facilmente removível
                    </option>
                  </NativeSelect>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={draft.deviceIndestructible === true}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          deviceIndestructible: event.target.checked,
                        }))
                      }
                    />
                    Indestrutível contra dano normal
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Registre as características já pagas nos poderes vinculados.
                    Esta ficha de Device não recalcula o custo em PP.
                  </p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="asset-kind">Tipo</Label>
                  <NativeSelect
                    id="asset-kind"
                    value={draft.kind}
                    onChange={(event) => {
                      const kind = event.target.value as CharacterAssetKind;
                      setDraft((previous) => ({
                        ...previous,
                        kind,
                        pointCost: previous.alternateVehicleBaseAssetId
                          ? (previous.alternateVehicleFullPointCost ??
                            previous.pointCost)
                          : previous.pointCost,
                        alternateVehicleBaseAssetId: "",
                        alternateVehicleFullPointCost: "",
                        linkedPowerIds:
                          kind === "device" ? previous.linkedPowerIds : [],
                        vehicleProfile:
                          kind === "equipment" ? previous.vehicleProfile : null,
                        headquartersProfile:
                          kind === "equipment"
                            ? previous.headquartersProfile
                            : null,
                        preservedProfile:
                          kind === "equipment"
                            ? previous.preservedProfile
                            : undefined,
                      }));
                      setErrors((previous) => ({
                        ...previous,
                        linkedPowerIds: undefined,
                      }));
                    }}
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="equipment">Equipment</option>
                    <option value="device">Device</option>
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="asset-cost">
                    {draft.kind === "equipment"
                      ? "Custo (pontos de equipamento)"
                      : "Custo informativo (PP)"}
                  </Label>
                  <Input
                    id="asset-cost"
                    type="number"
                    min="0"
                    step="1"
                    value={
                      draft.alternateVehicleBaseAssetId ? "1" : draft.pointCost
                    }
                    disabled={Boolean(
                      draft.alternateVehicleBaseAssetId ||
                      draft.preservedProfile?.sessionPreset,
                    )}
                    onChange={(event) =>
                      setDraft((previous) => ({
                        ...previous,
                        pointCost: event.target.value,
                      }))
                    }
                    aria-invalid={Boolean(errors.pointCost)}
                  />
                  {errors.pointCost && (
                    <FieldError message={errors.pointCost} />
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="asset-descriptors">Descritores</Label>
                <Input
                  id="asset-descriptors"
                  value={draft.descriptors}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      descriptors: event.target.value,
                    }))
                  }
                  placeholder="Separe por vírgulas"
                />
              </div>

              {draft.kind === "equipment" && (
                <fieldset className="space-y-3 rounded-md border p-3">
                  <legend className="px-1 text-sm font-medium">
                    Perfil operacional
                  </legend>
                  <div className="space-y-2">
                    <Label htmlFor="asset-profile-kind">Perfil</Label>
                    <NativeSelect
                      id="asset-profile-kind"
                      value={profileChoice}
                      onChange={(event) =>
                        handleProfileKindChange(event.target.value)
                      }
                      className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    >
                      <option value="none">Sem perfil operacional</option>
                      {draft.preservedProfile &&
                        !draft.preservedProfile.sessionPreset && (
                          <option value="preserved">
                            Perfil existente ({draft.preservedProfile.kind})
                          </option>
                        )}
                      <option value="vehicle">Veículo</option>
                      <option value="headquarters">Quartel-general</option>
                      {SESSION_EQUIPMENT_IDS.map((id) => (
                        <option value={id} key={id}>
                          {SESSION_EQUIPMENT_PRESETS[id].label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>

                  {draft.preservedProfile?.sessionPreset && (
                    <p className="text-sm text-muted-foreground">
                      Perfil do Handbook, com custo fixo. Marque o equipamento
                      como pronto no Encontro para utilizá-lo.
                    </p>
                  )}
                  {draft.preservedProfile &&
                    !draft.preservedProfile.sessionPreset &&
                    !draft.vehicleProfile && (
                      <p className="text-sm text-muted-foreground">
                        O perfil {draft.preservedProfile.kind} será preservado
                        ao salvar. Escolha Veículo para substituí-lo.
                      </p>
                    )}

                  {draft.vehicleProfile && (
                    <VehicleProfileFields
                      profile={draft.vehicleProfile}
                      onChange={updateVehicleProfile}
                      onSizeChange={changeVehicleSize}
                      onAddMovement={addVehicleMovement}
                    />
                  )}
                  {draft.vehicleProfile && (
                    <fieldset className="space-y-2 rounded-md border p-3">
                      <legend className="px-1 text-sm font-medium">
                        Veículo alternativo
                      </legend>
                      <Label htmlFor="alternate-vehicle-base">
                        Veículo-base
                      </Label>
                      <NativeSelect
                        id="alternate-vehicle-base"
                        value={draft.alternateVehicleBaseAssetId ?? ""}
                        onChange={(event) => {
                          const baseVehicleAssetId = event.target.value;
                          setDraft((previous) => {
                            const fullCost =
                              previous.alternateVehicleBaseAssetId
                                ? (previous.alternateVehicleFullPointCost ??
                                  previous.pointCost)
                                : previous.pointCost;
                            return {
                              ...previous,
                              pointCost: baseVehicleAssetId ? "1" : fullCost,
                              alternateVehicleBaseAssetId: baseVehicleAssetId,
                              alternateVehicleFullPointCost: baseVehicleAssetId
                                ? fullCost
                                : "",
                            };
                          });
                          setErrors((previous) => ({
                            ...previous,
                            pointCost: undefined,
                            alternateVehicle: undefined,
                          }));
                        }}
                        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                      >
                        <option value="">Veículo independente</option>
                        {equipmentAssets
                          .filter(
                            (asset) =>
                              asset.id !== editingId &&
                              asset.profile?.kind === "vehicle" &&
                              asset.alternateVehicle === undefined,
                          )
                          .map((asset) => (
                            <option key={asset.id} value={asset.id}>
                              {asset.name} · {asset.pointCost} EP
                            </option>
                          ))}
                      </NativeSelect>
                      {draft.alternateVehicleBaseAssetId && (
                        <>
                          <Label htmlFor="alternate-vehicle-full-cost">
                            Custo normal do veículo (EP)
                          </Label>
                          <Input
                            id="alternate-vehicle-full-cost"
                            type="number"
                            min="0"
                            step="1"
                            required
                            value={draft.alternateVehicleFullPointCost ?? ""}
                            onChange={(event) =>
                              setDraft((previous) => ({
                                ...previous,
                                alternateVehicleFullPointCost:
                                  event.target.value,
                              }))
                            }
                            aria-invalid={Boolean(errors.alternateVehicle)}
                          />
                          <p className="text-xs text-muted-foreground">
                            O custo normal não pode superar o veículo-base. Cada
                            veículo adicional válido conta como 1 ponto de
                            Equipment.
                          </p>
                        </>
                      )}
                      {errors.alternateVehicle && (
                        <FieldError message={errors.alternateVehicle} />
                      )}
                    </fieldset>
                  )}
                  {draft.headquartersProfile && (
                    <HeadquartersProfileFields
                      profile={draft.headquartersProfile}
                      onChange={updateHeadquartersProfile}
                      onSizeChange={changeHeadquartersSize}
                    />
                  )}
                  {errors.profile && <FieldError message={errors.profile} />}
                </fieldset>
              )}

              {draft.kind === "device" && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">
                    Poderes concedidos
                  </legend>
                  {powers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Crie um poder antes de registrar um dispositivo.
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                      {powers.map((power) => (
                        <label
                          key={power.id}
                          className="flex items-start gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={draft.linkedPowerIds.includes(power.id)}
                            onChange={() => togglePower(power.id)}
                            className="mt-0.5 size-4 accent-primary"
                          />
                          <span>{power.name || power.id}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {errors.linkedPowerIds && (
                    <FieldError message={errors.linkedPowerIds} />
                  )}
                </fieldset>
              )}

              <div className="space-y-2">
                <Label htmlFor="asset-notes">Notas</Label>
                <Textarea
                  id="asset-notes"
                  value={draft.notes}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Limites, contexto ou observações…"
                  rows={4}
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancelar
                  </Button>
                )}
                <Button type="submit">
                  {editingId ? "Salvar ativo" : "Adicionar ativo"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Orçamento de Equipment</CardTitle>
          <CardDescription>
            Cinco pontos de equipamento por graduação da vantagem Equipment.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <BudgetMetric
            label="Graduações"
            value={equipmentBudget?.equipmentAdvantageRanks ?? 0}
          />
          <BudgetMetric
            label="Disponível"
            value={equipmentBudget?.allowance ?? 0}
          />
          <BudgetMetric
            label="Gasto"
            value={
              equipmentBudget?.spent ??
              equipmentAssets.reduce(
                (total, asset) => total + asset.pointCost,
                0,
              )
            }
          />
          <div className="sm:col-span-3 rounded-md border p-3 text-sm">
            <span className="text-muted-foreground">Saldo: </span>
            <strong
              className={
                (equipmentBudget?.remaining ?? 0) < 0
                  ? "text-destructive"
                  : "text-foreground"
              }
            >
              {equipmentBudget?.remaining ?? 0} pontos
            </strong>
            {(equipmentBudget?.remaining ?? 0) < 0 && (
              <p className="mt-1 text-destructive">
                O custo dos equipamentos excede a vantagem Equipment.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AssetRow({
  asset,
  powerNames,
  alternateBaseName,
  onEdit,
  onRemove,
  readOnly = false,
  removeDisabled = false,
}: {
  asset: CharacterAsset;
  powerNames: ReadonlyMap<string, string>;
  alternateBaseName?: string;
  onEdit: () => void;
  onRemove: () => void;
  readOnly?: boolean;
  removeDisabled?: boolean;
}) {
  const linkedPowers = (asset.linkedPowerIds ?? []).map(
    (powerId) => powerNames.get(powerId) ?? powerId,
  );

  return (
    <article className="rounded-lg border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-md bg-muted p-2" aria-hidden="true">
            {asset.kind === "device" ? (
              <Cpu className="size-4" />
            ) : (
              <Wrench className="size-4" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-medium">{asset.name}</h3>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {asset.kind === "device" ? "Device" : "Equipment"} ·{" "}
              {asset.pointCost}{" "}
              {asset.kind === "device" ? "PP" : "pontos de equipamento"}
            </p>
          </div>
        </div>
        {readOnly ? (
          <span className="shrink-0 rounded-full border px-2 py-1 text-xs text-muted-foreground">
            Gerenciado pela campanha
          </span>
        ) : (
          <div className="flex shrink-0 gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onEdit}
              aria-label={`Editar ${asset.name}`}
            >
              <Pencil aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onRemove}
              disabled={removeDisabled}
              title={
                removeDisabled
                  ? "Remova os veículos alternativos vinculados antes do veículo-base."
                  : undefined
              }
              aria-label={`Remover ${asset.name}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {asset.descriptors && asset.descriptors.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {asset.descriptors.join(" · ")}
        </p>
      )}
      {asset.profile?.kind === "vehicle" && (
        <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
          <CarFront className="size-4" aria-hidden="true" />
          Veículo · {asset.profile.size} · modos:{" "}
          {asset.profile.speed.map((movement) => movement.mode).join(", ")}
        </p>
      )}
      {asset.alternateVehicle && (
        <p className="mt-2 text-sm text-muted-foreground">
          Veículo alternativo de{" "}
          {alternateBaseName ?? "veículo-base indisponível"} · custo normal{" "}
          {asset.alternateVehicle.fullPointCost} EP
        </p>
      )}
      {asset.campaignVehicleCostShare && (
        <p className="mt-2 text-sm text-muted-foreground">
          Cota de Equipment: {asset.campaignVehicleCostShare.contributionPoints}{" "}
          de {asset.campaignVehicleCostShare.canonicalEquipmentCost} pontos ·
          compartilhado com a campanha.
        </p>
      )}
      {asset.campaignVehicleContribution && (
        <p className="mt-2 text-sm text-muted-foreground">
          Contribuição de {asset.campaignVehicleContribution.contributionPoints}{" "}
          pontos para {asset.name}.
        </p>
      )}
      {asset.profile?.kind === "headquarters" && (
        <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
          <Building2 className="size-4" aria-hidden="true" />
          Quartel-general · {asset.profile.size} · Toughness{" "}
          {asset.profile.toughness}
        </p>
      )}
      {linkedPowers.length > 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Poderes: {linkedPowers.join(", ")}
        </p>
      )}
      {asset.notes && (
        <p className="mt-2 whitespace-pre-wrap text-sm">{asset.notes}</p>
      )}
    </article>
  );
}

function HeadquartersProfileFields({
  profile,
  onChange,
  onSizeChange,
}: {
  profile: HeadquartersProfileDraft;
  onChange: (
    updater: (profile: HeadquartersProfileDraft) => HeadquartersProfileDraft,
  ) => void;
  onSizeChange: (size: EquipmentHeadquartersSize) => void;
}) {
  const sizeCost = getHeadquartersSizeEquipmentCost(profile.size);

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="headquarters-size">Size da estrutura</Label>
        <NativeSelect
          id="headquarters-size"
          value={profile.size}
          onChange={(event) =>
            onSizeChange(event.target.value as EquipmentHeadquartersSize)
          }
          className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
        >
          {HEADQUARTERS_SIZE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          Referência canônica: {sizeCost > 0 ? "+" + sizeCost : sizeCost} ponto
          {Math.abs(sizeCost) === 1 ? "" : "s"} relativo a Small. O custo do
          ativo continua explícito.
        </p>
      </div>

      <VehicleNumberField
        id="headquarters-toughness"
        label="Toughness"
        value={profile.toughness}
        onChange={(value) =>
          onChange((previous) => ({ ...previous, toughness: value }))
        }
      />

      <div className="space-y-2">
        <Label htmlFor="headquarters-features">Features</Label>
        <Input
          id="headquarters-features"
          value={profile.features}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              features: event.target.value,
            }))
          }
          placeholder="Separe por vírgulas"
        />
      </div>
    </div>
  );
}

function VehicleProfileFields({
  profile,
  onChange,
  onSizeChange,
  onAddMovement,
}: {
  profile: VehicleProfileDraft;
  onChange: (
    updater: (profile: VehicleProfileDraft) => VehicleProfileDraft,
  ) => void;
  onSizeChange: (size: EquipmentVehicleSize) => void;
  onAddMovement: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicle-size">Size</Label>
          <NativeSelect
            id="vehicle-size"
            value={profile.size}
            onChange={(event) =>
              onSizeChange(event.target.value as EquipmentVehicleSize)
            }
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
          >
            {VEHICLE_SIZE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <VehicleNumberField
          id="vehicle-strength"
          label="Strength"
          value={profile.strength}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, strength: value }))
          }
        />
        <VehicleNumberField
          id="vehicle-defense"
          label="Defense"
          value={profile.defense}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, defense: value }))
          }
        />
        <VehicleNumberField
          id="vehicle-toughness"
          label="Toughness"
          value={profile.toughness}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, toughness: value }))
          }
        />
        <div className="space-y-2">
          <Label htmlFor="vehicle-passenger-capacity">
            Passageiros (além do operador)
          </Label>
          <Input
            id="vehicle-passenger-capacity"
            type="number"
            min="0"
            step="1"
            value={profile.passengerCapacity ?? ""}
            onChange={(event) =>
              onChange((previous) => ({
                ...previous,
                passengerCapacity: event.target.value,
              }))
            }
            placeholder="Não informado"
          />
          <p className="text-xs text-muted-foreground">
            Informe a lotação manualmente; o Handbook não define capacidade por
            tamanho.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-mounted-affliction">
          Graduação da Aflição montada (opcional)
        </Label>
        <Input
          id="vehicle-mounted-affliction"
          type="number"
          min="1"
          step="1"
          value={profile.mountedAfflictionRank ?? ""}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              mountedAfflictionRank: event.target.value,
            }))
          }
          placeholder="Sem arma montada"
        />
        <p className="text-xs text-muted-foreground">
          Arma de contato contra Fortitude (tonto, atordoado, incapacitado): 1
          ponto de equipamento por graduação, somado ao custo do veículo
          terrestre sem extras.
        </p>
      </div>

      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Speed</legend>
        {profile.speed.map((movement, index) => (
          <div
            key={`${movement.mode}-${index}`}
            className="grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_7rem_auto]"
          >
            <NativeSelect
              aria-label={`Modo de movimento ${index + 1}`}
              value={movement.mode}
              onChange={(event) =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.map((entry, entryIndex) =>
                    entryIndex === index
                      ? {
                          ...entry,
                          mode: event.target
                            .value as EquipmentVehicleMovementMode,
                        }
                      : entry,
                  ),
                }))
              }
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
            >
              {VEHICLE_MOVEMENT_MODES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
            <Input
              aria-label={`Efeito de movimento ${index + 1}`}
              value={movement.effectId}
              onChange={(event) =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.map((entry, entryIndex) =>
                    entryIndex === index
                      ? { ...entry, effectId: event.target.value }
                      : entry,
                  ),
                }))
              }
              placeholder="ID do efeito"
            />
            <Input
              aria-label={`Grau de movimento ${index + 1}`}
              type="number"
              min="0"
              step="1"
              value={movement.rank}
              onChange={(event) =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.map((entry, entryIndex) =>
                    entryIndex === index
                      ? { ...entry, rank: event.target.value }
                      : entry,
                  ),
                }))
              }
              placeholder="Grau"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={profile.speed.length === 1}
              onClick={() =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.filter(
                    (_, entryIndex) => entryIndex !== index,
                  ),
                }))
              }
              aria-label={`Remover modo de movimento ${index + 1}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={onAddMovement}>
          <Plus aria-hidden="true" /> Adicionar modo
        </Button>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="vehicle-features">Features</Label>
        <Input
          id="vehicle-features"
          value={profile.features}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              features: event.target.value,
            }))
          }
          placeholder="Separe por vírgulas"
        />
      </div>
    </div>
  );
}

function VehicleNumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        step="1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function BudgetMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function createClientAssetId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
