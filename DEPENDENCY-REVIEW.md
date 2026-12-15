# Dependency advisory review

Latest review: December 15, 2026. This is a scoped reachability review, not a clean security audit or a finding that the remaining advisories can be ignored.

## December 15, 2026 recheck

### Compatible update implementation

After the read-only review below, the targeted update changed only cross-spawn 7.0.6 → 7.1.2 and terser 5.51.2 → 5.51.4 in package-lock.json. Direct dependency declarations and overrides were unchanged. `npm ci --no-audit --no-fund` succeeded and `npm ls cross-spawn terser --all` showed valid resolutions through the existing parents.

The post-update application audit reports **13 affected packages: 12 moderate, 1 high, and no critical findings**. Cross-spawn and terser are no longer reported. Remaining packages are tar, minimatch, glob, readdir-glob, archiver, nitropack, nuxt, @nuxt/nitro-server, @nuxt/vite-builder, @nuxt/vite-server, @nuxtjs/tailwindcss, tailwind-config-viewer, and replace-in-file. Their parent-range constraints and follow-up work described below still apply; this is not a clean security audit.

The install reported deprecations for inflight, @koa/router, glob 7, and lucide-vue-next, and npm blocked esbuild's install script under the existing allowScripts policy. No script permission was changed.

Post-install verification: private Vitest coverage passed all 14 tests (93.84% lines and 78.30% branches for the selected utilities only); typecheck and the local production build passed. The captured build log contained no warning matches. The generated public directory contains no `.map` files, and the generated server manifest does not list cross-spawn, terser, tar, glob, or minimatch. These checks do not independently verify bundled-code reachability or the deployed Vercel artifact. Browser/device tests were not repeated for this update.

### Pre-update read-only baseline

Read-only checks on Node 24.20.0 and npm 12.2.0:

- `npm audit --json` reported **15 affected packages: 13 moderate, 1 high, and 1 critical**. These are package-level totals, not independent advisory counts.
- `npm --prefix tests audit --json` reported zero known vulnerabilities for the separate private test lockfile.
- Installed `cross-spawn@7.0.6` is reached through Nuxt devtools → execa 8.0.1. Execa allows `^7.0.3`; the registry offers 7.1.2. This is a same-major update candidate, not a verified fix until installed and tested.
- Installed `terser@5.51.2` is reached through Nitro's Rollup plugin and Vite. The registry offers 5.51.4, above the advisory's patched floor of 5.51.3.
- Installed `tar@7.5.23` is reached through Nitro → @vercel/nft → @mapbox/node-pre-gyp 2.0.3. The latest parent still requires `tar ^7.4.0`, whereas several current advisories require tar 8 or later. An ordinary same-major refresh cannot resolve all of these; no major override was applied.
- Installed minimatch 10.2.6 and 11.0.9 are affected. The registry offers 11.0.13, but archiver 8 still requires readdir-glob `^3.0.0`, whose minimatch range is on major 10. Readdir-glob 4 moves to minimatch 11 and is outside archiver's declared range.
- Additional moderate findings now propagate through Tailwind config viewer → replace-in-file → glob 7.2.3. The latest Tailwind module remains 6.14.0. npm's proposed downgrade to 3.3.4 was not applied.
- Nuxt 4.7.1 is available and this machine's Node version satisfies its engine range, but upgrading Nuxt is not proof that its transitive advisory chains are resolved.

The current local `node-server` build has no public `.map` files. Its generated server manifest does not list cross-spawn, tar, terser, minimatch, or glob. This is limited artifact evidence: it does not establish absence from all bundled code or verify the exact Vercel deployment.

No dependencies, lockfiles, hosting settings, or deployments were changed during this recheck. Next: propose and test same-major cross-spawn/terser updates first, then separately assess the parent upgrades needed for tar and glob chains. Do not use `npm audit fix --force` or suppress the remaining findings.

## December 2, 2026 recheck

`npm audit --json` exited 1 and reported **11 affected packages: 9 moderate, 1 high, and 1 critical**. These are package-level totals, not a count of independent advisory IDs. The November totals below are historical and no longer describe the current lockfile.

| Package/path observed with `npm ls --all` | Severity | Required follow-up |
| --- | --- | --- |
| Nuxt devtools → execa → `cross-spawn@7.0.6` | Critical | Review GHSA-ghv9-86vm-4v8m (Windows batch-file command injection); verify a compatible patched resolution. Do not expose the development server or pass untrusted commands/arguments to build tools. |
| Nitro → @vercel/nft → @mapbox/node-pre-gyp → `tar@7.5.23` | High | Review archive extraction/path traversal and resource-exhaustion advisories; latest registry version is 8.0.5, but parent compatibility must be checked before a major replacement. |
| Nitro → @rollup/plugin-terser and Vite → `terser@5.51.2` | Moderate | Review GHSA-6jpm-p5cq-9q44; patched range starts at 5.51.3. Check published source maps as part of artifact review. |
| Nuxt/Nitro → archiver → readdir-glob → minimatch | Moderate | Previous chain remains reported; minimatch also has GHSA-c859-jr93-m5j4. Do not apply npm's suggested Nuxt downgrade blindly. |

