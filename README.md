# QuadCut — Estúdio Web 1:1 de Corte de Vídeo com Áudio

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square)](https://nextjs.org/)
[![FFmpeg.wasm](https://img.shields.io/badge/FFmpeg.wasm-Client--Side-10B981?style=flat-square)](https://ffmpegwasm.netlify.app/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square)](https://www.typescriptlang.org/)

O **QuadCut** é um estúdio web *mobile-first*, *stateless* e focado em privacidade para enquadrar vídeos no formato **1:1 (512×512)** com corte de precisão em décimos de segundo (`0,1s`) e áudio sincronizado. Projetado para criadores de conteúdo e usuários que precisam gerar clipes quadrados leves ou figurinhas animadas com som sem distorção, sem marcas d'água e sem enviar vídeos pessoais para servidores de terceiros, todo o processamento acontece localmente na memória do navegador via WebAssembly.

> **Como testar localmente:** com `EXTRACTOR_PROVIDER=mock` no `.env`, a edição de vídeos locais da galeria (`MP4`, `MOV`, `WebM`, `MKV`) funciona 100% offline e a aba de links utiliza um vídeo sintético local de demonstração, sem necessidade de chaves externas.

---

## Preview Visual

| 01 · Ingestão (Link ou Galeria) | 02 · Enquadramento 1:1 e Corte (`0,1s`) | 03 · Corte Pronto e Envio |
| :---: | :---: | :---: |
| ![Etapa 1: seleção de vídeo local ou link](./docs/screenshots/01-ingestao.png) | ![Etapa 2: enquadramento óptico 1:1 e timeline](./docs/screenshots/02-enquadramento-corte.png) | ![Etapa 3: vídeo 512x512 pronto para envio e download](./docs/screenshots/03-envio.png) |

---

## Funcionalidades Principais

- **Fluxo completo em 3 etapas sem cadastro:** importe um vídeo da galeria do dispositivo (`MP4`, `MOV`, `WebM`, `MKV`) ou cole um link público (com extração automática da URL mesmo em meio a texto copiado) e comece a editar imediatamente.
- **Enquadramento óptico 1:1 com zoom tátil:** arraste o vídeo livremente dentro da moldura quadrada `1:1` e ajuste o zoom de `1.0×` a `2.5×` sem cortar o foco principal nem espremer vídeos `9:16` ou `16:9`.
- **Linha do tempo de precisão (`0,1s`):** selecione início e fim com precisão de décimos de segundo para remover telas finais indesejadas e manter o clipe dentro dos limites de tamanho (`< 800 KB` ou `< 480 KB`).
- **Processamento local com normalização de HDR e limpeza de metadados:** vídeos gravados em iPhones (`.MOV` 10-bit HDR / Dolby Vision / HLG) são convertidos automaticamente para `H.264 Baseline (yuv420p) + AAC`, mantendo compatibilidade universal e removendo metadados EXIF/GPS do arquivo final.
- **Entrega rápida e PWA instalável:** compartilhe direto pelo navegador (Web Share API) com cópia automática do comando configurável, instale como PWA com suporte a **Android Web Share Target** e navegue em interface de alto contraste (WCAG 2.2 AA, alvos de toque $\ge 48\times 48\text{px}$).

---

## Arquitetura & Decisões Técnicas

```mermaid
flowchart LR
    U["Navegador (Next.js 16 + React 19 + FFmpeg.wasm)"] -->|"Vídeos locais (100% na RAM)"| WASM["FFmpeg.wasm Single-Thread"]
    U -->|"POST /api/extract (CSRF + Turnstile)"| EXT["API Extract (Node Runtime)"]
    EXT -->|"Adapter Pattern (RapidAPI / Mock)"| API["Provedor Externo (Opcional)"]
    EXT -->|"Ticket HMAC-SHA256"| U
    U -->|"GET /api/media/stream?token=..."| EDGE["Edge Streaming Proxy (SSRF Guard + Limite 35 MiB)"]
    EDGE -->|"Stream validado (no-store)"| WASM
```

### Stack Principal

| Camada | Tecnologias |
| :--- | :--- |
| **Framework & UI** | Next.js 16 (App Router), React 19, TypeScript (`strict`), Tailwind CSS v4, fontes locais (`Syne`, `Plus Jakarta Sans`, `JetBrains Mono`) |
| **Processamento de Vídeo** | `@ffmpeg/ffmpeg`, `@ffmpeg/util` e `@ffmpeg/core` (núcleo Single-Thread *self-hosted* via `npm run sync:ffmpeg`) |
| **Segurança & Edge** | Cloudflare Turnstile (validação *server-side*), Web Crypto API (`HMAC-SHA256`), Vercel Edge Runtime, guarda anti-SSRF |
| **Testes & Auditoria** | Vitest 5 (180 testes unitários + 3 testes reais de integração WebAssembly) e auditor automatizado (`scripts/verify-security-build.mjs`) |

### Decisões de Arquitetura (Trade-offs)

- **FFmpeg.wasm Single-Thread no cliente vs. transcodificação em servidor:** rodar o FFmpeg localmente elimina custos de CPU/storage no backend, garante privacidade total (vídeos locais nunca saem do aparelho) e evita a dependência de `SharedArrayBuffer`/COOP-COEP estrito no Safari do iOS e na WebView do WhatsApp. O trade-off é depender da RAM do dispositivo do usuário, mitigado pela limpeza explícita do `MEMFS` e revogação de `ObjectURLs` após cada exportação.
- **Minimalismo radical (5 dependências de runtime):** o bundle de produção utiliza exclusivamente `next`, `react`, `react-dom`, `@ffmpeg/ffmpeg` e `@ffmpeg/util` — sem bibliotecas externas de validação, animação ou ícones — reduzindo superfície de ataque, tamanho de bundle e manutenção.
- **Edge Streaming Proxy assinado (`HMAC-SHA256`) + Circuit Breaker:** quando links externos estão ativos e a CDN bloqueia CORS, o download passa por `/api/media/stream` em Edge Runtime com ticket assinado, validação anti-SSRF a cada redirecionamento e corte rígido em `35 MiB`. Se a cota externa acabar ou o circuito abrir (`EXTRACTOR_CIRCUIT_FORCE_OPEN=true`), a edição via galeria local continua 100% operacional.
- **Arquitetura *Zero-Database* e conformidade LGPD:** sem contas, sem banco de dados e sem histórico no servidor. Todo MP4 gerado remove EXIF/GPS (`-map_metadata -1 -fflags +bitexact`) e a aplicação inclui páginas dedicadas de `/termos`, `/privacidade` e `/dmca`.

---

## Segurança, Privacidade & Qualidade

- **Hardening HTTP (`next.config.ts`):** `Content-Security-Policy` centralizada (`src/lib/security/policy.ts`), `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restritiva e `productionBrowserSourceMaps: false`.
- **Defesa em profundidade nas rotas de API:** validação CSRF (`validateCsrf`), proteção anti-bot via Cloudflare Turnstile, guarda anti-SSRF (`src/lib/security/ssrf-guard.ts`) com allowlist de CDNs e bloqueio de IPs privados/localhost, tickets temporários `HMAC-SHA256` (`hmac-ticket.ts`) e logs estruturados sanitizados (`logger.ts`).
- **Auditoria automatizada de pré-deploy (`npm run verify:security`):** executada no build da Vercel (`npm run build && npm run verify:security`), valida 18 controles de segurança antes de publicar.
- **Suíte de testes (Vitest):**
  - **180 testes unitários (`npm test`):** cobrem matemática de recorte 1:1 (`crop-calculator`), orçamento de bitrate (`bitrate-budget`), janela de corte (`trim-window`), parser de URLs (`social-url-parser`), `ssrf-guard`, `hmac-ticket`, `csrf-logger`, `schemas`, `extract`, `media-stream`, `remote-media`, `preferences`, `delivery`, `share-target` e `ffmpeg-engine`.
  - **3 testes reais de integração WebAssembly (`npm run test:wasm`):** executam o binário real do `FFmpeg.wasm` sobre vídeos com áudio, `.MOV` 10-bit HDR sem áudio e arquivos corrompidos.

---

## Como Executar Localmente

### Pré-requisitos

- **Node.js 24.x** (`>= 24.21.0 < 25`, definido em `.nvmrc` e `package.json`)

### Passo a passo

1. **Clone o repositório, instale as dependências e sincronize o FFmpeg.wasm:**
   ```bash
   git clone https://github.com/LucasLibonatti/QuadCut.git
   cd QuadCut
   npm ci
   npm run sync:ffmpeg
   ```

2. **Configure as variáveis de ambiente:**
   ```bash
   cp .env.example .env
   ```

   | Variável | Obrigatória | Padrão | Finalidade |
   | :--- | :---: | :---: | :--- |
   | `APP_ORIGIN` | Sim | `http://localhost:3000` | Origem canônica usada na validação CSRF (em produção, URL HTTPS sem barra final). |
   | `STREAM_SIGNING_SECRET` | Sim (prod) | — | Chave secreta (32+ bytes) para assinar tickets `HMAC-SHA256` do proxy de streaming. |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Sim (links) | Chave teste Cloudflare | Site Key pública do Cloudflare Turnstile no cliente. |
   | `TURNSTILE_SECRET_KEY` | Sim (links) | Chave teste Cloudflare | Secret Key *server-only* do Cloudflare Turnstile. |
   | `EXTRACTOR_PROVIDER` | Não | `mock` | Provedor de extração (`mock` em dev/testes; `rapidapi` em produção). |
   | `RAPIDAPI_KEY` / `RAPIDAPI_HOST` / `RAPIDAPI_ENDPOINT_URL` | Não (só links) | — | Credenciais do adaptador RapidAPI quando a leitura de links externos estiver habilitada. |
   | `RAPIDAPI_BODY_FORMAT` | Não | `json` | Formato da chamada ao provedor (`json`, `form` ou `query`). |
   | `QUOTA_RESERVE_FLOOR` | Não | `2` | Piso de reserva de cota antes de abrir o Circuit Breaker. |
   | `EXTRACTOR_CIRCUIT_FORCE_OPEN` | Não | `false` | Se `true`, desativa a aba de links externos e opera 100% em modo Galeria Local. |
   | `MAX_STREAM_VIDEO_BYTES` | Não | `36700160` (35 MiB) | Limite máximo de streaming no Edge Proxy (teto fixo no código: 35 MiB). |
   | `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL` | Sim (prod) | — | E-mail institucional exibido nas páginas `/termos`, `/privacidade` e `/dmca`. |

3. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000`.

### Scripts Disponíveis

| Script | Comando | Descrição |
| :--- | :--- | :--- |
| `dev` | `npm run dev` | Sincroniza o core do FFmpeg.wasm e inicia o Next.js em modo desenvolvimento. |
| `typecheck` | `npm run typecheck` | Executa checagem estrita de tipos TypeScript (`tsc --noEmit`). |
| `test` | `npm test` | Roda os 180 testes unitários com Vitest. |
| `test:wasm` | `npm run test:wasm` | Roda os testes reais de transcodificação no binário `FFmpeg.wasm`. |
| `build` | `npm run build` | Sincroniza o FFmpeg.wasm e gera o build otimizado de produção. |
| `verify:security` | `npm run verify:security` | Executa a auditoria automatizada dos 18 controles de segurança. |

---

## Estrutura do Projeto

```text
QuadCut/
├── docs/screenshots/      # Capturas de tela usadas na documentação
├── public/                # Service Worker (sw.js) e ícones PWA
├── scripts/               # sync-ffmpeg-core, verify-security-build, check-server e fixtures
├── src/
│   ├── app/               # App Router (Home, /termos, /privacidade, /dmca e rotas /api/*)
│   ├── components/        # Estúdio 1:1 (IngestPanel, OpticalViewport1x1, PrecisionTimeline, ExportDeliveryCard) e layout
│   ├── lib/               # Matemática de corte/bitrate, segurança (SSRF/HMAC/CSRF/CSP), parser de URL e FFmpeg engine
│   ├── server/extractors/ # Padrão Adaptador (RapidAPI, Mock) e verificação Turnstile
│   └── types/             # Contratos TypeScript da API e do estúdio
├── tests/                 # 180 testes unitários + testes reais de integração WebAssembly
├── .env.example           # Modelo de variáveis de ambiente
├── next.config.ts         # Headers de segurança HTTP e hardening de build
└── vercel.json            # Pipeline de build + verify:security e headers do Service Worker
```

---

## Autor

**Lucas Alexander Libonatti**

- GitHub: [github.com/LucasLibonatti](https://github.com/LucasLibonatti)
- LinkedIn: [linkedin.com/in/lucaslibonatti](https://linkedin.com/in/lucaslibonatti)
