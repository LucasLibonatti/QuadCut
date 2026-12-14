import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseEnv } from "node:util";
import { hashes } from "./sync-ffmpeg-core.mjs";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const read = file => readFileSync(file, "utf8");
const json = file => JSON.parse(read(file));
const contains = (text, ...items) => items.every(item => text.includes(item));

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = dir + "/" + entry.name;
    if (entry.isDirectory()) return files(path);
    if (!entry.isFile()) throw new Error();
    return path;
  });
}

let total = 0;
let passed = 0;
function check(label, predicate) {
  // Nunca imprima o valor inspecionado, o conteúdo de arquivos ou o erro do parser.
  let valid = false;
  try { valid = Boolean(predicate()); } catch { /* falha fechada */ }
  if (valid) passed++;
  console.log(String(++total).padStart(2, "0"), valid ? "OK" : "FALHA", label);
}

const secretKeys = ["RAPIDAPI_KEY", "TURNSTILE_SECRET_KEY", "STREAM_SIGNING_SECRET"];
const publicSecret = /NEXT_PUBLIC_(?:RAPIDAPI|TURNSTILE_SECRET|STREAM_SIGNING_SECRET)/i;
const literalSecret = /(?:x-rapidapi-key|rapidapi_key|turnstile_secret_key|stream_signing_secret)["'\x60]?\s*[:=]\s*["'\x60][^"'\x60$\r\n]+["'\x60]|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bsk-[\w-]{12,}/i;
function secretScan(authored, artifacts) {
  const secrets = new Set();
  const envs = [process.env, ...readdirSync(".")
    .filter(name => /^\.env(?:\.|$)/.test(name) && name !== ".env.example")
    .map(name => parseEnv(read(name)))];
  for (const env of envs) {
    if (Object.keys(env).some(name => publicSecret.test(name))) return false;
    for (const key of secretKeys) {
      const value = env[key]?.trim();
      if (value) secrets.add(value);
    }
  }
  for (const file of [...authored, ...artifacts]) {
    const bytes = readFileSync(file);
    for (const value of secrets) {
      // Para segredos curtos, evite confundir substrings comuns de bibliotecas com literais.
      if (value.length >= 8 ? bytes.includes(value) : bytes.includes(JSON.stringify(value))) return false;
    }
    if (/\.(?:woff2?|wasm|png|ico|jpe?g|webp)$/i.test(file)) continue;
    const text = bytes.toString("utf8");
    if (publicSecret.test(text) || literalSecret.test(text)) return false;
    if (file.startsWith("src/") && /\bsk-[\w-]+/.test(text)) return false;
    if (secretKeys.some(key => text.includes(key)) &&
        (!file.startsWith("src/") || !/^\s*import\s+["']server-only["']/m.test(text))) return false;
  }
  return true;
}

function securityHeaders() {
  // Valide os valores efetivamente compilados pelo Next em produção.
  const rules = json(".next/routes-manifest.json").headers;
  const global = rules.find(rule => rule.source === "/(.*)");
  const headers = new Headers(global.headers.map(({ key, value }) => [key, value]));
  const directives = new Set(headers.get("content-security-policy").split(";").map(value => value.trim()));
  return [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com",
    "worker-src 'self' blob:", "frame-src https://challenges.cloudflare.com", "frame-ancestors 'none'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "upgrade-insecure-requests",
    "media-src 'self' blob: https:", "connect-src 'self' blob: https://challenges.cloudflare.com https:",
    "img-src 'self' data: blob:", "style-src 'self' 'unsafe-inline'",
  ].every(d => directives.has(d)) &&
    headers.get("x-content-type-options") === "nosniff" &&
    headers.get("x-frame-options") === "DENY" &&
    headers.get("referrer-policy") === "no-referrer" &&
    headers.get("strict-transport-security") === "max-age=63072000; includeSubDomains; preload" &&
    headers.get("permissions-policy") === "camera=(), microphone=(), geolocation=(), payment=(), usb=()" &&
    !rules.some(rule => rule.headers.some(h => h.key.toLowerCase() === "cross-origin-embedder-policy"));
}

const pinned = version => /^\d+\.\d+\.\d+$/.test(version);
const atLeast = (actual, minimum) => pinned(actual) && actual.localeCompare(minimum, "en", { numeric: true }) >= 0;

function packagesMatch(pkg) {
  const lock = json("package-lock.json");
  const root = lock.packages[""];
  const runtime = ["@ffmpeg/ffmpeg", "@ffmpeg/util", "next", "react", "react-dom"];
  if (lock.lockfileVersion !== 3 || !isDeepStrictEqual(Object.keys(pkg.dependencies).sort(), runtime) ||
      !pkg.devDependencies["@ffmpeg/core"] || !isDeepStrictEqual(root.engines, pkg.engines)) return false;
  for (const field of ["dependencies", "devDependencies"]) {
    if (!isDeepStrictEqual(pkg[field], root[field])) return false;
    for (const [name, version] of Object.entries(pkg[field])) {
      const path = "node_modules/" + name;
      if (!pinned(version) || lock.packages[path].version !== version ||
          json(path + "/package.json").version !== version) return false;
    }
  }
  return Object.entries(lock.packages).every(([path, dep]) => !path || dep.inBundle ||
    (dep.resolved?.startsWith("https://registry.npmjs.org/") && /^sha512-[A-Za-z0-9+/]+=*$/.test(dep.integrity)));
}

function hostileTests() {
  const tests = ["ssrf-guard", "hmac-ticket", "csrf-logger", "schemas", "extract", "media-stream", "remote-media", "social-url-parser"]
    .map(name => "tests/" + name + ".test.ts");
  if (!tests.every(existsSync) || !contains(read("tests/ffmpeg.integration.mjs"), "hasAudio: false", "corrompida")) return false;
  const reportFile = join(tmpdir(), "quadcut-vitest-audit-" + process.pid + ".json");
  try {
    const child = spawnSync(process.execPath, [
      "node_modules/vitest/vitest.mjs", "run", ...tests, "--reporter=json", "--outputFile=" + reportFile,
    ], {
      encoding: "utf8", windowsHide: true, timeout: 90_000, env: { ...process.env, NODE_ENV: "test" },
    });
    if (child.status !== 0 || !existsSync(reportFile)) return false;
    const result = JSON.parse(read(reportFile));
    return result.success && result.numPassedTests === result.numTotalTests &&
      tests.every(test => result.testResults.some(suite =>
        suite.name.replaceAll("\\", "/").endsWith(test) && suite.assertionResults.length > 0));
  } finally {
    try { if (existsSync(reportFile)) unlinkSync(reportFile); } catch { /* limpeza opcional */ }
  }
}

function audit() {
  const pkg = json("package.json");
  const config = read("next.config.ts");
  const proxy = read("src/proxy.ts");
  const source = files("src");
  const publicFiles = files("public");
  const built = existsSync(".next/static") ? files(".next/static") : [];
  const configFiles = ["next.config.ts", "tsconfig.json", "package.json", "vercel.json"];
  const appCode = source.filter(file => /\.(?:[cm]?[jt]sx?|css)$/.test(file));
  const appText = [...appCode, ...configFiles].map(read).join("\n");
  const extract = read("src/app/api/extract/route.ts");
  const stream = read("src/app/api/media/stream/route.ts");
  const providers = read("src/server/extractors/index.ts");
  const schemas = read("src/lib/validation/schemas.ts");
  const engine = read("src/lib/video/ffmpeg-engine.ts");
  const security = name => read("src/lib/security/" + name + ".ts");

  check("SSRF, redirects manuais e autenticação HMAC", () =>
    contains(security("ssrf-guard"), "ALLOWED_MEDIA_CDN_SUFFIXES", "MAX_REDIRECTS = 3",
      "assertAllowedMediaCdnUrl(current)", 'redirect: "manual"') &&
    contains(security("hmac-ticket"), "crypto.subtle.sign", '"HMAC"', '"SHA-256"', "ticket.exp <= now") &&
    contains(extract, "assertAllowedMediaCdnUrl(media.mediaUrl)", "await signStreamTicket(") &&
    /await verifyStreamTicket\([\s\S]+await fetchSafeMediaStream\(/.test(stream));

  check("CSRF antes da extração", () =>
    contains(security("csrf"), "APP_ORIGIN", "origin", "referer", "sec-fetch-site", "same-origin", "application/json") &&
    /if \(!validateCsrf\(request\)\) throw [\s\S]+await extractVideo\(/.test(extract));

  check("CSP de produção, nonce e cabeçalhos HTTP", () =>
    contains(config, "contentSecurityPolicy()", "Content-Security-Policy") &&
    contains(proxy, "crypto.randomUUID()", "contentSecurityPolicy(", "Content-Security-Policy") &&
    contains(security("policy"), "'wasm-unsafe-eval'", "'nonce-") &&
    !/require-corp/i.test(appText) && securityHeaders());

  check("Exclusão de configurações locais e credenciais", () => {
    const rules = new Set(read(".gitignore").split(/\r?\n/).map(line => line.trim()));
    const example = parseEnv(read(".env.example"));
    return [".env*", "!.env.example", ".claude/", ".cursor/", ".codex/", ".mcp.json", "mcp.json",
      "*.key", "*.pem", "secrets/"].every(rule => rules.has(rule)) &&
      !Object.keys(example).some(name => publicSecret.test(name)) &&
      !example.RAPIDAPI_KEY && !example.STREAM_SIGNING_SECRET &&
      (!example.TURNSTILE_SECRET_KEY || example.TURNSTILE_SECRET_KEY === "1x0000000000000000000000000000000AA") &&
      !publicFiles.some(file => /(?:^|\/)(?:\.env|\.git|\.mcp|\.codex|\.cursor|\.claude|secrets\/)|\.(?:pem|key)$/i.test(file));
  });

  check("Isolamento de segredos no código e nos arquivos públicos", () =>
    secretScan([...source, ...configFiles], [...built, ...publicFiles]));

  check("Build de produção sem mapas públicos", () =>
    existsSync(".next/BUILD_ID") && built.some(path => path.endsWith(".js")) &&
    /productionBrowserSourceMaps\s*:\s*false\b/.test(config) &&
    json(".next/required-server-files.json").config.productionBrowserSourceMaps === false &&
    ![...built, ...publicFiles].some(path => /\.map$/i.test(path) ||
      (/\.(?:m?js|css)$/.test(path) && /sourceMappingURL\s*=\s*data:/i.test(read(path)))));

  check("Código próprio sem HTML inseguro, eval ou URLs executáveis", () =>
    source.every(file => !read(file).includes("dangerouslySetInnerHTML")) &&
    !/\beval\s*\(|\bjavascript\s*:/i.test(appText));

  check("Logs JSON com campos restritos e sem dados de conexão", () =>
    contains(security("logger"), "JSON.stringify(", "slice(0, 120)", "\\x00-\\x1f") &&
    !/clientIp|rawUrl|userAgent|x-forwarded-for|\.\.\.log/i.test(security("logger")) &&
    appCode.every(path => path.endsWith("/security/logger.ts") || !/\bconsole\s*\./.test(read(path))));

  check("Cinco pacotes de runtime, versões e integridade do lockfile", () => packagesMatch(pkg));

  check("Versões mínimas de Node, Next.js e React", () => {
    const minNode = /^>=(\d+\.\d+\.\d+) <25$/.exec(pkg.engines.node)?.[1];
    return minNode && atLeast(minNode, "24.21.0") && atLeast(process.versions.node, minNode) &&
      process.versions.node.startsWith("24.") && atLeast(pkg.dependencies.next, "16.5.1") &&
      atLeast(pkg.dependencies.react, "19.3.1") && pkg.dependencies.react === pkg.dependencies["react-dom"];
  });

  check("Turnstile no servidor e proteção da cota", () =>
    contains(read("src/server/extractors/turnstile.ts"), "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      "body.success === true", "body.hostname === hostname", "AbortSignal.timeout(4_000)") &&
    contains(providers, 'NODE_ENV !== "production"', "EXTRACTOR_CIRCUIT_FORCE_OPEN", "isCircuitOpen()") &&
    /await verifyTurnstile\([\s\S]+await provider\.extract\(/.test(providers) &&
    contains(read("src/server/extractors/rapidapi-adapter.ts"), "x-ratelimit-requests", "QUOTA_RESERVE_FLOOR", "429"));

  check("Respostas de erro tipadas sem stack de execução", () =>
    contains(schemas, "ApiErrorEnvelope", "suggestLocalFallback", "messages[code]") &&
    [extract, stream].every(route => route.includes("return apiError(") && !/\.stack\b|error\.message/.test(route)));

  check("Parâmetros numéricos validados e argumentos FFmpeg em array", () =>
    contains(schemas, "Number.isFinite", "Number.isSafeInteger", "Math.min(10,", "n % 2") &&
    contains(engine, "validateClip(startSec, durationSec, crop)", "args: string[]", "ffmpeg.exec(args)",
      '"-protocol_whitelist", "file"', '"-format_whitelist"'));

  check("CORS fechado e bloqueio de dotfiles", () =>
    !/access-control-allow-origin[\s\S]{0,40}["']\*["']/i.test(appText) &&
    contains(proxy, "decodeURIComponent(", 'segment.startsWith(".")', "status: 404"));

  check("Testes hostis de rotas, tokens, links e streaming", hostileTests);

  check("Remoção de metadados e compatibilidade do MP4", () =>
    contains(engine, '"-map_metadata", "-1"', '"-fflags", "+bitexact"', '"-movflags", "+faststart"',
      '"-pix_fmt", "yuv420p"', '"-map", "0:a:0?"', '"-an"', "ffmpeg.deleteFile(input)", "ffmpeg.deleteFile(output)") &&
    appText.includes("URL.revokeObjectURL("));

  check("Limite de 35 MiB no Edge e no navegador", () =>
    /MAX_STREAM_VIDEO_BYTES\s*=\s*36700160\b/.test(schemas.replaceAll("_", "_").replace(/(?<=\d)_(?=\d)/g, "")) &&
    contains(stream, 'runtime = "edge"', "length > limit", "new TransformStream", "bytes += chunk.byteLength",
      "bytes > limit", "sink.error(", "abort()") &&
    contains(read("src/lib/video/remote-media.ts"), "bytes > MAX_STREAM_VIDEO_BYTES", "reader.cancel()"));

  check("Core single-thread local com SHA-256 verificado", () =>
    contains(engine, 'location.origin + "/ffmpeg/"', 'base + "ffmpeg-core.js"', 'base + "ffmpeg-core.wasm"') &&
    !/unpkg\.com|cdn\.jsdelivr\.net/.test(engine + read("public/ffmpeg/const.js") + read("public/ffmpeg/worker.js")) &&
    ["ffmpeg-core.js", "ffmpeg-core.wasm"].every(name =>
      createHash("sha256").update(readFileSync("public/ffmpeg/" + name)).digest("hex") === hashes[name]));
}

try {
  audit();
} catch {
  console.error("Não foi possível ler os arquivos do projeto ou do build.");
  process.exitCode = 1;
}
console.log(passed + "/18 controles locais aprovados.");
if (passed !== 18 || total !== 18) process.exitCode = 1;
console.log("No deploy, confirme o limite de requisições no WAF, a cota do provedor e as credenciais reais.");
