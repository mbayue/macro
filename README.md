<!-- prettier-ignore -->
<div align="center">

<img src="./web/favicon.svg" alt="Macro" height="72" />

# Macro

**Know your breaking point before your users do.**

[![CI](https://img.shields.io/github/actions/workflow/status/mbayue/macro/ci.yml?style=flat-square&label=CI)](https://github.com/mbayue/macro/actions)
[![Bun](https://img.shields.io/badge/Bun-runtime-fbf0df?style=flat-square&logo=bun&logoColor=000)](https://bun.sh)
[![TypeScript](https://img.shields.io/badge/TypeScript-blue?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)
[![Live](https://img.shields.io/badge/Live-macro.my.id-00ed64?style=flat-square)](https://macro.my.id)

[Overview](#overview) · [Features](#features) · [Try it](#try-it) · [Architecture](#architecture) · [Setup](#setup) · [Local development](#local-development) · [Testing](#testing) · [Limits](#limits)

![Macro: Plain words in. Breaking Point out.](assets/banners/launch/test-bench-1280x640.png)

</div>

Describe the traffic you expect in plain words ("a new banner drops tonight, 500 players open the store, 10% order"). An agent drafts a staged load test, fixed code checks it, you approve it, and k6 runs it inside a sandbox that can reach only the demo shop or your verified site. You get a capacity report: safe capacity, breaking point, and the first route that slowed down.

**The model proposes, code decides.** The AI drafts the plan, advises whether to continue after each stage, and explains the result. The target, limits, k6 script, sandbox settings, stop rules, and every number in the report come from fixed code.

- **Website:** [macro.my.id](https://macro.my.id)
- **App:** [macro.my.id/app/](https://macro.my.id/app/) (signed-out demo protected by Cloudflare Turnstile; sign in for private own-site testing)

## Overview

Macro is a Bun + TypeScript backend with a React 19 + Vite frontend. Server-side agents (Planner, Supervisor, Report Writer) call an OpenAI-compatible inference API with forced tool calls. Client-side Scenario Assistant and Report Q&A prefer on-device Gemini Nano via Firebase AI Logic, with cloud Gemini as fallback.

A run, step by step:

1. **Plan.** The Planner turns your description into a staged plan. Demo shop uses the allowlisted catalog; verified own-site origins plan journeys across routes discovered from the site. Your text is passed to the model as untrusted data.
2. **Gate.** A deterministic policy gate checks the plan: exact target match, known routes only, 1 to 6 stages, at most 500 VUs per stage, at most 600 s total. A rejected plan has no approve button.
3. **Approve.** The approved plan is stored under its SHA-256 hash. The run executes exactly that text and re-checks the hash and gate before starting.
4. **Run.** Each stage renders k6 from a fixed template and runs it in a fresh sandbox. Your text never reaches the script.
5. **Supervise.** After each stage the Supervisor answers `continue` or `stop`. A failing stage stops the run whatever the model says.
6. **Report.** All numbers come from k6 measurements. The AI explanation sits in its own section; any number that does not match a measured value causes the text to be withheld.

## Features

- **Plain-language planning** with a deterministic policy gate before anything can run
- **gVisor k6 sandboxes** with least-privilege Docker socket proxy and allowlisted HTTPS egress
- **Containment probe** that proves five escape attempts are blocked on demand
- **Capacity reports** with safe capacity, breaking point, first degraded route, charts, and re-run compare
- **Own-site testing** after sign-in and origin verification (DNS TXT or `/.well-known/`)
- **Hybrid client AI** (Gemini Nano on-device, cloud Gemini fallback) for Scenario Assistant and Report Q&A
- **Strict CSP** on landing and `/app/` (no inline scripts or style attributes)

## Try it

### Load test

1. Open [macro.my.id/app/](https://macro.my.id/app/). Pick **Campaign spike** or write your own description, then submit.
2. Review the draft plan (stages, journey, stop thresholds) and click **Approve & Run**.
3. Watch the stages. A typical 4-stage run (25, 50, 100, 200 VUs) takes about 4.5 minutes.
4. Read the report, then **Re-run** the same plan to compare runs side by side.

> [!NOTE]
> Example from the live deployment: safe capacity was 200 VUs, with an overall p95 of 1,044 ms (limit 1,500 ms). `store_home` was the first route to slow down, at p95 1,611 ms. The Supervisor stopped the run before 300 VUs, so the breaking point was not reached.

### Containment probe

1. On [macro.my.id/app/](https://macro.my.id/app/), complete Turnstile and click **Run containment probe**.
2. A fixed k6 script ([`src/k6/probe.js`](src/k6/probe.js)) tries five things from inside a sandbox: HTTPS to a non-allowlisted host, cloud metadata (`169.254.169.254`), the Macro API, a secret-name env scan, and >1 GiB allocation.
3. Expected result: all five **contained** (egress blocked, memory cap hit, sandbox removed).

The landing-page hero also shows how the policy gate rejects invalid plans (**Unverified host**, **Over 500 VUs**) before any request is sent.

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| CF[Cloudflare]
  CF --> CD[Caddy]
  subgraph M["Macro Host VM"]
    CD --> API["Macro API (Bun)<br/>planner, policy gate, run controller"]
    API -->|least-privilege<br/>Docker API| SP[Socket proxy]
    SP --> DCK[dockerd]
    DCK --> SBX["k6 sandbox (gVisor)<br/>internal network only"]
    SBX -->|"CONNECT host:443"| PX[Egress proxy]
  end
  API -.->|forced tool calls| VI[Serverless Inference]
  PX -->|allowlisted host only| DT
  subgraph Y["Target"]
    DT[YUE demo shop / verified site]
  end
```

Module map and commands: [`docs/architecture.md`](docs/architecture.md).

### Containment

| Rule | Enforcement |
| --- | --- |
| Process isolation | k6 under gVisor (`runsc`), non-root, read-only rootfs, capabilities dropped, `no-new-privileges`; no Docker socket in the sandbox |
| Network | Per-run Docker network with no default route; only HTTPS `CONNECT` via egress proxy to the allowlisted host:443. Blocks IP literals, private/link-local/metadata addresses, and the Macro VM |
| Docker access | `macro-api` talks only through a socket proxy that forwards a fixed endpoint allowlist and 403s everything else |
| Secrets | Sandbox env holds the proxy address only; API keys stay in `macro-api` |
| Resources | 1 GiB RAM (no swap), 1 CPU, 256 processes; stage timeout + 30 s then kill |
| Lifecycle | Force-remove sandbox after exit; remove network/proxy when the run ends; sweep leftovers at startup |
| Determinism | Policy gate, script template, plan-hash approval, stop-on-failure, and report number guard are plain code with property tests |

Main code: [`src/sandbox/runner.ts`](src/sandbox/runner.ts), [`proxy/ip.ts`](proxy/ip.ts), [`src/plan/policy.ts`](src/plan/policy.ts), [`src/k6/script.ts`](src/k6/script.ts), [`src/report/number-guard.ts`](src/report/number-guard.ts).

### Hybrid AI (client)

```mermaid
flowchart LR
  subgraph Client["Browser"]
    RC["Remote Config"] --> SDK
    FS["Firestore catalog"] --> UI
    U[Prompt] --> SDK["Firebase AI Logic + App Check<br/>PREFER_ON_DEVICE"]
    SDK -->|available| NANO["Gemini Nano"]
    SDK -.->|fallback| CLOUD["Cloud Gemini"]
    NANO --> UI["Scenario Assistant / Report Q&A"]
    CLOUD --> UI
  end
```

| Capability | Role |
| --- | --- |
| Scenario Assistant | Refines traffic descriptions before plan generation |
| Report Q&A | Answers questions grounded in measured report numbers (client-side number checks) |
| Origin badge | Shows on-device vs cloud model before you send; streams can be stopped |
| Remote Config | `hybrid_ai_enabled`, inference mode, cloud model, prompt text, kill switch ([`remoteconfig.template.json`](remoteconfig.template.json)) |
| Firestore | Cached `scenario_templates`, `qa_prompts`, `featured_runs`; live `announcements` ([`firestore.rules`](firestore.rules)) |

> [!TIP]
> On-device: Chrome with Prompt API + Optimization Guide flags enabled, then open Scenario Assistant or Report Q&A in Test Studio.

```bash
npx -y firebase-tools@latest deploy --only remoteconfig
npx -y firebase-tools@latest deploy --only firestore:rules
```

### Infrastructure

| Layer | Role |
| --- | --- |
| API & sandbox host | Bun API/UI, Caddy, socket proxy, egress proxy, gVisor sandboxes on AWS Lightsail (Singapore) |
| Demo target | YUE shop at `yue.macro.my.id` on a separate AWS Lightsail VM ([`deploy/yue-demo/`](deploy/yue-demo/)) |
| Serverless inference | Planner / Supervisor / Report Writer with forced tools; model, latency, and tokens shown in the UI |
| Edge | Cloudflare; Lightsail firewall accepts only Cloudflare IPs on 80/443 ([`deploy/macro/lightsail-firewall.sh`](deploy/macro/lightsail-firewall.sh)) |

## Setup

### Host VM (Ubuntu 24.04)

```bash
git clone https://github.com/mbayue/macro.git /opt/macro && cd /opt/macro
sudo bash deploy/macro/install-gvisor.sh
cp .env.example .env && chmod 600 .env   # fill secrets
# Cloudflare Origin CA cert/key → /etc/macro/tls/origin.pem and origin.key
bash deploy/macro/lightsail-firewall.sh --dry-run # optional, needs jq
docker compose -f deploy/macro/docker-compose.yml up -d --build
curl https://macro.my.id/healthz         # {"ok":true}
```

### Configuration

Full list: [`.env.example`](.env.example), [`src/config.ts`](src/config.ts).

| Setting | Notes |
| --- | --- |
| `INFERENCE_API_KEY`, `INFERENCE_BASE_URL`, `INFERENCE_MODEL` | Required. OpenAI-compatible serverless inference (`VULTR_*` / `AI_API_KEY` aliases still work) |
| `INFERENCE_FALLBACK_MODEL` | Optional second model attempt; empty disables it |
| `FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_PROJECT_ID` | Required for client Hybrid AI |
| `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY` | Required (Cloudflare test keys work locally) |
| `TARGET_ORIGINS` | Allowed demo web + API origins |
| `SANDBOX_RUNTIME` | `runsc` (default) or `runc` |
| `K6_IMAGE` | Must be pinned with `@sha256:` |
| Auth block | `SESSION_SECRET`, `PUBLIC_BASE_URL`, `RESEND_*` enable accounts / magic link |
| GitHub / Google OAuth | Optional; requires auth block |

> [!IMPORTANT]
> If Docker, gVisor, or the proxy image is missing, the API still starts but refuses runs. Check `GET /api/config`.

### Accounts and own-site testing

Without auth env vars, Macro stays in demo mode (allowlisted demo hosts only).

With auth configured:

1. Sign in at `/app/#/sign-in` (GitHub, Google, or Resend magic link). Manage or delete the account at `/app/#/account`.
2. In Test Studio choose **Demo Target** or **Own Site**.
3. Verify one HTTPS host via DNS TXT at `_macro-verify.<host>` or `/.well-known/macro-site-verification`. Macro then discovers client routes for journey planning.
4. Own-site runs are private to the account; demo runs stay public and can be claimed after sign-in.

### Waitlist admin (host VM)

```bash
docker exec macro-api bun src/admin/waitlist.ts list
docker exec macro-api bun src/admin/waitlist.ts invite <email>   # --force to re-send
docker exec macro-api bun src/admin/waitlist.ts invite --all
docker exec macro-api bun src/admin/waitlist.ts remove <email>
```

## Local development

```bash
bun install
bun test             # unit + property tests (no Docker)
bun run check        # tsc --noEmit
bun run build:web    # /app/ + prerendered landing (/ , /privacy, /terms)
bun run dev          # API; serves web/dist on http://localhost:3000
bun run dev:landing  # Vite landing HMR on :5173 (proxies /api → :3000)
bun run test:vm      # real Docker containment suite
```

Landing + planner live in `web/landing/`. Landing pages are prerendered; `/app/` is client-rendered.

### Windows + Docker Desktop

Bun cannot use the Docker named pipe as a Unix socket. Point `DOCKER_HOST` at the pipe:

```bat
set DOCKER_HOST=pipe://\\.\pipe\docker_engine
bun run dev
```

Runs then use `runc` locally; relative `DATA_DIR` paths are resolved to absolute paths at startup.

## Testing

`bun test` covers the plan parser, policy gate (against an independent reference model), script generation, proxy decisions, sandbox lifecycle with mock Docker, metrics/verdicts, agent fallbacks, number verification, run comparison, auth, origin verification, route discovery, drafts, quotas, Hybrid AI / Remote Config / Firestore parsing, and security headers ([fast-check](https://fast-check.dev)).

`bun run test:vm` (`test/vm/`, opt-in via `MACRO_VM_TEST=1`) runs against a real Docker daemon: k6 stages, egress filtering, OOM enforcement, timeouts, orphan sweep, and end-to-end probes. CI runs both suites ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Limits

- Signed-out users may only hit the demo allowlist. Authenticated users may hit one verified HTTPS origin.
- One generator host with 1 CPU per sandbox; high VU counts can saturate the generator.
- "First degraded route" is an observation, not a root-cause analysis.
- Quotas: one active run at a time, rolling plan/start limits, daily start caps, 15-minute max per run (`GET /api/quota`).
- Not built: multi-region generators, team accounts, own-site containment probes.

## Further reading

- [`docs/architecture.md`](docs/architecture.md): module map and commands
- [`GLOSSARY.md`](GLOSSARY.md): domain terms
- [`docs/adr/`](docs/adr/): architecture decisions
- [`DESIGN.md`](DESIGN.md) · [`docs/landing.md`](docs/landing.md): UI system
- [`PRODUCT.md`](PRODUCT.md): product constraints and voice

Built with Bun, k6, gVisor, Caddy, zod, fast-check, Cloudflare Turnstile, and Firebase (AI Logic, App Check, Remote Config, Cloud Firestore).
