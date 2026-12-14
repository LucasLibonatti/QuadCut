import { isCircuitOpen } from "@/server/extractors";

export function GET() {
  const circuitOpen = isCircuitOpen();
  return Response.json({
    ok: true,
    circuitOpen,
    status: circuitOpen ? "DEGRADED_LOCAL_ONLY" : "OK",
  }, { headers: { "Cache-Control": "no-store" } });
}
