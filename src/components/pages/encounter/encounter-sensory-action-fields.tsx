"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import type { SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import type { SensoryEffectId } from "@/modules/power-uses/domain/encounter-sensory-profile";

const control = "min-h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const actions = {
  camuflagem: [["start-concealment", "Ativar ou manter"], ["end-sensory-power", "Encerrar"]],
  "sentido-remoto": [["set-remote-origin", "Definir ponto remoto"], ["observe-sense", "Observar da posição remota"], ["end-sensory-power", "Encerrar"]],
  sentidos: [["observe-sense", "Observar com o sentido da ficha"]],
  ilusao: [["set-illusion", "Preparar ou manter ilusão"], ["observe-illusion", "Resolver percepção da ilusão"], ["end-sensory-power", "Encerrar"]],
  "leitura-mental": [["read-mind", "Tentar contato"], ["maintain-mind-reading", "Manter contato"], ["settle-mind-reading", "Resolver Vontade do alvo"]],
  comunicacao: [],
  compreender: [],
} as const;

type Props = {
  effect: SensoryEffectId;
  powerId: string;
  actorId: string;
  version: number;
  rank: number;
  senseId?: string;
  participants: readonly { id: string; label: string }[];
  busy: boolean;
  onSend: (command: SensoryEncounterCommand) => void;
};

