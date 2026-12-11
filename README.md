# PDFFun Studio Pro

PDFFun is a browser-based PDF workspace. Its tools process documents locally and use self-hosted open-source libraries. The site offers 101 tools, a local workspace for favorites and tool history, English/Spanish/French navigation and catalog names, and an installable web app. Individual descriptions, help pages and some tool settings remain in English.

## Development

Use Node.js 24 or later.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

To test with an existing Chromium executable, set `PDFFUN_CHROMIUM` to its path. The browser test command serves `dist/` on an ephemeral local test process. `npm run build -- --private` sets the generated HTML and robots policy to noindex and omits advertising configuration. The build generates the tool detail pages, catalog links and sitemap from the enabled tool list.

Public builds generate canonical URLs, sharing metadata, structured data and the sitemap for the indexable pages. The build reports duplicate titles, descriptions or URLs. Private builds emit noindex directives and a robots block, and omit the public sitemap and sharing metadata.

The development branch is `development/v6-ultimate`. The public website is [pdffun.link](https://pdffun.link/).

## Optional Google sign-in and Super Admin

The static preview runs without identity services. In a configured Cloudflare Worker, `npm run build -- --identity --private` activates the Account section on the workspace page. The Worker implements Google OpenID Connect code exchange with PKCE and nonce verification. An initial successful login registers the Google subject in D1. Sign-in sessions are hashed in D1 and use a secure, HttpOnly cookie. Super Admin access is checked server-side using explicitly configured Google subjects. Admin account changes are recorded in D1.

For an authorized development setup, use `server/wrangler.example.toml`, initialize a development D1 database with `server/migrations/0001_identity.sql`, and configure the development HTTPS origin and Google OAuth **web** client. The Google OAuth redirect URI is the Worker origin plus `/auth/callback`. Set `GOOGLE_CLIENT_SECRET` as a Worker secret. Add verified Google subject IDs to `ADMIN_GOOGLE_SUBJECTS` to grant administrator access. Run `npm run test:identity` for Chromium coverage of account creation, repeat sign-in, sign-out and Super Admin controls. It uses the built identity UI, the app’s Worker and signed test tokens against local SQLite. Google’s live consent flow and the deployed database need separate private-preview validation.

### Owner-only Sites Worker preview

The private Sites package is built with `node scripts/build-sites-preview.mjs <preview-site-project-id>`. The package is generated in `.sites-preview/` and declares a D1 binding named `DB`.

In the **private preview Site** environment variables, set `PUBLIC_ORIGIN` to its exact HTTPS origin, `GOOGLE_CLIENT_ID` to a development web OAuth client ID and `GOOGLE_CLIENT_SECRET` as a secret. In Google Cloud, register the preview origin plus `/auth/callback` as an authorized redirect URI. If the consent screen is in testing mode, add only the intended test Google accounts.

After the intended test admin signs in, open `/api/me` in that same signed-in browser to retrieve their Google `subject`. Set `ADMIN_GOOGLE_SUBJECTS` to that subject in the private Site settings and redeploy the private version for the setting to take effect. Use a separate regular test account to check the access boundary.

## Advertising configuration

A public build can generate `ads.txt` by setting `ADSENSE_PUBLISHER_ID` to the publisher ID supplied by Google. The app loads no advertising scripts. Publisher verification, consent settings and live ad integration are separate from the development preview.

## Optional usage analytics

Apply `server/migrations/0002_usage.sql` after the identity migration on a development D1 database, then enable `USAGE_ANALYTICS_ENABLED=true` on the private Worker. The workspace setting is off by default in each browser. An opted-in browser sends one catalog ID for each successful tool run. Guest counts are grouped by tool and UTC day. Signed-in counts are linked to the member's account via the existing server session. The admin dashboard shows the last 30 days. Analytics are approximate and may omit offline runs, blocked requests or runs over the daily counter cap. After switching off sharing, the browser sends no further usage events. Existing aggregates age out as described in the security checklist.
