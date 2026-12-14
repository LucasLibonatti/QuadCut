import { extractCleanSocialUrl } from "./social-url-parser";

export function readSharedLink(location: Pick<Location, "search">, history: Pick<History, "replaceState">) {
  const params = new URLSearchParams(location.search);
  const keys = ["url", "text", "title"];
  if (!keys.some(key => params.has(key))) return null;

  history.replaceState({}, "", "/");
  for (const key of keys) {
    const clean = extractCleanSocialUrl(params.get(key) ?? "");
    if (clean) return clean.url;
  }
  return null;
}
