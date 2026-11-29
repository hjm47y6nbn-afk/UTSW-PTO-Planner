# Leave and Retirement Planning

Private owner-only Sites app with an event-based leave projection and retirement vacation calculator. Design approved November 29, 2026. Policy sources and unresolved payroll rules are visible in the app.

## Runtime

Dependency-free Cloudflare Worker ES modules. Hosted Sites authentication supplies the user identity. An R2 JSON record per authenticated user stores balances, leave events, scenarios and a bounded undo history. Conditional writes reject stale versions from another device. No credentials are included in the browser or source.

The initial Vinext setup could not install dependencies because registry.npmjs.org was unreachable. The production build instead copies a dependency-free Worker and its embedded assets. Runtime records are not in source control.

## Commands

`node scripts/build.mjs` followed by `node --test tests/*.test.mjs` validates the calculator, authorization, persistence and version conflict handling.

`node scripts/build.mjs` emits dist/server/index.js, its modules, embedded assets and the hosting manifest.

`node scripts/preview.mjs` starts a local development-only HTTP preview using an in-memory mock storage binding and local test identity. Neither the mock nor preview script is packaged for deployment.

## Limits

Payroll defaults remain assumptions until confirmed. No background notification provider is configured. The app does not submit leave requests. Floating holiday annual grants and later holiday calendars require reconciliation. Offline pages may display a cached snapshot; writes require connectivity. Backup export and restore are supported. Native Page and Space creation was unavailable.
