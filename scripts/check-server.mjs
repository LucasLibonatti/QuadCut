// Executar apenas contra uma instância local de QA.
import assert from "node:assert/strict";
const mock = process.argv.includes("--mock");
const base = mock ? "http://localhost:3000" : "http://localhost:3100";
const origin = mock ? base : "https://quadcut.example";
const common = { "content-type": "application/json", origin, "sec-fetch-site": "same-origin" };
const input = { url: "https://x.com/user/status/123", turnstileToken: "mock-local-only" };

async function check(path, status, init = {}, code) {
  const response = await fetch(base + path, { ...init, redirect: "manual", signal: AbortSignal.timeout(90000) });
  const text = await response.text();
  assert.equal(response.status, status, path + " " + (init.method || "GET"));
  assert.notEqual(response.headers.get("access-control-allow-origin"), "*");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.notEqual(response.headers.get("cross-origin-embedder-policy"), "require-corp");
  if (code) assert.equal(JSON.parse(text).code, code);
  console.log(init.method || "GET", path, status, code ?? "");
  return { text, headers: response.headers };
}

function post(data, status, code, extra = {}) {
  return check("/api/extract", status, {
    method: "POST", headers: { ...common, ...extra }, body: JSON.stringify(data),
  }, code);
}

const { headers, text } = await check("/", 200);
const csp = headers.get("content-security-policy");
const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
assert.ok(nonce && text.includes('nonce="' + nonce + '"'));
assert.ok(csp.includes("'wasm-unsafe-eval'") && csp.includes("https://challenges.cloudflare.com"));
assert.ok(!csp.split(";").find(d => d.includes("script-src")).includes("'unsafe-inline'"));
if (!mock) assert.ok(!csp.includes("'unsafe-eval'"));
assert.ok(text.includes("Escolher vídeo da galeria"));
assert.ok(!text.includes("ffmpeg-core.wasm"));

for (const path of ["/termos", "/privacidade", "/dmca", "/api/health", "/manifest.webmanifest", "/sw.js"]) {
  const result = await check(path, 200);
  if (path === "/manifest.webmanifest") assert.equal(JSON.parse(result.text).share_target.method, "GET");
}
await check("/.env", 404);
await check("/api/extract", 405);
await check("/api/extract", 405, { method: "PUT" });
await post(input, 403, "CSRF_REJECTED", { origin: "https://attacker.example" });
await post({ ...input, turnstileToken: "fake" }, 403, "TURNSTILE_FAILED");
await post({ ...input, url: "x".repeat(100000) }, 413, "INVALID_INPUT");
await post({ ...input, url: "https://x.com/a%0D%0Aforged" }, 400, "INVALID_INPUT");
await check("/api/media/stream?token=invalido", 401, {}, "STREAM_TICKET_INVALID");
if (mock) {
  await post(input, 200);
  await post({ ...input, url: "https://x.com/private" }, 403, "PRIVATE_OR_RESTRICTED_MEDIA");
  await post({ ...input, url: "https://x.com/quota" }, 503, "QUOTA_CIRCUIT_OPEN");
  await post({ ...input, url: "https://x.com/oversize" }, 413, "VIDEO_TOO_LARGE");
} else {
  await check("/api/mock-video", 404);
  await post(input, 503, "QUOTA_CIRCUIT_OPEN");
}
