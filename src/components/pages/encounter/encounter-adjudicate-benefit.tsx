"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { BENEFIT_KINDS, isBenefitKind, type BenefitKind } from "@/modules/advantages/domain/benefit-profile";
import type { AdjudicateBenefitCommand } from "@/modules/encounter-session-state/application/adjudicate-benefit";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function EncounterAdjudicateBenefit({ encounter, onApply, isApplying }: {
  encounter: EncounterDocument;
  onApply: (event: AdjudicateBenefitCommand) => Promise<void>;
  isApplying?: boolean;
}) {
  const [subjectId, setSubjectId] = useState("");
  const [kind, setKind] = useState<BenefitKind | "">("");
  const [publicSummary, setPublicSummary] = useState("");
  const id = useId();
  if (encounter.status !== "active" || !encounter.session) return null;
  const participants = Object.values(encounter.state.participants).filter((participant) => participant.characterId && participant.kind !== "object");
  if (participants.length === 0) return null;
  const subject = participants.find((participant) => participant.id === subjectId);
  const enabled = !isApplying && !encounter.state.interposeWindow;
  const available = enabled && subject && kind && publicSummary.trim().length > 0;
  const history = (encounter.state.benefitAdjudications ?? []).slice(-5).reverse();
  const controls = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";

  function record(decision: AdjudicateBenefitCommand["decision"]) {
    if (!available || !subject || !kind) return;
    void onApply({ type: "adjudicate-benefit", expectedVersion: encounter.version,
      participantId: subject.id, benefitKind: kind, decision, publicSummary: publicSummary.trim() });
  }

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Benefícios de mesa</summary>
      <div className="mt-3 grid min-w-0 gap-3">
        <p className="text-xs text-muted-foreground">
          Registre se um benefício escolhido na ficha se aplica. Isto não cria contatos, dinheiro, permissões ou efeitos automaticamente.
        </p>
        <label htmlFor={`${id}-character`} className="grid gap-1 text-xs">Personagem
          <NativeSelect id={`${id}-character`} className={controls} disabled={!enabled} value={subject?.id ?? ""}
            onChange={(event) => { setSubjectId(event.target.value); setKind(""); setPublicSummary(""); }}>
            <option value="">Selecione</option>
            {participants.map((participant) => <option key={participant.id} value={participant.id}>{participant.label}</option>)}
          </NativeSelect>
        </label>
        {subject && <>
          <label htmlFor={`${id}-kind`} className="grid gap-1 text-xs">Benefício da ficha
            <NativeSelect id={`${id}-kind`} className={controls} disabled={!enabled} value={kind}
              onChange={(event) => { const value = event.target.value; setKind(isBenefitKind(value) ? value : ""); }}>
              <option value="">Selecione</option>
              {Object.entries(BENEFIT_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-summary`} className="grid gap-1 text-xs">Resumo público da decisão
            <Textarea id={`${id}-summary`} className={`${controls} min-h-16 py-2`} rows={2} maxLength={240} disabled={!enabled}
              value={publicSummary} onChange={(event) => setPublicSummary(event.target.value)} />
            <span className="text-muted-foreground">Visível à mesa. Não inclua informações secretas da ficha ou cena.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={!available} onClick={() => record("accepted")}>Aplicar na mesa</Button>
            <Button type="button" variant="ghost" className="min-h-11" disabled={!available} onClick={() => record("not-applicable")}>Não se aplica</Button>
          </div>
        </>}
        {history.length > 0 && <ul aria-label="Decisões recentes" className="space-y-1" aria-live="polite">
          {history.map((entry, index) => <li key={index} className="break-words rounded-md border p-2 text-xs">
            <strong>{BENEFIT_KINDS[entry.benefitKind]} · {encounter.state.participants[entry.participantId]?.label ?? "Personagem"}</strong>
            <p>{entry.decision === "accepted" ? "Aplicável" : "Não aplicável"}: {entry.publicSummary}</p>
          </li>)}
        </ul>}
      </div>
    </details>
  );
}
