# QuadCut — Estúdio Web 1:1 de Corte Rápido com Áudio

**QuadCut** é uma aplicação web *mobile-first*, *stateless* e focada em privacidade para enquadrar vídeos no formato **1:1 (512×512)** com recorte de precisão em décimos de segundo e áudio sincronizado — processando tudo diretamente na memória do navegador do usuário.

---

## O Problema que Soluciona

Criar figurinhas animadas com som para bots do WhatsApp ou clipes quadrados curtos a partir de vídeos do celular e de redes sociais (**TikTok, X, YouTube Shorts, Instagram Reels, Kwai e Reddit**) costuma gerar quatro problemas recorrentes:

1. **Enquadramento distorcido:** Vídeos verticais (`9:16`) ou horizontais (`16:9`) ficam cortados fora do centro ou espremidos quando convertidos automaticamente para `1:1`.
2. **Telas finais indesejadas e peso excessivo:** O encerramento promocional de redes como TikTok/Kwai entra na figurinha, e clipes acima de `6 segundos` estouram o limite de tamanho (`500 KB – 800 KB`) dos bots do WhatsApp.
3. **Incompatibilidade de vídeo HDR 10-bit:** Vídeos gravados em iPhones modernos (`.MOV` Dolby Vision / HLG 10-bit) frequentemente ficam com tela preta, cores estouradas ou sem som quando recortados por ferramentas simples.
4. **Risco de privacidade e sites poluídos:** Ferramentas gratuitas tradicionais exigem upload do vídeo pessoal para servidores terceiros, mantêm arquivos armazenados ou escondem o download atrás de anúncios enganosos.

### A Solução
O **QuadCut** condensa todo o fluxo em **uma única tela com 3 etapas** (sem cadastro, sem banco de dados e sem envio de vídeos da galeria para nenhum servidor):
- **Etapa 1 — Ingestão:** Cole um link público (com extração automática da URL mesmo em meio a frases copiadas) ou escolha um vídeo local da galeria (`MP4`, `MOV`, `WebM`, `MKV`).
- **Etapa 2 — Enquadramento Óptico 1:1 & Corte Fino:** Arraste o vídeo dentro da moldura quadrada `1:1`, ajuste o zoom (`1.0×` a `2.5×`) e corte início/fim em passos de `0,1s`.
- **Etapa 3 — Processamento Local & Envio:** O vídeo é transcodificado localmente via **FFmpeg.wasm**, sai pronto em `512×512`, `20 FPS`, `H.264 Baseline (yuv420p) + AAC`, leve (`< 800 KB` ou `< 480 KB`) e pode ser enviado direto para o WhatsApp via **Web Share API** já copiando o comando de som do bot (`!som`, `/f`, etc.).

---

## Como Foi Criado

O projeto foi concebido com uma metodologia estruturada de engenharia de produto: primeiro definindo requisitos, arquitetura stateless, sistema de design, matriz de segurança e conformidade jurídica (LGPD / Privacy by Design), e em seguida executando o desenvolvimento em ciclos iterativos assistidos por IA com validação automatizada em cada etapa.

### Decisões Técnicas e Arquitetura
* **Zero-Database & Client-Side Compute:** Não existe banco de dados, login ou armazenamento de vídeos em servidor. O motor **FFmpeg.wasm (núcleo Single-Thread)** roda na memória RAM local do dispositivo, garantindo estabilidade no Safari do iOS e na WebView do WhatsApp sem exigir `SharedArrayBuffer` nem quebrar políticas de segurança do navegador.
* **Normalização de Codecs & Zero-Trace:**
  * Converte automaticamente vídeos HDR 10-bit para `yuv420p` (`bt709`), aplica `-movflags +faststart` e trata vídeos mudos com mapeamento opcional (`-map 0:a:0?`) sem falhar.
  * Remove metadados EXIF, localização GPS e assinaturas de encoder (`-map_metadata -1 -fflags +bitexact`) em todo MP4 exportado.
  * Limpa o sistema de arquivos virtual (`MEMFS`) e revoga `ObjectURLs` ao final de cada operação para evitar travamentos de memória em celulares.
