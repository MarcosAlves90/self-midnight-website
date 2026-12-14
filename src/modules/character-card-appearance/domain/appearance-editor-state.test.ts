import { describe, expect, it } from "vitest";
import { appearanceEditor, openAppearanceEditor, inspectAppearanceDraft } from "./appearance-editor-state";
import type { CardTemplateV1 } from "./card-template";

const candidate: CardTemplateV1 = {
  version: 1, name: "Moldura de teste", frame: "corsair", accent: { mode: "preset" },
  layout: "classic", portrait: { fit: "cover" }, ornaments: [],
};
const raw = JSON.stringify(candidate);

describe("appearance editor draft lifecycle", () => {
  it("keeps the default unsaved and never treats an invalid draft as previewable or writable", () => {
    const initial = openAppearanceEditor("scope-1", null);
    expect(inspectAppearanceDraft(initial)).toMatchObject({ ok: true, changed: false });
    expect(appearanceEditor(initial, { type: "request", scope: "scope-1", id: "save", intent: "save" })).toBe(initial);
    const edited = appearanceEditor(initial, { type: "edit", scope: "scope-1", text: '{"version":9}' });
    expect(inspectAppearanceDraft(edited)).toMatchObject({ ok: false, issue: { code: "version" } });
    expect(appearanceEditor(edited, { type: "request", scope: "scope-1", id: "save", intent: "save" })).toBe(edited);
    expect(edited.saved).toBeNull();
  });

  it("preserves a valid draft and the previous saved state across a rejected save", () => {
    const draft = appearanceEditor(openAppearanceEditor("scope-1", null), { type: "edit", scope: "scope-1", text: raw });
    const pending = appearanceEditor(draft, { type: "request", scope: "scope-1", id: "s1", intent: "save" });
    expect(pending.pending?.value).toEqual(candidate);
    const rejected = appearanceEditor(pending, { type: "settled", scope: "scope-1", id: "s1", error: "conflict" });
    expect(rejected).toMatchObject({ saved: null, draftText: raw, error: "conflict", pending: null });
  });

  it("does not clobber a newer draft with a prior result, or apply a result to another session", () => {
    let state = appearanceEditor(openAppearanceEditor("scope-1", null), { type: "edit", scope: "scope-1", text: raw });
    state = appearanceEditor(state, { type: "request", scope: "scope-1", id: "s1", intent: "save" });
    const newer = JSON.stringify({ ...candidate, name: "Segundo rascunho" });
    state = appearanceEditor(state, { type: "edit", scope: "scope-1", text: newer });
    const result = { type: "settled", scope: "scope-1", id: "s1" } as const;
    expect(appearanceEditor(state, result)).toMatchObject({ saved: candidate, draftText: newer, pending: null });
    const elsewhere = openAppearanceEditor("scope-2", null);
    expect(appearanceEditor(elsewhere, result)).toBe(elsewhere);
  });

  it("resets only after success, accepting a reset even when the draft text is invalid", () => {
    const draft = appearanceEditor(openAppearanceEditor("scope-1", candidate), { type: "edit", scope: "scope-1", text: "incomplete" });
    const reset = appearanceEditor(draft, { type: "request", scope: "scope-1", id: "r1", intent: "reset" });
    expect(reset.saved).toEqual(candidate);
    expect(reset.pending?.value).toBeNull();
    const saved = appearanceEditor(reset, { type: "settled", scope: "scope-1", id: "r1" });
    expect(saved.saved).toBeNull();
    expect(inspectAppearanceDraft(saved)).toMatchObject({ ok: true, changed: false });
  });
});
