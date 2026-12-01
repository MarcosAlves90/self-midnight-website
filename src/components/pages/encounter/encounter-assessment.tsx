"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RelativeBonus } from "@/modules/advantages/domain/assessment-report";
import type { AssessmentCommand } from "@/modules/encounter-session-state/application/assessment-command";
import type {
  AssessmentView,
  PublishedAssessmentView,
} from "@/modules/encounter-session-state/application/assessment-response";
import { requestEncounterAssessment } from "./encounter-assessment-client";

type Person = { id: string; label: string; ownerId: string };
type Props = {
  encounterId: string;
  viewerId: string;
  canReview: boolean;
  participants: readonly Person[];
  activeParticipantId: string | null;
  version: number;
  active: boolean;
  request?: typeof requestEncounterAssessment;
};
type Pending = Extract<AssessmentView, { status: "pending" }>;
type AttackRow = { key: number; label: string; own: string; opponent: string };
const relativeLabels: Record<RelativeBonus, string> = {
  lower: "Menor que o seu",
  equal: "Igual ao seu",
  higher: "Maior que o seu",
};
const selectStyle =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function Published({
  value,
  target,
}: {
  value: PublishedAssessmentView;
  target: string;
}) {
  return (
    <div className="space-y-2 rounded-md border p-3" aria-live="polite">
      <p className="break-words text-sm font-medium">Oponente: {target}</p>
      {value.report.kind === "nothing-learned" ? (
        <p className="text-sm text-muted-foreground">
          Você não descobriu nada com esta Avaliação.
        </p>
      ) : (
        <dl className="divide-y">
          {value.report.bonuses.map((bonus) => (
            <div
              key={bonus.id}
              className="grid gap-0.5 py-2 text-sm sm:grid-cols-2 sm:gap-3"
            >
              <dt className="min-w-0 break-words">{bonus.label}</dt>
              <dd className="text-muted-foreground">
                {relativeLabels[bonus.relative]}
                {bonus.exact !== undefined
                  ? ` · ${bonus.exact > 0 ? "+" : ""}${bonus.exact}`
                  : ""}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Review({
  value,
  actorId,
  busy,
  active,
  run,
}: {
  value: Pending;
  actorId: string;
  busy: boolean;
  active: boolean;
  run: (operation: AssessmentCommand) => void;
}) {
  const [exact, setExact] = useState<string[]>([]);
  const [misdirection, setMisdirection] = useState<
    Record<string, RelativeBonus | "">
  >({});
  const exactLimit = value.outcome === "success" ? value.degree - 1 : 0;
  const canMisdirect = value.outcome === "failure" && value.degree >= 2;
  const id = useId();
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-3 rounded-md border p-3"
    >
      <legend className="px-1 text-sm font-medium">Resultado secreto</legend>
      <p className="text-sm text-muted-foreground">
        {value.outcome === "success" ? "Sucesso" : "Falha"} · {value.degree}{" "}
        {value.degree === 1 ? "grau" : "graus"}
      </p>
      {value.outcome === "success" && (
        <p className="text-sm">
          O jogador recebe as comparações.{" "}
          {exactLimit > 0
            ? `Escolha até ${Math.min(exactLimit, value.comparisons.length)} bônus para revelar o valor exato.`
            : "Nesta rolagem, nenhum valor exato será revelado."}
        </p>
      )}
      {canMisdirect && (
        <p className="text-sm">
          Deixe em branco para não revelar nada. Se preferir, escolha o que o
          personagem acreditou perceber.
        </p>
      )}
      {(value.outcome === "success" || canMisdirect) && (
        <ul className="divide-y">
          {value.comparisons.map((bonus, index) => (
            <li
              key={bonus.id}
              className="grid gap-1 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <span className="min-w-0 break-words">
                {bonus.label}
                <span className="block text-xs text-muted-foreground">
                  Próprio: {bonus.own} · oponente: {bonus.opponent}
                </span>
              </span>
              {exactLimit > 0 && (
                <Label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={exact.includes(bonus.id)}
                    disabled={
                      !exact.includes(bonus.id) && exact.length >= exactLimit
                    }
                    onChange={(event) =>
                      setExact((previous) =>
                        event.target.checked
                          ? [...previous, bonus.id]
                          : previous.filter((id) => id !== bonus.id),
                      )
                    }
                  />
                  Revelar valor{" "}
                  <span className="sr-only">de {bonus.label}</span>
                </Label>
              )}
              {canMisdirect && (
                <NativeSelect
                  id={`${id}-misdirect-${index}`}
                  aria-label={`Impressão sobre ${bonus.label}`}
                  className={selectStyle}
                  value={misdirection[bonus.id] ?? ""}
                  onChange={(event) => {
                    const relative = event.target.value as RelativeBonus | "";
                    setMisdirection((previous) => ({
                      ...previous,
                      [bonus.id]: relative,
                    }));
                  }}
                >
                  <option value="">Não revelar</option>
                  <option value="lower">Menor</option>
                  <option value="equal">Igual</option>
                  <option value="higher">Maior</option>
                </NativeSelect>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!active}
          onClick={() =>
            run({
              action: "publish",
              actorId,
              assessmentId: value.assessmentId,
              exactBonusIds: exact,
              misdirection: Object.entries(misdirection).flatMap(
                ([id, relative]) => (relative ? [{ id, relative }] : []),
              ),
            })
          }
        >
          Compartilhar com o jogador
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            run({
              action: "discard",
              actorId,
              assessmentId: value.assessmentId,
            })
          }
        >
          Descartar rascunho
        </Button>
      </div>
    </fieldset>
  );
}

function RollForm({
  actorId,
  opponents,
  version,
  busy,
  run,
}: {
  actorId: string;
  opponents: readonly Person[];
  version: number;
  busy: boolean;
  run: (operation: AssessmentCommand) => void;
}) {
  const id = useId();
  const nextKey = useRef(2);
  const [targetId, setTargetId] = useState("");
  const [perceived, setPerceived] = useState(false);
  const [attacks, setAttacks] = useState<AttackRow[]>([
    { key: 1, label: "", own: "", opponent: "" },
  ]);
  function edit(
    key: number,
    field: "label" | "own" | "opponent",
    value: string,
  ) {
    setAttacks((previous) =>
      previous.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!perceived || !opponents.some(({ id }) => id === targetId)) return;
    run({
      action: "roll",
      actorId,
      targetId,
      expectedVersion: version,
      accuratelyPerceived: true,
      attacks: attacks.map(({ key, label, own, opponent }) => ({
        id: `bonus-${key}`,
        label: label.trim(),
        own: Number(own),
        opponent: Number(opponent),
      })),
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-target`}>Oponente</Label>
          <NativeSelect
            id={`${id}-target`}
            required
            className={selectStyle}
            value={targetId}
            onChange={(event) => {
              setTargetId(event.target.value);
              setPerceived(false);
              setAttacks((previous) =>
                previous.map((row) => ({ ...row, opponent: "" })),
              );
            }}
          >
            <option value="">Escolha um personagem</option>
            {opponents.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={perceived}
            onChange={(event) => setPerceived(event.target.checked)}
            required
          />
          O personagem percebe o oponente com precisão.
        </Label>
        <p className="text-sm text-muted-foreground">
          As cinco defesas vêm das fichas. Informe os bônus de ataque
          pertinentes a esta comparação.
        </p>
        {attacks.map((row, index) => (
          <div key={row.key} className="space-y-2 rounded-md border p-3">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {(["label", "own", "opponent"] as const).map((field) => {
                const name =
                  field === "label"
                    ? "Ataque"
                    : field === "own"
                      ? "Bônus próprio"
                      : "Bônus do oponente";
                return (
                  <div key={field} className="grid min-w-0 gap-1.5">
                    <Label htmlFor={`${id}-${row.key}-${field}`}>
                      {name}
                      <span className="sr-only"> {index + 1}</span>
                    </Label>
                    <Input
                      id={`${id}-${row.key}-${field}`}
                      required
                      type={field === "label" ? "text" : "number"}
                      maxLength={field === "label" ? 64 : undefined}
                      min={field === "label" ? undefined : -1000}
                      max={field === "label" ? undefined : 1000}
                      placeholder={
                        field === "label" ? "Ex.: corpo a corpo" : undefined
                      }
                      value={row[field]}
                      onChange={(event) =>
                        edit(row.key, field, event.target.value)
                      }
                    />
                  </div>
                );
              })}
            </div>
            {attacks.length > 1 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setAttacks((previous) =>
                    previous.filter(({ key }) => key !== row.key),
                  )
                }
              >
                Remover ataque {index + 1}
              </Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {attacks.length < 12 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const key = nextKey.current++;
                setAttacks((previous) => [
                  ...previous,
                  { key, label: "", own: "", opponent: "" },
                ]);
              }}
            >
              Adicionar ataque
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={
              !targetId ||
              !perceived ||
              attacks.some(
                ({ label, own, opponent }) =>
                  !label.trim() || !own.trim() || !opponent.trim(),
              )
            }
          >
            Rolar em segredo
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function AssessmentContent({
  props,
  actorId,
}: {
  props: Props;
  actorId: string;
}) {
  const request = props.request ?? requestEncounterAssessment;
  const [view, setView] = useState<AssessmentView | null>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const inflight = useRef({ id: 0 });
  const mutating = useRef(false);
  async function load(operation: { actorId: string } | AssessmentCommand) {
    const requestId = ++inflight.current.id;
    setBusy(true);
    setError("");
    try {
      const next = await request(props.encounterId, operation);
      if (requestId === inflight.current.id) setView(next);
    } catch (cause) {
      if (requestId === inflight.current.id)
        setError(
          cause instanceof Error ? cause.message : "Avaliação indisponível.",
        );
    } finally {
      if (requestId === inflight.current.id) setBusy(false);
    }
  }
  useEffect(() => {
    let live = true;
    const sequence = inflight.current;
    const requestId = ++sequence.id;
    void request(props.encounterId, { actorId })
      .then(
        (next) => {
          if (live && requestId === inflight.current.id) setView(next);
        },
        () => {
          if (live && requestId === inflight.current.id)
            setError("Não foi possível consultar a Avaliação.");
        },
      )
      .finally(() => {
        if (live && requestId === inflight.current.id) setBusy(false);
      });
    return () => {
      live = false;
      sequence.id++;
    };
  }, [actorId, props.encounterId, request]);
  const run = (action: AssessmentCommand) => {
    if (busy || mutating.current) return;
    mutating.current = true;
    void load(action).finally(() => {
      mutating.current = false;
    });
  };
  const target =
    props.participants.find(({ id }) => id === view?.targetId)?.label ??
    "Personagem removido";
  return (
    <div className="mt-3 space-y-3" aria-busy={busy}>
      {error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {error}
        </p>
      )}
      {busy && view === undefined && (
        <p role="status" className="text-sm">
          Consultando Avaliação…
        </p>
      )}
      {view?.status === "published" && (
        <Published value={view} target={target} />
      )}
      {!props.canReview && view === null && (
        <p className="text-sm text-muted-foreground">
          Ainda não há resultado privado compartilhado.
        </p>
      )}
      {props.canReview && view?.status === "pending" && (
        <Review
          key={view.assessmentId}
          value={view}
          actorId={actorId}
          busy={busy}
          active={props.active}
          run={run}
        />
      )}
      {props.canReview &&
        view !== undefined &&
        view?.status !== "pending" &&
        props.active &&
        (props.activeParticipantId === actorId &&
        props.participants.length > 1 ? (
          <RollForm
            actorId={actorId}
            opponents={props.participants.filter(({ id }) => id !== actorId)}
            version={props.version}
            busy={busy}
            run={run}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Só o personagem do turno pode fazer uma nova Avaliação.
          </p>
        ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => void load({ actorId })}
      >
        Atualizar resultado
      </Button>
    </div>
  );
}

export function EncounterAssessment(props: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const eligible = props.participants.filter(
    (person) => props.canReview || person.ownerId === props.viewerId,
  );
  const actorId =
    eligible.find(({ id }) => id === chosenId)?.id ??
    eligible.find(({ id }) => id === props.activeParticipantId)?.id ??
    eligible[0]?.id;
  if (!actorId) return null;
  return (
    <section
      className="min-w-0 rounded-lg border bg-card p-3 sm:p-4"
      aria-labelledby={`${id}-trigger`}
    >
      <Button
        id={`${id}-trigger`}
        type="button"
        variant="ghost"
        className="justify-start px-0 text-base"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => {
          if (!open) setChosenId(actorId);
          setOpen((previous) => !previous);
        }}
      >
        Avaliação de oponente
      </Button>
      <div id={`${id}-panel`} hidden={!open}>
        {open && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-actor`}>Personagem que avalia</Label>
              <NativeSelect
                className={selectStyle}
                id={`${id}-actor`}
                value={actorId}
                onChange={(event) => setChosenId(event.target.value)}
              >
                {eligible.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <AssessmentContent key={actorId} actorId={actorId} props={props} />
          </>
        )}
      </div>
    </section>
  );
}
