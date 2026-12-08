---
name: heystack-setup
description: >-
  Use when adding Heystack observability to a project, or when the user mentions
  @heystack/otel, @heystack/guard, "set up Heystack", "add observability/tracing",
  Android OTLP logs, the Heystack Swift package, or an ingest key like sk_live_…,
  hs_web_…, hs_ios_… or hs_android_…. Detects Next.js, Cloudflare
  Workers/OpenNext, Node/Express/Fastify, browser, iOS, Android, Python and other
  OpenTelemetry runtimes, and apps built with Lovable, Bolt, v0 or Replit; then
  wires the matching SDK or direct OTLP/HTTP pattern and credential class,
  identifies signed-in users, adds the release and source-map build step, and
  verifies with doctor and heystack_verify_setup. Android does not use the
  JavaScript SDK, and the wrong JavaScript runtime entry is a production no-op.
---

<!-- MAINTAINER: this file is mirrored byte-for-byte to
     apps/landing/public/heystack-setup.md (served at
     https://heystack.dev/heystack-setup.md) and to
     packages/plugin-dist/plugins/{heystack,heystack-setup}/skills/heystack-setup/SKILL.md
     (published via heystack-hq/heystack-plugins). Run scripts/sync-skills.sh
     after editing; CI fails if the copies drift.
     packages/insights/src/verify-setup.ts quotes "Step 2", "Step 3", "pattern B",
     "Identity", "Release and source maps" and "Attribute telemetry to a
     release/commit": keep those names in the headings.
     MCP: if the Heystack MCP server is connected, Step 0 can be done by the
     agent (heystack_create_app) and Step 8 verifies with heystack_verify_setup.
     0.20.0: users and events on every entry (setUser / track / feedback on servers; identify / group / reset / track / feedback / consent on the /web handle and the `heystack` facade), automatic release detection on Vercel, Cloudflare, Netlify, Render, Railway, Heroku and GitHub Actions (autoRelease), remote settings and kill switches from the console, one start-up heartbeat (heystack.sdk.started), quota pause instead of retries, browser autocapture switched on in Settings (never in code), sessions that last per tab, Workers streamed AI content and more provider hosts (ai.hosts), and a command line run as `npx @heystack/otel <command>` (doctor, sourcemaps inject / upload, release, test-event; never `npx` with the bare command name). /product, eventDefinitions and allowedProperties are deprecated (still work). No code changes are required to upgrade. There is no `ai: true` option on /node or /next.
     0.19.x: native-first Workers options (routes, ai.gatewayExport, propagateTargets, nativeEnrichment, wrapWorkerEntrypointClass, wrapSqlClient), privacy defaults (URL redaction, no client IP by default), and Workers fixes from the live Cloudflare run (0.19.1, 0.19.2).
     0.15.0: direct Workers instrumentation now covers D1 sessions and batches alongside prepared statements, plus the existing KV, R2, Vectorize, AI, Queue and Service bindings. Native Cloudflare OTel remains the preferred path for Workers: it exports Cloudflare's platform trace/log tree; direct SDK mode is only for runtimes without native tracing.
     0.14.0: gen_ai enrichment now works under Cloudflare NATIVE tracing (LLM-only
     fetch hook; other subrequests untouched); new provider Mistral; `ai.gateways`
     resolves the provider from an AI-gateway URL (e.g. hostSuffix
     "gateway.example.com" + pathPattern "/p/:tenant/:provider"); streaming (SSE)
     responses yield token usage without reading content; genAiRequestAttrs /
     genAiResponseAttrs exported for manual withSpan around env.AI.run. OTel 2.x
     SDK deps (Node >= 18.19 on /node + /next).
     0.13.0: Cloudflare-native trace routing, async-safe custom spans, queue/cron,
     Agents observability + Tail Worker adapters; direct OTLP is fallback-only.
     0.10.0: release/commit attribution — optional version (→ service.version) +
     build (→ service.build, commit SHA) options on every runtime entry; powers
     release health + suspect release/commit in the console. Node also reads
     HEYSTACK_SERVICE_VERSION / OTEL_SERVICE_VERSION / HEYSTACK_SERVICE_BUILD env.
     0.9.0: automatic LLM gen_ai enrichment for outbound calls on /workers —
     detects OpenAI/Anthropic/CF AI Gateway/Google; attaches model, tokens,
     finish_reason; opt-in captureContent + redact for prompts/completions.
     0.8.0: Workers AI, Queue producer, Service binding instrumentation on /workers.
     0.7.0: sampling: { remote: true } on /workers — fetch head-sampling rate
     from Heystack config at runtime (change from dashboard, no redeploy; fails
     open on cold start / unreachable config).
     0.6.0: sampling: { rate } head sampling on /workers (drop fresh root traces
     before export; parent-respecting; deterministic by trace-id).
     0.5.0: getUser (identity enrichment), instrumentBindings (D1/KV/R2/Vectorize
     child spans), automatic outbound-fetch CLIENT spans + traceparent injection,
     withSpan/addEvent manual span helpers.
     0.4.3: feedback-loop guard extended to Node path.
     0.3.2: registers an OTel ContextManager so suppression ACTUALLY takes effect;
     Workers now REQUIRE nodejs_compat; hostname-accurate self-span filter;
     OpenNext accessor race fixed; Node initHeystack idempotent + optional
     instrumentations; drain timeout; Durable Objects need manual instrumentation
     (instrument() only wraps the default-export handler). -->

# Setting up Heystack (@heystack/otel)

Heystack is observability + security for AI apps. JavaScript runtimes use the runtime-aware `@heystack/otel` package. iOS apps use the Heystack Swift package. Android apps send standard OTLP/HTTP JSON directly to `https://ingest.heystack.dev/v1/logs`; there is no Heystack Android SDK. Python and other languages use their official OpenTelemetry SDK. **Using the wrong JavaScript entry breaks the app or silently sends nothing**, so detect the runtime first.

> **Requires `@heystack/otel` `>=0.21.0` (prefer latest).** 0.20.0 adds users (`setUser`, `identify`), events (`track`, `feedback`), automatic releases, settings you change in the console without a redeploy, and a build command for source maps and releases (`npx @heystack/otel <command>`). For Workers, Cloudflare native OTel is still the preferred path: it exports the platform trace and log tree, while the SDK adds business context. Direct SDK export is only a compatibility fallback when native tracing is unavailable.

A complete setup has these steps: key (Step 0), runtime (Steps 1–3), **who the user is** (Step 4), **which release and where in the code** (Step 5), AI calls and optional AI safety (Step 6), and verification (Steps 7–8). Do not stop after Step 3: Steps 4 and 5 are what let the console name the people affected by an issue and point at the line of code and the commit.

## Step 0 — Get the ingest key (never hardcode it)

**If the Heystack MCP server is connected** (you have tools whose names start with `heystack`): don't ask the user for a key. Call `heystack_whoami`, then `heystack_list_apps`; if no app matches this project, call `heystack_create_app` (`manage` toolset) with a `name` and `service_name` matching the repo — confirm the names with the user first. It returns the server ingest key **once**: write it straight to `.env` / the platform secret store (never to source, never echo it more than needed). For browser code (section D) mint a **Browser key** with `heystack_create_key` `class: "web"`; for a Mobile (Android/iOS) key use `class: "android"` / `"ios"`. Then continue at Step 1. If the tools aren't available, the [`heystack-investigate` skill](https://heystack.dev/heystack-investigate.md) lists the one-line connect command per client.

Otherwise the user signs in to the Heystack console (https://console.heystack.dev) and creates an app there. Choose the credential for the runtime:

- Node, Next.js, direct Workers, and server-side SDKs use a **server key** (`sk_live_…`). Read it from `HEYSTACK_API_KEY`; never embed it in client code. The same server key, stored as a CI secret, uploads source maps and records releases (Step 5).
- Browser code (`@heystack/otel/web`: replay, browser errors, users, events, `reportBug`, client spans) uses a **Browser key** (`hs_web_…`). Mint it under **Connection & keys → Browser key** (`/settings/app/<app id>/connection`). It is public and write-only: ingest accepts it only on the browser telemetry paths (settings, traces, logs, replay, bug reports) and rejects it on every read/management API and on dSYM upload, so it is safe in a client bundle (`NEXT_PUBLIC_HEYSTACK_WEB_KEY` / `VITE_HEYSTACK_WEB_KEY`).
- **Never put a server key (`sk_live_…`) in browser code** or in any `NEXT_PUBLIC_` / `VITE_` / `REACT_APP_` / `PUBLIC_` env var — everything in a client bundle is public. If you find one already shipped to a browser, switch that code to a Browser key and tell the user to **revoke and rotate** the exposed server key in Settings.
- iOS uses a **Mobile (iOS) key** (`hs_ios_…`) and Android a **Mobile (Android) key** (`hs_android_…`). Mint them under **Connection & keys → Mobile key**. They are public and ingest-only, so they are safe in a distributed app but cannot perform privileged operations. Keep the raw value out of source history and inject it from the release CI secret store.
- AI safety (optional, Step 6) uses its own **safety key** in `HEYSTACK_GUARD_KEY`, created in **Settings › App › AI safety**. It is a server secret too.
- Cloudflare native mode stores its bearer token only in the destination header in the Cloudflare dashboard.

Every raw key is shown once. **Never paste one into committed source.**

## Step 1 — Detect mobile and non-JavaScript apps before installing anything

- **Android:** `settings.gradle`, `settings.gradle.kts`, `build.gradle`, or `build.gradle.kts` with the Android application/library plugin. **Do not install `@heystack/otel`**; apply pattern F.
- **iOS:** an Xcode project (`*.xcodeproj` / `*.xcworkspace`) or a `Package.swift` app target. **Do not install `@heystack/otel`**; apply pattern G.
- **Python, Go, Java, Ruby, .NET, Rust and other languages:** no `package.json` for the server. **Do not install `@heystack/otel`**; apply pattern E.
- **An app built with Lovable, Bolt, v0 or Replit:** apply pattern H (it tells you which JavaScript pattern to use).

For JavaScript runtimes, check the lockfile in the project root and install with the `>=0.21.0` pin:

| Lockfile | Manager | Install command |
|---|---|---|
| `pnpm-lock.yaml` | pnpm | `pnpm add "@heystack/otel@>=0.21.0"` |
| `yarn.lock` | yarn | `yarn add "@heystack/otel@>=0.21.0"` |
| `bun.lockb` | bun | `bun add "@heystack/otel@>=0.21.0"` |
| `package-lock.json` (or none) | npm | `npm install "@heystack/otel@>=0.21.0"` |

If the project already has an older `@heystack/otel`, upgrade it to `>=0.21.0`: no code changes are required.

## Step 2 — Detect the runtime, then apply the matching pattern

Inspect the project and its config files. **Match in this order**: Android and iOS first; then Next (which covers its own Cloudflare/OpenNext case); then standalone Workers, Node, and browser.

### A. Next.js (any deploy target, incl. Cloudflare/OpenNext)  →  `@heystack/otel/next`
Signals: `next` in dependencies. This is the entry for Next regardless of where it deploys — Vercel/Node **or** Cloudflare via OpenNext. You do NOT need to know the deploy target: `registerHeystack` auto-detects Node vs Cloudflare workerd at runtime and picks the right exporter (Node SDK on Node, fetch-based exporter on workerd — where the Node SDK's `node:http` exporter would silently send nothing). It's also a no-op on the Edge runtime, so it's safe to call unconditionally.

Create/extend `instrumentation.ts` (or `src/instrumentation.ts`) at the project root:
```ts
export async function register() {
  const { registerHeystack } = await import("@heystack/otel/next");
  await registerHeystack({ service: "my-app" }); // apiKey from process.env.HEYSTACK_API_KEY
}
```
`registerHeystack` in `instrumentation.ts` stays the only init: never import the Node SDK at top level. In route handlers, server actions and middleware, import `setUser`, `track` and `feedback` from `@heystack/otel/next` (Step 4); they reach the runtime started in `instrumentation.ts` and do nothing on the Edge runtime.

Put `HEYSTACK_API_KEY=sk_live_…` in `.env.local` (and the host's env / `wrangler secret put HEYSTACK_API_KEY` for OpenNext prod). On Cloudflare/OpenNext there is no per-request `ExecutionContext` handed to `registerHeystack`, but **as of `@heystack/otel >=0.3.0` flushing is automatic**: the export runs inside the Cloudflare request context, so the exporter borrows that request's `ctx.waitUntil` (via `@opennextjs/cloudflare`'s `getCloudflareContext`) to keep the isolate alive until the export `fetch()` POST completes — no manual hook needed. For other workerd setups *without* `@opennextjs/cloudflare`, `import { flushHeystack } from "@heystack/otel/workers"` and call it from a response hook (or `ctx.waitUntil(flushHeystack())` if you have a ctx); `flushHeystack()` awaits the export fetch.

Most Next.js apps also have a browser side: add pattern D in a `"use client"` component.

### B. Standalone Cloudflare Workers (hand-written `export default { fetch }`, NOT Next)

Use Cloudflare-native OpenTelemetry as the authoritative trace/log plane. The SDK enriches that same native tree; it must not run a second exporter.

#### 1. Create separate native destinations

In Cloudflare **Workers Observability → Add destination**, create:

- `heystack-traces` (type **Traces**) → `https://ingest.heystack.dev/v1/traces`
- `heystack-logs` (type **Logs**) → `https://ingest.heystack.dev/v1/logs`
- On both: `Authorization: Bearer <HEYSTACK_INGEST_KEY>`

Then update `wrangler.toml`:

```toml
[observability.traces]
enabled = true
destinations = ["heystack-traces"]
head_sampling_rate = 1
persist = false

[observability.logs]
enabled = true
destinations = ["heystack-logs"]
head_sampling_rate = 1
persist = false

# Lets the SDK name each release from the Worker's version (no version/build option needed).
[version_metadata]
binding = "CF_VERSION_METADATA"
```

Destination names must match the dashboard. `persist = false` exports without also buying Cloudflare dashboard storage. Native export currently requires a Workers Paid or contract plan and exports traces/logs, not metrics.

#### 2. Install the native-first SDK for business context

```bash
npm install "@heystack/otel@>=0.21.0"
```

Always import from `@heystack/otel/workers` in a Worker; never import `@heystack/otel/node` there (the Node SDK cannot run on workerd).

```ts
import { instrument, withCloudflareSpan, setUser } from "@heystack/otel/workers";

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const user = await getSignedInUser(request, env); // your auth code
    if (user) setUser({ id: user.id });               // Step 4
    return withCloudflareSpan(ctx, "order.load", { "order.id": "o1" }, async () => {
      return Response.json(await env.DB.prepare("SELECT 1").first());
    });
  },
};

export default instrument(worker, {
  service: "my-worker",
  nativeTracing: "auto", // default
  routes: ["/users/:id", "/orders/:id/items", "/files/*"], // http.route templates, first match wins
  // version / build: optional; read from the CF_VERSION_METADATA binding when omitted
});
```

In native mode:

- do **not** add `HEYSTACK_API_KEY` to the Worker; the destination owns authentication;
- do **not** enable `instrumentBindings`; Cloudflare automatically instruments supported `fetch`, KV, D1, and other platform operations;
- no `nodejs_compat` flag is required by Heystack (except for automatic LLM enrichment after an `await`, and for calling `setUser` after the first `await` — see below);
- queue and scheduled handlers are wrapped in native spans;
- use `withCloudflareSpan(ctx, ...)` for async-safe custom spans after arbitrary `await` boundaries;
- use `withSpan(...)` only when an active native/OTel context is already available.
- `routes` (or `routeTemplate: (req) => string | undefined`) sets `http.route` on the Heystack request span, and on the platform request span where the runtime exposes it; without either, Heystack templates the path server-side;
- Cloudflare spans fetch, KV, D1, R2, Durable Object storage, Queues, rate limits and service bindings itself (expected per the coverage table; verified per the live-run record). The SDK enriches only the kinds Cloudflare does not span (Workers AI, Vectorize, Workflows, Analytics Engine); override per kind with `nativeEnrichment: { ai: false }`;
- for Hyperdrive, wrap the database client: `wrapSqlClient(client, { name: "HYPERDRIVE", dbSystem: "postgresql" })`;
- for RPC services, export `wrapWorkerEntrypointClass(MyEntrypoint, { service: "my-worker" })`;
- propagation is stated plainly: native mode records parent and propagation **link** attributes and never claims native trace or span ids; Cloudflare does not send W3C trace context to external hosts, so the SDK adds `traceparent` to outbound fetches, limited with `propagateTargets` (hostnames or RegExps; `[]` disables it). The browser's session ids reach only the hosts in `propagateTargets`;
- Pages Functions are direct mode only (`nativeTracing: "direct"`, `wrangler secret put HEYSTACK_API_KEY`);
- KV, R2 and Durable Object storage keys are hashed (prefix kept through the first `:` or `/`), and email addresses are hashed.

**AI apps (LLM calls).** Outbound calls to OpenAI, Anthropic, Mistral, Google, Cloudflare AI Gateway, Groq, Together, xAI, DeepSeek, OpenRouter, Azure OpenAI, Amazon Bedrock and Google Vertex AI hosts are tagged with `gen_ai.*` automatically (native span `chat <provider>`; token usage and time to first token are read from streaming responses too). Name any other model host with `ai: { hosts: [{ host: /\.fireworks\.ai$/, provider: "fireworks" }] }`. If the app calls providers **through an AI gateway** (e.g. `https://gateway.example.com/p/<tenant>/<provider>/…`), add `ai.gateways` so the provider can be read from the URL — grep the code for the gateway host to find the pattern:

```ts
export default instrument(worker, {
  service: "my-worker",
  ai: { gateways: [{ hostSuffix: "gateway.example.com", pathPattern: "/p/:tenant/:provider" }] },
});
```

Under native tracing (the default) `env.AI.run` is recorded automatically as an `ai_run` span, so do not wrap it by hand. For LLM calls that do not go through `fetch` and are not covered that way (SDKs with a custom transport, or direct mode without `instrumentBindings`) wrap them manually; if you add a manual span around `env.AI.run` under native tracing (for example to capture usage), also set `nativeEnrichment: { ai: false }` so the call is not counted twice: `withSpan("chat cloudflare", genAiRequestAttrs("cloudflare", { model }), async (span) => { const out = await env.AI.run(model, input); span.setAttributes(genAiResponseAttrs("cloudflare", out)); return out; })` (both helpers are exported from `@heystack/otel/workers`). The automatic hook needs the request context to survive `await`s, i.e. the `nodejs_compat` compatibility flag; without it use `withCloudflareSpan(ctx, …)` with the same helpers. If the Cloudflare AI Gateway already exports its own spans, set `ai: { gatewayExport: true }` so each call is counted once (by the gateway); leave it off when that export is not configured, so a call is never lost. Prompt and answer text: see Step 6.

Set `nativeTracing: "direct"` only on a runtime where `ctx.tracing`/native export is unavailable. Direct mode requires `wrangler secret put HEYSTACK_API_KEY`, `nodejs_compat`, and may use `instrumentBindings` and sampling (AI enrichment works in both modes). Never combine direct mode with a native trace destination; that duplicates spans.

#### 3. Cloudflare Agents SDK

For Agents, retain every SDK lifecycle event as a trace-correlated native log:

```ts
import { Agent } from "agents";
import { createCloudflareAgentsObservability } from "@heystack/otel/workers/agents";

const observability = createCloudflareAgentsObservability();
export class SupportAgent extends Agent<Env> {
  override observability = observability;
}
```

The adapter covers RPC, state, messages/tools, chat/recovery, fibers, scheduling/queues, lifecycle, workflows, MCP, and email. It redacts token/auth/cookie/secret and prompt/completion/content/message fields. In production, attach a Tail Worker with `createCloudflareAgentsTailHandler()` and enable `heystack-logs` on that Tail Worker so diagnostics-channel events are retained off the Agent hot path.

#### 4. Worker metrics

Cloudflare does not export metrics over OTLP. In Heystack app settings, open **Cloudflare** (`/settings/app/<app id>/cloudflare`) and connect an API token with only **Account Analytics Read**, plus the account ID and optional script name. The connector imports, every five minutes: Workers requests, errors, subrequests and CPU p50/p99; Queues operations, backlog and consumers; and usage for Durable Objects, D1, KV, R2, Workflows, Hyperdrive, Workers AI and AI Gateway (Explore › Workers › Cloudflare usage). Heystack also derives RED metrics from trace spans.

#### 5. Validate all execution models

Exercise fetch, outbound fetch/bindings, queue, cron, Durable Objects, Workflows, and Agents. Confirm native platform spans and Heystack business spans share one trace; logs correlate; failures carry Cloudflare outcome/CPU/wall-time/colo metadata; and the native destination status reports recent delivery.

### C. Plain Node / Express / Fastify / NestJS (long-running Node server)  →  `@heystack/otel/node`
Signals: `express`/`fastify`/`@nestjs/*`, or a plain Node entry with no edge runtime. Initialise as the VERY FIRST import in the entry file (before the framework), so auto-instrumentation can patch modules:
```ts
import { initHeystack } from "@heystack/otel/node";
initHeystack({ apiKey: process.env.HEYSTACK_API_KEY!, service: "my-app" });
// ...then the rest of your imports/app...
```
This bundles auto-instrumentations (HTTP, common libs, the OpenAI client and AWS Bedrock calls) and registers a SIGTERM/SIGINT flush. Put `HEYSTACK_API_KEY` in `.env` (loaded before this runs). Pass `debug: true` to log export activity while verifying. If the app calls its own other services, list their hosts in `propagateTargets` so a request shows as one trace across them.

> Tip for entry-ordering in Node: if your build can't guarantee this is first, use `node --import` with a small `heystack.mjs` that calls `initHeystack`, or your framework's instrumentation hook.

### D. Browser / web frontend (SPA, React/Vue/Svelte client, any in-browser UI)  →  `@heystack/otel/web`
Signals: a client-rendered web app — a Vite/CRA SPA, or the **client** of a Next/Remix/etc. app — where you want **browser errors**, **session replay**, **who the visitor is**, product events, plus client→backend trace correlation. This is **in addition to** any server-side entry above (A/B/C trace the backend; `/web` records the browser). Call `instrumentWeb` once, early in the client entry (e.g. `main.tsx`):
```ts
import { instrumentWeb } from "@heystack/otel/web";

const heystack = await instrumentWeb({
  apiKey: import.meta.env.VITE_HEYSTACK_WEB_KEY, // public Browser key (hs_web_…) — NEVER the sk_live_ server key
  service: "my-web-app",
});
// Step 4: heystack.identify(user.id) after sign-in, heystack.reset() on sign-out
```
`instrumentWeb` resolves to a **handle** with `identify`, `group`, `reset`, `track`, `page`, `feedback` and `consent` (calling the handle itself stops it, as the 0.19 stop function did). Anywhere else in the app, `import { heystack } from "@heystack/otel/web"` gives the same methods without passing the handle around; calls made before `instrumentWeb` resolves are kept and run once it does. It is a **no-op on the server** (SSR-safe). A session lasts for the browser tab and ends after 30 minutes without activity, on `reset()`, or when a different user signs in.

The rrweb recorder **ships inside `@heystack/otel`** (nothing else to install) and uploads **cross-origin with no CORS setup**. **Replay is switched on and sampled from the console** — tell the user to enable it under **Data & privacy → Session replay** (`/settings/app/<app id>/data`) for the app (nothing records until it's enabled there). Masking is strict by default (all page text and inputs masked); fine-tune in the DOM with `data-hs-mask` (mask an element), `data-hs-block` (block a region), `data-hs-unmask` (reveal a trusted element). The optional `sampleRate` is only a local override. Switched on without a rate it records 10% of visits; raise it while testing, then confirm with `heystack_verify_setup` (it warns when replay is on but no recording arrived).

**Visits without tracing (0.21.0+):** every same-origin request (and every backend listed in `tracePropagationTargets`) carries the visitor's session to your server even with `tracing` off, so a visit in **Users & sessions** shows its requests next to its browser errors, events and replay. Nothing to add in code. If the API is on another origin, list it in `tracePropagationTargets` and allow `traceparent` and `tracestate` in its CORS settings; `heystack_verify_setup` warns (`session_ids`) when requests don't carry the visit.

**Browser error collection (on by default):** `instrumentWeb` also captures uncaught errors (`window.onerror` + `unhandledrejection`) and `console.error` as logs — they appear in **Explore › Logs** (and each uncaught error with a stack or a type is also an issue under **Issues**, with its title, count and stack; affected people, a suspect release and fix verification come from request traces), stamped with the page URL, the session, the anonymous visitor id and (after `identify`) the user, so each error links to its session replay and, if tracing is on, its trace. Options: `errors: false` to disable, `captureConsole: 'warn' | 'error' | false` (default `'error'`; `'warn'` also captures `console.warn`). The release comes from the build step in Step 5 (or pass `version` / `build`), so a browser regression is attributed to the release that introduced it, and the stack is mapped to your own code. Console capture is rate-capped and never traces its own upload (no self-export loop).

**In-app bug reports (`reportBug`):** the `/web` entry also exports `reportBug({ message, email?, context? })` — a headless API (no widget; the app builds the button) that lets a user file a bug from inside the app. It auto-attaches the URL, replay session, active `trace_id`, `version` / `build`, and the last few captured browser errors, and the report shows up in the console under **Issues** (bug reports) already linked to the session replay and trace. Call it any time after `instrumentWeb()` (it throws before init or on an empty message; network failures are swallowed). Wire it to whatever UI you like:

```ts
import { reportBug } from "@heystack/otel/web";
await reportBug({ message: userText, email: currentUser?.email, context: { screen: "checkout" } });
```

**Browser distributed tracing (optional):** pass `tracing: true` (and a `traceSampleRate`, 0–1) to also emit a real CLIENT span per outbound `fetch` and propagate W3C context — so a browser→API call shows as ONE connected trace and a `web → api` service-map edge (view the map as **All apps** for the org-wide topology). It also carries the visitor's session to your own server, so server spans and events join the same visit (never to third parties, never the user id); from 0.21.0 that carry happens without `tracing` too. Off by default (adds backend span volume), head-sampled, and never traces its own upload (no self-export loop). Independent of replay. A listed cross-origin backend must allow `traceparent` and `tracestate` in CORS.

**Page views and clicks (autocapture)** are switched on in the console (**Settings › App › Data & privacy › Autocapture**), not in code: there is no `autocapture: true` option (only `autocapture: false`, to keep it off). See *Product activity* below.

**Framework placement — it MUST run in the browser:**
- **Vite / CRA** — call it in the client entry (`main.tsx`), as above.
- **Next.js (App Router)** — a server component can't call it. Put it in a `"use client"` component that runs `instrumentWeb()` from a `useEffect`, then mount that once in `app/layout.tsx`, keyed on `process.env.NEXT_PUBLIC_HEYSTACK_WEB_KEY` (a Browser key; the server side keeps `HEYSTACK_API_KEY` without a public prefix). Call `identify` when the signed-in user changes:
```tsx
"use client";
import { useEffect } from "react";
import { instrumentWeb, heystack } from "@heystack/otel/web";
export function HeystackBrowser({ userId }: { userId?: string }) {
  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_HEYSTACK_WEB_KEY; // hs_web_… Browser key
    if (!apiKey) return;
    let stop: (() => void) | undefined, cancelled = false;
    instrumentWeb({ apiKey, service: "my-web-app" }).then((s) => (cancelled ? s() : (stop = s))).catch(() => {});
    return () => { cancelled = true; stop?.(); };
  }, []);
  useEffect(() => {
    if (userId) heystack.identify(userId); // the auth library's user id, never an email
  }, [userId]);
  return null;
}
```
Call `heystack.reset()` in the sign-out handler.

> Note: the browser bundle includes the key, so it is necessarily public. That is why `/web` uses a dedicated **Browser key** (`hs_web_…`): it can only send browser telemetry and cannot read data, manage the app or upload dSYMs. Never use the `sk_live_` server key here. Sampling, masking, autocapture and kill switches are enforced from the console settings.

### E. Python and other languages → standard OTLP (no JavaScript SDK)

For Python, Go, Java, Ruby, .NET, Rust, WebAssembly, or another non-JavaScript runtime, use that language's official OpenTelemetry SDK and export OTLP/HTTP to Heystack. Do **not** install `@heystack/otel`; it is a JavaScript package. Keep the server key in the platform secret store and point the exporter at Heystack with the standard variables:

```bash
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_EXPORTER_OTLP_ENDPOINT=https://ingest.heystack.dev
OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer%20<server key>   # %20 is the space after Bearer
OTEL_SERVICE_NAME=my-app
OTEL_RESOURCE_ATTRIBUTES=service.version=<version>,service.build=<git sha>   # when the deploy has them
```

The exporter appends `/v1/traces`, `/v1/logs` and `/v1/metrics`. Python, with the official zero-code instrumentation:

```bash
pip install opentelemetry-distro opentelemetry-exporter-otlp
opentelemetry-bootstrap -a install
opentelemetry-instrument python app.py
```

Other languages: add the OpenTelemetry SDK and its OTLP/HTTP exporter; the same variables apply. An existing OpenTelemetry Collector can add Heystack as an `otlphttp` exporter (https://heystack.dev/docs/collector). AI frameworks in Python: https://heystack.dev/docs/ai-frameworks. This is separate from Cloudflare native Workers export: native Workers destinations are configured in the Cloudflare dashboard and do not need a runtime key.

### F. Android app → direct OTLP/HTTP logs (no Android SDK)

Signals: an Android Gradle plugin plus `AndroidManifest.xml`, Kotlin/Java Android sources, or an Android application module. **There is no Heystack Android SDK.** Heystack accepts Android telemetry as standard OTLP/HTTP logs that the app sends with its own HTTP client; these are recipes, not a package. Do not add the JavaScript SDK or use a server key. This path sends logs and events; it does not capture Android crashes.

1. Mint a **Mobile (Android) key** (`hs_android_…`) under **Connection & keys → Mobile key** in the app's Heystack settings.
2. Keep the raw value in the release CI secret store. Inject it into a `BuildConfig` field through a Gradle property; keep the default empty so local/debug builds can remain inert:

```kotlin
// app/build.gradle.kts
val heystackIngestKey = (project.findProperty("heystackIngestKey") as String?) ?: ""
android.defaultConfig {
    buildConfigField("String", "HEYSTACK_INGEST_KEY", "\"$heystackIngestKey\"")
}
```

Build release artifacts with the secret supplied by CI, for example:

```bash
./gradlew assembleRelease -PheystackIngestKey="$HEYSTACK_INGEST_KEY_ANDROID"
```

The key is recoverable from the distributed app; CI injection keeps it out of source history but does not make it secret. The `hs_android_…` class is intentionally ingest-only and rotatable.

3. POST standard OTLP Logs JSON to `https://ingest.heystack.dev/v1/logs` with:

```text
Authorization: Bearer hs_android_…
Content-Type: application/json
```

Use the project's existing HTTP client and JSON serializer. Each request must contain `resourceLogs`; include `service.name` and, when available, `service.version` and `deployment.environment` as resource attributes. Model each product event as a log record with `event.name`. OTLP `timeUnixNano` and integer values are JSON strings. Send off the UI thread, bound to an application-owned lifecycle scope, and swallow/report transport failures without breaking the user flow.

4. Three records worth sending (full bodies: https://heystack.dev/docs/android):
   - **Signed-in user:** put the auth library's opaque user id in `enduser.id` (and the organisation in `heystack.account.id`) on each record once the user is known and consent allows it (Step 4).
   - **Start-up:** one record per launch with `event.domain` = `sdk`, `event.name` = `heystack.sdk.started`, `telemetry.sdk.name` = `android-otlp` (any name of the app's choosing, never one starting with `heystack-` or `@heystack/`), `telemetry.sdk.version` = the app's `versionName` and `heystack.sdk.runtime` = `android/<API level>`. Heystack updates the console's SDK versions list from it (capability 1: there is no Android SDK) and stores nothing else, so also send a normal event such as `app.started` if launches should appear in Explore.
   - **AI answer rating (thumbs up/down):** a record with `event.domain` = `ai`, `event.name` = `ai.feedback`, `heystack.feedback.rating` = `up` or `down`, optional `heystack.feedback.score` (0–1), `heystack.feedback.comment` (at most 500 characters) and `heystack.feedback.reason` (a short code), and the rated answer's trace id on the record (`traceId`) or `heystack.conversation.id`.

5. Preserve the app's consent boundary. Do not capture email, names, message text, auth tokens, search content, or other user content. Use an opaque user ID only when the product's approved analytics policy allows it.

Do not use the Android key for dSYM upload or other privileged APIs; those require `sk_live_…`. Heystack does not currently provide Android crash-symbol upload through this path.

### G. iOS app → the Heystack Swift package (no `@heystack/otel`)

Signals: an Xcode project or a Swift app target. Use the Heystack Swift package **0.4.0 or later**; never put the server key in the app.

1. Add `https://github.com/heystack-hq/heystack-swift` (Xcode: **File › Add Package Dependencies**, or `.package(url: "https://github.com/heystack-hq/heystack-swift", from: "0.4.0")`). Link the `Heystack` library, and `HeystackCrash` for crash reports.
2. Use the **Mobile (iOS) key** (`hs_ios_…`), injected from build settings or CI rather than committed.
3. Start once, inside the app's analytics-consent path (the call is idempotent):

```swift
import Heystack
import HeystackCrash

Heystack.start(token: "hs_ios_…", service: "my-ios-app",
               options: HeystackOptions(environment: "production",
                                        release: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String,
                                        build: Bundle.main.infoDictionary?["CFBundleVersion"] as? String))
HeystackCrash.install()   // optional: a crash is sent on the next launch after it happens
```

4. Identify the signed-in user (Step 4): `Heystack.identify(id: user.id)` after sign-in (and identity consent), `Heystack.group(id: account.id)` when the app has organisations, `Heystack.reset()` at sign-out. Events and ratings: `Heystack.track("report.exported", properties: [...])` and `Heystack.feedback(rating:…, traceId:)` (or `conversationId:`).
5. Readable crash stacks: upload dSYMs in the release build with the package's `heystack-dsym` tool and the **server key** from the CI secret store: `heystack-dsym upload "$ARCHIVE_PATH/dSYMs" --api-key "$HEYSTACK_SERVER_KEY"`. Guide: https://heystack.dev/docs/crash-reporting.
6. Screen views and taps (autocapture) are switched on in the console, not in code. Guide: https://heystack.dev/docs/ios.

### H. Apps built with Lovable, Bolt, v0 or Replit

These builders make ordinary web apps, so use the patterns above. Decide which by what the builder made:

- **Lovable**, and **Bolt** Vite apps: a browser app with no server of its own (sign-in and data usually live in Supabase). Use pattern D only, with a **Browser key**.
- **v0**, and **Bolt** Next.js apps: Next.js. Use pattern A on the server and pattern D in a `"use client"` component.
- **Replit**: use the pattern that matches how the app runs (Node server: C; Next.js: A; Python: E), plus D for a browser front end.

Where the key goes: Lovable — ask Lovable where public settings are kept and add `VITE_HEYSTACK_WEB_KEY`; Bolt — a `.env` file (`VITE_HEYSTACK_WEB_KEY`, or `NEXT_PUBLIC_HEYSTACK_WEB_KEY` and `HEYSTACK_API_KEY` for Next.js; keep a `.env` holding the server key out of anything shared); v0 — the project's environment variables in v0 or Vercel (`HEYSTACK_API_KEY`, `NEXT_PUBLIC_HEYSTACK_WEB_KEY`); Replit — **Secrets** (`HEYSTACK_API_KEY`, and `VITE_HEYSTACK_WEB_KEY` or `NEXT_PUBLIC_HEYSTACK_WEB_KEY`). The Browser key is made to be public; the server key never goes into a browser-only app.

Paste-in block for a browser-only app (Lovable, Bolt Vite):

```text
Add Heystack monitoring to the browser side of this app.
Follow the "Browser / web frontend" section of https://heystack.dev/heystack-setup.md.
- Install "@heystack/otel@>=0.21.0".
- Start Heystack once, in the app's client entry (src/main.tsx), with the service name "my-app".
- Read the key from VITE_HEYSTACK_WEB_KEY. It is a public, send-only Heystack browser key (hs_web_...).
- After sign-in call heystack.identify(user.id) with the sign-in library's user id (never an email); call heystack.reset() on sign-out.
- Never add a Heystack server key (sk_live_...) to this project.
```

Paste-in block for a Next.js app (v0, Bolt Next.js):

```text
Add Heystack monitoring to this Next.js app.
Follow the Next.js and "Browser / web frontend" sections of https://heystack.dev/heystack-setup.md, with the service name "my-app".
- Install "@heystack/otel@>=0.21.0". Register Heystack in instrumentation.ts; the server key is read from HEYSTACK_API_KEY.
- In a "use client" component mounted once in app/layout.tsx, start the browser side with the public browser key from NEXT_PUBLIC_HEYSTACK_WEB_KEY.
- Where the server knows who is signed in, call setUser({ id: user.id }) from @heystack/otel/next; in the browser call heystack.identify(user.id) after sign-in and heystack.reset() on sign-out. Never use an email as the id.
- Never put the server key in browser code or in a NEXT_PUBLIC_ variable.
```

What a browser-only app cannot do without a server: no record of server requests or server errors; no AI calls or AI cost (calls made from the browser or from Supabase functions don't appear in **AI & Safety**); no AI safety checks (they need a server, because the safety key is secret); no `setUser` (use `identify` in the browser); and no source-map upload or release step unless the project has a build or deploy script you control where the server key can live as a CI secret (without maps, browser errors point at minified code). Errors, replays, visits, `identify`, `track` and feedback all work from the browser.

## Step 3 — Set the environment variable

- Local: `.env` / `.env.local` with `HEYSTACK_API_KEY=sk_live_…` (ensure `.env*` is gitignored). Browser code additionally gets a public Browser key: `NEXT_PUBLIC_HEYSTACK_WEB_KEY=hs_web_…` / `VITE_HEYSTACK_WEB_KEY=hs_web_…` — never a public-prefixed `sk_live_` variable.
- Cloudflare Workers native export: store the bearer token in each Cloudflare OTel destination; there is no Worker runtime secret. Direct compatibility mode only: `wrangler secret put HEYSTACK_API_KEY`.
- Vercel/Netlify/etc.: add `HEYSTACK_API_KEY` in the platform's env settings (and to the right environments).
- CI: `HEYSTACK_API_KEY` set to the app's **server** key as a CI secret, for the source-map and release step (Step 5).
- AI safety (optional, Step 6): `HEYSTACK_GUARD_KEY` in the server env, or `wrangler secret put HEYSTACK_GUARD_KEY` on Workers.
- Android: store `HEYSTACK_INGEST_KEY_ANDROID=hs_android_…` in the release CI secret store and pass it to the Gradle property used by the app. Do not add it to `gradle.properties`, source, logs, or pull-request output. iOS: inject the `hs_ios_…` key from build settings or CI the same way.

## Step 4 — Identity: say who is signed in (required)

Without this step every error and visit is anonymous, and the console cannot say who an issue affects. Find where the app learns who is signed in, then add one line on the server and one in the browser.

1. **Detect the app's auth library** from its dependencies (this is the app's own sign-in, not Heystack's):

| App's auth library | Signals | Where the user id is |
|---|---|---|
| Clerk | `@clerk/nextjs`, `@clerk/express`, `@clerk/clerk-react` | Server: `auth()` → `userId` (and `orgId`). Browser: `useUser()` → `user.id` |
| Auth.js / NextAuth | `next-auth`, `@auth/*` | Server: the session from `auth()` / `getServerSession()` → `session.user.id` (add the id in the session callback if it is missing). Browser: `useSession()` |
| Supabase Auth | `@supabase/supabase-js`, `@supabase/ssr` | Server: `supabase.auth.getUser()` → `user.id`. Browser: `supabase.auth.onAuthStateChange` |
| Better Auth | `better-auth` | Server: `auth.api.getSession({ headers })` → `session.user.id`. Browser: `authClient.useSession()` |
| Firebase Auth | `firebase`, `firebase-admin` | Server: `verifyIdToken(token)` → `uid`. Browser: `onAuthStateChanged` → `user.uid` |
| Lucia | `lucia` | Server: the user returned by session validation → `user.id` |
| Custom | the app's own session code | Wherever the app loads the current user |

2. **Server** (auth middleware, route handler, server action or Worker handler, once the user is known):

```ts
import { setUser } from "@heystack/otel/node"; // or "@heystack/otel/next", "@heystack/otel/workers", or "@heystack/otel" in shared code
setUser({ id: user.id });                       // add account: org.id when the app has organisations
```

`setUser` labels the whole request (its root span), even when called deep in middleware; concurrent requests never share a user. It is a safe no-op when Heystack is not initialised. On Workers without the `nodejs_compat` flag, call it before the first `await` in the handler. In Next.js it does nothing on the Edge runtime.

3. **Browser** (pattern D):

```ts
import { heystack } from "@heystack/otel/web";
heystack.identify(user.id);   // after sign-in, and whenever the signed-in user changes
heystack.group(org.id);       // only when the app has organisations / workspaces / teams
heystack.reset();             // on sign-out: clears the user and account, starts a new session
```

4. Rules:
- **Never pass an email, phone number or name as the id.** Use the auth library's stable, opaque user id. Traits such as `{ name, email, plan }` are optional (`setUser({ id, traits })`, `identify(id, traits)`); they are sent once per session and kept only if the app allows them in **Settings › App › Data & privacy › Identity**.
- Organisations: `account` on the server and `group(accountId)` in the browser, with the organisation's id (Clerk `orgId`, Better Auth's active organisation, the app's own team id).
- Call `reset()` in the sign-out path, so the next person on the same browser is not labelled with the previous user.
- iOS: `Heystack.identify(id:)`, `Heystack.group(id:)`, `Heystack.reset()` (pattern G). Android and other OpenTelemetry languages: set `enduser.id` (and `heystack.account.id`) on the records (patterns E and F).

## Step 5 — Release and source maps (required for the fix features)

The console names the release and commit behind a regression, links an error to the exact line of your own code (and to GitHub at that commit), and checks whether a fix worked in the release that shipped it. All of that needs to know which release each error came from and, for browser code, the source maps of that release.

1. **The release.** On Vercel, Cloudflare (Pages and Workers), Netlify, Render, Railway, Heroku and GitHub Actions the release is found automatically from the platform's commit variable (`autoRelease`, on by default). On Workers add the `[version_metadata]` binding from pattern B. Elsewhere set `HEYSTACK_SERVICE_BUILD` to the commit SHA (and optionally `HEYSTACK_SERVICE_VERSION`) in the runtime environment, or pass the `version` / `build` options below.

2. **The build step.** Turn on source maps in the build (Vite `build.sourcemap: true`; Next.js `productionBrowserSourceMaps: true`; Create React App has them on), then add three lines to the build or deploy script after the build, with `HEYSTACK_API_KEY` set to the app's **server** key (`sk_live_…`) as a CI secret:

```bash
npx @heystack/otel sourcemaps inject dist --release
npx @heystack/otel sourcemaps upload dist --url-prefix /assets
npx @heystack/otel release --environment production
```

   Use the build's output folder and the path its files are served under: Vite `dist` and `/assets`; Next.js `.next/static` and `/_next/static`; Create React App `build/static/js` and `/static/js`. `inject --release` also writes the release into the bundle, so browser errors carry it without code. A server-only app (Node, Workers, no browser bundle) needs only the `release` line. Outside the listed platforms pass `--version` / `--build` or set `HEYSTACK_SERVICE_VERSION` / `HEYSTACK_SERVICE_BUILD` for these commands too. Uploading does not remove `.map` files from the build: delete them before deploying if they should not be public. Never put the server key in the browser build; it belongs only in CI.

3. **Link the repository** in **Settings › App › Code repository**, so "where it happened in your code" links to the file on GitHub at the commit of the release that threw the error. (With the MCP `manage` toolset: `heystack_update_app` with `repo_url`, after the user confirms the URL.)

iOS: the release comes from `HeystackOptions(release:, build:)` and readable crashes from the dSYM upload (pattern G). Android and other languages: `service.version` / `service.build` resource attributes.

### Attribute telemetry to a release/commit (override)

Automatic detection is usually enough. To name the release yourself, set two optional options on `/node`, `/next`, and `/workers`; they win over everything detected:

```ts
initHeystack({
  apiKey: process.env.HEYSTACK_API_KEY,
  service: "my-app",
  version: process.env.APP_VERSION, // → service.version (a release id: "1.4.2", a git tag, …)
  build: process.env.GIT_SHA,       // → service.build   (the commit SHA of this deploy)
});
```

- `version` → the `service.version` resource attribute — groups telemetry by release.
- `build` → the `service.build` resource attribute — the commit SHA; deep-links to the commit when the repository is linked. When only a commit is known, the version shown is its first 7 characters.

For **Next.js** pass them to `registerHeystack({ service, version, build })`; for **Workers** pass them in the `instrument()` config; on **Node** you can instead set `HEYSTACK_SERVICE_VERSION` (or `OTEL_SERVICE_VERSION`) and `HEYSTACK_SERVICE_BUILD`. `autoRelease: false` turns platform detection off.

## Step 6 — AI apps

### AI calls

Skip this step if the app makes no AI model calls.

- **Vercel AI SDK** (Next.js or Node): turn on its telemetry. AI SDK 7: `npm install @ai-sdk/otel`, call `registerTelemetry(new OpenTelemetry())` once at startup (`registerTelemetry` from `ai`, `OpenTelemetry` from `@ai-sdk/otel`), and pass `telemetry: { functionId: "support-answer" }` on each call. AI SDK 5 and 6: pass `experimental_telemetry: { isEnabled: true, functionId: "support-answer" }` on each call. Recipe: https://heystack.dev/docs/ai-frameworks.
- **Node and Next.js on Node** without the AI SDK: the default instrumentation already traces OpenAI client and AWS Bedrock calls (model, tokens, timings). There is **no `ai: true` option** on `/node` or `/next`; for other providers, prompts and answers, follow the recipe on https://heystack.dev/docs/ai-frameworks.
- **Cloudflare Workers**: capture is built in (pattern B). Prompt and answer text, including streamed answers, is recorded only with `ai: { captureContent: true }` (capped by `maxContentChars`, default 8000, and passed through your `redact`). Never turn it on without the user asking for prompt and answer capture. The **Stop sending prompt and completion text** kill switch in **Settings › App › Data & privacy** turns capture off for every Worker, whatever the code says.
- **Python and other frameworks**: https://heystack.dev/docs/ai-frameworks.
- **Thumbs up / down**: record a person's rating of an answer with `feedback`. It needs the rated call: its `traceId` or a `conversationId`.

```ts
// Browser
heystack.feedback({ rating: "down", reason: "wrong_answer", conversationId: chat.id });
// Server (any server entry)
import { feedback } from "@heystack/otel/node";
feedback({ rating: "up", traceId: answerTraceId });
```

### AI safety (optional)

Only when the user wants AI safety checks. They run **inside the app**, next to the model call: the app keeps calling its model provider directly, and **provider traffic is never routed through Heystack**.

1. An admin opens **Settings › App › AI safety** and follows **Turn on AI safety**: pick **Watch only** (recommended first: checks everything, blocks nothing, shows what would have happened), turn it on, and create the app's safety key (shown once). The page shows the exact code for the app's stack. Start in Watch only and move to enforcing after reviewing the decisions.
2. Install and add the key: `npm install "@heystack/guard@>=0.3.0"`, then `HEYSTACK_GUARD_KEY` in the server environment (never in browser code or a public variable).
3. Wrap the model call:

```ts
import { createAIGuard } from "@heystack/guard";
const guard = createAIGuard({ key: process.env.HEYSTACK_GUARD_KEY! });
const reply = await guard.protect({ input: userMessage, user: userId }, (safe) => callYourModel(safe.input, { signal: safe.signal }));
```

   Send `safe.input` to the model, not the original. When a message is blocked `protect` throws; pass `{ onBlocked: () => "Sorry, I can't help with that." }` as a third argument to answer instead. If the app uses a client library, wrap the client instead: Vercel AI SDK `wrapLanguageModel({ model, middleware: heystackGuardMiddleware(guard) })` (`@heystack/guard/ai-sdk`), OpenAI `guardOpenAI(new OpenAI(), guard)` (`@heystack/guard/openai`), Anthropic `guardAnthropic(new Anthropic(), guard)` (`@heystack/guard/anthropic`).

4. On Cloudflare Workers, create the guard inside the handler with the request's `waitUntil`:

```ts
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const guard = createAIGuard({ key: env.HEYSTACK_GUARD_KEY, waitUntil: (p) => ctx.waitUntil(p) });
    // ... guard.protect(...) around the model call, as above
  },
};
```

Details: https://heystack.dev/docs/security.

## Step 7 — Verify

1. Run the doctor from the project, with `HEYSTACK_API_KEY` set to the app's key (any ingest key works: server, Browser or Mobile; Node 20 or later):

```bash
npx @heystack/otel doctor
```

   It prints one line per check (key, network, what the console has switched on, one test event that stores no data, the detected release) and the fix for each failed check. Fix those first.

2. Run the app and make one request (or open a page). Data usually appears in the Heystack console within a minute (it is stored in batches up to 30 seconds apart), listed under the app whose `service` name you set. If nothing shows:
- Confirm `HEYSTACK_API_KEY` is actually set in the running environment.
- For `@heystack/otel/node`, pass `debug: true` to see OTel export logs.
- Confirm the `service` here matches the app's service name in the console.
- Confirm `@heystack/otel` is `>=0.21.0` (older versions miss users, events, automatic releases and the console's settings; very old ones silently send nothing on OpenNext/workerd or — pre-0.3.2 — can loop the ingest POST).
- On standalone Cloudflare Workers, confirm `ctx.tracing` is available and both native destinations report successful delivery. `nodejs_compat` is only required by direct compatibility mode, not the native path.
- Heavy Node startup or overhead? Pass a slimmer `instrumentations: [...]` array to `initHeystack` instead of the default `getNodeAutoInstrumentations()` (which patches ~40 libs).
- For a Next app on OpenNext/Cloudflare, the `/next` entry handles workerd automatically — no separate Workers wiring needed. If spans still don't show, call `flushHeystack()` from a response hook for guaranteed delivery.
- On Android, make one consent-approved test event from a release-like build. Confirm the request returns success, then filter **Explore › Logs** by `service.name` and `event.name`. A debug build with an intentionally empty key should stay inert.

## Step 8 — Connect the MCP server and verify end to end

Close the loop so the user (and you) can see data without leaving the editor:

1. If the Heystack MCP tools (names starting with `heystack`) aren't available yet, connect the Heystack MCP server — Claude Code: `claude mcp add --transport http heystack https://mcp.heystack.dev/mcp` (then `/mcp` to sign in), or the plugin `/plugin install heystack@heystack` from `heystack-hq/heystack-plugins`; Codex: `codex mcp add heystack --url https://mcp.heystack.dev/mcp` then `codex mcp login heystack`; other clients: **Settings › Organisation › Coding agents & API** in the console (https://console.heystack.dev/settings/org/agents) has the snippet per client.
2. Run `heystack_verify_setup` with the app id (from `heystack_list_apps`) and `wait_seconds: 120`. It polls until telemetry arrives and returns pass/warn/fail checks with concrete fixes: signals (traces, logs, metrics, replay), runtime entry, error capture, releases, gen-AI enrichment and sampling, and the setup checklist rows **users identified** (Step 4), **build is a commit** and **source maps for the latest release** (Step 5), and **SDK version and capability** (each part of the app reports which SDK version it runs). Apply the fixes, make one more request, and run it again.
3. Hand the user the returned `console_url` so they can see their first data. From here the `heystack-investigate` skill takes over for "why is X broken?" questions.
4. Tell the user how fixes come back to you: every issue in the console has a **Fix with AI** button (also in alert emails and Slack messages) that opens their coding agent with the issue key and the steps. A pull request that says `Fixes HS-<issue key>` is linked to the issue, and with the Heystack GitHub App installed Heystack follows it to the merge, confirms the fix in the release that carries it, and resolves the issue.

## Runtime decision table (quick reference)

| Where the code runs | Entry to import | Key via |
|---|---|---|
| Next.js — any target (Vercel/Node **or** Cloudflare/OpenNext) | `@heystack/otel/next` (`registerHeystack`, auto-detects workerd) | `.env.local` / platform env / `wrangler secret` |
| Standalone Cloudflare Worker — complete native platform tree | CF native OTel trace/log destinations + `[observability.traces]` and `[observability.logs]` in `wrangler.toml` | Bearer token set in each CF dashboard destination |
| Standalone Cloudflare Worker — custom business spans and users in that native tree | `@heystack/otel/workers` (`instrument` + `withCloudflareSpan` + `setUser`) with native export still authoritative | Same CF dashboard destinations; no runtime key |
| Standalone Cloudflare Worker — runtime lacks `ctx.tracing` | `@heystack/otel/workers` with `nativeTracing: "direct"` (compatibility fallback) | `wrangler secret` |
| Long-running Node server | `@heystack/otel/node` (`initHeystack`) | `.env` / platform env |
| Browser / web frontend (errors, replay, users, events) | `@heystack/otel/web` (`instrumentWeb`, in the client entry) | public client env var; enable replay in **Data & privacy → Session replay** |
| iOS app | Heystack Swift package 0.4.0+ (`Heystack.start`) | `hs_ios_…` injected from build settings or CI |
| Android app | Direct OTLP/HTTP JSON to `/v1/logs`; no Heystack SDK | `hs_android_…` injected from release CI into the app build |
| Python, Go, Java and other languages | Their official OpenTelemetry SDK → direct OTLP/HTTP; no Heystack JavaScript SDK | server key in the runtime secret store |
| Lovable / Bolt / v0 / Replit | Pattern H: D for a browser-only app, A + D for Next.js, the matching server pattern for Replit | the builder's public settings (Browser key) and secrets (server key) |
| Build or deploy script (source maps, releases, doctor) | `npx @heystack/otel <command>` | server key as a CI secret |
| Just need the export URL/headers | `@heystack/otel` (`buildExporterConfig`) | n/a (pure) |


## Product activity

Read https://heystack.dev/docs/product-activity. With `>=0.20.0`:

- **Explicit events:** `track` on the handle in the browser (`heystack.track("report.exported", { format: "csv" })`), and `track` from the server entry (`import { track } from "@heystack/otel/node"`, or `/next`, `/workers`) at the point where the app knows the outcome succeeded. Names start with a letter and use letters, digits, `.`, `_` and `-`, at most 64 characters; at most 20 properties, text cut at 256 characters. Server events carry the request's user, session and trace automatically.
- **Autocapture** (page views, clicks, rage and dead clicks, form submits, Core Web Vitals) is switched on in **Settings › App › Data & privacy › Autocapture**, not in code; running apps pick it up without a redeploy. Never write `autocapture: true` (there is no such option). It never records page text, input values, links or labels.
- **Name the buttons that matter** with `data-hs-name` (`<button data-hs-name="upgrade-plan">Upgrade</button>`), so clicks are recorded under a stable name and capture rules in the console can turn them into named events. Nothing inside `data-hs-block` / `data-hs-mask` is recorded.
- **Deprecated:** `@heystack/otel/product`, `createBrowserProductAnalytics`, `eventDefinitions` and `allowedProperties` still work but are replaced by `track` / `setUser`; which properties are stored is decided in the console settings, not by a local allow-list. Do not add new code that uses them.
- Do not capture form contents, and never reuse backend secrets in the browser. Native clients use the same event names through their own APIs (Swift `Heystack.track`; Android log records with `event.name`).

Verify a named event and its user/session/trace pivots in the console (**Users & sessions › Activity**); successful export alone is not query visibility or a verified business outcome. Existing telemetry remains intact.
