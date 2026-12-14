import { readFile } from "node:fs/promises";
import { isMock } from "@/server/extractors";

export async function GET() {
  if (!isMock()) return new Response(null, { status: 404 });
  // Somente uma cartela sintética de teste, gerada fora do servidor.
  const clip = await readFile("tests/fixtures/calibration.mp4");
  return new Response(new Uint8Array(clip), {
    headers: { "Content-Type": "video/mp4", "Cache-Control": "no-store" },
  });
}
