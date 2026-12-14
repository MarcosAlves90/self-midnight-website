import { parseCardTemplate, type CardTemplateV1 } from "./card-template";

const defaultDraft = JSON.stringify({
  version: 1,
  name: "Contemporâneo",
  frame: "modern",
  accent: { mode: "favorite" },
  layout: "classic",
  portrait: { fit: "cover" },
  ornaments: [],
} satisfies CardTemplateV1, null, 2);

function editableText(saved: CardTemplateV1 | null): string {
  return saved === null ? defaultDraft : JSON.stringify(saved, null, 2);
}

type DraftError = "conflict" | "authorization" | "save";
type Pending = { id: string; value: CardTemplateV1 | null; draftAtRequest: string };

export type AppearanceEditorState = {
  scope: string;
  saved: CardTemplateV1 | null;
  draftText: string;
  pending: Pending | null;
  error: DraftError | null;
};

type EditorAction = { scope: string } & (
  | { type: "edit"; text: string }
  | { type: "request"; id: string; intent: "save" | "reset" }
  | { type: "settled"; id: string; error?: DraftError }
);

export function openAppearanceEditor(scope: string, saved: CardTemplateV1 | null): AppearanceEditorState {
  return { scope, saved, draftText: editableText(saved), pending: null, error: null };
}

export function inspectAppearanceDraft(state: AppearanceEditorState) {
  const parsed = parseCardTemplate(state.draftText);
  if (!parsed.ok) return parsed;
  const initial = parseCardTemplate(editableText(state.saved));
  const changed = !initial.ok || JSON.stringify(initial.value) !== JSON.stringify(parsed.value);
  return { ...parsed, changed };
}

/** Pure draft state only. The owner transport decides whether a mutation may commit. */
export function appearanceEditor(state: AppearanceEditorState, action: EditorAction): AppearanceEditorState {
  if (action.scope !== state.scope) return state;
  if (action.type === "edit") return { ...state, draftText: action.text, error: null };
  if (action.type === "request") {
    if (state.pending) return state;
    if (action.intent === "reset") {
      if (!state.saved) return state;
      return { ...state, error: null, pending: { id: action.id, value: null, draftAtRequest: state.draftText } };
    }
    const draft = inspectAppearanceDraft(state);
    if (!draft.ok || !draft.changed) return state;
    return { ...state, error: null, pending: { id: action.id, value: draft.value, draftAtRequest: state.draftText } };
  }
  if (!state.pending || state.pending.id !== action.id) return state;
  if (action.error) return { ...state, pending: null, error: action.error };
  const saved = state.pending.value;
  const unchangedDraft = state.pending.draftAtRequest === state.draftText;
  return {
    ...state, saved, pending: null, error: null,
    draftText: unchangedDraft ? editableText(saved) : state.draftText,
  };
}
