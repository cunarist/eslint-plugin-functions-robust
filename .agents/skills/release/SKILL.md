---
name: release
description: Cut a release of this plugin, only when the user asks
---

Release only when the user asks. Never run `npm publish` yourself, never push
a bare `v*` tag, and never create the release page without the user's go-ahead,
because the published GitHub release is what publishes through CI.

1. Bump `version` in `package.json` and `meta.version` in `src/plugin/index.ts`
   together. `tests/package-meta.test.ts` fails if they drift.
2. Run `vp check`, `vp test`, `vp pack` and `vp run docs --check`.
3. After the user approves, create the GitHub release `vX.Y.Z`. The publish
   workflow checks the tag against `package.json`.
