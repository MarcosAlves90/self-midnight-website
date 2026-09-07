"use client";

import { useMemo, useState } from "react";
import { Cpu, Package, Pencil, Plus, Trash2, Wrench } from "lucide-react";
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
} from "@/modules/character-assets";
import {
  assetToDraft,
  createCharacterAssetFromDraft,
  createEmptyAssetDraft,
  validateAssetDraft,
  type AssetDraft,
  type AssetDraftErrors,
} from "./inventory-form";
import { InventorySkeleton } from "./inventory-skeleton";

export default function Inventory() {
  const { state, buildReport, isReady, isSyncing, updateAssets } =
    useCharacterSheet();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssetDraft>(() => createEmptyAssetDraft());
  const [errors, setErrors] = useState<AssetDraftErrors>({});

  const assets = state?.assets ?? [];
  const powers = useMemo(() => state?.powers ?? [], [state?.powers]);
  const powerNames = useMemo(
    () => new Map(powers.map((power) => [power.id, power.name || power.id])),
    [powers],
  );
  const equipmentAssets = assets.filter((asset) => asset.kind === "equipment");
  const equipmentBudget = buildReport?.equipmentBudget;

  if (!isReady || !state) return <InventorySkeleton />;

  const resetForm = () => {
    setEditingId(null);
    setDraft(createEmptyAssetDraft());
    setErrors({});
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateAssetDraft(draft);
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
    setEditingId(asset.id);
    setDraft(assetToDraft(asset));
    setErrors({});
  };

  const handleRemove = (assetId: string) => {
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
        <div className="text-sm text-muted-foreground" aria-live="polite">
          {isSyncing
            ? "Salvando alterações…"
            : "Alterações salvas automaticamente"}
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
                  onEdit={() => handleEdit(asset)}
                  onRemove={() => handleRemove(asset.id)}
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="asset-kind">Tipo</Label>
                  <select
                    id="asset-kind"
                    value={draft.kind}
                    onChange={(event) => {
                      const kind = event.target.value as CharacterAssetKind;
                      setDraft((previous) => ({
                        ...previous,
                        kind,
                        linkedPowerIds:
                          kind === "device" ? previous.linkedPowerIds : [],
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
                  </select>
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
                    value={draft.pointCost}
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
  onEdit,
  onRemove,
}: {
  asset: CharacterAsset;
  powerNames: ReadonlyMap<string, string>;
  onEdit: () => void;
  onRemove: () => void;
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
            aria-label={`Remover ${asset.name}`}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      {asset.descriptors && asset.descriptors.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          {asset.descriptors.join(" · ")}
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
