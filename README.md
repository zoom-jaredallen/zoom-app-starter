# Zoom App Starter

Build a Zoom App with Claude Code or Codex and try it in a local browser simulator. The blank Next.js app targets Contact Center by default and supports Phone and Meeting contracts.

## Start a new app

Select **Use this template** on GitHub or clone this repository. Open the project root in Claude Code or Codex. Try this prompt:

> Build a phonetic alphabet translator for Contact Center. Launch the simulator, enter a callsign, and check the result in both collapsed and expanded views.

Use Node.js 22.12 or newer. From the project root:

```sh
npm run setup:check
npm ci
npm run preview:zoom -- --open
```

The launcher prints the local simulator URL. Select a synthetic engagement, change the panel size, and interact with your feature. Local simulation runs without Zoom credentials, a tunnel or an MCP server. To run the browser smoke checks:

```sh
npx playwright install chromium
npm run test:preview:smoke
```

Build the feature in `src/components/SurfaceApp.tsx`. Configure its products, SDK APIs and REST scopes in `zoom-app.contract.json`. Codex reads [AGENTS.md](AGENTS.md) and Claude Code imports the same guidance through [CLAUDE.md](CLAUDE.md).

## Test inside Zoom Development

Ask Claude Code or Codex:

> Create a temporary tunnel for this app, generate the Zoom Development manifest using that tunnel, and give me the file to import. Keep it running while I test.

### Prepare the tunnel and manifest

