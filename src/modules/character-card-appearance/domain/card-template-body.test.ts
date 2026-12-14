import { describe, expect, it } from "vitest";
import { readCardTemplateBody } from "./card-template-body";
import { CARD_TEMPLATE_LIMITS } from "./card-template";

describe("bounded card template request body", () => {
  it("decodes a Unicode name split across stream chunks", async () => {
    const text = '{"name":"Órbita 🪐"}';
    const bytes = new TextEncoder().encode(text);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, bytes.length - 4));
        controller.enqueue(bytes.slice(bytes.length - 4));
        controller.close();
      },
    });
    await expect(readCardTemplateBody(body, null)).resolves.toEqual({ ok: true, text });
  });

  it("applies an inclusive byte bound even with no length header", async () => {
    const limit = CARD_TEMPLATE_LIMITS.bytes;
    await expect(readCardTemplateBody(new Response(" ".repeat(limit)).body, null))
      .resolves.toEqual({ ok: true, text: " ".repeat(limit) });
    await expect(readCardTemplateBody(new Response(" ".repeat(limit + 1)).body, null))
      .resolves.toEqual({ ok: false, status: 413 });
  });

  it("identifies an absent body separately from incomplete UTF-8 text", async () => {
    await expect(readCardTemplateBody(null, null)).resolves.toEqual({ ok: false, status: 400 });
    await expect(readCardTemplateBody(new Response(new Uint8Array([0xc3])).body, null))
      .resolves.toEqual({ ok: false, status: 400 });
  });
});

it("checks observed bytes against the bound even when a length claims less", async () => {
  const length = CARD_TEMPLATE_LIMITS.bytes + 1;
  await expect(readCardTemplateBody(new Response(" ".repeat(length)).body, "20"))
    .resolves.toEqual({ ok: false, status: 413 });
  await expect(readCardTemplateBody(new Response("Ó").body, "1"))
    .resolves.toEqual({ ok: false, status: 400 });
});

it("cancels an oversized declared request without consuming its body", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
  await expect(readCardTemplateBody(stream, String(CARD_TEMPLATE_LIMITS.bytes + 1)))
    .resolves.toEqual({ ok: false, status: 413 });
  expect(cancelled).toBe(true);
});
