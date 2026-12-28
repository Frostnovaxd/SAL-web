# SAL-web

Open-source, read-only web explorer, provenance lineage portal, and SVG badge previewer for the **Software Authenticity Ledger (SAL)**.

> **Scope & Licensing:** All public SAL repositories (`SAL-spec`, `SAL-log`, `SAL-indexer`, `SAL-cli`, `SAL-mcp`, `SAL-web`) are licensed under the **Apache License 2.0** (see [LICENSE](./LICENSE)). `SAL-web` is strictly the public read-only explorer frontend, separate from any optional third-party or private submission gateways. It never implements OAuth flows, login sessions, user accounts, or backend routes, and never requests, stores, or transmits private keys or bearer tokens.

## Features

- **Live Log Status & Explorer (`/`)**:
  - Compact status strip backed by `GET /v1/stats` showing total submissions, Roots / Branches / Leaves, verified backlinks, and an indexer sync indicator comparing `last_indexed_leaf + 1` against `log_tree_size` (linking directly to `/checkpoint`).
  - Dual-mode discovery: **Browse mode** (`GET /v1/entries`) with sort, domain, node type, backlink verification filters, and pagination; **Semantic Search mode** (`GET /v1/search`) displaying BGE-M3 similarity scores and highlighting rubric-v0.1 relationship pills.
- **Entry Detail, Verdict & Lineage (`/entry/:leafIndex`)**:
  - Parallel fetching of `GET /v1/entry/:leafIndex` and `GET /v1/entry/:leafIndex/lineage`.
  - Project metadata, per-URL backlink verification badges, `last_checked_at` timestamps, and subtle callout when a mutable metadata overlay leaf (`metadata_update_leaf_index`) is active.
  - Immutable functional claims, taxonomy/CPC/tags, AI classification verdict panel, hand-rolled provenance lineage tree, cryptographic proof summary with direct C2SP raw tile links, and live SVG badge preview with one-click Markdown and HTML embed snippets.
- **CLI, Local Submission & MCP Setup (`/connect`)**:
  - Copyable JSON snippets for hosted read-only MCP (`VITE_SAL_MCP_URL`) and local stdio MCP (`SAL_MCP_ENABLE_SUBMIT=true`), `sal-cli` quickstart examples, and an offline client-side draft manifest validator (`schemas/manifest-v0.1.schema.json`).
  - Optional external gateway CTA rendered **only** when `VITE_SAL_GATEWAY_URL` is configured at build time.
- **Static Client Discovery (`/.well-known/sal-config.json`)**:
  - Machine-readable endpoint discovery document for external CLI, MCP, and verification clients.

## Tech Stack

- React 19.3, TypeScript, Vite 8, React Router v8 (`react-router` / `react-router/dom`)
- Node.js 22.22+ (ESM baseline)
- Plain modular CSS with CSS custom properties (light/dark mode via `prefers-color-scheme` + user toggle)

## Build-Time Configuration

All endpoints are injected at build time via Vite `VITE_SAL_*` environment variables (see [`.env.example`](./.env.example)):

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_SAL_SITE_URL` | `https://sal.arflabs.dev` | Canonical public URL of this portal (used in badge embed links and share URLs) |
| `VITE_SAL_API_URL` | `https://sal-api.arflabs.dev` | `SAL-indexer` REST API and `/v1/badge/:leafIndex.svg` endpoint |
| `VITE_SAL_LOG_URL` | `https://sal-log.arflabs.dev` | `SAL-log` append-only tlog (`/checkpoint`, `/v1/submit`, `/tile/...`) |
| `VITE_SAL_MCP_URL` | `https://sal-mcp.arflabs.dev/mcp` | Hosted read-only `SAL-mcp` endpoint |
| `VITE_SAL_ORIGIN` | `arflabs.dev/sal/v1` | Logical C2SP checkpoint origin identifier |
| `VITE_SAL_GATEWAY_URL` | `""` (empty) | Optional external submission gateway URL. When empty, all web-submit/login UI is completely omitted. |

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

Run type-checking, tests, and production build:

```bash
npx tsc --noEmit
npm test
npm run build
```

## Self-Hosting & Domain Configuration

When operating your own SAL instance or migrating to a custom domain:

1. **Update `public/.well-known/sal-config.json`:**
   - Replace `log_vkey` with your `SAL-log` public verification key (C2SP note verifier key).
   - Update `origin`, `site_url`, `api_url`, `log_url`, and `mcp_url` to match your deployment.
   - Set `gateway_url` to a string URL if you operate an external submission gateway, or leave it `null` for read-only deployments.
2. **Update `Content-Security-Policy` in [`nginx.conf`](./nginx.conf):**
   - Update `connect-src` to allow your `SAL-indexer` API and `SAL-log` origins (defaults: `https://sal-api.arflabs.dev https://sal-log.arflabs.dev`).
   - Update `img-src` to allow your `SAL-indexer` API origin so live SVG badges render properly (default: `https://sal-api.arflabs.dev`).
3. **Optional legacy tlog redirects:**
   - If you previously hosted `SAL-log` on the apex domain and move it to a dedicated subdomain, uncomment the `/checkpoint`, `/tile/`, and `308 /v1/submit` redirect blocks in [`nginx.conf`](./nginx.conf).

## Deployment (Docker & Coolify)

`SAL-web` ships with a multi-stage [`Dockerfile`](./Dockerfile) (`node:22-alpine` -> `nginx:alpine`).

### Build Locally with Docker

```bash
docker build \
  --build-arg VITE_SAL_SITE_URL=https://sal.arflabs.dev \
  --build-arg VITE_SAL_API_URL=https://sal-api.arflabs.dev \
  --build-arg VITE_SAL_LOG_URL=https://sal-log.arflabs.dev \
  --build-arg VITE_SAL_MCP_URL=https://sal-mcp.arflabs.dev/mcp \
  --build-arg VITE_SAL_ORIGIN=arflabs.dev/sal/v1 \
  --build-arg VITE_SAL_GATEWAY_URL="" \
  -t sal-web:latest .

docker run --rm -p 8080:80 sal-web:latest
```

### Deploying on Coolify (`sal.arflabs.dev`)

1. Create a new **Application** in Coolify pointing to your `SAL-web` repository with the **Dockerfile** build pack.
2. Set the domain to `https://sal.arflabs.dev` and container port to `80`.
3. Configure the `VITE_SAL_*` variables in Coolify as **Build Variables** (since Vite bakes them into the static bundle during `npm run build`).
4. Configure Coolify's HTTP health check path to `/healthz` (returns `200 ok`).
5. Verify after deploy:
   - `https://sal.arflabs.dev/healthz` returns `200 ok`
   - `https://sal.arflabs.dev/.well-known/sal-config.json` returns `application/json` with `Access-Control-Allow-Origin: *`