export function EncounterSensoryActionFields({ effect, powerId, actorId, version, rank, senseId, participants, busy, onSend }: Props) {
  const choices = actions[effect];
  const [kind, setKind] = useState<string>(choices[0]?.[0] ?? "");
  const [target, setTarget] = useState("");
  const [witness, setWitness] = useState("");
  const [origin, setOrigin] = useState({ x: "", y: "" });
  const [sense, setSense] = useState(senseId ?? (effect === "sentidos" ? "radio-reception" : "normal-sight"));
  const [path, setPath] = useState<"clear" | "obscured" | "unknown">("unknown");
  const [volume, setVolume] = useState(String(rank));
  const [shape, setShape] = useState<"static" | "active">("static");
  const [region, setRegion] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [proof, setProof] = useState(false);
  const [effort, setEffort] = useState(false);

  if (!choices.length) return null;
  const targetRequired = ["observe-sense", "read-mind", "maintain-mind-reading", "settle-mind-reading", "observe-illusion"].includes(kind);
  const senseRequired = kind === "observe-sense" || kind === "read-mind";
  const choicesForTarget = participants.filter((item) => item.id !== actorId);
  const coordsValid = [origin.x, origin.y].every((s) => s.trim() !== "" && Number.isSafeInteger(Number(s)));
  const volumeValid = volume.trim() !== "" && Number.isSafeInteger(Number(volume)) && Number(volume) <= rank;
  const disabled = busy || (targetRequired && !target) || (kind === "set-remote-origin" && !coordsValid) ||
    (kind === "set-illusion" && (!volumeValid || !region));
  const submit = () => {
    const common = { powerId, actorId, expectedVersion: version };
    switch (kind) {
      case "start-concealment": case "end-sensory-power": onSend({ ...common, kind }); break;
      case "set-remote-origin": onSend({ ...common, kind, origin: { x: Number(origin.x), y: Number(origin.y) } }); break;
      case "observe-sense": onSend({ ...common, kind, targetId: target, observedSenseId: sense, path }); break;
      case "read-mind": onSend({ ...common, kind, targetId: target, observedSenseId: sense, path,
        ...(effort ? { useExtraEffort: true } : {}) }); break;
      case "maintain-mind-reading": case "settle-mind-reading": onSend({ ...common, kind, targetId: target }); break;
      case "set-illusion": onSend({ ...common, kind, volumeRank: Number(volume), shape, perceivedRegion: true }); break;
      case "observe-illusion": onSend({ ...common, kind, targetId: target, interacting, proof,
        ...(witness ? { informedById: witness } : {}) }); break;
    }
  };

  return <div className="grid min-w-0 gap-3">
    <label className="grid min-w-0 gap-1 text-sm">Ação sensorial
      <NativeSelect className={control} value={kind} onChange={({ target }) => { setKind(target.value); setWitness(""); }}>
        {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </NativeSelect>
    </label>
    {targetRequired && <label className="grid min-w-0 gap-1 text-sm">Personagem observado
      <NativeSelect className={control} value={target} onChange={({ target }) => { setTarget(target.value); setWitness(""); }}>
        <option value="">Selecione</option>
        {choicesForTarget.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </NativeSelect>
    </label>}
    {kind === "set-remote-origin" && <>
      <p className="text-sm text-muted-foreground">Informe as coordenadas do ponto no mapa, em pés. O ponto não aparece para o grupo.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">Coordenada X
          <Input type="number" step={1} value={origin.x} className={control} onChange={({ target }) => setOrigin({ ...origin, x: target.value })} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Coordenada Y
          <Input type="number" step={1} value={origin.y} className={control} onChange={({ target }) => setOrigin({ ...origin, y: target.value })} />
        </label>
      </div>
    </>}
    {senseRequired && <div className="grid gap-2 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1 text-sm">Sentido de observação
        <NativeSelect className={control} value={sense} onChange={({ target }) => setSense(target.value)}>
          {(effect !== "sentidos" || senseId === "normal-sight") && <option value="normal-sight">Visão comum</option>}
          {(effect === "sentido-remoto" || effect === "leitura-mental" || senseId === "normal-hearing") && <option value="normal-hearing">Audição comum</option>}
          {(effect === "sentido-remoto" || senseId === "radio-reception") && <option value="radio-reception">Rádio da ficha</option>}
        </NativeSelect>
      </label>
      <label className="grid min-w-0 gap-1 text-sm">Condições de percepção
        <NativeSelect className={control} value={path} onChange={({ target }) =>
          setPath(target.value === "clear" ? "clear" : target.value === "obscured" ? "obscured" : "unknown")}>
          <option value="unknown">Não confirmadas</option><option value="clear">Sentido desobstruído</option><option value="obscured">Sentido obstruído</option>
        </NativeSelect>
      </label>
    </div>}
    {kind === "read-mind" && <label className="flex items-start gap-2 text-sm"><Checkbox checked={effort} onCheckedChange={(state) => setEffort((state === true))} /> Usar Esforço Extra se for exigido para repetir.</label>}
    {kind === "set-illusion" && <>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">Graduação do volume
          <Input type="number" step={1} max={rank} value={volume} className={control} onChange={({ target }) => setVolume(target.value)} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Tipo de ilusão
          <NativeSelect className={control} value={shape} onChange={({ target }) => setShape(target.value === "active" ? "active" : "static")}>
            <option value="static">Estática</option><option value="active">Ativa</option>
          </NativeSelect>
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={region} onCheckedChange={(state) => setRegion((state === true))} /> O personagem percebe a área da ilusão.</label>
    </>}
    {kind === "observe-illusion" && <>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={interacting} onCheckedChange={(state) => setInteracting((state === true))} /> O observador interagiu com a ilusão.</label>
      <label className="flex items-start gap-2 text-sm"><Checkbox checked={proof} onCheckedChange={(state) => setProof((state === true))} /> O observador tem uma prova de que a ilusão é falsa.</label>
      <label className="grid min-w-0 gap-1 text-sm">Quem avisou o observador
        <NativeSelect className={control} value={witness} onChange={({ target }) => setWitness(target.value)}>
          <option value="">Ninguém</option>
          {choicesForTarget.filter((item) => item.id !== target).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </NativeSelect>
      </label>
    </>}
    <Button type="button" disabled={disabled} onClick={submit}>{choices.find(([value]) => value === kind)?.[1] ?? "Registrar"}</Button>
  </div>;
}
