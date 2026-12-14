import type { LocalUserPrefsV1 } from "@/types/contracts";

const key = "quadcut_prefs_v1";

export const defaults: LocalUserPrefsV1 = {
  termsAcceptedVersion: 0,
  botCommand: "!som",
  budgetProfile: "standard_800kb",
};

export function readPreferences(): LocalUserPrefsV1 {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "{}");
    const command = raw.botCommand;
    return {
      botCommand: typeof command === "string" && command.length <= 32 &&
        command.trim() && !/[\x00-\x1f\x7f]|https?:\/\//i.test(command) ? command.trim() : "!som",
      termsAcceptedVersion: raw.termsAcceptedVersion === 1 ? 1 : 0,
      budgetProfile: raw.budgetProfile === "strict_480kb" ? raw.budgetProfile : "standard_800kb",
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs: LocalUserPrefsV1) {
  try {
    const { termsAcceptedVersion, botCommand, budgetProfile } = prefs;
    const clean = botCommand.trim().slice(0, 32);
    localStorage.setItem(key, JSON.stringify({
      termsAcceptedVersion,
      botCommand: clean && !/[\x00-\x1f\x7f]|https?:\/\//i.test(clean) ? clean : "!som",
      budgetProfile,
    }));
  } catch {
    // Uma sessão sem armazenamento persistente continua funcional.
  }
}
