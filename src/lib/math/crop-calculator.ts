import type { PixelCropRect } from "@/types/contracts";

const evenFloor = (value: number) => 2 * Math.floor(value / 2);

// A origem também precisa ser par para preservar a grade de croma 4:2:0.
function offset(space: number, pan: number): number {
  const bounded = Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0;
  return evenFloor((space / 2) * (1 + bounded));
}

export function calculatePixelCrop(
  width: number,
  height: number,
  zoom: number,
  panX: number,
  panY: number,
): PixelCropRect {
  if (![width, height].every((n) => Number.isSafeInteger(n) && n >= 2)) {
    throw new RangeError("Dimensões de vídeo inválidas.");
  }
  const scale = Number.isFinite(zoom) ? Math.min(2.5, Math.max(1, zoom)) : 1;
  const side = Math.max(2, evenFloor(Math.min(width, height) / scale));
  return {
    w: side,
    h: side,
    x: offset(width - side, panX),
    y: offset(height - side, panY),
  };
}
