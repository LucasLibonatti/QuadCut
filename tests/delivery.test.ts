import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import ExportDeliveryCard, { shareStickerVideo } from "@/components/studio/ExportDeliveryCard";

const file = new File([new Uint8Array(123_456)], "quadcut.mp4", { type: "video/mp4" });
const props = {
  progress: 68.7, duration: 4.5, botCommand: "!som",
  onCommand: vi.fn(), onCancel: vi.fn(), onEdit: vi.fn(), onReset: vi.fn(),
};

afterEach(() => vi.unstubAllGlobals());

it("anuncia o progresso real e exibe os dados do MP4 gerado", () => {
  const progress = renderToStaticMarkup(createElement(ExportDeliveryCard, { ...props, file: null }));
  expect(progress).toContain('aria-valuenow="68"');
  expect(progress).toContain('aria-live="polite"');
  expect(progress).toContain("Cancelar");
  const ready = renderToStaticMarkup(createElement(ExportDeliveryCard, { ...props, file }));
  expect(ready).toContain("123,456 KB");
  expect(ready).toContain("4,5 s");
  expect(ready).toContain("512×512");
  expect(ready).toContain("!som");
  expect(ready).toContain("!sticker");
  expect(ready).toContain('download="quadcut.mp4"');
});

it("inicia a cópia e a partilha no mesmo gesto mesmo com clipboard assíncrono", async () => {
  const pending = Promise.withResolvers<void>();
  const writeText = vi.fn(() => pending.promise);
  const share = vi.fn();
  const download = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText }, share, canShare: () => true });
  const delivery = shareStickerVideo(file, "!som", download);
  expect(writeText).toHaveBeenCalledWith("!som");
  expect(share).toHaveBeenCalledWith({ files: [file], text: "!som" });
  expect(writeText).toHaveBeenCalledBefore(share);
  pending.resolve();
  expect(await delivery).toEqual({ action: "shared", copied: true });
  expect(download).not.toHaveBeenCalled();
});

it("permite compartilhar mesmo sem permissão de cópia", async () => {
  const share = vi.fn();
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) },
    share, canShare: () => true,
  });
  expect(await shareStickerVideo(file, "/f", vi.fn())).toEqual({ action: "shared", copied: false });
  expect(share).toHaveBeenCalledWith({ files: [file], text: "/f" });
});

it("oferece download limpo quando compartilhar arquivos não é possível", async () => {
  const download = vi.fn();
  vi.stubGlobal("navigator", { canShare: () => false, share: vi.fn() });
  expect(await shareStickerVideo(file, "!meu", download)).toEqual({ action: "downloaded", copied: false });
  expect(download).toHaveBeenCalledOnce();
});

it("respeita o cancelamento do compartilhamento sem iniciar um download", async () => {
  const download = vi.fn();
  const share = vi.fn().mockRejectedValue(new DOMException("Cancelado", "AbortError"));
  vi.stubGlobal("navigator", { canShare: () => true, share });
  expect(await shareStickerVideo(file, "!som", download)).toEqual({ action: "cancelled", copied: false });
  expect(download).not.toHaveBeenCalled();
});
