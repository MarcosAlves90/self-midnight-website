import { describe, expect, it, vi } from "vitest";
import { CARD_TEMPLATE_LIMITS, type CardTemplateV1 } from "../domain/card-template";
import { readCardTemplateFile, serializeCardTemplateFile } from "./card-template-file";

const template: CardTemplateV1 = { version: 1, name: "Exemplo", frame: "modern", accent: { mode: "favorite" },
  layout: "classic", portrait: { fit: "cover" }, ornaments: [] };
const encode = (text: string) => new TextEncoder().encode(text).buffer;

describe("standalone appearance files", () => {
  it("round trips only normalized appearance and rejects an unexpected sheet field", async () => {
    const canonical = serializeCardTemplateFile(template);
    expect(canonical).not.toBeNull();
    expect(await readCardTemplateFile(new Blob([canonical!]))).toEqual({ ok: true, value: template });
    const joined = { ...template, characterId: "fictional-id" };
    expect(serializeCardTemplateFile(joined)).toBeNull();
    expect(await readCardTemplateFile(new Blob([JSON.stringify(joined)]))).toMatchObject({ ok: false, issue: { code: "field" } });
  });

  it("rejects larger blobs before loading, and rechecks actual decoded byte size", async () => {
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(CARD_TEMPLATE_LIMITS.bytes + 1));
    expect(await readCardTemplateFile({ size: CARD_TEMPLATE_LIMITS.bytes + 1, arrayBuffer })).toMatchObject({ ok: false, issue: { code: "bytes" } });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(await readCardTemplateFile({ size: 2, arrayBuffer })).toMatchObject({ ok: false, issue: { code: "bytes" } });
    expect(arrayBuffer).toHaveBeenCalledOnce();
  });

  it("rejects malformed UTF-8 and reports file read failures without external file details", async () => {
    expect(await readCardTemplateFile(new Blob([new Uint8Array([0xc3, 0x28])]))).toEqual({ ok: false, issue: { code: "encoding", path: "$" } });
    expect(await readCardTemplateFile({ size: 1, arrayBuffer: async () => { throw Error("ignored"); } })).toEqual({ ok: false, issue: { code: "read", path: "$" } });
  });

  it("does not apply a valid pending read after cancellation", async () => {
    const controller = new AbortController();
    let finish = (_value: ArrayBuffer) => {};
    const file = { size: 4, arrayBuffer: () => new Promise<ArrayBuffer>((resolve) => { finish = resolve; }) };
    const pending = readCardTemplateFile(file, controller.signal);
    controller.abort();
    finish(encode(JSON.stringify(template)));
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});
