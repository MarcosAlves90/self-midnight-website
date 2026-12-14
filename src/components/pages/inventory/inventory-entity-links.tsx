"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CharacterDocument } from "@/lib/types/character";
import { isEntitySheetReference, inspectConstructNavigation, ownedEntityHref } from "@/lib/construct-companion-navigation";
import { validateLinkedCompanion } from "@/lib/linked-companion-sheets";
import type { AdvantageInstance } from "@/modules/advantages";
import { getCompanionPowerPointBudget } from "@/modules/advantages";
import { LazyCharacterRepository } from "@/services/repository/lazy-character-repo";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { inventoryTableContext } from "./inventory-scene-context";

type Props = {
  sheet: CharacterDocument;
  viewerId: string;
  isAdmin: boolean;
  ownerPowerPoints?: number;
};

type EntityLookup = {
  onCharacterChange: (id: string, value: (sheet: CharacterDocument | null) => void,
    error?: (reason: Error) => void) => () => void;
};

const hrefClass = "inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-2";
const title = (sheet: CharacterDocument) => sheet.identity.heroName || sheet.identity.name || "Ficha";

function sceneHref(id: string, construct = false) {
  return "/dashboard/mesas?mesa=" + encodeURIComponent(id) + (construct ? "&painel=construct" : "");
}

function ConstructSummary({ entity }: { entity: CharacterDocument }) {
  const audit = inspectConstructNavigation(entity);
  if (!audit) return null;
  if (audit.status === "invalid")
    return <p className="text-sm text-muted-foreground">Perfil legado de Construct precisa de revisão na ficha. Nenhuma ação é liberada aqui.</p>;
  const { semantics, sizes, regeneration, hasRegeneration } = audit;
  const absent = semantics.absentAbilityIds.join(", ");
  return <div className="space-y-1 text-sm">
    <p>Construct · NP {entity.status.powerLevel} · sem Vigor e com imunidade a Fortitude.</p>
    <p>Atributos ausentes: {absent}.</p>
    {!!entity.constructProfile?.restoredAbilities?.length &&
      <p>Atributos recomprados na ficha: {entity.constructProfile.restoredAbilities.join(", ")}.</p>}
    {audit.needsBuildReview && <p>O GM deve conferir as pendências de NP ou atributos indicadas na ficha.</p>}
    <p>{semantics.movement === "immobile" ? "Sem movimento físico próprio." : "Movimento conforme a ficha e as ordens."}{
      semantics.intelligence === "unintelligent" ? " Autômato: segue ordens literalmente." : " Interpreta ordens."
    }</p>
    <p>{regeneration
      ? `Autorreparo por Regeneração ${regeneration.rank}${regeneration.source ? ", condicionado à fonte na Mesa" : ""}.`
      : hasRegeneration ? "A configuração de Regeneração requer revisão do GM." : "O Construct não recupera Dano naturalmente. Com o Construct registrado na Mesa, o GM pode registrar um reparo por Tecnologia."}</p>
    {!!sizes.length && <p>{sizes.every(({ permanentInnate }) => permanentInnate)
      ? "Tamanho não padrão consta como Inato e Permanente na ficha; o GM confirma o tamanho em cena."
      : "Nem todo efeito de tamanho consta como Inato e Permanente. Verifique Crescimento e Encolhimento com o GM."}</p>}
  </div>;
}

function CompanionLink({ sheet, viewerId, ownerPowerPoints, advantage, lookup, tables }: Props & {
  advantage: AdvantageInstance;
  lookup: EntityLookup;
  tables: readonly EncounterDocument[];
}) {
  const [target, setTarget] = useState<CharacterDocument | null | undefined>();
  const id = advantage.companionCharacterId;
  useEffect(() => {
    if (sheet.userId !== viewerId || !isEntitySheetReference(id) || id === sheet.id) return;
    let active = true;
    const stop = lookup.onCharacterChange(id, (value) => {
      if (active) setTarget(value?.id === id && value.userId === viewerId ? value : null);
    }, () => { if (active) setTarget(null); });
    return () => { active = false; stop(); };
  }, [id, lookup, sheet.id, sheet.userId, viewerId]);
  const name = advantage.advantageId === "capanga" ? "Capanga" : "Sidekick";
  const budget = getCompanionPowerPointBudget(advantage.advantageId, advantage.ranks);
  const href = typeof id === "string" ? ownedEntityHref(viewerId, id, target) : undefined;
  const result = id && target ? validateLinkedCompanion({
    owner: sheet, accountUserId: viewerId, ownerPowerPoints,
    advantages: sheet.advantages ?? [], advantageId: advantage.id, targetId: id, target,
  }) : undefined;
  const available = href && target ? target : undefined;
  return <article className="space-y-2 rounded-md border p-3">
    <h4 className="text-sm font-medium">{name}{available ? " · " + title(available) : ""}</h4>
    <p className="text-sm text-muted-foreground">
      {budget && Number.isSafeInteger(budget.powerPoints) ? `${budget.powerPoints} PP pela vantagem, sem custo de Equipamento.` : "Vantagem sem graduação válida."}
    </p>
    {!id ? <p className="text-sm">Sem ficha vinculada. Gerencie o vínculo em Status → Vantagens.</p>
      : target === undefined && isEntitySheetReference(id) && id !== sheet.id ? <p role="status" className="text-sm">Verificando ficha vinculada…</p>
        : !available ? <p className="text-sm">Ficha vinculada indisponível nesta conta.</p> : <>
          <p className="text-sm">
            {result?.status === "valid" || result?.status === "over-budget"
              ? `${result.spent} de ${result.ceiling} PP${result.status === "over-budget" ? " · acima do orçamento" : ""}.`
              : "Vínculo exige revisão em Status → Vantagens."}
          </p>
          <ConstructSummary entity={available} />
          <div className="flex flex-wrap gap-x-4">
            {href && <Link className={hrefClass} href={href}>Abrir ficha de {title(available)}</Link>}
            {inventoryTableContext(tables, viewerId, available.id).map(({ table }) =>
              <Link className={hrefClass} key={table.id} href={sceneHref(table.id, !!available.constructProfile)}>
                Abrir Mesa: {table.title}
              </Link>)}
          </div>
        </>}
  </article>;
}

