"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { HazardReceipt } from "@/modules/encounter-session-state/application/execute-environment-hazard";
import type { EnvironmentHazardCommand, EnvironmentHazardProfile } from "@/modules/encounter-session-state/domain/environment-hazard-command";
import type { HazardExposure } from "@/modules/encounter-session-state/domain/environment-hazard-exposure";
import type { TemperatureIntensity } from "@/modules/encounter-session-state/domain/environment-hazard-rules";

type Named = { id: string; label: string };
type View = {
  version: number; round: number; active: boolean;
  sources: (Named & { profile?: Extract<EnvironmentHazardProfile, { kind: "temperature" }> })[]; targets: Named[]; exposures: HazardExposure[];
  grabSuffocation?: { holderId: string; targetLabel: string };
};
type ActionInput = EnvironmentHazardCommand extends infer T
  ? T extends EnvironmentHazardCommand ? Omit<T, "operationId" | "expectedVersion"> : never
  : never;
const labels = { fall: "Queda", temperature: "Calor ou frio", suffocation: "Sufocamento", "poison-damage": "Veneno: Dano resistido por Fortitude" } as const;
const receiptLabels: Record<HazardReceipt["outcome"], string> = {
  started: "Exposição registrada. Nenhum teste foi rolado.", ended: "Exposição encerrada.",
  resisted: "Alvo resistiu.", failed: "Alvo não resistiu.", immune: "Alvo imune neste contexto.",
  "no-damage": "A queda não causou Dano.", dying: "O alvo está moribundo.",
};
const inputClass = "w-full min-w-0 rounded-md border bg-background px-2 py-1.5";