Registry inspection found Nuxt 4.7.1 with stable `ofetch ^1.5.1`; its Nitro adapter declares stable `unstorage ^1.17.6`, but still declares `nitropack ^2.14.0`. The prior prerelease dependency concern needs reassessment, not automatic carry-forward. This does not prove an upgrade resolves the audit. Nuxt 4.7.1 requires Node `^22.22.3 || ^24.15.0 || >=26.0.0`.

No dependency, lockfile, hosting setting, or deployment was changed in this recheck. Local `npm run typecheck` and `npm run build` passed with the existing installation. No clean install or private test-suite rerun was performed. The production artifact and its dependency reachability have not been inspected in this session; do not infer runtime safety from these build-tool paths.

- [ ] Test compatible patched resolutions for cross-spawn, tar, and terser, then rerun audit, typecheck, build, and the private suite.
- [ ] Evaluate Nuxt 4.7.1 in isolation with a supported Node version and inspect the resolved dependency tree.
- [ ] Inspect the exact Vercel artifact, entry point, and source-map exposure.

## Historical review — November 26, 2026

## Summary

`npm audit --json` now reports **8 moderate advisories** and no high or critical findings, down from 17 advisories including one high before the update.

Patches applied without `--force`, downgrades, peer-relaxing flags, or major overrides:

| Package | Before | After |
| --- | --- | --- |
| `nuxt` | `4.6.2` | `4.6.4` (`~4.6.4` in `package.json`) |
| `node-forge` | `1.4.0` | `1.4.4` |
| Tailwind/postcss-nested `postcss-selector-parser` | `6.1.4` | `6.1.6` |
| Standalone `postcss-selector-parser` | `7.1.6` | `7.2.1` |

The `~4.6.4` range avoids the `4.7.0` line, which pulls `unstorage@2.0.0-beta.0` and `ofetch@2.0.0-alpha.3` into a production build. No new runtime dependency was added.

Remote tarball fetching is disabled by default in this environment. The update was possible only with the per-command flag `--allow-remote=all`; no global npm configuration was changed.

## Verified after the update

- `npm ci --allow-remote=all` succeeded.
- `npm run typecheck`: clean.
- `npm run build`: production build succeeded.
- The private test archive still runs 200 passing tests with its own dependencies.

## Remaining advisories

### Nuxt chain (moderate)

- `nuxt@4.6.4` pulls `archiver@8.0.0`, which pulls `readdir-glob` in the affected `2.0.0`–`3.0.0` range. The advisory propagates through `nitropack`, `@nuxt/nitro-server`, `@nuxt/vite-builder`, and `@nuxt/vite-server`.
- npm's only suggested fix is downgrading Nuxt to `4.6.3`, which returns to other advisories. That downgrade is not accepted.
- These paths are build/server-tooling dependencies. The inspected standalone production output does not contain the affected build chain; this does not cover development, preview, or custom server presets.

### Test tooling removed from the public repository

- The public `package.json` no longer carries `vitest`, `@vue/test-utils`, `jsdom`, `@testing-library/vue`, `@vitest/coverage-v8`, or `@vitejs/plugin-vue`. This removed five advisories and leaves only the Nuxt build chain above.
- Those dependencies remain in the private test archive, which installs them separately. They are not part of the deployed application bundle.
- The remaining `minimatch` finding comes through the Nuxt chain, not through the removed test tooling.

## Reachability notes

- node-forge is used by listhen for local HTTPS certificate and PEM handling; no signature-verification calls were found in that implementation. node-forge and listhen are not in the inspected standalone production server output.
- CSS selector parsing happens at build time on project-owned styles. The parser is not in the inspected standalone production output. Do not add request-time CSS processing without reviewing this again.
- Do not expose the development server publicly. Do not use these dependencies to verify attacker-supplied signatures or certificates.

## Follow-up

- [ ] Recheck Nuxt 4.7.x or later for a release without prerelease runtime dependencies and with fixes for the remaining archiver/readdir-glob chain.
- [ ] Recheck the private archive's test tooling for a forward compatible fix; do not accept the suggested major downgrade without review.
- [ ] Rerun `npm audit --json` and this review after any lockfile, hosting, server preset, or input-processing change.
- [ ] Verify the exact deployed artifact and production entry point before release.

Do not suppress these findings or interpret successful tests/builds as proof that every advisory is patched. Runtime Node.js security updates and hosting security remain separate from npm package auditing.