Run this workflow from the app root when prompted. If the user supplies an HTTPS origin or this app already has a running tunnel, reuse that origin with the [existing endpoint workflow](#use-an-existing-https-endpoint). For a manifest-only request with no known origin, ask which endpoint to use or whether to open a temporary tunnel.

1. Run `npm run setup:check` and install dependencies with `npm ci` if needed. Check `cloudflared --version`. If missing, install the [Cloudflare CLI](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) using the platform’s package manager (on macOS with Homebrew, `brew install cloudflared`). Quick Tunnels work without a Cloudflare account.
2. Create `.env.local` from `.env.example` only if absent. Use the project's existing app and developer metadata. Keep secrets local. For the real-client server set `ZOOM_PREVIEW_MODE=false`, `NEXT_PUBLIC_ZOOM_MOCK_MODE=false`, and `NEXT_PUBLIC_DEBUG_ZOOM_APP=false` for the build and runtime.
3. Start `npm run dev:zoom` in a persistent terminal session. Wait for the app to serve on loopback. If port 3000 is busy, use a free port via `PORT` and pass that same port to the next command.
4. In a second persistent session, run `npm run dev:tunnel` (or `npm run dev:tunnel -- --port <port>`). Wait for **Development manifest** and **Home URL** in this session’s output. The helper writes `zoom-manifest.dev.json` from the origin Cloudflare assigned. A file left over from an earlier run is insufficient evidence of success.
5. Open the generated JSON. Compare these values with the HTTPS origin printed by the running helper:

   | Manifest field | Expected value |
   | --- | --- |
   | `features.development_home_uri` | The exact tunnel origin |
   | `oauth_information.development_redirect_uri` | The origin followed by `/api/zoom/oauth/callback` |
   | `oauth_information.oauth_allow_list` | Contains that full callback URL |
   | `features.domain_allow_list` | Contains an entry whose `domain` is the tunnel hostname |

6. Fetch `/api/zoom/config` through the public origin and confirm HTTP 200 with `previewMode` and `mockMode` both false. Allow a short retry for DNS propagation. If connectivity fails, report the actual error and distinguish file generation from public reachability.
7. Give the user a link to the generated file in their checkout, the home URL, callback, and allowed hostname. Tell them the tunnel is public while running. Keep both processes alive for testing, retain their session handles, and stop the processes you started when the user asks to close the test. If the tunnel restarts, repeat the checks with the newly assigned origin and hand over the refreshed file.

### Import and test in Zoom

1. In Zoom Marketplace, open the intended General App under **Created apps**. For a fresh test, use **Build app → General app → Create** first.
2. Select **Development → Basic information → Manage manifest**. In **Manage manifest file**, the download icon beside **Manifest file** saves a copy of the current configuration. Review it before updating an existing app because the upload replaces its manifest.
3. Under **Manifest upload**, select **Update new manifest** and choose the generated `zoom-manifest.dev.json` (JSON, up to 2 MB). After Zoom accepts it, download the saved manifest and compare the home URL, callback, and both allow lists with the running tunnel. Confirm the selected products and permissions. [Zoom manifest documentation](https://developers.zoom.us/docs/build-flow/manifests/)
4. For in-client OAuth, copy the Development client ID and secret to `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` in `.env.local`. Set `ZOOM_REDIRECT_URI` to the callback printed by the helper. Leave the public redirect override empty. Restart **only** `npm run dev:zoom` so the tunnel URL stays valid.
5. Install through **Local Test** and open the app on its configured Zoom surface. For Contact Center, enable the visual app for the intended test queue and check it during an eligible engagement. Stop the tunnel with Ctrl+C. A new quick tunnel gets a new hostname; regenerate the manifest, update the Development app and refresh the local callback before testing again.

### Use an existing HTTPS endpoint

An ngrok endpoint, named Cloudflare Tunnel or development deployment works with the same exporter:

```sh
npm run manifest:dev -- --url https://your-app.example.com
```

The exporter reads the app contract and developer metadata from the environment or `.env.local`. It writes the same import file and prints the URLs to review. Use the same four field checks above against the supplied origin, then return the file and Development URLs to the user.

## Sample apps

The [sample gallery](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples) lives in the Marketplace MCP repository and requires access to that repository.

- [Scientific calculator](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/calculator)
- [NATO translator](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/nato-translator)
- [RSS reader](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/rss-reader)
- [Weather](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/weather-app)
- [Timezone compare](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/zoom-timezone-compare)

## Browser Preview

The dev-only `/__zoom-preview` shell displays **Simulated Zoom environment** and renders the actual app in a same-origin iframe. A fake SDK exercises app state and events through the existing SDK loader. Preview controls stay outside the iframe; the default app remains blank until you build product UI.

Run the preview commands from the project root.

```bash
npm run preview:zoom -- --scenario zcc-switch-engagement --view collapsed --theme dark --open
npm run test:preview-contract
npm run test:preview:smoke
npm run test:preview
```

`--scenario` chooses a built-in scenario, `--view` accepts `expanded` or `collapsed`, and `--theme` accepts `light`, `dark`, or `system`. `--open` opens the browser. The launcher binds to `127.0.0.1`, selects an available port when the default is busy, and prints a JSON readiness line with `event: "zoom-preview-ready"`, `url`, `pid`, and `scenario`. Use that URL rather than assuming a port. `--port <number>` requests a specific port; an occupied explicit port or unknown scenario fails. Stop the launcher with Ctrl-C to stop its child server.

URLs preserve the selected initial state, for example:

```text
http://127.0.0.1:<port>/__zoom-preview?scenario=zcc-switch-engagement&view=collapsed&theme=dark
```

Use the shell to select/reset scenarios, advance transitions, change view/theme, and inspect the SDK call/event timeline. Reset before reproducing a failure. Phone and Meeting SDK flows are outside the initial Contact Center scenario coverage.

### Desktop Controls

The shell presents a simulated Zoom Workplace frame, Contact Center engagement list/summary, and the actual app panel. The ordinary app stays blank; simulator chrome is outside product UI.

- Open **Zoom simulator** from the bottom-right launcher. Choose Scenario, Expanded/Collapsed, Light/Dark/System, Advance scenario, or Reset scenario. **Current running context** shows the acknowledged state (Unavailable before acknowledgement); **Draft running context** stays separate until Apply. Feedback identifies the submitted context and command, not a later draft.
- The app header exposes **Expand app** / **Collapse app**, **Reload app**, and **Close app**. Close hides the mounted iframe; **Reopen app** restores it without losing app state. View/theme changes preserve iframe identity. Reload starts a new iframe generation and bridge initialization.
- Contact Center controls select an active engagement, emit Active/Disconnected/Wrap up/End status, edit a variable with Apply variable, and emit synthetic authorization success/failure. They require an acknowledged bridge, ready SDK configuration, supported/requested capabilities, and applicable engagement state. Disabled controls explain the missing prerequisite; Reset/Reload remain recovery controls for config timeout/error scenarios.
- The simulator includes a **compact SDK event log** beside the actions: up to 200 sanitized call/result/event/error entries and Clear trace. Open **Simulator diagnostics** using the shell diagnostics button or Show simulator diagnostics for measured iframe dimensions, last command outcome, sanitized snapshot, the same bounded SDK log and Copy sanitized snapshot. It is separate from the **in-app debug icon**, gated by `NEXT_PUBLIC_DEBUG_ZOOM_APP=true`, which opens the actual app's Debug diagnostics. Only one shell overlay opens at a time; Escape/outside dismissal restores focus, with modal sheets on narrow screens.

Guarded ZCC status/variable events carry optional `expectedEngagementId` on the `event.emit` command envelope only. A stale active engagement rejects the command before mutation. Preserve strict protocol version 1, existing SDK event payloads and snapshot schemas. UI-only `resetIdentity` reconciles successful UI and raw reset acknowledgements, including same-scenario resets; validated command/result correlation and document lifecycle checks protect it from replay and old replies. Dirty variable drafts survive trace-only updates. Geometry and overlay state stay outside simulator snapshots. Acknowledgement confirms simulator application; actual app consumption requires app outputs or fresh-read trace assertions.

| Scenario | Exercise |
| --- | --- |
| `zcc-inbound-voice-active` | Active voice engagement for an authorized agent. |
| `zcc-wrap-up` | Disconnected, wrap-up, and ended transitions. |
| `zcc-switch-engagement` | Switch engagement while an earlier response is delayed. |
| `zcc-messaging-multiple` | Independent state across messaging engagements. |
| `zcc-variable-change` | App and engagement variable update events. |
| `zcc-unauthorized` | Disconnected API authorization presentation. |
| `zcc-unsupported-api` | Optional capability unavailable. |
| `zcc-config-timeout` | SDK configuration timeout diagnostics. |
| `zcc-sdk-error` | Sanitized SDK read errors. |

### Activation And OAuth Safety

The launcher sets the server-only `ZOOM_PREVIEW_MODE=true` flag for its development server. Without that flag, `/__zoom-preview` must return 404. `NEXT_PUBLIC_ZOOM_PREVIEW_MODE` and `zoomPreview=1` alone cannot authorize simulation. Keep the flag unset in deployments and real-client tests, and verify 404 on the deployed route. `NEXT_PUBLIC_ZOOM_MOCK_MODE=true` remains available for a basic blank browser shell; it does not provide scenario coverage.

Use only synthetic identities, engagement values, and fake authorization codes. Preview OAuth covers presentation states and synthetic events only. Never exchange a fake code through real `/api/zoom/oauth/*` routes, probe a real session through `/api/zoom/me`, call Zoom's token endpoint, or use real client IDs, secrets, tokens, or customer data in scenarios. Feature-specific REST calls need isolated synthetic fixtures; SDK simulation does not make arbitrary application API requests safe. Preview results cannot prove real OAuth scopes, cookies, token exchange, or REST access.

### Deterministic Tests And Evidence

First-feedback smoke: `npm run test:preview:smoke` runs five focused checks with one worker
and saves screenshots, sanitized snapshots and SDK traces under `test-results/`, even on
success. Override free test ports with `PREVIEW_TEST_PORT` and `PREVIEW_DISABLED_TEST_PORT`.
Use an installed Playwright Chromium runtime; otherwise `npx playwright install chromium`
provisions it when browser downloads are permitted. Keep the full suite and real-client
release gate for release validation; adapt blank-starter assertions to requested product UI.

Use `openZoomPreview(page, options)` from `tests/helpers/previewDriver.ts` for Playwright. Startup waits for `preview.ready` and bridge-ready completion of the initial acknowledgement; commands wait for request-ID acknowledgements. Use `selectScenario`, `setView`, `setTheme`, `advance`, `emit`, `reset`, `snapshot`, and `trace` to drive reproducible state. UI setters auto-open the simulator; `openSimulator` and `closeSimulator` explicitly control it. `openShellDiagnostics` opens Simulator diagnostics; `openDiagnostics` opens the actual app's Debug diagnostics. `command` validates requests; `rawCommand` permits protocol rejection tests. Raw commands, `emit`, and snapshot/trace requests work with shell overlays and the app panel closed. Avoid fixed sleeps and direct mutation of simulator internals. Test both frame sizes and light/dark themes, including delayed, unsupported, timeout, and error states.

`tests/fixtures/PreviewInteractionApp.tsx` is a test-only app using the real hook and bridge to assert engagement consumption and input/iframe identity. Its Playwright helper intercepts only the preview iframe document; no production route serves the fixture. The starter bundles this test source, while the normal app remains blank.

Failed `npm run test:preview` runs retain Playwright screenshots/traces and attach `zoom-preview-snapshot.json` and `zoom-sdk-trace.json` to the test results. Report the scenario, URL, view, theme, command, and sanitized artifacts with failures. These are simulator evidence, not native certification.

Give cold Next compilation a separate bounded startup budget. Prewarm both shell and
app routes before starting the product-interaction deadline; await iframe and bridge
readiness. Record cold/prewarmed startup duration. A timeout before SDK trace/snapshot
availability does not establish a simulator protocol failure. Retain failed artifacts
and report each rerun, its changed startup conditions and result.

Add synthetic PWA-shaped iframe cases for a wider panel below 600px (480px is an example),
missing `onExpandApp`, stale collapsed SDK events, independent parent/browser themes,
blocked storage, preference reload and resize persistence. Keep result and primary
actions visible together and preserve state/focus. These checks supplement short
320/390px panels; they do not establish behavior in a real PWA.

From the generated app directory, run the focused synthetic PWA regressions:

```bash
npm run test:pwa
```

This selects `pwa-` specs in the preview project with one worker. A separate bounded
startup budget prewarms shell/app routes before interaction timing. Keep startup reports
and failed artifacts; report any explicit rerun separately. The command supplements
the full preview suite and real-client release gate.

### Test contracts and generated variants

Generic SDK/listener tests use `tests/fixtures/generic-zoom-app.contract.json`, an explicit
Contact Center contract with broad capabilities. Browser suites opt into
`genericHostContract` through `tests/helpers/previewTest.ts`; the fixture mounts the real
Zoom hooks in a test-only canvas. Interaction and PWA fixtures use the same explicit
contract. These fixtures preserve integration coverage when a product narrows its APIs
or disables OAuth. No production route serves them.

App-contract validation, ordinary preview smoke, the actual blank-canvas check and
clean release tests still exercise the real app contract/UI. Adapt product assertions
when adding UI, and retain generic listener/refresh assertions. Fixture document GETs
retry at most twice for `ECONNRESET`; HTTP error responses are preserved without retry.

### Real-Client Release Gate

The workflow is `npm run preview:zoom` -> interact/test -> `npm run test:preview` -> deploy -> real Zoom Workplace smoke test. The **real-client release gate** is required before declaring the Zoom integration complete:

1. Deploy to HTTPS with preview and mock mode disabled; verify `/__zoom-preview` returns 404.
2. Confirm Development URLs, domain allow list, target client manifest support, tester installation and Contact Center Visual apps visibility. Use Local Test > Allow even for a REST-free app; see receipt behavior below.
3. Before modifying queue assignment for Closed testing, preflight the actual queue's closed history and authorized test scope. A historic call may belong to another queue. Use existing eligible history; do not place outbound calls to fabricate it or change unrelated apps.
4. Open an eligible engagement in each targeted client and confirm real SDK `config()` succeeds, running context is `inContactCenter`, and contract-required APIs are supported. Check engagement context/status and a real transition only when the feature requires them.
5. Verify actual frame resizing and product layout separately from SDK view signals. Capture real-client dimensions and product evidence; test appearance overrides and persistence after refresh when present. Unsupported optional `onExpandApp` or `onRunningContextChange` events must not block a PWA app.
6. When the app requires OAuth, authorize from an explicit user action and confirm the real server session and required API access.

Browser success does not certify Marketplace configuration, native permissions, account/license availability, WebView behavior, or Zoom client defects. Record any unperformed real-client checks as pending.

For `zoom_get_app_installation_status`, pass optional
`requirements: {inClientOAuth,requiredSdkApis,pwaClient}`: OAuth is required when
`contract.oauth.flow !== 'none'`, required APIs come from `contract.sdk.requiredApis`
(filter `authorize`, `onAuthorized`, `promptAuthorize` for flow `none`), and PWA follows
`contract.surface.clients` including `pwa`. Omission retains legacy defaults. Report an
older fixed diagnostic's mismatch instead of adding unnecessary OAuth, APIs or scopes.
Ambiguous/unmatched installation identifiers mean `unknown` with evidence; reconcile
app/client IDs internally without printing them or inferring an API-side cause from UI success.
Verify editor links: current Local Test uses `/develop/applications/{appId}/test?mode=dev`; an old
`/user/build/setting/...` URL can open collaborators.

## App Contract

`zoom-app.contract.json` records the app intent, Contact Center product selection, required SDK APIs, OAuth scopes, deployment expectations, and debug readiness checks. Keep it aligned with Marketplace and code changes:

For a local calculator or other app that needs no Zoom REST access, set `oauth.flow`
to `none` and `oauth.scopes` to `[]`. The runtime omits authorization capabilities,
disables token/profile routes and labels OAuth disabled. Marketplace installation and
the MCP's account authorization remain separate. The REST-free callback returns 303 to
`/zoom/install`, an informational receipt, not installation verification. It clears the
authorization code from the address bar without token exchange or rendered credentials;
do not enable REST OAuth to make installation look successful. Requested contract APIs drive SDK
configuration and default manifest generation; do not add unnecessary capabilities.

`surface.clients` is optional with schema default `['desktop']`; the starter JSON selects
`['desktop','pwa']`. `createZoomSurfaceManifest` derives
`features.zoom_client_support.pwa_client.enable` from those clients and ZCC products.
Validate and read back that setting before claiming PWA support. Keep
`onRunningContextChange` and `expandApp` in optional APIs for PWA, and read context after
successful config; unsupported events must not block the initial read.
The Marketplace MCP generator/create inputs `pwaClient`, `sdkApis` and `inClientOAuth`
are optional: supply contract clients, requested required/optional APIs and OAuth need,
filtering authorization helpers when OAuth is `none`.

The shell fits the current viewport, reserves a development debug gutter and gives
product content its own scroll region. Use the named `zoom-app-viewport` size container
for width- and height-aware layouts. `useZoomApp().viewport` exposes `{width,height}`
measured in the app's own frame; product CSS chooses its own breakpoint independently
of SDK expansion state. Its `theme` exposes `{mode,source,preference,setPreference}`;
see [Product UI](docs/product-ui.md#container-and-appearance-contracts) for persistent
System/Light/Dark, browser versus unknown Zoom appearance and optional
`AppearanceSelect({theme})`, disabled under simulator override. Product tests should use `expectPrimaryWorkspace` to assert
critical outputs and actions visible together without scrolling, at 320/390px collapsed
widths and short heights. Close diagnostics and capture clean product screenshots
separately; smoke saves `app-clean.png` alongside scaffold diagnostics.

```bash
npm run validate:contract
```

## Environment

- `NEXT_PUBLIC_ZOOM_CLIENT_ID`: public Zoom Marketplace app client ID.
- `NEXT_PUBLIC_ZOOM_REDIRECT_URI`: public OAuth callback URL.
- `NEXT_PUBLIC_ZOOM_MOCK_MODE`: `true` for regular browser work, `false` inside Zoom.
- `ZOOM_PREVIEW_MODE`: server authority for dev-only simulation; set by `preview:zoom`, unset for deployment and real Zoom tests.
- `ZOOM_CLIENT_ID`: server-side client ID.
- `ZOOM_CLIENT_SECRET`: server-side client secret. Never expose this in client code.
- `ZOOM_REDIRECT_URI`: server-side OAuth callback URL.
- `ZOOM_API_BASE_URL`: Zoom REST API base URL.
- `ZOOM_APP_BASE_URL`: HTTPS base URL used by `npm run manifest`.

## Vibe Coding Flow

The expected agent flow is:

1. Build the Zoom Desktop embedded surface experience in `app/page.tsx` and `src/components`, keeping API calls behind `app/api/*` routes.
2. Use browser preview to interact with the actual app and run `npm run test:preview`.
3. Import the Development manifest when real integration is in scope.
4. Configure local or hosting secrets securely from the development credentials.
5. Deploy to HTTPS, update Marketplace Development URLs, and complete the real-client release gate above.

Use the reusable ZCC app kit before writing new SDK plumbing: `useEngagementContext`, `useEngagementVariables`, `useRunningContext`, `useZoomOAuth`, `useZoomDiagnostics`, `zoomApiClient`, and `createTraceLogger`.

## Cloudflare

The template includes OpenNext scripts for Cloudflare Workers:

```bash
npm run preview
npm run deploy
```

`npm run preview` is the Cloudflare runtime preview. Use `npm run preview:zoom` for the SDK simulator.

Before deployment, use `npm run preview` to build OpenNext and verify the generated
Worker's HTML, public config, iframe headers, gated diagnostics and relevant receipt/auth
routes. A successful `next build` alone does not prove the Worker build or runtime.
Report Next build, Worker smoke, simulator and real-client outcomes separately, using
the installed dependency versions and lockfile for version evidence.

Store `ZOOM_CLIENT_SECRET` as a hosting secret, not in source control.

## Security Headers

Zoom Apps require OWASP secure headers on rendered HTML responses. This template sets `Strict-Transport-Security`, `X-Content-Type-Options`, `Content-Security-Policy`, and `Referrer-Policy` in `next.config.ts`.

For PWA iframe embedding, preserve CSP `frame-ancestors` for the intended Zoom origins
and check hosting/proxy responses for conflicting `X-Frame-Options`. PWA startup and
rendering must not depend on the `x-zoom-app-context` header. Protected REST requests
still require their own authentication.

## Guardrails And Debugging

Keep diagnostics gated and nonsensitive: report measured frame dimensions, SDK view
support/source, readiness, supported APIs, and appearance mode/source/preference. Only
feature code can identify its product layout. Label the app build/deployment identity
separately from template and SDK versions; missing build metadata stays unknown. A
default template version does not prove which build is running.
Report runtime/production and full devtool dependency audits separately, with command and
scope. Zero runtime findings does not establish that all packages are clean.
The starter template version is `0.2.1`; set `NEXT_PUBLIC_APP_BUILD_ID` before building
to identify the app build. Its default `not configured` is an honest missing-value label,
not a deployment ID.

Run the full local gate:

```bash
npm run check
```

### Clean Release UI

Run `npm run test:release` before delivery. It builds an isolated optimized Next
app with diagnostic, mock and simulator modes disabled, then checks light/dark
appearance at 320x340, 390x553, 568x497 and 720x565. It requires the actual runtime
config to report those modes off and waits for resolved `data-debug="false"`.
The check rejects diagnostic buttons/containers and reserved shell padding or
content offsets. Normal product controls and content padding are preserved.

To check an already deployed app instead of building/starting a local server:

```bash
RELEASE_TEST_URL=https://your-app.example.com npm run test:release
```

Use the app origin without a path, credentials or query. The test uses fresh
browser contexts and GET requests; it does not override hosted flags, inject a
simulator, authenticate, or mutate the deployment. Debug-enabled deployments fail
the gate. Each case saves `release-clean.png` in its Playwright output directory;
failures retain screenshots/traces. This verifies delivered UI, while Zoom SDK
integration still requires the real-client release gate.

Useful focused commands:

```bash
npm run audit:secrets
npm run validate:contract
npm run lint:loc
npm run test:app-kit
npm run test:render
APP_URL=https://your-preview.example.com npm run debug:health
npm run verify:agent
```

`npm run verify:agent` emits JSON with per-check status and a trace ID, which makes it easier for Codex, Claude, Cursor, or CI to report exactly what failed. Set `INCLUDE_RENDER_TESTS=true` to include both render and clean-release Playwright checks in that machine-readable run.

## Samples and reusable test fixtures

Generated-app contract tests validate the app's selected products, capabilities and OAuth flow. Generic SDK regression tests use explicit capabilities and `tests/fixtures/generic-zoom-app.contract.json`, independently of the app contract; removing optional permissions must not force feature apps to request test-only APIs.

The manifest generator adds the basic `zoomapp:inmeeting` installation scope even when `oauth.flow` is `none` and REST scopes are empty. Company/developer listing metadata is provided through the manifest CLI environment fields, not arbitrary contract properties.

The health route includes the configured `NEXT_PUBLIC_APP_BUILD_ID` (`not configured` when absent), using the same identity as SDK diagnostics. It reports configuration booleans without exposing credentials. Local `.dev.vars*`, `*.local.json`, `*.local.jsonc` and `*.local.md` files are ignored; safe `.dev.vars.example` files may be committed.
