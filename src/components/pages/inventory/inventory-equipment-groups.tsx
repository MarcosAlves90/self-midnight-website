"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  calculateEquipmentPointBreakdown,
  type CharacterAsset,
} from "@/modules/character-assets";
import {
  getAlternateEquipmentMemberPrice,
  listLegacyAlternateEquipmentGroups,
  planAlternateEquipmentChange,
  quoteAlternateEquipmentGroup,
  readAlternateEquipmentGroup,
  type AlternateEquipmentSelection,
} from "@/modules/character-assets/domain/alternate-equipment";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { EquipmentGroupWrite } from "@/lib/inventory-item-write";

type Draft = AlternateEquipmentSelection & { version: number };

export function InventoryEquipmentGroups({
  assets,
  advantages,
  version,
  canEdit,
  protectedAssetIds,
  onSave,
}: {
  assets: readonly CharacterAsset[];
  advantages: readonly AdvantageInstance[];
  version: number;
  canEdit: boolean;
  protectedAssetIds?: ReadonlySet<string>;
  onSave: (
    change: EquipmentGroupWrite,
    next: readonly CharacterAsset[],
    version: number,
  ) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savedIntent = useRef<
    { signature: string; operationId: string } | undefined
  >(undefined);
  const savingRef = useRef(false);
  const trigger = useRef<HTMLElement | undefined>(undefined);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const groups = [
    ...new Set(
      assets.flatMap((asset) =>
        asset.alternateEquipment ? [asset.alternateEquipment.groupId] : [],
      ),
    ),
  ].flatMap((groupId) => readAlternateEquipmentGroup(assets, groupId) ?? []);
  const legacyGroups = listLegacyAlternateEquipmentGroups(assets);
  const old = draft && groups.find((group) => group.groupId === draft.groupId);
  const lockedGroup = !!(old && old.members.some(({ assetId }) => protectedAssetIds?.has(assetId)));
  const plan = draft && planAlternateEquipmentChange(assets, draft);
  const quote = draft && quoteAlternateEquipmentGroup(assets, draft);
  const selectedTies =
    quote?.status === "quoted"
      ? quote.members.filter(
          (row) =>
            row.fullPoints ===
            Math.max(...quote.members.map((member) => member.fullPoints)),
        )
      : [];
  const start = (button: HTMLElement, group?: (typeof groups)[number]) => {
    trigger.current = button;
    setError("");
    savedIntent.current = undefined;
    setDraft(
      group
        ? {
            groupId: group.groupId,
            label: group.label,
            baseAssetId: group.baseAssetId,
            kind: group.kind,
            memberIds: group.members.map(({ assetId }) => assetId),
            version,
          }
        : { groupId: crypto.randomUUID(), label: "", memberIds: [], version },
    );
  };
  const confirm = async (selection: Draft) => {
    if (!canEdit || savingRef.current || selection.version !== version || lockedGroup ||
        selection.memberIds.some((id) => protectedAssetIds?.has(id))) return;
    const updated = planAlternateEquipmentChange(assets, selection);
    if (updated.status !== "ready") {
      setError("Revise a seleção e o custo do grupo.");
      return;
    }
    const { version: observed, ...command } = selection;
    const expected = {
      previousPoints: updated.previousPoints,
      nextPoints: updated.nextPoints,
    };
    const signature = JSON.stringify([observed, command, expected]);
    if (savedIntent.current?.signature !== signature)
      savedIntent.current = { signature, operationId: crypto.randomUUID() };
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(
        {
          selection: command,
          expected,
          operationId: savedIntent.current.operationId,
        },
        updated.assets,
        observed,
      );
      setDraft(undefined);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível salvar o grupo.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  return (
    <section
      aria-label="Equipamentos alternativos"
      className="space-y-3 rounded-lg border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold">
          Equipamentos alternativos
        </h2>
        {canEdit && (
          <Button
            ref={createTrigger}
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={(event) => start(event.currentTarget)}
          >
            Criar grupo de equipamentos
          </Button>
        )}
      </div>
      {groups.length > 0 ? (
        <ul className="space-y-2 text-sm">
          {groups.map((group) => (
            <li
              key={group.groupId}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="break-words">
                {group.label} · {group.total} PE · {group.members.length} opções
              </span>
              {canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={(event) => start(event.currentTarget, group)}
                >
                  Editar {group.label}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Um grupo, como um cinto de utilidades, permite usar uma opção por vez
          na Mesa.
        </p>
      )}
      {legacyGroups.length > 0 && (
        <ul
          aria-label="Veículos alternativos existentes"
          className="space-y-1 text-xs text-muted-foreground"
        >
          {legacyGroups.map(({ baseAssetId, label, members }) => (
            <li key={baseAssetId}>
              {label} · {members.length} veículos · gerenciado nas opções do
              veículo.
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={draft !== undefined}
        onOpenChange={(open) => {
          if (!open && !savingRef.current) setDraft(undefined);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:p-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const prior = trigger.current;
            if (prior?.isConnected && !prior.matches(":disabled")) {
              prior.focus();
              if (document.activeElement === prior) return;
            }
            if (
              createTrigger.current?.isConnected &&
              !createTrigger.current.disabled
            )
              createTrigger.current.focus();
            else heading.current?.focus();
          }}
        >
          <DialogHeader className="px-6 sm:pl-0 sm:pr-8">
            <DialogTitle>
              {old
                ? "Editar grupo de equipamentos"
                : "Criar grupo de equipamentos"}
            </DialogTitle>
            <DialogDescription>
              O item-base paga o custo integral. Cada alternativa acrescenta 1
              PE. Remover uma opção do grupo não exclui o item.
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <form
              className="min-w-0 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void confirm(draft);
              }}
            >
              <fieldset
                disabled={saving || draft.version !== version || lockedGroup}
                className="min-w-0 space-y-3"
              >
                <Label htmlFor="equipment-group-label">Nome do grupo</Label>
                <Input
                  id="equipment-group-label"
                  value={draft.label}
                  maxLength={96}
                  onChange={(event) =>
                    setDraft({ ...draft, label: event.target.value })
                  }
                  placeholder="Ex.: Cinto de utilidades"
                />
                <Label htmlFor="equipment-group-kind">Tipo de grupo</Label>
                <NativeSelect
                  id="equipment-group-kind"
                  value={draft.kind ?? "collection"}
                  className="w-full"
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      kind: event.target.value === "item-modes" || event.target.value === "headquarters"
                        ? event.target.value : undefined,
                      baseAssetId: undefined,
                      memberIds: [],
                    })
                  }
                >
                  <option value="collection">Conjunto de itens</option>
                  <option value="item-modes">Modos do mesmo item</option>
                  <option value="headquarters">Sedes pessoais alternativas</option>
                </NativeSelect>
                {draft.kind === "item-modes" && (
                  <p className="text-xs text-muted-foreground">
                    Se um modo for danificado ou perdido, o item fica
                    indisponível em todos os modos.
                  </p>
                )}
                <fieldset className="space-y-1 rounded-md border p-2">
                  <legend className="px-1 text-sm font-medium">
                    Opções do grupo
                  </legend>
                  <p className="text-xs text-muted-foreground">
                    {draft.kind === "headquarters"
                      ? "A sede mais cara integral, mais 1 PE por alternativa. Sedes compartilhadas são pagas separadamente."
                      : "Somente equipamentos com custo e perfil reconhecidos. Veículos mantêm as opções próprias."}
                  </p>
                  {assets.flatMap((asset) => {
                    const points = getAlternateEquipmentMemberPrice(asset, draft.kind);
                    if (
                      points === undefined ||
                      protectedAssetIds?.has(asset.id) ||
                      asset.pointCost !== points ||
                      (asset.alternateEquipment &&
                        asset.alternateEquipment.groupId !== draft.groupId) ||
                      asset.campaignVehicleCostShare ||
                      asset.campaignVehicleContribution
                    )
                      return [];
                    return (
                      <label
                        key={asset.id}
                        className="flex min-h-11 items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={draft.memberIds.includes(asset.id)}
                          onCheckedChange={(on) => {
                            const memberIds = on
                              ? [...draft.memberIds, asset.id]
                              : draft.memberIds.filter((id) => id !== asset.id);
                            setDraft({
                              ...draft,
                              memberIds,
                              baseAssetId:
                                draft.baseAssetId &&
                                memberIds.includes(draft.baseAssetId)
                                  ? draft.baseAssetId
                                  : undefined,
                            });
                          }}
                        />
                        <span className="[overflow-wrap:anywhere]">
                          {asset.name} · {points} PE integral
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
                {quote?.status === "quoted" && (
                  <div className="space-y-2">
                    <Label htmlFor="equipment-group-base">Item-base</Label>
                    <NativeSelect
                      id="equipment-group-base"
                      value={quote.baseAssetId}
                      className="w-full"
                      onChange={(event) =>
                        setDraft({ ...draft, baseAssetId: event.target.value })
                      }
                    >
                      {selectedTies.map((row) => (
                        <option key={row.assetId} value={row.assetId}>
                          {assets.find(({ id }) => id === row.assetId)?.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                )}
              </fieldset>
              {plan?.status === "ready" ? (
                <div role="status" className="space-y-1 text-sm">
                  <p>
                    Custo dos itens afetados: {plan.previousPoints} →{" "}
                    {plan.nextPoints} PE.
                  </p>
                  <p>
                    Saldo após confirmar:{" "}
                    {
                      calculateEquipmentPointBreakdown(advantages, plan.assets)
                        .remaining
                    }{" "}
                    PE.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Informe um nome e escolha pelo menos dois equipamentos
                  operacionais.
                </p>
              )}
              {lockedGroup && <p role="status" className="text-sm">
                Desvincule a sede da campanha antes de alterar o grupo.
              </p>}
              {(error || draft.version !== version) && (
                <p role="alert" className="text-sm text-destructive">
                  {draft.version !== version
                    ? "A ficha mudou. Reabra o grupo e confira o custo."
                    : error}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setDraft(undefined)}
                >
                  Cancelar
                </Button>
                {old && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || draft.version !== version || lockedGroup}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        memberIds: [],
                        baseAssetId: undefined,
                      })
                    }
                  >
                    Preparar dissolução
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={
                    saving ||
                    draft.version !== version ||
                    lockedGroup ||
                    plan?.status !== "ready"
                  }
                >
                  {saving
                    ? "Salvando…"
                    : draft.memberIds.length
                      ? "Confirmar custo do grupo"
                      : "Confirmar dissolução"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