export function EncounterEnvironmentalHazards({ encounterId, getToken }: {
  encounterId: string; getToken: () => Promise<string>;
}) {
  const endpoint = `/api/encounters/${encodeURIComponent(encounterId)}/environmental-hazards`;
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const activeRequest = useRef(false);
  const [pending, setPending] = useState<EnvironmentHazardCommand>();
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<HazardReceipt>();
  const [sourceId, setSource] = useState("");
  const [participantId, setTarget] = useState("");
  const [kind, setKind] = useState<EnvironmentHazardProfile["kind"]>("fall");
  const [distance, setDistance] = useState("");
  const [poisonRankText, setPoisonRank] = useState("");
  const [direction, setDirection] = useState<"heat" | "cold">("heat");
  const [intensity, setIntensity] = useState<TemperatureIntensity>("uncomfortable");
  const [immunity, setImmunity] = useState("");
  const [showImmunity, setShowImmunity] = useState(false);
  const [secondChanceId, setSecondChanceId] = useState<string>();
  const [minutes, setMinutes] = useState<Record<string, string>>({});

  async function request(command?: EnvironmentHazardCommand) {
    const response = await fetch(endpoint, {
      method: command ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: `Bearer ${await getToken()}`, ...(command ? { "Content-Type": "application/json" } : {}) },
      ...(command ? { body: JSON.stringify(command) } : {}),
    });
    const body = await response.json();
    return { ok: response.ok, status: response.status, body };
  }

  async function refresh() {
    const result = await request();
    if (!result.ok) throw new Error(result.body.message ?? "Não foi possível carregar os perigos.");
    setView(result.body as View);
  }

  async function load() {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setError("");
    try { await refresh(); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); activeRequest.current = false; }
  }

  async function send(command: EnvironmentHazardCommand) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setError("");
    setPending(command);
    try {
      const result = await request(command);
      if (result.ok) {
        setReceipt(result.body.receipt as HazardReceipt);
        setPending(undefined);
      } else {
        if (result.status < 500) setPending(undefined);
        setError(result.body.message ?? "O perigo não foi resolvido.");
      }
      await refresh();
    } catch (error) {
      setError((error as Error).message);
    } finally { setBusy(false); activeRequest.current = false; }
  }

  function run(action: ActionInput) {
    if (!view || pending) return;
    void send({ ...action, expectedVersion: view.version, operationId: crypto.randomUUID() });
  }

  function resetImmunity() {
    setShowImmunity(false);
    setImmunity("");
  }
  const distanceRank = Number(distance);
  const poisonRank = Number(poisonRankText);
  const selectedSource = view?.sources.find((source) => source.id === sourceId);
  const fixedProfile = selectedSource?.profile;
  const formReady = view?.active && !!selectedSource && view.targets.some((target) => target.id === participantId) &&
    (!showImmunity || immunity.trim().length > 0) &&
    (!!fixedProfile || (kind !== "poison-damage" || (poisonRankText !== "" && Number.isSafeInteger(poisonRank) && poisonRank >= 1 && poisonRank <= 100)) &&
    (kind !== "fall" || (distance !== "" && Number.isSafeInteger(distanceRank) && distanceRank >= -100 && distanceRank <= 100)));
  const exposures = view?.exposures.filter(({ status }) => status === "active") ?? [];

  return <details className="rounded-lg border bg-card/40 p-3"
    onToggle={({ currentTarget }) => { if (currentTarget.open && !view) void load(); }}>
    <summary className="cursor-pointer font-medium">Executar perigo ambiental</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-muted-foreground">Registrar um perigo na preparação não o aplica. Aqui o mestre escolhe quem entrou em contato e quando resolver.</p>
      {busy && <p role="status">Atualizando perigos…</p>}
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {receipt && <p role="status" className="rounded border px-2 py-1.5">
        {receiptLabels[receipt.outcome]}
        {receipt.saveUsed === "vontade" && " Vontade (Transe)."}
        {receipt.difficulty !== undefined && ` CD ${receipt.difficulty}.`}
        {receipt.total !== undefined && ` Resultado ${receipt.total}.`}
        {receipt.secondChance && ` Segunda Chance: ${receipt.secondChance.first} e ${receipt.secondChance.second}.`}
        {receipt.condition && ` Condição: ${receipt.condition}.`}
      </p>}
      {pending && <Button size="sm" variant="outline" disabled={busy} onClick={() => void send(pending)}>Conferir operação pendente</Button>}
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void load()}>Atualizar lista</Button>
      {view && !view.active && <p>O encontro não tem uma sessão ativa.</p>}
      {view?.active && view.grabSuffocation && (
        <div className="grid min-w-0 gap-2 rounded-md border p-2.5">
          <p className="break-words text-sm">Alvo agarrado: {view.grabSuffocation.targetLabel}</p>
          <p className="text-xs text-muted-foreground">
            Use apenas se a ficha ativa tiver Estrangulamento. Encerrar o agarrão interrompe a exposição.
          </p>
          <Button size="sm" type="button" variant="outline" disabled={busy || !!pending}
            onClick={() => {
              if (view.grabSuffocation)
                run({ action: "start-grab-suffocation", holderId: view.grabSuffocation.holderId });
            }}>
            Registrar Estrangulamento
          </Button>
        </div>
      )}
      {view?.active && view.sources.length === 0 && <p>Registre um perigo na preparação antes de iniciar.</p>}
      {view?.active && view.sources.length > 0 && <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (formReady) run({ action: "start", sourceId, participantId,
          profile: fixedProfile ?? (kind === "fall" ? { kind, distanceRank } :
            kind === "temperature" ? { kind, direction, intensity } :
              kind === "poison-damage" ? { kind, rank: poisonRank } : { kind }),
          ...(showImmunity ? { immunityReason: immunity.trim() } : {}),
        });
      }}>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>Perigo <NativeSelect className={inputClass} value={sourceId} onChange={(event) => { setSource(event.target.value); resetImmunity(); }}>
            <option value="">Selecione</option>{view.sources.map((source) => <option key={source.id} value={source.id}>{source.label}</option>)}
          </NativeSelect></label>
          <label>Participante <NativeSelect className={inputClass} value={participantId} onChange={(event) => { setTarget(event.target.value); resetImmunity(); }}>
            <option value="">Selecione</option>{view.targets.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
          </NativeSelect></label>
          {fixedProfile
            ? <p className="self-center text-muted-foreground">A intensidade vem do poder ativo; confirme se o alvo permaneceu na área antes de resolver.</p>
            : <>
              <label>Tipo <NativeSelect className={inputClass} value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); resetImmunity(); }}>
                {Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect></label>
              {kind === "fall" && <label>Graduação da distância <Input className={inputClass}
                min="-100" max="100" type="number" value={distance} onChange={(event) => setDistance(event.target.value)} /></label>}
              {kind === "poison-damage" && <label>Graduação do Dano <Input className={inputClass}
                min="1" max="100" type="number" value={poisonRankText} onChange={(event) => setPoisonRank(event.target.value)} /></label>}
              {kind === "temperature" && <>
                <label>Temperatura <NativeSelect className={inputClass} value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}>
                  <option value="heat">Calor</option><option value="cold">Frio</option>
                </NativeSelect></label>
                <label>Intensidade <NativeSelect className={inputClass} value={intensity} onChange={(event) => setIntensity(event.target.value as typeof intensity)}>
                  <option value="uncomfortable">Desconfortável (1 h)</option><option value="intense">Intensa (10 min)</option><option value="extreme">Extrema (1 min)</option>
                </NativeSelect></label>
              </>}
            </>}
        </div>
        <label className="flex items-center gap-2">
          <Checkbox checked={showImmunity} onCheckedChange={(state) => setShowImmunity((state === true))} />
          O mestre confirmou imunidade para este perigo
        </label>
        {showImmunity && <label className="block">Motivo da imunidade
          <Input className={inputClass} maxLength={280} value={immunity} onChange={(event) => setImmunity(event.target.value)} />
        </label>}
        <Button size="sm" disabled={!formReady || busy || !!pending}>Registrar exposição</Button>
      </form>}
      {exposures.length > 0 && <ul className="space-y-2">
        {exposures.map((exposure) => {
          const timed = exposure.profile.kind === "temperature";
          const time = minutes[exposure.id] ?? "";
          const elapsedSeconds = Number(time) * 60;
          return <li key={exposure.id} className="min-w-0 space-y-2 rounded-md border p-3">
            <p className="break-words font-medium">{labels[exposure.profile.kind]} · {view?.targets.find((row) => row.id === exposure.participantId)?.label ?? "Participante"}</p>
            {exposure.sourceLabel && <p className="break-words text-muted-foreground">Origem: {exposure.sourceLabel}</p>}
            {timed && <label className="block">Minutos de cena desde o início
              <Input className={inputClass} min="0" max={525600} type="number" value={time}
                onChange={(event) => setMinutes((old) => ({ ...old, [exposure.id]: event.target.value }))} />
            </label>}
            {exposure.profile.kind !== "poison-damage" && (
              <label className="flex items-start gap-2">
                <Checkbox className="mt-0.5" checked={secondChanceId === exposure.id}
                  disabled={busy || !!pending} onCheckedChange={(state) => setSecondChanceId((state === true) ? exposure.id : undefined)} />
                Usar Segunda Chance se falhar (o foco deve estar na ficha)
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy || !!pending || !view?.active || (timed && (time === "" || !Number.isSafeInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > 31_536_000))}
                onClick={() => {
                  const useSecondChance = secondChanceId === exposure.id && exposure.profile.kind !== "poison-damage";
                  setSecondChanceId(undefined);
                  void run({ action: "resolve", exposureId: exposure.id, ...(timed ? { elapsedSeconds } : {}),
                    ...(useSecondChance ? { useSecondChance: true as const } : {}) });
                }}>Resolver</Button>
              <Button size="sm" variant="outline" disabled={busy || !!pending || !view?.active}
                onClick={() => run({ action: "end", exposureId: exposure.id })}>
                {exposure.grabHolderId !== undefined ? "Encerrar Estrangulamento" :
                  exposure.profile.kind === "suffocation" ? "Confirmar que voltou a respirar" : "Encerrar exposição"}
              </Button>
            </div>
          </li>;
        })}
      </ul>}
    </div>
  </details>;
}
