"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { InformationCommand, InformationResponse, InformationSubject } from "@/modules/encounter-session-state/application/information-opportunity-command";
import type { InformationOpportunity } from "@/modules/encounter-session-state/application/resolve-information-opportunity";
import { requestEncounterInformation } from "./encounter-information-client";

const methods = { contacts: "Contatos (1 minuto)", "well-informed": "Bem-Informado (imediato)", investigate: "Investigação comum (1 hora ou mais)" } as const;
const levels = { general: "Geral", specific: "Específica", restricted: "Restrita", protected: "Protegida" } as const;
const control = "border-input bg-background min-h-11 w-full min-w-0 rounded-md border px-2 text-sm";

export function EncounterInformationOpportunity({
  encounterId, version, participants, request = requestEncounterInformation, onVersion,
}: {
  encounterId: string;
  version: number;
  participants: readonly { id: string; label: string }[];
  request?: typeof requestEncounterInformation;
  onVersion?: (version: number) => void;
}) {
  const id = useId();
  const [actor, setActor] = useState("");
  const [kind, setKind] = useState<InformationSubject["kind"]>("participant");
  const [subject, setSubject] = useState("");
  const [method, setMethod] = useState<InformationOpportunity["method"]>("contacts");
  const [skill, setSkill] = useState<"INVESTIGACAO" | "PERSUASAO">("INVESTIGACAO");
  const [time, setTime] = useState("");
  const [difficulty, setDifficulty] = useState("10");
  const [confirmed, setConfirmed] = useState(false);
  const [later, setLater] = useState(false);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [result, setResult] = useState<InformationResponse>();
  const [error, setError] = useState("");
  const dc = Number(difficulty);
  const elapsedSeconds = Number(time) * 60;
  const validTime = Number.isSafeInteger(elapsedSeconds) && elapsedSeconds <= 31_536_000 &&
    elapsedSeconds >= (method === "contacts" ? 60 : 3_600);
  const knownActor = participants.some((entry) => entry.id === actor);
  const selectedSubject: InformationSubject | undefined = kind === "participant"
    ? subject !== actor && participants.some((entry) => entry.id === subject) ? { kind, participantId: subject } : undefined
    : subject.trim().length >= 3 ? { kind, canonicalName: subject.trim() } : undefined;
  const reset = () => { setConfirmed(false); setLater(false); setResult(undefined); setError(""); };
  if (!participants.length) return null;

  async function submit(command: InformationCommand) {
    if (lock.current) return;
    lock.current = true;
    setPending(true); setResult(undefined); setError("");
    try {
      const response = await request(encounterId, command);
      setResult(response); onVersion?.(response.encounterVersion);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Consulta indisponível.");
    } finally {
      setConfirmed(false); lock.current = false; setPending(false);
    }
  }
  const ready = knownActor && selectedSubject && confirmed && !pending &&
    Number.isSafeInteger(dc) && dc >= 10 && dc <= 100 && (method === "well-informed" || validTime);

  return (
    <details className="min-w-0 rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">Obter informações</summary>
      <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!ready || !selectedSubject) return;
        const common = { difficulty: dc, sceneConfirmed: true } as const;
        void submit({ participantId: actor, expectedVersion: version, subject: selectedSubject,
          opportunity: method === "well-informed" ? { ...common, method, skill, ...(later ? { significantTimePassed: true } : {}) }
            : { ...common, method, elapsedSeconds, networkAccess: true } });
      }}>
        <p className="text-xs text-muted-foreground">Só o mestre vê esta rolagem. O resultado indica o nível de informação; você decide o que existe e o que revelar.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label htmlFor={`${id}-actor`} className="grid gap-1 text-xs">Quem consulta
            <NativeSelect id={`${id}-actor`} className={control} disabled={pending} value={actor} onChange={(e) => {
              setActor(e.target.value); setSubject(""); reset();
            }}><option value="">Selecione</option>
              {participants.map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-method`} className="grid gap-1 text-xs">Forma de consulta
            <NativeSelect id={`${id}-method`} className={control} disabled={pending} value={method} onChange={(e) => {
              const next = e.target.value;
              if (next === "contacts" || next === "well-informed" || next === "investigate") {
                setMethod(next); setTime(""); reset();
              }
            }}>{Object.entries(methods).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</NativeSelect>
          </label>
          <label htmlFor={`${id}-kind`} className="grid gap-1 text-xs">Tipo de assunto
            <NativeSelect id={`${id}-kind`} className={control} disabled={pending} value={kind} onChange={(e) => {
              const next = e.target.value;
              if (next === "participant" || next === "group" || next === "organization") {
                setKind(next); setSubject(""); reset();
              }
            }}>
              <option value="participant">Pessoa</option><option value="group">Grupo</option><option value="organization">Organização</option>
            </NativeSelect>
          </label>
          <label htmlFor={`${id}-subject`} className="grid gap-1 text-xs">
            {kind === "participant" ? "Pessoa vinculada" : "Nome canônico usado na campanha"}
            {kind === "participant" ? <NativeSelect id={`${id}-subject`} className={control} disabled={pending} value={subject}
              onChange={(e) => { setSubject(e.target.value); reset(); }}>
              <option value="">Selecione</option>
              {participants.filter((person) => person.id !== actor).map((person) => <option key={person.id} value={person.id}>{person.label}</option>)}
            </NativeSelect> : <Input id={`${id}-subject`} className={control} maxLength={96} disabled={pending} value={subject}
              onChange={(e) => { setSubject(e.target.value); reset(); }} />}
          </label>
          <label htmlFor={`${id}-dc`} className="grid gap-1 text-xs">CD escolhida pelo mestre
            <Input id={`${id}-dc`} className={control} type="number" min={10} max={100} step={1} inputMode="numeric" disabled={pending} value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)} />
          </label>
          {method === "well-informed" ? <label htmlFor={`${id}-skill`} className="grid gap-1 text-xs">Perícia
            <NativeSelect id={`${id}-skill`} className={control} disabled={pending} value={skill}
              onChange={(e) => setSkill(e.target.value === "PERSUASAO" ? "PERSUASAO" : "INVESTIGACAO")}>
              <option value="INVESTIGACAO">Investigação</option><option value="PERSUASAO">Persuasão</option>
            </NativeSelect>
          </label> : <label htmlFor={`${id}-time`} className="grid gap-1 text-xs">Minutos decorridos na cena
            <Input id={`${id}-time`} className={control} type="number" inputMode="decimal" min={0} step="any" disabled={pending} value={time}
              onChange={(e) => setTime(e.target.value)} />
          </label>}
        </div>
        <label className="flex items-start gap-2 text-xs">
          <Checkbox className="mt-0.5" disabled={pending} checked={confirmed} onCheckedChange={(state) => setConfirmed((state === true))} />
          {method === "well-informed" ? "Confirmo o encontro atual com este assunto e a consulta imediata."
            : "Confirmo que o assunto é real na cena, que há um meio de consulta e que o tempo indicado passou."}
        </label>
        {method === "well-informed" && <label className="flex items-start gap-2 text-xs">
          <Checkbox className="mt-0.5" disabled={pending} checked={later} onCheckedChange={(state) => setLater((state === true))} />
          É um reencontro; passou tempo suficiente para permitir nova consulta.
        </label>}
        <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={!ready}>{pending ? "Resolvendo…" : "Resolver consulta"}</Button>
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        {result && <p role="status" className="break-words rounded-md bg-muted/40 p-3 text-sm">
          {result.result.tier ? `Nível de informação: ${levels[result.result.tier]}.` : "O teste não revelou informação."}
          {result.result.total === undefined ? "" : ` Total: ${result.result.total}.`}
        </p>}
      </form>
    </details>
  );
}
