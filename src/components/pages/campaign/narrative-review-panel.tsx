"use client";

import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { getClientAuth } from "@/lib/firebase-auth";
import type {
  NarrativeDecisionKind,
  NarrativeReview,
  NarrativeReviewStatus,
} from "@/modules/character-approval/domain/narrative-review";

const statusLabel: Record<NarrativeReviewStatus, string> = {
  unreviewed: "Sem parecer",
  approved: "Aprovada pelo GM",
  "changes-requested": "Devolvida para ajustes",
  revoked: "Aprovação retirada",
  "needs-review": "Ficha alterada: requer nova revisão",
};

interface ReviewTarget {
  value: string;
  label: string;
  userId: string;
  characterId: string;
}

export function NarrativeReviewPanel({
  campaignId,
  actorId,
  isAdministrator,
  targets,
}: {
  campaignId: string;
  actorId: string;
  isAdministrator: boolean;
  targets: readonly ReviewTarget[];
}) {
  const [reference, setReference] = useState("");
  const target = targets.find((entry) => entry.value === reference);
  if (!targets.length) return null;

  return (
    <section
      className="space-y-3 border-t border-border pt-4"
      aria-label="Revisão narrativa"
    >
      <h3 className="font-semibold">Revisão narrativa</h3>
      <p className="text-sm text-muted-foreground">
        O parecer do GM é independente da validação automática. Qualquer
        alteração salva na ficha exige nova revisão de um parecer anterior, sem
        apagar o histórico.
      </p>
      <label className="block space-y-1 text-sm">
        <span>Ficha para revisão narrativa</span>
        <NativeSelect
          className="h-10 w-full rounded-md border border-input bg-background px-3"
          value={target?.value ?? ""}
          onChange={(event) => setReference(event.target.value)}
        >
          <option value="">Escolher ficha</option>
          {targets.map((entry) => (
            <option key={entry.value} value={entry.value}>
              {entry.label}
            </option>
          ))}
        </NativeSelect>
      </label>
      {target && (
        <NarrativeReviewDetail
          key={target.value}
          actorId={actorId}
          campaignId={campaignId}
          target={target}
          canDecide={isAdministrator && target.userId !== actorId}
        />
      )}
    </section>
  );
}

function NarrativeReviewDetail({
  campaignId,
  actorId,
  target,
  canDecide,
}: {
  campaignId: string;
  actorId: string;
  target: ReviewTarget;
  canDecide: boolean;
}) {
  const [review, setReview] = useState<NarrativeReview | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestReview(kind?: NarrativeDecisionKind) {
    if (kind && !review) return;
    setBusy(true);
    setError("");
    try {
      const user = getClientAuth().currentUser;
      if (!user || user.uid !== actorId)
        throw new Error("Entre novamente para acessar a revisão.");
      const token = await user.getIdToken();
      const query = new URLSearchParams({
        userId: target.userId,
        characterId: target.characterId,
      });
      const response = await fetch(
        `/api/campaigns/${encodeURIComponent(campaignId)}/narrative-reviews?${query}`,
        {
          method: kind ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body:
            kind && review
              ? JSON.stringify({
                  kind,
                  comment,
                  revision: review.revision,
                  sequence: review.history[0]?.sequence ?? 0,
                })
              : undefined,
          cache: "no-store",
        },
      );
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.message ?? "Não foi possível acessar a revisão narrativa.",
        );
      setReview(payload);
      if (kind) setComment("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível acessar a revisão narrativa.",
      );
      setReview(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-md bg-muted/40 p-3 text-sm">
      <button
        type="button"
        className="underline disabled:opacity-50"
        disabled={busy}
        onClick={() => void requestReview()}
      >
        {review ? "Atualizar revisão" : "Carregar revisão"}
      </button>
      {busy && <p role="status">Processando revisão…</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {review && (
        <>
          <p role="status">
            <strong>{review.characterName}:</strong>{" "}
            {statusLabel[review.status]}
          </p>
          {review.history[0] && (
            <p className="whitespace-pre-wrap break-words">
              Último motivo: {review.history[0].comment}
            </p>
          )}
          <h4 className="font-semibold">Complicações da ficha atual</h4>
          {review.complications.length ? (
            <ul className="space-y-1">
              {review.complications.map((entry, index) => (
                <li key={index} className="whitespace-pre-wrap break-words">
                  <strong>{entry.name}:</strong> {entry.description}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhuma complicação registrada.</p>
          )}
          {canDecide && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span>Motivo do parecer</span>
                <Textarea
                  className="w-full rounded-md border border-input bg-background p-2"
                  rows={3}
                  maxLength={1000}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="underline disabled:opacity-50"
                  disabled={busy || !comment.trim()}
                  onClick={() => void requestReview("approved")}
                >
                  Aprovar ficha
                </button>
                <button
                  type="button"
                  className="underline disabled:opacity-50"
                  disabled={busy || !comment.trim()}
                  onClick={() => void requestReview("changes-requested")}
                >
                  Devolver para ajustes
                </button>
                {review.history[0]?.kind === "approved" && (
                  <button
                    type="button"
                    className="underline disabled:opacity-50"
                    disabled={busy || !comment.trim()}
                    onClick={() => void requestReview("revoked")}
                  >
                    Retirar aprovação
                  </button>
                )}
              </div>
            </div>
          )}
          <h4 className="font-semibold">Histórico de pareceres</h4>
          {review.history.length ? (
            <ol className="space-y-2">
              {review.history.map((event) => (
                <li
                  key={event.sequence}
                  className="whitespace-pre-wrap break-words"
                >
                  <strong>{statusLabel[event.kind]}</strong> ·{" "}
                  {new Date(event.decidedAt).toLocaleString("pt-BR")} · GM{" "}
                  {event.actorId}: {event.comment}
                </li>
              ))}
            </ol>
          ) : (
            <p>Nenhum parecer registrado.</p>
          )}
        </>
      )}
    </div>
  );
}
