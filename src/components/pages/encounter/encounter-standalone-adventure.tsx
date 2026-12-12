"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { LuckClientRoll } from "@/modules/luck/luck";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

interface AdventureView {
  adventure: { id: string; revision: number; round: number; isActiveMap: boolean; hasOpenRoll: boolean; ended: boolean } | null;
  activeMapVersion?: number;
  skillOptions?: { participantId: string; options: Array<{ id: string; label: string }> };
  check?: { id: string; skillId: string; skillLabel?: string; participantId: string; canRoll: boolean; canDecide: boolean; cancelled: boolean; roll: LuckClientRoll | null } | null;
}

export function EncounterStandaloneAdventure({ encounter, userId, getToken, presentDice }: {
  encounter: EncounterDocument; userId: string; getToken: () => Promise<string>;
  presentDice?: (faces: readonly number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<AdventureView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [powerLevel, setPowerLevel] = useState("10");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [participantId, setParticipantId] = useState("");
  const [selectedSkill, setSelectedSkill] = useState<{ participantId: string; id: string }>();
  const [difficulty, setDifficulty] = useState("15");
  const endpoint = `/api/encounters/${encodeURIComponent(encounter.id)}/adventure`;
  const gm = encounter.adminId === userId;
  const staged = view?.adventure;
  const check = view?.check;
  const targets = Object.values(encounter.state.participants).filter((entry) =>
    entry.kind !== "object" && entry.characterId &&
    (!encounter.state.started || encounter.state.activeParticipantId === entry.id));
  const targetId = targets.some((entry) => entry.id === participantId) ? participantId : targets[0]?.id;

  const options = view?.skillOptions?.participantId === targetId ? view?.skillOptions?.options : undefined;
  const skillId = selectedSkill && selectedSkill.participantId === targetId && options?.some((skill) => skill.id === selectedSkill.id)
    ? selectedSkill.id : options?.[0]?.id ?? "";
  const readEndpoint = gm && targetId ? endpoint + "?participant=" + encodeURIComponent(targetId) : endpoint;

  useEffect(() => {
    if (!open || busy) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(readEndpoint, {
          headers: { Authorization: `Bearer ${await getToken()}` }, signal: controller.signal, cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "Não foi possível consultar a aventura.");
        if (!controller.signal.aborted) setView(data);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Aventura indisponível.");
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [busy, encounter.version, readEndpoint, getToken, open]);

  async function run(action: string, fields: Record<string, string | number> = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action, adventureId: staged?.id, revision: staged?.revision,
          expectedVersion: encounter.version, ...fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Não foi possível atualizar a aventura.");
      const face = data.adventure?.presentationD20;
      if (typeof face === "number") presentDice?.([face]);
      if (action === "end") setConfirmEnd(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível atualizar a aventura.");
    } finally { setBusy(false); }
  }

  return <details className="mt-3 rounded-md border p-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Aventura independente · Sorte</summary>
    {open && <div className="mt-3 space-y-3 text-sm">
      <p className="text-muted-foreground">Troque de mapa sem repor Sorte ou Pontos Heroicos. O mestre prepara os testes e o titular da ficha rola.</p>
      {error && <p role="alert">{error}</p>}
      {!view && <p role="status">Consultando aventura…</p>}
      {view && !staged && (gm ? <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault();
        void run("start", { adventureId: crypto.randomUUID(), seriesPowerLevel: Number(powerLevel) });
      }}>
        <label>NP da série<Input type="number" min={1} max={50} required value={powerLevel}
          onChange={(event) => setPowerLevel(event.target.value)} /></label>
        <p className="basis-full text-muted-foreground">Uma aventura nova reinicia os Pontos Heroicos dos participantes em 1.</p>
        <Button type="submit" disabled={busy}>Iniciar aventura</Button>
      </form> : <p>Nenhuma aventura vinculada.</p>)}
      {staged && <p role="status">{staged.ended ? "Aventura encerrada" :
        `Rodada ${staged.round} da aventura · ${staged.isActiveMap ? "Mapa ativo" : "Mapa inativo"}`}</p>}
      {gm && staged && !staged.ended && !staged.isActiveMap && view?.activeMapVersion !== undefined &&
        <Button disabled={busy || staged.hasOpenRoll} onClick={() => void run("activate-map", {
          expectedPreviousVersion: view.activeMapVersion!,
        })}>Ativar este mapa</Button>}
      {gm && staged?.isActiveMap && !staged.hasOpenRoll && <div className="space-y-2">
        {targetId && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!skillId) return;
          void run("prepare-check", { id: crypto.randomUUID(), participantId: targetId, skillId, difficulty: Number(difficulty) });
        }}>
          <label>Participante<NativeSelect value={targetId} onChange={(event) => setParticipantId(event.target.value)}>
            {targets.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
          </NativeSelect></label>
          <label>Perícia<NativeSelect value={skillId} disabled={!options?.length}
            onChange={(event) => setSelectedSkill({ participantId: targetId, id: event.target.value })}>
            {!options?.length && <option value="">{options ? "Nenhuma perícia disponível" : "Carregando perícias"}</option>}
            {options?.map((skill) => <option key={skill.id} value={skill.id}>{skill.label}</option>)}
          </NativeSelect></label>
          <label>CD<Input type="number" min={0} max={100} required value={difficulty} onChange={(event) => setDifficulty(event.target.value)} /></label>
          <Button type="submit" disabled={busy || !skillId}>Preparar teste</Button>
        </form>}
        <div className="flex flex-wrap gap-2">
          {!encounter.state.started && <Button variant="outline" disabled={busy} onClick={() => void run("advance-round")}>Avançar rodada narrativa</Button>}
          {confirmEnd ? <>
            <Button variant="destructive" disabled={busy} onClick={() => void run("end")}>Confirmar encerramento</Button>
            <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Voltar</Button>
          </> : <Button variant="outline" disabled={busy} onClick={() => setConfirmEnd(true)}>Encerrar aventura</Button>}
        </div>
      </div>}
      {check && <section className="space-y-2 rounded-md border p-3" aria-label="Teste de perícia">
        <p>{check.skillLabel ?? check.skillId} · {encounter.state.participants[check.participantId]?.label}</p>
        {check.cancelled ? <p>Teste cancelado.</p> : <>
          {check.canRoll && <Button disabled={busy} onClick={() => void run("roll-check", { id: check.id })}>Rolar teste</Button>}
          {check.roll && <p>{check.roll.decision ? `Total final: ${check.roll.total} · ${check.roll.outcome === "success" ? "Sucesso" : "Falha"}` :
            `Total provisório: ${check.roll.total}`}</p>}
          {check.roll && !check.roll.decision && check.canDecide && <div className="flex flex-wrap gap-2">
            <Button disabled={busy} variant="outline" onClick={() => void run("keep", { id: check.id })}>Manter resultado</Button>
            <Button disabled={busy || !check.roll.canSpend} onClick={() => void run("luck", { id: check.id })}>Usar Sorte ({check.roll.remaining})</Button>
          </div>}
          {gm && staged?.isActiveMap && staged.hasOpenRoll && <Button variant="outline" disabled={busy}
            onClick={() => void run("cancel-check", { id: check.id })}>Cancelar teste</Button>}
        </>}
      </section>}
    </div>}
  </details>;
}
