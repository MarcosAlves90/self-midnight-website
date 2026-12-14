"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEquipmentRepairCheckPlan } from "@/modules/equipment-repair";
import type { AttemptEquipmentRepairCommand, EquipmentRepairAttemptSummary } from "@/modules/equipment-repair/application/attempt-equipment-repair";
import type { EquipmentLifecycleEntry } from "@/modules/equipment-lifecycle";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

interface Props {
  entry: EquipmentLifecycleEntry;
  label: string;
  version: number;
  inCombat: boolean;
  hasTool: boolean;
  disabled: boolean;
  activeParticipantId: string | null;
  focusFallback: () => void;
  onResult: (result: EquipmentRepairAttemptSummary) => void;
  apply: (command: AttemptEquipmentRepairCommand) => Promise<EncounterDocument | undefined>;
}

export function EncounterEquipmentRepair({ entry, label, version, inCombat, hasTool, disabled, activeParticipantId, apply, onResult, focusFallback }: Props) {
  const feature = (entry.damage?.lostFeatureCount ?? 0) > 0;
  const penalty = (entry.damage?.circumstancePenalty ?? 0) > 0;
  const canImprovise = !entry.juryRigged && (feature || penalty) && (!inCombat || activeParticipantId === entry.participantId);
  const [openedAt, openAt] = useState<number | null>(null);
  const [mode, setMode] = useState<"normal" | "jury-rigged">("normal");
  const [damageMode, setDamageMode] = useState<"feature-loss" | "circumstance-penalty">("feature-loss");
  const [buildDifficulty, setBuildDifficulty] = useState("20");
  const [buildTimeRank, setBuildTimeRank] = useState("12");
  const [accelerated, setAccelerated] = useState("0");
  const [tools, setTools] = useState<AttemptEquipmentRepairCommand["tools"]>("proper");
  const [confirmed, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const onlyImprovised = inCombat;
  const effectiveMode = onlyImprovised ? "jury-rigged" : mode;
  const dc = Number(buildDifficulty), time = Number(buildTimeRank), faster = Number(accelerated);
  const valid = buildDifficulty !== "" && Number.isInteger(dc) && dc >= 5 && dc <= 100 &&
    (effectiveMode === "jury-rigged"
      ? canImprovise && (damageMode === "feature-loss" ? feature : penalty)
      : buildTimeRank !== "" && accelerated !== "" && Number.isInteger(time) && time >= -5 && time <= 25 &&
        Number.isInteger(faster) && faster >= 0 && faster <= 6);
  const plan = valid ? createEquipmentRepairCheckPlan({ itemLabel: label, buildDifficulty: dc,
    buildTimeRank: time, mode: effectiveMode, ...(effectiveMode === "normal" ? { acceleratedTimeRanks: faster } : {}) }) : undefined;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || disabled || submitLock.current || openedAt !== version || (effectiveMode === "normal" && !confirmed)) return;
    submitLock.current = true;
    setBusy(true);
    try {
      const resolved = await apply({
        type: "attempt-equipment-repair", participantId: entry.participantId, assetId: entry.assetId,
        expectedVersion: version, buildDifficulty: dc,
        tools: tools === "gm-approved-multi-tool" && !hasTool ? "missing" : tools,
        ...(effectiveMode === "normal"
          ? { mode: "normal", buildTimeRank: time, acceleratedTimeRanks: faster, elapsedConfirmed: true }
          : { mode: "jury-rigged", damageMode }),
      });
      if (resolved?.equipmentRepairAttempt) {
        onResult(resolved.equipmentRepairAttempt);
        openAt(null);
      }
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <Button type="button" size="sm" variant="outline" ref={trigger} disabled={disabled || (inCombat && !canImprovise)}
        onClick={() => {
          setMode(inCombat ? "jury-rigged" : "normal"); setDamageMode(feature ? "feature-loss" : "circumstance-penalty");
          confirm(false); openAt(version);
        }}>
        Testar reparo (Tecnologia)
      </Button>
      <Dialog open={openedAt !== null} onOpenChange={(open) => { if (!open && !submitLock.current) openAt(null); }}>
        <DialogContent className="max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:max-w-lg sm:p-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger.current?.isConnected) trigger.current.focus();
            else focusFallback();
          }}>
          <DialogHeader>
            <DialogTitle className="break-words pr-6 text-left">Reparo de {label}</DialogTitle>
            <DialogDescription>O mestre informa os parâmetros de construção. O teste usa Tecnologia da ficha vinculada à mesa.</DialogDescription>
          </DialogHeader>
          <form className="space-y-3" onSubmit={submit}>
            {!onlyImprovised && <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">Tipo de reparo
              <select className="w-full min-w-0 rounded border border-input bg-background p-2" value={mode} onChange={(e) => {
                setMode(e.target.value === "jury-rigged" ? "jury-rigged" : "normal"); confirm(false);
              }}>
                <option value="normal">Permanente</option><option value="jury-rigged" disabled={!canImprovise}>Improvisado</option>
              </select>
            </Label>}
            <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">CD de construção
              <Input type="number" min="5" max="100" required value={buildDifficulty} onChange={(e) => { setBuildDifficulty(e.target.value); confirm(false); }} />
            </Label>
            {effectiveMode === "normal" ? <>
              <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">Graduação de tempo de construção
                <Input type="number" min="-5" max="25" required value={buildTimeRank} onChange={(e) => { setBuildTimeRank(e.target.value); confirm(false); }} />
              </Label>
              <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">Graduações de tempo economizadas (−5 cada)
                <Input type="number" min="0" max="6" required value={accelerated} onChange={(e) => { setAccelerated(e.target.value); confirm(false); }} />
              </Label>
              <Label className="flex items-start gap-2"><input type="checkbox" checked={confirmed}
                onChange={(e) => confirm(e.target.checked)} /> Confirmo que o tempo de reparo passou na história.</Label>
            </> : <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">Dano a improvisar
              <select className="w-full min-w-0 rounded border border-input bg-background p-2" value={damageMode}
                onChange={(e) => setDamageMode(e.target.value === "feature-loss" ? "feature-loss" : "circumstance-penalty")}>
                <option value="feature-loss" disabled={!feature}>Uma função perdida</option>
                <option value="circumstance-penalty" disabled={!penalty}>Um ponto de penalidade</option>
              </select>
            </Label>}
            <Label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">Ferramentas
              <select className="w-full min-w-0 rounded border border-input bg-background p-2"
                value={tools === "gm-approved-multi-tool" && !hasTool ? "missing" : tools} onChange={(e) => {
                  setTools(e.target.value === "missing" || e.target.value === "gm-approved-multi-tool" ? e.target.value : "proper");
                }}>
                <option value="proper">Adequadas</option><option value="missing">Sem ferramentas adequadas (−5)</option>
                {hasTool && <option value="gm-approved-multi-tool">Multiferramenta autorizada (−2)</option>}
              </select>
            </Label>
            {plan && <p className="text-sm">CD {plan.target.value}. {plan.duration.kind === "standard-action"
              ? "Ação padrão em combate. Expira ao fim da cena."
              : `Tempo de reparo: graduação ${plan.duration.rank}.`}</p>}
            {openedAt !== version && !busy && <p role="status">A mesa mudou. Reabra o teste para revisar os parâmetros.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => openAt(null)}>Voltar</Button>
              <Button type="submit" disabled={!valid || disabled || busy || openedAt !== version || (effectiveMode === "normal" && !confirmed)}>Rolar Tecnologia</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
