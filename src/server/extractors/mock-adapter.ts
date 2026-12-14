import "server-only";
import { ApiError } from "@/lib/validation/schemas";
import type { SocialPlatform } from "@/types/contracts";
import type { RawExtractedVideo, SocialExtractorProvider } from "./types";

export class MockExtractorAdapter implements SocialExtractorProvider {
  readonly name = "mock";

  async extract(cleanUrl: string, platform: SocialPlatform, signal: AbortSignal): Promise<RawExtractedVideo> {
    signal.throwIfAborted();
    switch (new URL(cleanUrl).pathname.split("/")[1]) {
      case "private": throw new ApiError("PRIVATE_OR_RESTRICTED_MEDIA", 403);
      case "oversize": throw new ApiError("VIDEO_TOO_LARGE", 413);
      case "offline": throw new ApiError("UPSTREAM_UNAVAILABLE", 503);
      case "quota": throw new ApiError("QUOTA_CIRCUIT_OPEN", 503);
    }
    return {
      platform,
      mediaUrl: "/api/mock-video",
      mimeType: "video/mp4",
      title: "Vídeo de demonstração",
    };
  }
}
