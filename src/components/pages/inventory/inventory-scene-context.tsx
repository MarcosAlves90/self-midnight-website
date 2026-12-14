"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { CharacterAsset } from "@/modules/character-assets";
import { getSessionEquipmentAvailability } from "@/modules/character-assets/domain/session-equipment";
import { getBorrowedDeviceProtection } from "@/modules/asset-uses/domain/device-protection-loan";
import { getDeviceCondition } from "@/modules/asset-uses/domain/device-lifecycle";
import { getEquipmentCondition, getEquipmentEffectiveCondition } from "@/modules/equipment-lifecycle";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";

const STATUS = {
  "not-acquired": "Não consta no inventário congelado desta mesa",
  assisted: "Adjudicação pelo mestre",
  acquired: "Adquirido, ainda não preparado",
  "on-hand": "Em mãos nesta cena",
  ready: "Pronto",
  stowed: "Guardado",
  "inactive-alternate": "Opção inativa",
  depleted: "Esgotado",
  unavailable: "Indisponível",
} as const;
const CONDITION = { intact: "Intacto", damaged: "Danificado", lost: "Perdido", destroyed: "Destruído" } as const;

export function inventoryTableContext(tables: readonly EncounterDocument[], owner: string, sheet: string) {
  return tables.flatMap((table) => {
    if (!table.tabletop || table.status !== "active" || !table.session) return [];
    const match = Object.values(table.state.participants).filter((participant) => participant.characterId === sheet &&
      participant.kind !== "object" && !participant.npcCampaignId &&
      getEncounterParticipantUserId(participant) === owner && !!participant.position &&
      Object.hasOwn(table.session!.participants, participant.id));
    return match.length === 1 ? [{ table, id: match[0].id, session: table.session }] : [];
  });
}

function itemStatus(asset: CharacterAsset, context: ReturnType<typeof inventoryTableContext>[number]) {
  const { session, id } = context;
  if (asset.kind === "device") {
    const condition = getDeviceCondition(session, id, asset.id);
    const loan = session.deviceProtectionLoans?.some((row) => row.lenderId === id && row.assetId === asset.id);
    return loan ? "Emprestado nesta cena" : condition === "intact" ? "Disponível para a ficha" : CONDITION[condition];
  }
  const availability = getSessionEquipmentAvailability(session, id, asset.id);
  if (availability.status === "not-acquired") return STATUS[availability.status];
  const lifecycle = session.equipmentLifecycle?.[id];
  const temporary = session.participants[id].onHandAssetIds?.includes(asset.id) && availability.status !== "on-hand";
  const condition = lifecycle && getEquipmentCondition(lifecycle, id, asset.id);
  const effective = lifecycle && getEquipmentEffectiveCondition(lifecycle, id, asset.id);
  return [
    STATUS[availability.status],
    condition && condition !== "intact" ? CONDITION[condition] : undefined,
    condition === "damaged" && effective === "intact" ? "Reparo improvisado" : undefined,
    availability.attackPenalty ? `${availability.attackPenalty} no teste de ataque` : undefined,
    temporary ? "Em mãos nesta cena" : undefined,
  ].filter(Boolean).join(" · ");
}

export function InventorySceneContext({ owner, sheet, isAdmin, assets }: {
  owner: string; sheet: string; isAdmin: boolean; assets: readonly CharacterAsset[];
}) {
  const [enabled, enable] = useState(false);
  const [tables, setTables] = useState<readonly EncounterDocument[]>();
  const [error, setError] = useState(false);
  const [selected, select] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const repository = new LazyEncounterRepository(owner, isAdmin);
    const stop = repository.onAvailableEncounters((items) => {
      if (alive) { setTables(items); setError(false); }
    }, () => { if (alive) { setTables(undefined); setError(true); } });
    return () => { alive = false; stop(); };
  }, [enabled, owner, isAdmin]);
  const choices = inventoryTableContext(tables ?? [], owner, sheet);
  const context = choices.find(({ table }) => table.id === selected);
  const borrowed = getBorrowedDeviceProtection(context?.session, context?.id);
  return (
    <section className="space-y-3 rounded-md border p-3" aria-label="Equipamentos em cena">
      <Button variant="outline" type="button" size="sm" className="min-h-11" aria-expanded={enabled} onClick={() => {
        select(""); setTables(undefined); setError(false); enable(!enabled);
      }}>{enabled ? "Ocultar estado em cena" : "Consultar estado em cena"}</Button>
      {enabled && <>
        {error ? <p role="status" className="text-sm">Não foi possível consultar suas mesas. Feche e tente novamente.</p>
          : !tables ? <p role="status" className="text-sm">Consultando suas mesas…</p>
            : !choices.length ? <p role="status" className="text-sm">Esta ficha não está posicionada em uma mesa ativa.</p>
              : <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">Mesa
                <NativeSelect className="min-h-11 max-w-full" value={context ? selected : ""} onChange={(event) => select(event.target.value)}>
                  <option value="">Selecione uma mesa</option>
                  {choices.map(({ table }) => <option key={table.id} value={table.id}>{table.title}</option>)}
                </NativeSelect>
              </label>}
        {context && <>
          <p className="text-sm text-muted-foreground">Consulta somente de leitura. Uma compra da ficha não garante que o item esteja preparado na Mesa selecionada.</p>
          <dl className="space-y-2 text-sm">
            {assets.map((item) => <div key={item.id} className="break-words">
              <dt className="font-medium">{item.name}</dt>
              <dd className="text-muted-foreground">{itemStatus(item, context)}</dd>
            </div>)}
          </dl>
          {borrowed && (
            <div className="space-y-1 rounded-md border p-2 text-sm">
              <p className="font-medium">Emprestado nesta cena, não adquirido</p>
              <p className="break-words">{borrowed.label} · Proteção {borrowed.rank}</p>
              <p className="text-xs text-muted-foreground">Não entra no inventário. Aplica-se somente conforme o NP e as proteções da ficha nesta mesa.</p>
            </div>
          )}
          <Link className="inline-flex min-h-11 items-center text-sm font-medium underline" href={"/dashboard/mesas?mesa=" + encodeURIComponent(context.table.id)}>Abrir mesa</Link>
        </>}
      </>}
    </section>
  );
}
