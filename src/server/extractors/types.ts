import type { SocialPlatform } from "@/types/contracts";

export interface RawExtractedVideo {
  platform: SocialPlatform;
  mediaUrl: string;
  mimeType: string;
  title?: string;
  durationSec?: number;
  contentLengthBytes?: number;
  quotaRemaining?: number;
}

export interface SocialExtractorProvider {
  readonly name: string;
  extract(cleanUrl: string, platform: SocialPlatform, signal: AbortSignal): Promise<RawExtractedVideo>;
}
