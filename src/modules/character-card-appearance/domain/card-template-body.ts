import { CARD_TEMPLATE_LIMITS } from "./card-template";

type LimitedBody = { ok: true; text: string } | { ok: false; status: 400 | 413 };

/** Read MCF submission bytes without trusting the declared Content-Length. */
export async function readCardTemplateBody(
  body: ReadableStream<Uint8Array> | null,
  declaredLength: string | null,
): Promise<LimitedBody> {
  if (!body || body.locked) return { ok: false, status: 400 };
  if (declaredLength !== null && !/^[0-9]+$/.test(declaredLength)) {
    void body.cancel().catch(() => undefined);
    return { ok: false, status: 400 };
  }
  const max = CARD_TEMPLATE_LIMITS.bytes;
  if (declaredLength !== null && Number(declaredLength) > max) {
    void body.cancel().catch(() => undefined);
    return { ok: false, status: 413 };
  }

  const reader = body.getReader();
  const buffer = new Uint8Array(max);
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value.byteLength > max - length) {
        // Do not wait for application/transport cleanup before reporting the limit.
        void reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      buffer.set(next.value, length);
      length += next.value.byteLength;
    }
    if (declaredLength !== null && Number(declaredLength) !== length) return { ok: false, status: 400 };
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)) };
  } catch {
    return { ok: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
}
