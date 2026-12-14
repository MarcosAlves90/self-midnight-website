"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { CustomDescriptorsProvider } from "@/contexts/CustomDescriptorsContext";
import { selectInventoryPower } from "@/lib/canonical-power-selection";
import { createInventionWorkPlan, type InventionMethod } from "@/modules/advantages/domain/invention-work-plan";
import { inspectInventionRecipe } from "@/modules/encounter-session-state/application/invention-recipe";
import type { InventionCommand } from "@/modules/encounter-session-state/application/invention-command";
import { PowerBuilderModal } from "@/modules/powers/ui/power-builder-modal";
import type { Power } from "@/modules/powers/domain/types";

export function InventionRecipeDraft({
  actorId, version, level, methods, busy, send,
}: {
  actorId: string; version: number; level: number; methods: readonly InventionMethod[];
  busy: boolean; send: (command: InventionCommand) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Power>();
  const [modeId, setModeId] = useState("");
  const [choice, setChoice] = useState<InventionMethod>();
  const method = choice && methods.includes(choice) ? choice : methods[0];
  let inspected: ReturnType<typeof inspectInventionRecipe> | undefined;
  let reason: string | undefined;
  if (draft) {
    try { inspected = inspectInventionRecipe(draft, level, modeId || undefined); }
    catch (error) {
      reason = error instanceof Error ? error.message : "A receita precisa de revisão.";
    }
  }
  if (!method) return null;
  const points = inspected?.recipe.auditedPowerPointCost;
  const steps = points ? (["design", "execute", "jury-rig"] as const).map((step) =>
    createInventionWorkPlan({ method, step, auditedPowerPointCost: points }),
  ) : [];
  const submit = () => {
    if (!draft || !inspected || busy) return;
    const candidate = selectInventoryPower(draft);
    if (!candidate) { setError("A configuração não tem um formato canônico."); return; }
    send({ action: "submit-recipe", actorId, expectedVersion: version, method,
      candidate, ...(modeId ? { modeId } : {}) });
  };

  return <section aria-label="Rascunho de criação" className="space-y-3 rounded-md border p-3 text-sm">
    <p>Prepare uma receita para o GM. O envio não inicia o trabalho nem compra um poder.</p>
    <label className="grid gap-1">Método da receita
      <NativeSelect className="w-full" value={method} onChange={(event) => setChoice(event.target.value as InventionMethod)}>
        {methods.map((id) => <option key={id} value={id}>{id === "inventor" ? "Inventor" : id === "artifice" ? "Artífice" : "Ritualista"}</option>)}
      </NativeSelect>
    </label>
    <Button type="button" variant="outline" disabled={busy} onClick={() => { setError(""); setOpen(true); }}>
      {draft ? "Editar receita" : "Compor receita"}
    </Button>
    {draft && <p className="break-words">{draft.name}</p>}
    {!!draft?.alternatives?.length && <label className="grid gap-1">Modo isolado da receita
      <NativeSelect className="w-full" value={modeId} onChange={(event) => setModeId(event.target.value)}>
        <option value="">Escolher um modo pelo custo integral</option>
        {[draft, ...draft.alternatives].map((power) => <option key={power.id} value={power.id}>
          {power.primaryArrangementName || power.name}
        </option>)}
      </NativeSelect>
    </label>}
    {inspected && <div role="status" className="space-y-1">
      <p>{points} PP para construção, sem Removível.</p>
      {steps.map(({ step, difficulty, work, heroPointCost }) => <p key={step}>
        {step === "design" ? "Preparação" : step === "execute" ? "Execução" : "Improviso"}: CD {difficulty} ·{" "}
        {work.unit === "rounds" ? `${work.amount} rodadas` :
          work.amount >= 3600 && work.amount % 3600 === 0 ? `${work.amount / 3600} h` : `${work.amount / 60} min`}
        {heroPointCost ? " · 1 Hero Point com autorização" : ""}
      </p>)}
      {inspected.attackBonuses.length > 0 && <p>O GM ainda precisa confirmar o bônus de ataque.</p>}
    </div>}
    {(reason || error) && <p role="alert" className="text-destructive">{reason ?? error}</p>}
    {draft && <Button type="button" disabled={!inspected || busy} onClick={submit}>Enviar receita para o GM</Button>}
    {open && <CustomDescriptorsProvider>
      <PowerBuilderModal mode="inventory-draft" draftTarget="invention" editingPower={draft}
        draftError={error} onClose={() => setOpen(false)} onSave={(power) => {
          if (!selectInventoryPower(power)) {
            setError("Use efeitos e modificadores reconhecidos no construtor.");
            return false;
          }
          setModeId(""); setDraft(power); setError("");
        }} />
    </CustomDescriptorsProvider>}
  </section>;
}
