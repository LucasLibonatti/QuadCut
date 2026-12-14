import "server-only";

// Limite efetivo também quando não há Content-Length ou o corpo vem comprimido.
export async function readJson(message: Request | Response, limit: number): Promise<unknown> {
  if (Number(message.headers.get("content-length")) > limit) {
    await message.body?.cancel().catch(() => undefined);
    throw new RangeError();
  }
  if (!message.body) throw new SyntaxError();
  const reader = message.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let payload = "";
  let received = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      received += chunk.value.byteLength;
      if (received > limit) throw new RangeError();
      payload += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(payload + decoder.decode());
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
