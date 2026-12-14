"use client";

import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  appearanceEditor, inspectAppearanceDraft, openAppearanceEditor,
} from "@/modules/character-card-appearance/domain/appearance-editor-state";
import { CARD_TEMPLATE_AUTHORING_GUIDE } from "@/modules/character-card-appearance/domain/card-template-guide";
import { downloadCardTemplateFile, readCardTemplateFile } from "@/modules/character-card-appearance/client/card-template-file";
import { CARD_TEMPLATE_LIMITS, type CardTemplateV1 } from "@/modules/character-card-appearance/domain/card-template";
import {
  CARD_FRAME_LABELS, PILOT_FRAME_IDS, isPilotFrame, resolvePilotCardPresentation,
} from "@/modules/character-card-appearance/domain/card-presentation";
import { CharacterCardSurface } from "./character-card-surface";
import styles from "./character-card.module.css";

const FIXTURE_FAVORITE = "#415cac";

type Props = {
  /** Opaque handle unique to this editor opening, not displayed or exported. */
  scope: string;
  initial: CardTemplateV1 | null;
  onCommit: (value: CardTemplateV1 | null, signal: AbortSignal) => Promise<void>;
};

/** An unmounted pilot shell. A future owner-scoped host supplies persistence. */
export function CardAppearanceEditor(props: Props) {
  return <EditorSession key={props.scope} {...props} />;
}