* **Edge Streaming Proxy Assinado & FinOps Circuit Breaker:**
  * Para links externos, o backend utiliza um **Padrão Adaptador** desacoplado (`RapidAPI` em produção / `Mock` em desenvolvimento) protegido por **Cloudflare Turnstile** server-side.
  * Quando a CDN da rede social bloqueia CORS no navegador, o download passa por um proxy em **Edge Runtime** autenticado por ticket temporário `HMAC-SHA256` (Web Crypto API), com validação anti-SSRF a cada redirecionamento e corte automático acima de `35 MB`.
  * Caso a cota gratuita da API externa seja atingida, um **Circuit Breaker** mantém o modo de edição via galeria local 100% operacional e ilimitado.
* **Minimalismo Radical (5 Dependências de Runtime):** O bundle de produção usa exclusivamente `next`, `react`, `react-dom`, `@ffmpeg/ffmpeg` e `@ffmpeg/util` — sem bibliotecas externas de validação, animação ou ícones.
* **Identidade Visual (*Tactile Darkroom Studio*) & PWA:** Interface escura de alto contraste (WCAG 2.2 AA, alvos de toque $\ge 48\times 48\text{px}$), fontes locais (`Syne`, `Plus Jakarta Sans`, `JetBrains Mono` tabular), PWA instalável com cache local do WebAssembly via Service Worker e suporte a **Android Web Share Target**.

### Segurança e Qualidade Automatizada
O projeto inclui uma suíte completa de testes e um auditor automatizado de pré-deploy (`npm run verify:security`) que verifica **18 controles de segurança**:
* Proteção contra **SSRF** (allowlist de CDNs, bloqueio de IPs privados/localhost e redirecionamento manual), **CSRF**, **XSS**, **Log Injection** e vazamento de segredos/source maps.
* **180 testes unitários** (`Vitest`) cobrindo matemática de recorte 1:1 par, cálculo dinâmico de bitrate, parser de links, SSRF guard, tickets HMAC e rotas de API.
* **3 testes reais de integração WebAssembly** (`npm run test:wasm`) executando o binário real do `FFmpeg.wasm` sobre vídeos com áudio, `.MOV` 10-bit HDR sem áudio e arquivos corrompidos.

---

## Stack Utilizada

* **Framework:** Next.js 16 (App Router) + React 19
* **Linguagem:** TypeScript (`strict: true`)
* **Estilização:** Tailwind CSS 4 + CSS Tokens nativos
* **Processamento de Vídeo:** `@ffmpeg/ffmpeg`, `@ffmpeg/util` e `@ffmpeg/core` (Single-Thread self-hosted)
* **Segurança & Infra:** Cloudflare Turnstile, Web Crypto API (`HMAC-SHA256`), Vercel Edge Runtime
* **Testes:** Vitest 5

---

## Como Rodar Localmente

### Pré-requisitos
* **Node.js 24.x** (`>= 24.21.0 < 25`)

### 1. Instalar dependências e sincronizar o WebAssembly
```bash
npm ci
npm run sync:ffmpeg
```

### 2. Configurar variáveis de ambiente
Copie o arquivo de exemplo:
```bash
cp .env.example .env
```
* **Modo demonstração (sem precisar de chaves externas):** mantenha `EXTRACTOR_PROVIDER=mock` no `.env`. O modo de galeria local funciona integralmente e a busca por link usa um vídeo sintético local.
* **Modo completo (links reais de redes sociais):** preencha `STREAM_SIGNING_SECRET`, as chaves do **Cloudflare Turnstile** (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`), configure `EXTRACTOR_PROVIDER=rapidapi` e informe `RAPIDAPI_KEY`, `RAPIDAPI_HOST`, `RAPIDAPI_ENDPOINT_URL` e `RAPIDAPI_BODY_FORMAT` (`json`, `form` ou `query`).

### 3. Iniciar em desenvolvimento
```bash
npm run dev
```
Acesse `http://localhost:3000`.

### 4. Comandos de Validação e Build
```bash
npm run typecheck        # Verificação estrita de tipos TypeScript
npm test                 # 180 testes unitários
npm run test:wasm        # Testes reais de transcodificação no FFmpeg.wasm
npm run build            # Build otimizado de produção (sem source maps públicos)
npm run verify:security  # Auditoria automatizada dos 18 controles de segurança
```
