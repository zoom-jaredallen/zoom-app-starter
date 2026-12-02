# Agent Guidance

This repository is a blank Zoom Desktop/PWA embedded surface template. Phase 1 targets Zoom Contact Center first, while still supporting Meeting, Phone, or combined Surface apps when the Marketplace manifest requests those products. Build compact workflows from actual available container dimensions.

## Build and test a feature

1. From the project root run `npm run setup:check` and install with `npm ci`. Build the requested workflow in `src/components/SurfaceApp.tsx`; update `zoom-app.contract.json` when its products, capabilities or OAuth needs change.
2. Launch `npm run preview:zoom` and use the printed URL. Exercise the feature with synthetic inputs at both panel sizes. Replace the empty-canvas block in `tests/product.spec.ts` with a user action and its expected result. Run `npm run test:product:quick` first. With the launcher running, set `ZOOM_PREVIEW_URL` to its quoted URL for this command. Check the resulting interaction and screenshot. Run `npm run verify:app` for final local verification.
3. When the user asks for a testing tunnel or a Zoom Dev manifest, execute [Prepare the tunnel and manifest](README.md#prepare-the-tunnel-and-manifest) on their behalf. Set `ZOOM_APP_NAME` in `.env.local` from the user's app name or feature prompt. Preserve an explicitly configured name and developer contact details. Report any metadata fields still using placeholders with the verified file and its Development URLs. Keep any requested tunnel running for their test.

## Product UI

- Let Zoom own the app title and icon; start embedded content with the task workspace or compact feature toolbar. Follow [Host header ownership](docs/product-ui.md#host-header-ownership) and review the full host-and-app view.
- Before editing UI or CSS, read [Product UI](docs/product-ui.md). Build inside the existing surface shell and reuse `@/src/ui/Button`, `@/src/ui/TextField`, and `@/src/ui/Feedback` before creating controls.
- Use the existing `useZoomApp().viewport` (`{width,height}`) and `.theme` (`{mode,source,preference,setPreference}`); [Product UI](docs/product-ui.md#container-and-appearance-contracts) defines layout, persistent preferences and optional `AppearanceSelect({theme})`. Keep the default canvas blank.
- Use `src/ui/tokens.css` for colors and control styling. Write feature-scoped layout CSS; no raw palette values, token overrides, or new UI framework without explicit approval. Run `npm run lint:styles`.

## Guardrails

- Never expose ZOOM_CLIENT_SECRET, access tokens, refresh tokens, or account IDs in client components, logs, generated docs, or browser-visible config.
- Keep Zoom Apps SDK calls in client components and call `zoomSdk.config` before invoking other SDK APIs.
- Keep Zoom REST API calls in `app/api/*` routes or server modules.
- Preserve the required Zoom OWASP headers in `next.config.ts`: Strict-Transport-Security, X-Content-Type-Options, Content-Security-Policy, and Referrer-Policy.
- Use the browser preview workflow below, then test with preview and mock mode disabled inside the Zoom Desktop client surface you are targeting.
- Prefer small panels, dense controls, and direct actions over marketing-style layout.
- Validate changes in expanded and collapsed states before handing off.
- Keep TypeScript and TSX files at or below 200 lines unless the user explicitly approves a larger file.
- Propagate `traceId` through API responses and structured logs for anything that touches OAuth, Zoom REST APIs, or debugging endpoints.
- Keep the initial `SurfaceApp` visually blank. Do not add demo cards, sample workflows, landing-page content, or explanatory copy unless the user asks for a real feature.
- Keep the debug icon gated by `NEXT_PUBLIC_DEBUG_ZOOM_APP=true`; it is for development diagnostics, not product UI.
- Keep `zoom-app.contract.json` aligned with the app intent, products, SDK APIs, OAuth scopes, deployment URLs, and debug expectations.
- Before live actions, check existing approval covers the account, app/resource and action. A combined approved create/PWA/install/queue setup carries forward unchanged; request only missing or expanded scope using a concrete validated candidate. Production, deletion and broader access require explicit action authorization.
- Prefer reusable ZCC modules over new ad hoc SDK parsing: `useEngagementContext`, `useEngagementVariables`, `useRunningContext`, `useZoomOAuth`, `useZoomDiagnostics`, `zoomApiClient`, and `createTraceLogger`.

## Zoom SDK Notes

- Request only the SDK capabilities needed by the current feature.
- Contract required/optional APIs drive SDK config and manifest generation. With no Zoom REST requirement, use `oauth.flow: "none"` and `oauth.scopes: []`; do not add profile authorization to a local utility. Marketplace/MCP authorization is separate.
- Honor `getSupportedJsApis().supportedApis` and config unsupported APIs. Surface-specific reads wait for running context; no ZCC reads outside `inContactCenter`.
- SDK expansion commands require bounded acknowledgement; optional `onExpandApp` signals describe SDK view only. Actual frame geometry drives product layout even with missing/stale events. Distinguish unsupported event support from a viewport heuristic; neither certifies product layout.
- Read context after successful config. Keep `onRunningContextChange` and `expandApp` optional for PWA; unsupported events must not block startup. Subscribe/reconfigure on supported context events only.
- Use Zoom Apps SDK `0.16.27` or later for Contact Center support.
- Use in-client OAuth for user-authorized Zoom API access.
- Use Zoom-compatible PKCE plain challenge handling for `zoomSdk.authorize`.
- Do not request or call `promptAuthorize` by default for Contact Center apps; gate optional OAuth helpers from `getSupportedJsApis`.
- Keep debug OAuth probes read-only against `/api/zoom/me`; they must report session state without launching authorization UI.
- Treat Meeting, Phone, Contact Center, and user context as optional because availability varies by running context, license, and account settings.
- For Contact Center apps, prefer `getEngagementContext`, `getEngagementStatus`, `getEngagementVariableValue`, `getAppVariableList`, and the engagement change events.
- Sequence Contact Center reads from the active `engagementId`; do not call engagement status or variable value APIs before the engagement context is known.
- Timeout optional SDK calls and render a usable shell even when a surface-specific API is unavailable or delayed.
- Timeout `zoomSdk.config` and surface a sanitized `config timeout` or `config error` diagnostic instead of leaving the app in `booting`.
- Re-run `zoomSdk.config` after supported user/running-context changes, then refresh context reads; Zoom can change SDK permissions after authorization prompts.
- For Phone apps, prefer `getPhoneContext`, `makePhoneCall`, and the phone call lifecycle events.
- Use `SameSite=None; Secure; HttpOnly` cookies for embedded Zoom OAuth session cookies, and prefer server-side token storage for production apps.

## Delivery Checklist

- Before dependency installation run `npm run setup:check`; heed disk warnings and reuse installed Chromium. Do not omit native optional dependencies or claim a copied node_modules fixture is a clean install.
- Run `npm run verify:app` once for local handoff. It runs the product matrix, simulator smoke and `check`, including contract validation, typecheck, tests and build.
- Before deployment, verify the OpenNext build and smoke the Worker with `npm run preview`; Next build alone is insufficient. See [Cloudflare](docs/development.md#cloudflare).
- `npm run test:render` when UI or security headers change.
- `npm run test:release` before delivery; see [Clean release UI](docs/development.md#clean-release-ui) for local production and deployed-origin checks. Preserve resolved `data-debug` on the surface shell so the gate waits for runtime config.
- Use `npm run verify:agent` when machine-readable regression output is requested.
- Verify no secret-like values are committed.
- Confirm Development Home URL, redirect URL, and domain allow list match the deployed HTTPS URL.
- In the product spec, call `preview.setFrameSize({ width, height })` after changing view or theme. It closes simulator controls and verifies the iframe viewport. Assert critical output and primary controls simultaneously visible without scrolling at 320/390px collapsed widths and short iframe heights; use `expectPrimaryWorkspace` in `tests/helpers/previewLayout.ts` and capture clean product screenshots. Reachability after `scrollIntoViewIfNeeded` is insufficient.
- Preserve `.zoom-surface-shell` viewport sizing, `.zoom-surface-content` independent scroll region, named `zoom-app-viewport` size container and reserved debug gutter. Use height-aware container queries to reduce secondary content before primary controls are clipped.

## Browser Preview Workflow

Read [Browser Preview](docs/development.md#browser-preview) when implementing UI, SDK state flows, or browser tests; it defines scenarios, launcher options, artifacts, and the native checklist.

1. From the app directory, run `npm run preview:zoom -- --scenario zcc-inbound-voice-active --view expanded --theme system --open`. Use the readiness JSON URL for the dev-only `/__zoom-preview` shell marked `Simulated Zoom environment`; it embeds the actual app with a fake SDK.
2. Open **Zoom simulator** from the bottom-right launcher for scenario, view/theme, running-context Apply, and guarded ZCC events. Exercise **Expand app** / **Collapse app**, **Reload app**, **Close app** / **Reopen app** in the app header. The ordinary app remains blank; view/theme and close/reopen retain its mounted iframe. Playwright uses `tests/helpers/previewDriver.ts`, waiting for readiness and command acknowledgements instead of fixed sleeps. Capture sanitized snapshots and SDK traces on failure.
3. Use `test:product:quick` during feature edits. The final `verify:app` includes the smoke checks for SDK readiness, views/themes, mobile fit and disabled preview. Run the broader `npm run test:preview` when changing simulator behavior. Report simulation evidence separately from real-client results.
4. Deploy with server flag `ZOOM_PREVIEW_MODE` unset and mock mode disabled, verify the preview route returns 404, and complete the **real-client release gate** in Zoom Workplace before declaring integration complete. Record unavailable native checks as pending.

Keep preview server-authorized: public flags or query parameters alone must not activate it. Use synthetic fixtures only. Preview OAuth models presentation states; never send fake codes to real `/api/zoom/oauth/*` routes, call real `/api/zoom/me` sessions or Zoom token endpoints, or load real credentials/customer data. Isolate feature REST requests with synthetic fixtures. Simulator success does not certify Marketplace configuration, native permissions, WebView behavior, or real OAuth.

Inspect **Current running context** separately from **Draft running context** and its submitted-action feedback. The simulator's compact SDK event log keeps up to 200 sanitized entries beside actions; **Simulator diagnostics** adds shell snapshots, dimensions and last command outcome. Use the gated **in-app debug icon** for the actual app's Debug diagnostics. See the README for driver overlay entrypoints, UI-only `resetIdentity` for acknowledged UI/raw reset, trace-only draft retention and test-only real-hook fixtures. Assert actual app consumption separately from acknowledgement. Preserve strict protocol version 1: optional `expectedEngagementId` belongs only on the command envelope and rejects stale ZCC status/variable events before mutation. Preserve the nine scenario IDs; Phone and Meeting simulation remain outside coverage.

## Debugging

- Use `/api/debug/health` to confirm sanitized runtime readiness without exposing credentials.
- Enable `NEXT_PUBLIC_DEBUG_ZOOM_APP=true` for SDK/config state, running context, supported/unsupported APIs, measured width/height, SDK view source, appearance source/preference, versions and sanitized errors. Product layout is feature-owned; a template version is not an app build identity. Missing build metadata stays unknown.
- For PWA manifest/iframe headers, Local Test receipts and queue preflight, read [Real-client release gate](docs/development.md#real-client-release-gate). For compilation timeouts and rerun reporting, read [Deterministic tests and evidence](docs/development.md#deterministic-tests-and-evidence).
- Use `npm run debug:health` with `APP_URL=https://your-preview.example.com` to inspect a running deployment.
- Use Playwright traces from `npm run test:render` when diagnosing rendering, layout, header, or interaction failures.
- Keep logs structured JSON with consistent `traceId` values so local output, hosting logs, and agent reports can be correlated.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