function EditorSession({ scope, initial, onCommit }: Props) {
  const [state, dispatch] = useReducer(appearanceEditor, initial, (saved) => openAppearanceEditor(scope, saved));
  const [previewSize, setPreviewSize] = useState<"card" | "thumbnail">("card");
  const [copyStatus, setCopyStatus] = useState<string>();
  const [readingFile, setReadingFile] = useState(false);
  const [fileFeedback, setFileFeedback] = useState<{ message: string; error?: boolean }>();
  const readAttempt = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => {
    inFlight.current?.abort();
    readAttempt.current?.abort();
  }, []);
  const label = useId();
  const draft = inspectAppearanceDraft(state);
  const preview = draft.ok ? resolvePilotCardPresentation(draft.value, FIXTURE_FAVORITE) : null;
  const blocked = state.pending !== null;
  const saveCandidate = draft.ok && draft.changed && preview ? draft.value : undefined;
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
    readAttempt.current?.abort();
    readAttempt.current = null;
    setReadingFile(false);
    setFileFeedback(undefined);
    dispatch({ type: "edit", scope, text });
  }

  async function readFile(file: File) {
    if (inFlight.current || blocked) return;
    readAttempt.current?.abort();
    const attempt = new AbortController();
    readAttempt.current = attempt;
    setReadingFile(true);
    setFileFeedback(undefined);
    try {
      const result = await readCardTemplateFile(file, attempt.signal);
      if (attempt.signal.aborted || readAttempt.current !== attempt) return;
      if (!result.ok) {
        const messages: Record<string, string> = {
          bytes: "O arquivo excede 16 KiB.",
          encoding: "Selecione um arquivo JSON em UTF-8.",
          read: "Não foi possível ler o arquivo.",
          version: "Essa versão de modelo não é compatível.",
        };
        setFileFeedback({ error: true, message: messages[result.issue.code] ?? `Modelo JSON inválido em ${result.issue.path}.` });
        return;
      }
      dispatch({ type: "edit", scope, text: JSON.stringify(result.value) });
      setFileFeedback({ message: "Modelo carregado no rascunho. A aparência ainda não foi salva." });
    } catch {
      if (!attempt.signal.aborted) setFileFeedback({ error: true, message: "Não foi possível ler o arquivo." });
    } finally {
      if (readAttempt.current === attempt) {
        readAttempt.current = null;
        setReadingFile(false);
      }
    }
  }

  async function commit(intent: "save" | "reset") {
    if (inFlight.current || readAttempt.current || blocked) return;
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
              if (draft.ok && isPilotFrame(event.target.value)) {
                update(JSON.stringify({ ...draft.value, frame: event.target.value }, null, 2));
              }
            }}
          >
            {draft.ok && !isPilotFrame(draft.value.frame)
              ? <option value={draft.value.frame} disabled>Moldura ainda indisponível</option> : null}
            {!draft.ok ? <option value="" disabled>Modelo inválido</option> : null}
            {PILOT_FRAME_IDS.map((frame) => <option key={frame} value={frame}>{CARD_FRAME_LABELS[frame]}</option>)}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label className="text-sm font-medium" htmlFor={label + "-accent"}>Cor de destaque</label>
            <NativeSelect id={label + "-accent"} className="w-full" disabled={!draft.ok || blocked}
              value={draft.ok ? draft.value.accent.mode : ""}
              onChange={(event) => {
                const mode = event.target.value;
                if (!draft.ok) return;
                if (mode === "favorite" || mode === "preset" || mode === "custom") {
                  const accent = mode === "custom" ? { mode, value: preview?.accentColor ?? FIXTURE_FAVORITE } : { mode };
                  update(JSON.stringify({ ...draft.value, accent }, null, 2));
                }
              }}>
              {!draft.ok ? <option value="" disabled>Modelo inválido</option> : null}
              <option value="favorite">Favorita (exemplo)</option>
              <option value="preset">Da moldura</option>
              <option value="custom">Personalizada</option>
            </NativeSelect>
          </div>
          {draft.ok && draft.value.accent.mode === "custom" ? (
            <Input aria-label="Escolher cor personalizada" type="color" className="w-14 shrink-0 p-1"
              value={draft.value.accent.value} disabled={blocked}
              onChange={(event) => update(JSON.stringify({
                ...draft.value, accent: { mode: "custom", value: event.target.value },
              }, null, 2))}
            />
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <label className="text-sm font-medium" htmlFor={label + "-layout"}>Posição do título</label>
            <NativeSelect id={label + "-layout"} className="w-full" disabled={!draft.ok || blocked}
              value={draft.ok ? draft.value.layout : ""}
              onChange={(event) => {
                const layout = event.target.value;
                if (draft.ok && (layout === "classic" || layout === "title-top" || layout === "title-bottom")) {
                  update(JSON.stringify({ ...draft.value, layout }, null, 2));
                }
              }}>
              {!draft.ok ? <option value="" disabled>Modelo inválido</option> : null}
              <option value="classic">Sobre o retrato</option>
              <option value="title-top">Acima do retrato</option>
              <option value="title-bottom">Abaixo do retrato</option>
            </NativeSelect>
          </div>
          <div className="min-w-0 space-y-1">
            <label className="text-sm font-medium" htmlFor={label + "-portrait-fit"}>Encaixe do retrato</label>
            <NativeSelect id={label + "-portrait-fit"} className="w-full" disabled={!draft.ok || blocked}
              value={draft.ok ? draft.value.portrait.fit : ""}
              onChange={(event) => {
                const fit = event.target.value;
                if (draft.ok && (fit === "cover" || fit === "contain")) {
                  update(JSON.stringify({ ...draft.value, portrait: { fit } }, null, 2));
                }
              }}>
              {!draft.ok ? <option value="" disabled>Modelo inválido</option> : null}
              <option value="cover">Preencher</option>
              <option value="contain">Imagem inteira</option>
            </NativeSelect>
          </div>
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
        <div className="space-y-2">
          <Input ref={fileInput} type="file" hidden aria-label="Importar modelo JSON"
            accept=".json,application/json" disabled={blocked}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void readFile(file);
            }} />
          <Button type="button" variant="outline" disabled={blocked} aria-describedby={label + "-file-hint"}
            onClick={() => fileInput.current?.click()}>Importar modelo JSON</Button>
          <p id={label + "-file-hint"} className="text-xs text-muted-foreground">Um arquivo UTF-8 de até 16 KiB. Importar não salva.</p>
          <Button type="button" variant="outline" disabled={blocked || readingFile || !draft.ok}
            onClick={() => {
              if (draft.ok && !downloadCardTemplateFile(draft.value)) {
                setFileFeedback({ error: true, message: "Não foi possível exportar este modelo." });
              }
            }}>Baixar modelo JSON</Button>
          {readingFile ? <p role="status" className="text-sm text-muted-foreground">Lendo modelo…</p> : null}
          {fileFeedback ? <p role={fileFeedback.error ? "alert" : "status"}
            className={fileFeedback.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {fileFeedback.message}
          </p> : null}
        </div>
        <details className="space-y-2">
          <summary className="cursor-pointer py-1 text-sm font-medium">Exemplo e instruções para IA</summary>
          <p className="text-xs text-muted-foreground">Este exemplo não usa dados de fichas. Nada é enviado automaticamente.</p>
          <Textarea aria-label="Instruções do formato de aparência" readOnly rows={5}
            value={CARD_TEMPLATE_AUTHORING_GUIDE} className="font-mono text-xs" />
          <Button type="button" variant="outline" onClick={() => {
            void (async () => {
              try {
                await navigator.clipboard.writeText(CARD_TEMPLATE_AUTHORING_GUIDE);
                setCopyStatus("Instruções copiadas.");
              } catch {
                setCopyStatus("Selecione o texto acima para copiar manualmente.");
              }
            })();
          }}>Copiar instruções</Button>
          {copyStatus ? <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p> : null}
        </details>
        {feedback ? <p role="alert" className="text-sm text-destructive">{feedback}</p> : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {state.saved ? (
            <Button type="button" variant="outline" disabled={blocked || readingFile} onClick={() => void commit("reset")}>
              Restaurar padrão
            </Button>
          ) : null}
          <Button
            type="button" disabled={blocked || readingFile || !saveCandidate}
            onClick={() => void commit("save")}
          >
            {blocked ? "Salvando…" : "Salvar aparência"}
          </Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-60 space-y-2">
        <p className="text-sm text-muted-foreground">Prévia com personagem fictício</p>
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor={label + "-preview-size"}>Tamanho da prévia</label>
          <NativeSelect id={label + "-preview-size"} className="w-full" value={previewSize}
            onChange={(event) => setPreviewSize(event.target.value === "thumbnail" ? "thumbnail" : "card")}>
            <option value="card">Cartão</option>
            <option value="thumbnail">Miniatura</option>
          </NativeSelect>
        </div>
        {preview ? (
          <div data-interactive-card data-appearance-preview-size={previewSize}
            className={styles.card + " @container/card relative mx-auto" + (previewSize === "thumbnail" ? " max-w-36" : "")}>
            <CharacterCardSurface
              heroName="Sentinela fictícia" civilName="Personagem de exemplo" powerLevel={10} profileImage="/card-preview-portrait.svg"
              previewPresentation={preview}
            >
              <span aria-hidden="true" className="block w-full py-2 text-center text-xs">Ver ficha</span>
            </CharacterCardSurface>
          </div>
        ) : null}
      </div>
    </div>
  );
}
