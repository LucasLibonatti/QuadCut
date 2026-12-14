import type { SizeBudgetProfile } from "@/types/contracts";

export function calculateBitrateBudget(
  durationSec: number,
  profile: SizeBudgetProfile,
  includeAudio: boolean,
) {
  const duration = Number.isFinite(durationSec)
    ? Math.max(0.5, Math.min(10, durationSec))
    : 0.5;
  const strict = profile === "strict_480kb";
  const audioKbps = includeAudio ? (strict && duration > 6 ? 48 : 64) : 0;
  // KB decimais. Reservamos 8% para o contêiner, além da folga de cada perfil.
  const availableKbits = (strict ? 450 : 740) * 8 * 0.92;
  const videoKbps = Math.floor(availableKbits / duration - audioKbps);
  const maxrateKbps = Math.max(180, Math.min(950, videoKbps));
  return {
    maxrateKbps,
    bufsizeKbps: maxrateKbps * 2,
    audioKbps,
    crf: maxrateKbps >= 500 ? 26 : maxrateKbps >= 300 ? 28 : 30,
  };
}
