"use client";

import { useEffect, useId, useReducer, useRef } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  appearanceEditor, inspectAppearanceDraft, openAppearanceEditor,
} from "@/modules/character-card-appearance/domain/appearance-editor-state";
import { CARD_TEMPLATE_LIMITS, type CardTemplateV1 } from "@/modules/character-card-appearance/domain/card-template";
import { CharacterCardSurface } from "./character-card-surface";
import styles from "./character-card.module.css";

type Props = {
  /** Opaque handle unique to this editor opening, not displayed or exported. */
  scope: string;
  initial: CardTemplateV1 | null;
  onCommit: (value: CardTemplateV1 | null, signal: AbortSignal) => Promise<void>;
};

const availableFrames = ["modern", "corsair"] as const;

function isPreviewFrame(value: unknown): value is (typeof availableFrames)[number] {
  return availableFrames.some((frame) => frame === value);
}

function isPreviewAvailable(value: CardTemplateV1) {
  return isPreviewFrame(value.frame) && value.layout === "classic" && value.portrait.fit === "cover" &&
    value.ornaments.length === 0;
}

/** An unmounted pilot shell. A future owner-scoped host supplies persistence. */
export function CardAppearanceEditor(props: Props) {
  return <EditorSession key={props.scope} {...props} />;
}

function EditorSession({ scope, initial, onCommit }: Props) {
  const [state, dispatch] = useReducer(appearanceEditor, initial, (saved) => openAppearanceEditor(scope, saved));
  const seq = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  const label = useId();
  const draft = inspectAppearanceDraft(state);
  const preview = draft.ok && isPreviewAvailable(draft.value) ? draft.value : undefined;
  const blocked = state.pending !== null;
  const saveCandidate = draft.ok && draft.changed ? preview : undefined;
  const feedback = state.error === "conflict"
    ? "A ficha mudou. Seu rascunho foi preservado."
    : state.error === "authorization"
      ? "A conta ativa mudou. Seu rascunho não foi salvo."
      : state.error ? "Não foi possível salvar; seu rascunho foi preservado."
        : !draft.ok ? draft.issue.code === "version"
          ? "Essa versão do modelo não é compatível."
          : draft.issue.code === "bytes" ? "O modelo excede o limite de 16 KiB em UTF-8."
            : "Revise o modelo JSON para continuar."
          : !preview ? "Essa combinação ainda não está disponível na prévia." : null;

  function update(text: string) {
    dispatch({ type: "edit", scope, text });
  }

  async function commit(intent: "save" | "reset") {
    if (inFlight.current || blocked) return;
    const value = intent === "reset" ? (state.saved ? null : undefined) : saveCandidate;
    if (value === undefined) return;
    const controller = new AbortController();
    inFlight.current = controller;
    const id = String(++seq.current);
    dispatch({ type: "request", scope, id, intent });
    try {
      await onCommit(value, controller.signal);
      if (controller.signal.aborted) return;
      dispatch({ type: "settled", scope, id });
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
      dispatch({
        type: "settled", scope, id,
        error: status === 412
          ? "conflict" : status === 401 ? "authorization" : "save",
      });
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  }

  return (
    <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor={label + "-frame"}>Moldura</label>
          <NativeSelect
            id={label + "-frame"} className="w-full" disabled={!draft.ok || blocked}
            value={draft.ok ? draft.value.frame : ""}
            onChange={(event) => {
              if (draft.ok && isPreviewFrame(event.target.value)) {
                update(JSON.stringify({ ...draft.value, frame: event.target.value }, null, 2));
              }
            }}
          >
            {draft.ok && !isPreviewFrame(draft.value.frame)
              ? <option value={draft.value.frame} disabled>Moldura ainda indisponível</option> : null}
            {!draft.ok ? <option value="" disabled>Modelo inválido</option> : null}
            <option value="modern">Contemporâneo</option>
            <option value="corsair">Corsário</option>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor={label + "-json"}>Modelo em JSON</label>
          <Textarea
            id={label + "-json"} rows={6}
            // Reserve one overflow code unit: native truncation must not turn an oversized paste into valid JSON.
            maxLength={CARD_TEMPLATE_LIMITS.bytes + 1} value={state.draftText}
            onChange={(event) => update(event.target.value)}
            className="min-w-0 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        {feedback ? <p role="alert" className="text-sm text-destructive">{feedback}</p> : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {state.saved ? (
            <Button type="button" variant="outline" disabled={blocked} onClick={() => void commit("reset")}>
              Restaurar padrão
            </Button>
          ) : null}
          <Button
            type="button" disabled={blocked || !saveCandidate}
            onClick={() => void commit("save")}
          >
            {blocked ? "Salvando…" : "Salvar aparência"}
          </Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-60 space-y-2">
        <p className="text-sm text-muted-foreground">Prévia com personagem fictício</p>
        {preview ? (
          <div className={styles.card + " @container/card relative"}>
            <CharacterCardSurface
              heroName="Sentinela fictícia" civilName="Personagem de exemplo" powerLevel={10}
              favoriteColor={preview.accent.mode === "custom" ? preview.accent.value : undefined}
              previewFrame={preview.frame === "corsair" ? "corsair" : "modern"}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
