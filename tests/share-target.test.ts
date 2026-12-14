import { expect, it, vi } from "vitest";
import { readSharedLink } from "@/lib/url/share-target";

it.each([
  [{ title: "Vídeo!", text: "Achei https://x.com/a/status/1?s=10" }, "https://x.com/a/status/1"],
  [{ url: "https://youtu.be/abc", text: "https://v.redd.it/t" }, "https://youtu.be/abc"],
  [{ url: "https://example.org", text: "teste https://vm.tiktok.com/abc/" }, "https://vm.tiktok.com/abc/"],
  [{ title: "sem URL", url: "file:///tmp" }, null],
] as const)("extrai um link seguro e elimina dados do histórico %#", (fields, expected) => {
  const replaceState = vi.fn();
  expect(readSharedLink({ search: new URLSearchParams(Object.entries(fields)).toString() }, { replaceState })).toBe(expected);
  expect(replaceState).toHaveBeenCalledWith({}, "", "/");
});

it("não altera histórico sem compartilhamento", () => {
  const replaceState = vi.fn();
  expect(readSharedLink({ search: "?foo" }, { replaceState })).toBeNull();
  expect(replaceState).not.toHaveBeenCalled();
});
