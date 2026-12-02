# Product UI

The default app is blank by design. Build the requested feature inside
`SurfaceApp`'s `.zoom-surface-content`; preserve its single `useZoomApp()`
instance, the scroll region, the `zoom-app-viewport` size container, and the
debug gutter. The simulator chrome in `src/preview` is not product UI.

## Host Header Ownership

Zoom Desktop and PWA supply the embedded app's title bar, Marketplace icon,
app name and host controls. Start product content with the task workspace or a
compact toolbar for mode/status and feature actions. Keep the app name and logo
in the host title bar; a second branded header consumes the small iframe twice.
Give the product workspace an accessible name with `aria-label` or a meaningful
task heading. A standalone browser landing page may have its own branding, but
keep that separate from the embedded workspace.

Review both an app-only screenshot and a full simulator/real-client screenshot
with the host title bar visible, in collapsed and expanded modes. Confirm one
visible app identity, accessible workspace/actions, and no empty branding gutter.

## Customer-facing App Scope

A polished demonstration uses the requested product workflow. Keep presentation
examples, fixture launchers and test/reset actions in tests or presenter notes;
include extra business workflows only when the user requests them. Ordinary
product settings and history are appropriate when they serve the requested task.

Diagnostics are an explicit development aid. Deliver the app with
`NEXT_PUBLIC_DEBUG_ZOOM_APP=false` in both build configuration and hosted runtime
unless the user requests visible diagnostics. The existing flag removes both
the debug button and its reserved gutter. Keep simulator tools confined to the
local preview; verify the actual delivered UI with diagnostics off.

## Reuse First

| Need | Import |
| --- | --- |
| Primary, secondary, or quiet action; labelled icon action | `Button`, `IconButton` from `@/src/ui/Button` |
| Labelled input or textarea with hint and validation feedback | `TextField`, `TextArea` from `@/src/ui/TextField` |
| Status with a text label; compact empty state | `StatusBadge`, `EmptyState` from `@/src/ui/Feedback` |
| Optional System/Light/Dark preference | `AppearanceSelect` from `@/src/ui/AppearanceSelect`, passed `{theme: zoom.theme}`; leave it out of the blank starter. |
| Contact Center engagement and variables | Pass the existing `zoom` object to `useEngagementContext` and `useEngagementVariables` in `@/src/zoom` (one module per hook). |

`app/layout.tsx` already loads `src/ui/tokens.css` and `src/ui/controls.css`.
This starter-owned PRISM-style palette is not Zoom's internal token package.
Do not add another theme provider. Use the shared hook's appearance policy below.

## Container And Appearance Contracts

The existing `useZoomApp()` exposes `viewport: { width, height }` measured in the
app's own frame, and `theme: { mode, source, preference, setPreference }`.
Product CSS chooses its layout from actual container geometry, independently of
`expanded`, `onExpandApp` or command acknowledgements. PWA can resize with missing
or stale SDK events. Choose a breakpoint for the feature; 480px for wider calculator
controls is only an example. A generic SDK view signal or 600px viewport heuristic
cannot name the product layout. Preserve expression/result/selection and focus by
keeping state mounted through resizing.

Wire app-owned panel controls to `toggleExpanded('expand')` and
`toggleExpanded('collapse')`. Offer both actions when the host view is
unknown or its last event may be stale. The no-argument toggle remains available
for callers that already know the current view. A successful SDK command
acknowledges the request. Use the measured frame to verify the resulting layout.

`preference` accepts System/Light/Dark as `system|light|dark`. System follows browser
media changes; a user override persists across reloads and wins over browser preference.
Storage failure must leave the app usable. The source distinguishes browser/system,
user override and simulator. Zoom's independent appearance remains unknown without
a documented host signal; do not inspect parent DOM or use undocumented messages.
`AppearanceSelect({theme})` is a reusable optional control, disabled under simulator
override. Simulator themes stay explicit and do not overwrite saved preferences.
Reuse existing semantic light/dark tokens for every choice; keep the default UI blank.

Write feature-scoped CSS for grid, spacing and responsive layout. For example:

```css
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--zoom-space-2);
  color: var(--text-text-stronger-neutral);
}

@container zoom-app-viewport (max-height: 400px) {
  .secondaryDetails { display: none; }
}
```

Use semantic roles: `--fill-fill-primary` for primary actions,
`--text-text-on-primary` for their labels, and the status tones for feedback.
Use `currentColor` for outline icons. Ask before changing the shared palette
or adding a UI/styling framework. If a primitive is missing, extend the kit
with existing tokens. Do not duplicate controls in feature stylesheets.

## Working Example

Read [ProductUiExample.tsx](../tests/fixtures/ProductUiExample.tsx) for an
engagement-aware note editor with native labels, keyboard activation and status
feedback. It is a Playwright-only example with synthetic context and no remote
persistence. Adapt the pattern; do not import the fixture into the app.
Use a button action for saves in the simulator: its iframe intentionally
disallows native form submission.

```bash
npm run lint:styles
npm exec -- playwright test --project=preview product-ui.spec.ts
```

The style check reports hard-coded colors, shared-token redeclarations, and
inline JSX styles in product files under `app/` and `src/`. It skips the
canonical token file, simulator files, and test fixtures. It is a static
guardrail, not a guarantee against external or dynamically injected styles.
For generated UI, check light and dark, expanded and short 320/390px collapsed panels,
visible focus, and simultaneous access to primary controls. Add a PWA-shaped iframe
case below 600px, absent/stale SDK expansion events, independent host/browser themes,
blocked storage, preference reload and resize persistence. These are synthetic checks;
report real-client evidence separately using the [release gate](development.md#real-client-release-gate).
