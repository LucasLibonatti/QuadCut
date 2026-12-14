import { afterEach, expect, it, vi } from "vitest";
import { defaults, readPreferences, savePreferences } from "@/lib/video/preferences";

afterEach(() => vi.unstubAllGlobals());

it("continua em memória com armazenamento privado ou corrompido", () => {
  vi.stubGlobal("localStorage", { getItem: () => "not-json", setItem: () => { throw new Error(); } });
  expect(readPreferences()).toEqual(defaults);
  expect(() => savePreferences(defaults)).not.toThrow();
});

it("limita as preferências a uma chave sem mídia nem URL", () => {
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { setItem, getItem: () => setItem.mock.calls[0]?.[1] });
  const prefs = { ...defaults, termsAcceptedVersion: 1, botCommand: "https://x.com/a", rawUrl: "https://tiktok.com/b" };
  savePreferences(prefs);
  const expected = { ...defaults, termsAcceptedVersion: 1 };
  expect(setItem).toHaveBeenCalledWith("quadcut_prefs_v1", JSON.stringify(expected));
  expect(readPreferences()).toEqual(expected);
});
