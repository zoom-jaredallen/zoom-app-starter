# Dependency security maintenance

The 2 December 2026 baseline uses Next.js and its ESLint config 16.4.6, OpenNext Cloudflare 1.20.19, and Wrangler 4.170.0. Install from the committed lockfile with `npm ci`. Node.js 22.12 or newer is required by Wrangler; `setup:check` checks that minimum before installation.

Two scoped npm overrides replace vulnerable exact pins in current upstream releases:

- `@node-minify/terser` → `terser@5.51.4`: fixes [source-map source disclosure](https://github.com/advisories/GHSA-6jpm-p5cq-9q44). OpenNext AWS still selects the wrapper's 10.x line, which pins Terser 5.46.0.
- `miniflare` → `ws@8.23.1`: fixes [unbounded automatic pong buffering](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). Wrangler's Miniflare release still pins ws 8.21.0.

Both replacements stay within the dependency's existing major version. Remove an override only when the parent resolves a patched version without it, then rerun the full audit, checks and Worker build. Do not suppress advisories or use `npm audit fix --force` to bypass compatibility review.

Run `npm audit` after dependency changes. For Workers deployment, validate the OpenNext Worker locally and run the hosted release UI check.
