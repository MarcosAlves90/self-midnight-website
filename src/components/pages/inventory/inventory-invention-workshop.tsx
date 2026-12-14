"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { CharacterDocument } from "@/lib/types/character";
import { isLocalMode } from "@/lib/runtime-mode";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { EncounterInvention } from "../encounter/encounter-invention";
import { inventoryTableContext } from "./inventory-scene-context";

export function InventoryInventionWorkshop({ character, isAdmin }: {
  character: CharacterDocument; isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tables, setTables] = useState<readonly EncounterDocument[]>();
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState("");
  const methods = (["inventor", "artifice", "ritualista"] as const).filter(id =>
    hasPositiveAdvantage(character.advantages, id) &&
    (id === "inventor" || character.skills.some(({ parentId, specialization }) =>
      parentId === "ESPECIALIDADE" && ["magia", "magic"].includes(specialization?.trim().toLowerCase() ?? ""))));
  const owner = character.userId;
  useEffect(() => {
    if (!open || isLocalMode) return;
    let alive = true;
    const repository = new LazyEncounterRepository(owner, isAdmin);
    const stop = repository.onAvailableEncounters((items) => {
      if (alive) { setTables(items); setError(false); }
    }, () => {
      if (alive) { setTables(undefined); setError(true); }
    });
    return () => { alive = false; stop(); };
  }, [open, owner, isAdmin]);
  const options = inventoryTableContext(tables ?? [], owner, character.id);
  const active = options.find(({ table }) => table.id === selected);
  return <section className="space-y-3 rounded-md border p-3" aria-label="Oficina do Inventário">
    <Button type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={open}
      onClick={() => { setOpen(!open); setSelected(""); setTables(undefined); setError(false); }}>
      {open ? "Fechar oficina" : "Abrir oficina"}
    </Button>
    {open && <>
      <p className="text-sm text-muted-foreground">Invenções, criações de Artífice e rituais usam o projeto da Mesa. Um uso temporário não entra no Inventário.</p>
      {isLocalMode ? <p role="status" className="text-sm">A oficina de campanha precisa de uma Mesa conectada.</p>
        : error ? <p role="status" className="text-sm">Não foi possível consultar suas Mesas. Feche a oficina e tente novamente.</p>
          : !tables ? <p role="status" className="text-sm">Consultando suas Mesas…</p>
            : !options.length ? <p role="status" className="text-sm">Posicione esta ficha em uma Mesa ativa para consultar o projeto.</p>
              : <label className="grid gap-1 text-sm">Mesa da oficina
                <NativeSelect className="min-h-11 w-full" value={active ? selected : ""} onChange={(event) => setSelected(event.target.value)}>
                  <option value="">Escolha uma Mesa</option>
                  {options.map(({ table }) => <option key={table.id} value={table.id}>{table.title}</option>)}
                </NativeSelect>
              </label>}
      {active && <>
        {!methods.length && <p className="text-sm">Para enviar uma receita, a ficha precisa da vantagem e da perícia correspondentes.</p>}
        <EncounterInvention key={active.table.id + ":" + active.id}
          encounterId={active.table.id} viewerId={owner} canReview={active.table.adminId === owner}
          active={!active.table.state.standaloneAdventure?.paused} started={active.table.state.started} round={active.table.state.round} version={active.table.version}
          participants={[{ id: active.id, ownerId: owner,
            label: character.identity.heroName || character.identity.name || "Ficha selecionada" }]}
          drafting={{ level: character.status.powerLevel, methods }} defaultOpen />
        <Link className="inline-flex min-h-11 items-center text-sm font-medium underline"
          href={"/dashboard/mesas?mesa=" + encodeURIComponent(active.table.id)}>Abrir Mesa</Link>
      </>}
    </>}
  </section>;
}
