# PDFFun V6 Ultimate development checklist

## Code and verification

- [x] Preserve the tested development build at [85d8b16](https://github.com/pdffun-site/pdffun-studio-pro/commit/85d8b1628f4deed0d58208130c22d947502b01d2). That run passed 18 Node checks, 114 Chromium tool and site checks, and four Chromium identity checks. All 101 tool outputs passed.
- [x] Keep 101 tools free and registration optional. Document processing stays in the browser.
- [x] Implement Super Admin account controls, styled browser access pages, and opt-in guest and member analytics. Local Worker and Chromium checks passed.
- [x] Generate public SEO metadata and a sitemap for 109 indexable routes. Build checks confirmed publisher-ID validation and omission of ads.txt and the sitemap from private packages.
- [x] Verify offline PDF output and navigation cache handling in Chromium.
- [x] Verify the development-only [GitHub Actions run](https://github.com/pdffun-site/pdffun-studio-pro/actions/runs/48852541965) on `991b361`. It passed 18 Node checks, 116 Chromium tool and site checks, and four Chromium identity and analytics checks. This includes 101 tool outputs and two new mobile RTL checks.
- [ ] Complete production performance and Core Web Vitals verification.
- [x] Add right-to-left rendering and 53 shared interface translations for Arabic and Urdu, plus localized names for eight common tools.
- [x] Expand the shared interface to seven languages with German and Portuguese, including common tool names and keyboard skip navigation.
- [x] Verify Dutch, Polish and Vietnamese shared interface copy and common tool names.
- [x] Expand the shared interface to 21 languages with Japanese, Korean, Simplified Chinese, Turkish, Russian, Ukrainian, Swedish and Bengali. Each new locale covers 54 shared strings and eight common tool names. All 17 targeted Chromium localization tests passed, including mobile Arabic and Urdu RTL.
- [x] Localize Merge, Split and Organize descriptions in the shared tool library and workspace in all 21 languages. Translate the Merge separator and Split range labels in all 21 languages and preserve the Split input when switching languages.
- [x] Localize Rotate and Crop PDF descriptions and the rotation angle, crop margin and page order labels in all 21 languages. Add Crop PDF names to the 18 locales that lacked them.
- [ ] Finish the tool catalog. Spanish and French have all 101 tool names. The other 18 non-English locales have 38 of 101 names each. Each of the 20 non-English locales has 5 of 101 descriptions. The remaining tool-specific controls, standalone tool pages, help and legal pages still need translation.
- [x] Prepare PWA icons and launcher shortcuts with Android release prerequisites. See [Android preparation](ANDROID-RELEASE.md).
- [ ] Build and install-test an Android APK with Android SDK tooling.
- [x] Audit production and development dependencies. GitHub Actions ran npm audit and reported zero vulnerabilities for this lockfile.
- [ ] Repeat the advisory audit before release.
- [ ] Verify public indexing and live AdSense readiness with the intended hosting and publisher settings.

## Tool-name continuation checkpoint

- [x] Translate 12 additional tool names across all 18 incomplete locales. This adds 216 names and brings each locale to 22 of 101.
- [x] Translate 16 more tool names across all 18 incomplete locales, adding 288 translations and bringing each locale to 38 of 101.
- [ ] Finish the 63 remaining names per incomplete locale. Add matching tool IDs from `pdffun-engine.js` to `commonToolNames` in `locale.js`. Start with `pdf-to-webp`, `pdf-grayscale`, `pdf-invert-colors`, `rasterize-pdf`, `pdf-page-report` and `pdf-metadata-report`.
- [ ] Keep array entries in this order when adding titles: `ar`, `ur`, `de`, `pt`, `it`, `id`, `hi`, `nl`, `pl`, `vi`, `ja`, `ko`, `zh-Hans`, `tr`, `ru`, `uk`, `sv`, `bn`. Update the catalog coverage assertion after each batch.

## Android continuation checkpoint

- The Android 14 emulator installed the signed test APK, opened a fixture through DocumentsUI, generated a rotated PDF and listed the saved file in shared storage on earlier attempts. Subsequent picker runs were intermittent, so the full emulator check is still open.
- The latest harness uses a short fixture filename, permits the picker's appended accessibility label, and can switch the picker to list view. Host ADB pulls the saved PDF and verifies its page count and 90-degree rotation.
- Before distribution, require the final emulator job to pass and validate a physical device.
- Final regression on `61093dc` passed all 157 checks (28 Node, 125 Chromium, and four identity). Eight targeted localization and Android export browser checks passed before that run. The dependency audit reported zero vulnerabilities.
- The final Android emulator job still stalled inside DocumentsUI before delivering a file to the app. The fixture-name change did not resolve the handoff. Before another whole-suite run, confirm the actual picker selection and callback using the [emulator evidence](https://github.com/pdffun-site/pdffun-studio-pro/actions/runs/48973608787/artifacts/16616204389), then run the Android flow in isolation.

## Private rollout

- [x] Add Windows **VerifyPrepared** mode to check the existing private files and local config without a reinstall, rebuild, or config rewrite.
- [ ] Confirm the local preflight and Free-plan details. Remote migrations, Worker provisioning and hostname activation require explicit approval.

- [x] Verify active owner-only Worker, environment revision 10, and an archived rollback version. Previous live OAuth rotation, admin authorization and logout checks are recorded in the [security checklist](SECURITY-CHECKLIST.md).
- [ ] Restore Sites Git source access. The previous retry returned 502. The current Cloud executor failed to initialize, so a fresh authenticated Git retry is pending.
- [ ] Save an archive-backed private Site version from its matching pushed source. Preserve the current version and its environment bindings as the rollback target.
- [x] Fail closed if analytics is flagged on before the required D1 tables and columns are available. Regression coverage exercises migration while retaining an existing admin session.
- [ ] Apply and verify D1 migration 0002 before enabling analytics. Live D1 currently lists only users, sessions, login_requests and admin_events.
- [ ] Verify private Google sign-in, Super Admin, sign-out, access protection, D1 cleanup, opt-in analytics and opt-out on the new version. Roll back to the archived version if those checks fail.

Production and the main branch require explicit release approval.
