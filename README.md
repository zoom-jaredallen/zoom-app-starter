# Zoom App Starter

Build a Zoom App with Claude Code or Codex. The Next.js starter opens as a blank panel in a local Contact Center simulator. The default app uses the Zoom Apps SDK and needs no REST OAuth credentials. Phone and Meeting contracts are also supported for real-client development.

## Start a new app

Select **[Use this template](https://github.com/zoom-jaredallen/zoom-app-starter/generate)**, clone your new repository, and open its root in Claude Code or Codex. Try this prompt:

> Build a phonetic alphabet translator for Contact Center. Launch the simulator, enter a callsign, and check the result in both collapsed and expanded views.

For a local run, use Node.js 22.12 or newer with npm. From the project root:

```sh
npm run setup:check
npm ci
npm run preview:zoom -- --open
```

The launcher prints the local simulator URL. Select a synthetic engagement, change the panel size, and interact with your feature. Local simulation runs without Zoom credentials, a tunnel or an MCP server. After installation, the starter checks whether its version of Playwright can launch headless Chromium. If it reports a missing browser, run `npx playwright install chromium` before the automated tests. The interactive simulator uses your own browser.

Build the feature in `src/components/SurfaceApp.tsx`. In [the product test](tests/product.spec.ts), replace the empty-canvas check with a user action and its expected result. Run the smallest light panel (320 × 340) first:

```sh
npm run test:product:quick
```

If the simulator is already open, reuse its server from another terminal in the same checkout. Replace the example URL with the quoted URL printed by your launcher. The quick test verifies the checkout and preview configuration before running.

```sh
ZOOM_PREVIEW_URL='http://127.0.0.1:3030/__zoom-preview' npm run test:product:quick
```

Open `test-results/product-quick/<case>/product.png` to inspect the interaction. For final local verification, run `npm run verify:app`. It runs the full product spec across eight size/theme combinations, the enabled and disabled simulator smoke checks, and `npm run check` once each. It reports stage timings and stops on the first failure. Full product screenshots are under `test-results/product/`.

Configure its products, SDK APIs and REST scopes in `zoom-app.contract.json`. Codex reads [AGENTS.md](AGENTS.md) and Claude Code imports the same guidance through [CLAUDE.md](CLAUDE.md).

## Test inside Zoom Development

Ask Claude Code or Codex:

> Create a temporary tunnel for this app, generate the Zoom Development manifest using that tunnel, and give me the file to import. Keep it running while I test.

### Prepare the tunnel and manifest

Run this workflow from the app root when prompted. If the user supplies an HTTPS origin or this app already has a running tunnel, reuse that origin with the [existing endpoint workflow](#use-an-existing-https-endpoint). For a manifest-only request with no known origin, ask which endpoint to use or whether to open a temporary tunnel.

1. Run `npm run setup:check` and install dependencies with `npm ci` if needed. Check `cloudflared --version`. If missing, install the [Cloudflare CLI](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) using the platform’s package manager (on macOS with Homebrew, `brew install cloudflared`). Quick Tunnels work without a Cloudflare account.
2. Create `.env.local` from `.env.example` only if absent. Set `ZOOM_APP_NAME` to the app name in the prompt, or derive a concise name from the requested feature (for example, `Phonetic Translator`). Preserve an explicitly configured app name and the project's company and developer contact details. Keep secrets local. For the real-client server set `ZOOM_PREVIEW_MODE=false`, `NEXT_PUBLIC_ZOOM_MOCK_MODE=false`, and `NEXT_PUBLIC_DEBUG_ZOOM_APP=false` for the build and runtime.
3. Start `npm run dev:zoom` in a persistent terminal session. Wait for the app to serve on loopback. If port 3000 is busy, use a free port via `PORT` and pass that same port to the next command.
4. In a second persistent session, run `npm run dev:tunnel` (or `npm run dev:tunnel -- --port <port>`). Wait for **Development manifest** and **Home URL** in this session’s output. The helper retries the public config endpoint for up to two minutes and writes `zoom-manifest.dev.json` only after it receives HTTP 200 with preview, mock, and debug all disabled. A file left over from an earlier run is insufficient evidence of success.
5. Open the generated JSON. Compare these values with the HTTPS origin printed by the running helper:

   | Manifest field | Expected value |
   | --- | --- |
   | `features.development_home_uri` | The exact tunnel origin |
   | `oauth_information.development_redirect_uri` | The origin followed by `/api/zoom/oauth/callback` |
   | `oauth_information.oauth_allow_list` | Contains that full callback URL |
   | `features.domain_allow_list` | Contains an entry whose `domain` is the tunnel hostname |

6. Check the printed app name and report any placeholder warnings. If verification reports `ENOTFOUND`, the machine running the helper could not resolve the new hostname. Check DNS on the test network or use an existing reachable HTTPS endpoint.
7. Give the user a link to the generated file in their checkout, the home URL, callback, and allowed hostname. Tell them the tunnel is public while running. Keep both processes alive for testing, retain their session handles, and stop the processes you started when the user asks to close the test. If the tunnel restarts, repeat the checks with the newly assigned origin and hand over the refreshed file.

### Import and test in Zoom

1. In Zoom Marketplace, open the intended General App under **Created apps**. For a fresh test, use **Build app → General app → Create** first.
2. Select **Development → Basic information → Manage manifest**. In **Manage manifest file**, the download icon beside **Manifest file** saves a copy of the current configuration. Review it before updating an existing app because the upload replaces its manifest.
3. Under **Manifest upload**, select **Update new manifest** and choose the generated `zoom-manifest.dev.json` (JSON, up to 2 MB). After Zoom accepts it, download the saved manifest and compare the home URL, callback, and both allow lists with the running tunnel. Confirm the selected products and permissions. [Zoom manifest documentation](https://developers.zoom.us/docs/build-flow/manifests/)
4. The blank app needs no REST credentials. If your feature uses in-client OAuth, copy the Development client ID and secret to `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` in `.env.local`. Set `ZOOM_REDIRECT_URI` to the callback printed by the helper. Leave the public redirect override empty. Restart **only** `npm run dev:zoom` so the tunnel URL stays valid.
5. Install through **Local Test** and open the app on its configured Zoom surface. For Contact Center, enable the visual app for the intended test queue and check it during an eligible engagement. Stop the tunnel with Ctrl+C. A new quick tunnel gets a new hostname; regenerate the manifest, update the Development app and refresh the local callback before testing again.

### Use an existing HTTPS endpoint

An ngrok endpoint, named Cloudflare Tunnel or development deployment works with the same exporter:

```sh
npm run manifest:dev -- --url https://your-app.example.com
```

The exporter reads the app contract and uses the same app name and developer metadata from the environment or `.env.local`. It lists remaining placeholder fields on stderr. It writes the same import file and prints the URLs to review. Use the same four field checks above against the supplied origin, then return the file and Development URLs to the user.

## Sample apps

The optional [sample gallery](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples) lives in a separate, private Marketplace MCP repository. These links require access to that repository. The starter and its test fixtures are self-contained.

- [Scientific calculator](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/calculator)
- [NATO translator](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/nato-translator)
- [RSS reader](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/rss-reader)
- [Weather](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/weather-app)
- [Timezone compare](https://github.com/zoom-jaredallen/zoom-marketplace-mcp/tree/main/samples/zoom-timezone-compare)

## Development reference

For simulator scenarios, SDK contracts, real-client checks, troubleshooting, and Cloudflare Workers deployment, see the [development reference](docs/development.md). The [product UI guide](docs/product-ui.md) covers embedded layouts, themes, and shared controls.

## License

[Apache License 2.0](LICENSE).
