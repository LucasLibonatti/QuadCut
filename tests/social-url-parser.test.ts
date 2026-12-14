import { describe, expect, it } from "vitest";
import { extractCleanSocialUrl } from "@/lib/url/social-url-parser";

describe("Normalização de links públicos", () => {
  it.each([
    ["74 mil curtidas 😂 https://vm.tiktok.com/ZMkAbCdEf/ #humor", "tiktok", "https://vm.tiktok.com/ZMkAbCdEf/"],
    ["olha https://x.com/alguem/status/123?s=46&t=abc.", "x", "https://x.com/alguem/status/123"],
    ["(https://twitter.com/fulano/status/42?utm_source=app)!", "x", "https://twitter.com/fulano/status/42"],
    ["https://t.co/4b2H", "x", "https://t.co/4b2H"],
    ["https://youtube.com/shorts/abc123?si=abc", "youtube", "https://youtube.com/shorts/abc123"],
    ['Veja "https://www.youtube.com/watch?si=abc&v=id_123&t=2"', "youtube", "https://www.youtube.com/watch?v=id_123"],
    ["https://youtu.be/xyz https://x.com/status/2", "youtube", "https://youtu.be/xyz"],
    ["Veja https://www.instagram.com/reel/q/?igsh=abc==", "instagram", "https://www.instagram.com/reel/q/"],
    ["[https://s.kwai.app/s/q1234]", "kwai", "https://s.kwai.app/s/q1234"],
    ["https://old.reddit.com/r/example/comments/abc/#frag", "reddit", "https://old.reddit.com/r/example/comments/abc/"],
    ["https://v.redd.it/abc,", "reddit", "https://v.redd.it/abc"],
  ])("%s", (input, platform, url) => {
    expect(extractCleanSocialUrl(input)).toEqual({ platform, url });
  });

  it.each([
    "http://x.com/status/2", "javascript:alert(1)", "file:///etc/passwd",
    "https://user:pass@x.com/a", "https://@x.com/a", "https://x.com.evil.example/a",
    "https://not-tiktok.com/v", "https://x.com:8080/status/2", "https://169.254.169.254/a",
    "https://x.com/status/1%0D%0aheader", "https://x.com/a%250a", "https://x.com./a",
    "https://tiktok.com\\@example.net/a", "https://x.com/" + "a".repeat(2048),
  ])("rejeita entrada não permitida %#", (value) => {
    expect(extractCleanSocialUrl(value)).toBeNull();
  });
});
