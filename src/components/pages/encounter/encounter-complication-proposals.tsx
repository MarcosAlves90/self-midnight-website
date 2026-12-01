"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import type {
  ComplicationProposal,
  ComplicationProposalCommand,
  ComplicationProposalInbox,
} from "@/modules/encounter-session-state/application/complication-proposals";

interface Props {
  load: () => Promise<ComplicationProposalInbox>;
  apply: (input: ComplicationProposalCommand) => Promise<ComplicationProposal>;
}

const statusLabels = {
  pending: "Aguardando o mestre",
  confirmed: "Confirmada · 1 Hero Point",
  declined: "Não entrou em jogo",
} as const;

function ProposalDecision({
  proposal,
  busy,
  review,
}: {
  proposal: ComplicationProposal;
  busy: boolean;
  review: (command: ComplicationProposalCommand) => void;
}) {
  const reasonId = useId();
  const [reason, setReason] = useState("");
  return (
    <div className="grid gap-2">
      <Label htmlFor={reasonId}>Justificativa da decisão</Label>
      <Textarea
        id={reasonId}
        maxLength={2000}
        value={reason}
        disabled={busy}
        className="min-h-16 rounded border border-input bg-background p-2"
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={busy || !reason.trim()}
          onClick={() =>
            review({
              action: "review",
              id: proposal.id,
              decision: "confirmed",
              reason,
            })
          }
        >
          Confirmar e conceder 1 Hero Point
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || !reason.trim()}
          onClick={() =>
            review({
              action: "review",
              id: proposal.id,
              decision: "declined",
              reason,
            })
          }
        >
          Recusar
        </Button>
      </div>
    </div>
  );
}

export function EncounterComplicationProposals({ load, apply }: Props) {
  const prefix = useId();
  const [inbox, setInbox] = useState<ComplicationProposalInbox>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [participantId, setParticipantId] = useState("");
  const [complicationId, setComplicationId] = useState("");
  const [context, setContext] = useState("");
  const draftId = useRef<{ key: string; id: string } | null>(null);
  const active = useRef(false);
  const target = inbox?.targets.find(
    (item) => item.participantId === participantId,
  );
  const definition = target?.complications.find(
    (item) => item.id === complicationId,
  );

  useEffect(() => {
    let mounted = true;
    void load().then(
      (data) => {
        if (mounted) setInbox(data);
      },
      (cause: unknown) => {
        if (mounted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível carregar as sugestões.",
          );
      },
    );
    return () => {
      mounted = false;
    };
  }, [load]);

  async function perform<T>(
    operation: () => Promise<T>,
    accept: (value: T) => void,
  ) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      accept(await operation());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível concluir a ação.",
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  function send(command: ComplicationProposalCommand) {
    void perform(
      () => apply(command),
      (proposal) => {
        setInbox(
          (previous) =>
            previous && {
              ...previous,
              proposals: previous.proposals.some(({ id }) => id === proposal.id)
                ? previous.proposals.map((item) =>
                    item.id === proposal.id ? proposal : item,
                  )
                : [proposal, ...previous.proposals],
            },
        );
        if (command.action === "propose") {
          draftId.current = null;
          setContext("");
        }
      },
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !definition || !context.trim()) return;
    const key = JSON.stringify([
      target.participantId,
      definition.id,
      context.trim(),
    ]);
    if (draftId.current?.key !== key) {
      const token =
        globalThis.crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      draftId.current = { key, id: `proposal-${token}` };
    }
    send({
      action: "propose",
      id: draftId.current.id,
      participantId: target.participantId,
      complicationId: definition.id,
      context,
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Sugestões de complicação</CardTitle>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || (!inbox && !error)}
          onClick={() => void perform(load, setInbox)}
        >
          Atualizar sugestões
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <p>
          O jogador sugere; o mestre confirma se a complicação entrou em jogo.
          Enviar a sugestão não concede Hero Point.
        </p>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {!inbox && !error && <p role="status">Carregando sugestões…</p>}
        {inbox && inbox.targets.length > 0 && (
          <form className="grid gap-2" onSubmit={submit}>
            <Label htmlFor={prefix + "-participant"}>Seu personagem</Label>
            <NativeSelect
              id={prefix + "-participant"}
              value={participantId}
              disabled={busy}
              className="rounded border border-input bg-background p-2"
              onChange={(event) => {
                setParticipantId(event.target.value);
                setComplicationId("");
              }}
            >
              <option value="">Selecione um personagem</option>
              {inbox.targets.map((item) => (
                <option key={item.participantId} value={item.participantId}>
                  {item.label}
                </option>
              ))}
            </NativeSelect>
            <Label htmlFor={prefix + "-complication"}>
              Complicação da ficha
            </Label>
            <NativeSelect
              id={prefix + "-complication"}
              value={complicationId}
              disabled={busy || !target}
              className="rounded border border-input bg-background p-2"
              onChange={(event) => setComplicationId(event.target.value)}
            >
              <option value="">Selecione uma complicação</option>
              {target?.complications.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
            <Label htmlFor={prefix + "-context"}>
              O que aconteceu na cena?
            </Label>
            <Textarea
              id={prefix + "-context"}
              value={context}
              maxLength={2000}
              disabled={busy}
              className="min-h-20 rounded border border-input bg-background p-2"
              onChange={(event) => setContext(event.target.value)}
            />
            <Button
              type="submit"
              className="justify-self-start"
              disabled={busy || !definition || !context.trim()}
            >
              Enviar sugestão
            </Button>
          </form>
        )}
        {inbox?.targets.length === 0 && (
          <p>
            Nenhuma complicação da sua ficha está disponível neste encontro.
          </p>
        )}
        {inbox &&
          (inbox.proposals.length === 0 ? (
            <p>Nenhuma sugestão registrada.</p>
          ) : (
            <ul aria-label="Histórico de sugestões" className="grid gap-2">
              {inbox.proposals.map((proposal) => (
                <li
                  className="grid gap-2 rounded border border-border p-3"
                  key={proposal.id}
                >
                  <strong>
                    {proposal.participantLabel}: {proposal.complicationName}
                  </strong>
                  <p>{proposal.context}</p>
                  <p>{statusLabels[proposal.status]}</p>
                  {proposal.status === "pending" ? (
                    inbox.canReview && (
                      <ProposalDecision
                        proposal={proposal}
                        busy={busy}
                        review={send}
                      />
                    )
                  ) : (
                    <p>Decisão do mestre: {proposal.reason}</p>
                  )}
                </li>
              ))}
            </ul>
          ))}
      </CardContent>
    </Card>
  );
}
