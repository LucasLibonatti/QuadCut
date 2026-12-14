import StudioShell from "@/components/studio/StudioShell";
import { isCircuitOpen, isMock } from "@/server/extractors";

export default function Home() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  return <StudioShell mock={isMock()} localOnly={isCircuitOpen()} turnstileSiteKey={siteKey} />;
}
