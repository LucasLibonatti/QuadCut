import { verifyStreamTicket } from "@/lib/security/hmac-ticket";
import { logEvent } from "@/lib/security/logger";
import { fetchSafeMediaStream } from "@/lib/security/ssrf-guard";
import { apiError, MAX_STREAM_VIDEO_BYTES } from "@/lib/validation/schemas";
import type { SocialPlatform } from "@/types/contracts";

export const runtime = "edge";

const videoTypes = new Set([
  "video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "application/octet-stream",
]);

function sizeWarning(platform: SocialPlatform) {
  logEvent({
    level: "warn", event: "stream_aborted_size", platform,
    statusCode: 413, errorCode: "VIDEO_TOO_LARGE",
  });
}

export async function GET(req: Request): Promise<Response> {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const ticket = await verifyStreamTicket(token);
  if (!ticket) return apiError("STREAM_TICKET_INVALID", 401);

  const configured = Number(process.env.MAX_STREAM_VIDEO_BYTES);
  const limit = Number.isSafeInteger(configured) && configured > 0
    ? Math.min(configured, MAX_STREAM_VIDEO_BYTES) : MAX_STREAM_VIDEO_BYTES;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const deadline = setTimeout(abort, 45_000);
  if (req.signal.aborted) abort();
  else req.signal.addEventListener("abort", abort, { once: true });
  function finish() {
    clearTimeout(deadline);
    req.signal.removeEventListener("abort", abort);
  }

  try {
    const upstream = await fetchSafeMediaStream(ticket.u, controller.signal);
    const length = Number(upstream.headers.get("content-length"));
    const mime = upstream.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() || "video/mp4";
    if (length > limit) {
      void upstream.body?.cancel().catch(() => undefined);
      abort();
      finish();
      sizeWarning(ticket.p);
      return apiError("VIDEO_TOO_LARGE", 413);
    }
    if (upstream.status !== 200 || !upstream.body || !videoTypes.has(mime)) {
      void upstream.body?.cancel().catch(() => undefined);
      throw new Error("Mídia indisponível");
    }

    let bytes = 0;
    const limiter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, sink) {
        bytes += chunk.byteLength;
        if (bytes > limit) {
          sizeWarning(ticket.p);
          sink.error(new RangeError("VIDEO_TOO_LARGE"));
          abort();
          return;
        }
        sink.enqueue(chunk);
      },
    });
    // pipeTo propaga o cancelamento ao produtor e mantém a contrapressão da rede.
    void upstream.body.pipeTo(limiter.writable, { signal: controller.signal })
      .catch(abort).finally(finish);
    return new Response(limiter.readable, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    abort();
    finish();
    logEvent({ event: "upstream_error", level: "warn", platform: ticket.p, statusCode: 502 });
    return apiError("UPSTREAM_UNAVAILABLE", 502);
  }
}
