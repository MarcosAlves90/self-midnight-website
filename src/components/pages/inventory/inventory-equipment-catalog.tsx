"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  EQUIPMENT_CATALOG_CATEGORIES, findEquipmentCatalogEntries, HANDBOOK_EQUIPMENT_REFERENCE,
  type EquipmentCatalogEntry, type EquipmentCatalogSupport,
} from "@/modules/character-assets/domain/equipment-catalog";

const SUPPORT_LABELS: Record<EquipmentCatalogSupport, string> = {
  automatic: "Automatizado quando elegível",
  partial: "Parcial",
  assisted: "Assistido pelo mestre",
  unsupported: "Sem automação",
};
type Category = keyof typeof EQUIPMENT_CATALOG_CATEGORIES;

export function InventoryEquipmentCatalog({ open, onOpenChange, onChoose, returnFocus, canSelect }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (entry: EquipmentCatalogEntry, mode: "model" | "custom") => void;
  returnFocus: () => void;
  canSelect: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>();
  const [support, setSupport] = useState<EquipmentCatalogSupport>();
  const visible = findEquipmentCatalogEntries({ query, category, support });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6"
        onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus(); }}>
        <DialogHeader>
          <DialogTitle className="pr-7 text-left">Catálogo de equipamentos</DialogTitle>
          <DialogDescription className="text-left">
            Modelos do Midnight com referências de regras. Os pontos são da ficha, não moeda.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <label className="grid min-w-0 gap-1 text-sm">Buscar catálogo
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome ou tipo" />
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Categoria
            <NativeSelect className="w-full" value={category ?? ""}
              onChange={(event) => setCategory(Object.hasOwn(EQUIPMENT_CATALOG_CATEGORIES, event.target.value) ? event.target.value as Category : undefined)}>
              <option value="">Todas</option>
              {Object.entries(EQUIPMENT_CATALOG_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Automação
            <NativeSelect className="w-full" value={support ?? ""}
              onChange={(event) => setSupport(Object.hasOwn(SUPPORT_LABELS, event.target.value) ? event.target.value as EquipmentCatalogSupport : undefined)}>
              <option value="">Todas</option>
              {Object.entries(SUPPORT_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </NativeSelect>
          </label>
        </div>
        <p role="status" className="text-sm text-muted-foreground">{visible.length} {visible.length === 1 ? "entrada" : "entradas"}</p>
        {visible.length === 0 && <p className="text-sm">Nenhum equipamento corresponde aos filtros.</p>}
        <ul className="space-y-2">
          {visible.map((entry) => {
            const isTemplate = entry.availability === "standard" && entry.costDecision !== "discrepancy" && canSelect;
            return (
              <li key={entry.id} className="min-w-0 rounded-md border p-3">
                <article className="space-y-2 break-words">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="text-sm font-medium">{entry.name}</h3>
                    <span className="rounded-full border px-2 py-1 text-xs">{SUPPORT_LABELS[entry.support]}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{entry.summary}</p>
                  <details className="text-sm">
                    <summary className="cursor-pointer">Ver referência e custo</summary>
                    <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <dt className="font-medium">Referência</dt>
                      <dd><a href={HANDBOOK_EQUIPMENT_REFERENCE.url} className="underline" target="_blank" rel="noreferrer">
                        {HANDBOOK_EQUIPMENT_REFERENCE.label}
                      </a> · {entry.pages.length > 1 ? "pp. " : "p. "}{entry.pages.join(", ")} · Catálogo v{entry.version}</dd>
                      <dt className="font-medium">Custo de referência</dt>
                      <dd>{entry.referencePoints === null ? "Sem custo fixado nesta entrada" : `${entry.referencePoints} PE`}
                        {entry.referenceBasis === "original" ? " (modelo original)" : entry.referenceBasis === "legacy" ? " (modelo legado)" : entry.referenceBasis === "handbook-fact" ? " (valor de jogo verificado)" : " (referência, não aquisição)"}</dd>
                      <dt className="font-medium">Cálculo do Midnight</dt>
                      <dd>{entry.auditedPoints === null ? "Sem cálculo automatizado" : `${entry.auditedPoints} PE`}</dd>
                      {entry.profile?.kind === "weapon" && <dd>Dano {entry.profile.effect.rank} · crítico {entry.profile.criticalRange}</dd>}
                      {entry.profile?.kind === "armor" && <dd>{entry.profile.category === "shield"
                        ? `Defesa ativa +${entry.profile.activeDefenseBonus}` : `Proteção ${entry.profile.protectionRank}`}</dd>}
                      {entry.feature && <dd>Função: {entry.feature}</dd>}
                    </dl>
                  </details>
                  {entry.restriction && <p className="text-sm">{entry.restriction}</p>}
                  {isTemplate && <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" className="min-h-11" onClick={() => onChoose(entry, "model")} aria-label={`Usar modelo: ${entry.name}`}>Usar modelo</Button>
                    <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => onChoose(entry, "custom")} aria-label={`Personalizar: ${entry.name}`}>Personalizar</Button>
                  </div>}
                  {canSelect && entry.builder && <Button type="button" variant="outline" size="sm" className="min-h-11"
                    onClick={() => onChoose(entry, "custom")}
                    aria-label={`${entry.builder === "alternate-equipment" ? "Ir para grupos" : "Abrir editor"}: ${entry.name}`}>
                    {entry.builder === "alternate-equipment" ? "Ir para grupos" : "Abrir editor"}
                  </Button>}
                </article>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
