import type { SocialPlatform } from "@/types/contracts";

export const SUPPORTED_PLATFORM_HOSTS = {
  tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
  x: ["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com", "t.co"],
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  instagram: ["instagram.com", "www.instagram.com", "instagr.am"],
  kwai: ["kwai.com", "www.kwai.com", "s.kwai.app", "m.kwai.com"],
  reddit: ["reddit.com", "www.reddit.com", "old.reddit.com", "v.redd.it", "redd.it"],
} satisfies Record<SocialPlatform, string[]>;

const platformByHost = new Map<string, SocialPlatform>();
for (const platform of Object.keys(SUPPORTED_PLATFORM_HOSTS) as SocialPlatform[]) {
  for (const host of SUPPORTED_PLATFORM_HOSTS[platform]) platformByHost.set(host, platform);
}

export function extractCleanSocialUrl(text: string): { url: string; platform: SocialPlatform } | null {
  const match = text.match(/https:\/\/[^\s"'<>“”‘’]+/i);
  if (!match) return null;
  const candidate = match[0].replace(/[.,;!?)\]}…]+$/u, "");
  if (
    candidate.length > 2048 ||
    /[\\\x00-\x1f\x7f]|%(?:25)*(?:0[\da-f]|1[\da-f]|7f)/i.test(candidate) ||
    !/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(candidate)
  ) return null;

  try {
    const parsed = new URL(candidate);
    const platform = platformByHost.get(parsed.hostname);
    if (!platform || parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) {
      return null;
    }
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (/^(?:igsh(?:id)?|si|s|t|fbclid|gclid|utm_.*)$/i.test(key)) parsed.searchParams.delete(key);
    }
    return parsed.href.length <= 2048 ? { url: parsed.href, platform } : null;
  } catch {
    return null;
  }
}