export function InventoryEntityLinks({ sheet, viewerId, isAdmin, ownerPowerPoints }: Props) {
  const [open, setOpen] = useState(false);
  const [tables, setTables] = useState<readonly EncounterDocument[]>([]);
  const [sceneError, setSceneError] = useState(false);
  const lookup = useMemo(() => new LazyCharacterRepository(viewerId), [viewerId]);
  const eligible = viewerId && viewerId === sheet.userId;
  const advantages = (sheet.advantages ?? []).filter(({ advantageId }) => advantageId === "capanga" || advantageId === "sidekick");
  const maySummon = (sheet.powers ?? []).some((power) => power.effects?.some(({ id }) => id === "invocar"));
  useEffect(() => {
    if (!open || !eligible) return;
    let active = true;
    const encounters = new LazyEncounterRepository(viewerId, isAdmin);
    const stop = encounters.onAvailableEncounters((value) => {
      if (active) { setTables(value); setSceneError(false); }
    }, () => {
      if (active) { setTables([]); setSceneError(true); }
    });
    return () => { active = false; stop(); };
  }, [open, eligible, viewerId, isAdmin]);
  if (!eligible || (!sheet.constructProfile && !advantages.length && !maySummon)) return null;
  const scenes = inventoryTableContext(tables, viewerId, sheet.id);
  const summons = scenes.flatMap(({ table, id, session }) =>
    (table.state.sceneSummons ?? []).filter((item) => item.casterId === id &&
      item.casterOwnerId === viewerId && item.casterSheetId === sheet.id &&
      !item.retiring && Object.hasOwn(session.participants, item.token) &&
      Object.hasOwn(table.state.participants, item.token) && !!table.state.participants[item.token].position).map((item) => ({
        table, token: item.token, title: table.state.participants[item.token].label,
        name: (sheet.powers ?? []).find((power) => power.id === item.powerId)?.name,
      })));
  const href = ownedEntityHref(viewerId, sheet.id, sheet);
  return <section aria-label="Constructos e companheiros" className="space-y-3 rounded-md border p-3">
    <Button type="button" variant="outline" size="sm" className="min-h-11 max-w-full whitespace-normal" aria-expanded={open} onClick={() => {
      setTables([]); setSceneError(false); setOpen(!open);
    }}>
      {open ? "Ocultar constructos e companheiros" : "Consultar constructos e companheiros"}
    </Button>
    {open && <>
      <p className="text-sm text-muted-foreground">São fichas ou presenças de cena, não itens. Consultar não consome PE, não copia fichas e não concede controle.</p>
      {sceneError && <p role="status" className="text-sm">Não foi possível consultar as Mesas agora. As fichas continuam disponíveis.</p>}
      {sheet.constructProfile && <article className="space-y-2 rounded-md border p-3">
        <h4 className="text-sm font-medium">{title(sheet)} · ficha atual</h4>
        <ConstructSummary entity={sheet} />
        <div className="flex flex-wrap gap-x-4">
          {href && <Link className={hrefClass} href={href}>Abrir ficha atual</Link>}
          {scenes.map(({ table }) => <Link key={table.id} className={hrefClass} href={sceneHref(table.id, true)}>
            Abrir Mesa: {table.title}
          </Link>)}
        </div>
      </article>}
      {!!advantages.length && href && <Link className={hrefClass}
        href={"/dashboard/status/" + encodeURIComponent(sheet.id) + "#fichas-companheiras"}>
        Gerenciar vínculos em Vantagens
      </Link>}
      {advantages.map((advantage) => <CompanionLink key={JSON.stringify([
          sheet.id, viewerId, advantage.id, advantage.companionCharacterId,
        ])} sheet={sheet} viewerId={viewerId} isAdmin={isAdmin} ownerPowerPoints={ownerPowerPoints}
        advantage={advantage} lookup={lookup} tables={tables} />)}
      {(maySummon || summons.length > 0) && <article className="space-y-2 rounded-md border p-3">
        <h4 className="text-sm font-medium">Invocar</h4>
        <p className="text-sm text-muted-foreground">Efeito de poder da ficha, não a compra de um companheiro nem um vínculo permanente.</p>
        {!summons.length ? <p className="text-sm">Nenhuma invocação ativa desta ficha nas Mesas disponíveis.</p> : summons.map(
          ({ table, token, title: label, name }) => <div key={table.id + ":" + token} className="text-sm">
            <p>{label}{name ? " · " + name : ""} · invocação em cena</p>
            <Link className={hrefClass} href={sceneHref(table.id)}>Abrir Mesa: {table.title}</Link>
          </div>,
        )}
      </article>}
    </>}
  </section>;
}
