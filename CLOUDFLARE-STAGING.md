# Private Cloudflare staging with GitHub Actions

Status on 2026-12-11. This is a deployment design. No resources, credentials, routes, or databases were created or changed.

## Recommended architecture

Use a separate Cloudflare account on the Free plan if available. Otherwise use a dedicated staging Worker, staging hostname, and empty staging D1 database, with account-wide credential scope reviewed explicitly. The existing Sites Worker on revision 10 and production remain separate. Standard Cloudflare Workers supports deployment from GitHub Actions through Wrangler. This path uses Cloudflare's Workers API and a GitHub-hosted runner, so it does not depend on the managed Sites Git remote or the Cloud executor.

Use an existing Cloudflare-managed zone with a dedicated hostname approved for this purpose. Set up Cloudflare Access before attaching the staging Worker. Disable `workers_dev` and `preview_urls` explicitly. The one allowed route is the approved staging custom hostname. Every document, asset, API and OAuth path must be behind the same Access policy. Do not attach a route to an existing production hostname or switch nameservers for this task.

Use a deny-by-default Access application with an explicit operator allowlist and a short session duration. Use an Access service token only for approved automated smoke checks. Verify that signed-out requests to the root, a static asset, `/admin`, `/api/me`, and `/auth/callback` cannot reach the app. Add Worker-level Access JWT validation for the expected issuer and audience before publicly addressable deployment as defense in depth. Cloudflare Access at the staging perimeter and PDFFun Google sign-in are separate checks. Test an ordinary app member against the Super Admin boundary as well as the authorized admin flow.

[Cloudflare Workers CI guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) · [Worker routes](https://developers.cloudflare.com/workers/configuration/routing/) · [Access applications](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

## Credentials and bindings

| Item | Scope and storage |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Staging account only. Grant the minimum Workers Scripts write scope for deploy. Keep it in approved GitHub environment secrets. Set a short lifetime where available. |
| `CLOUDFLARE_ACCOUNT_ID`, staging Worker name, hostname and database ID | Non-secret deployment identifiers. Compare all of them to an explicit staging allowlist before the deployment job. |
| D1 migration credential | Separate staging-scoped token with D1 write for the approved migration job. Use D1 read-only access for schema inspection when supported. Never pass migration credentials to the build or regression job. |
| Cloudflare Access policy and route permissions | Configure once using an authorized operator account. CI does not need Access policy administration. Confirm the exact route or zone permissions required by the chosen Wrangler operation before assigning a token. |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Create a separate Google web OAuth client for staging. Register exactly `https://<approved-staging-host>/auth/callback`. Store the secret directly in the staging Worker. |
| `ADMIN_GOOGLE_SUBJECTS` | Staging Worker secret containing only explicitly authorized Google subjects. |
| `PUBLIC_ORIGIN` | Exact approved staging HTTPS origin, without a trailing slash. |
| `DB` and `ASSETS` | Bind the fresh staging D1 database and private-build static asset directory. Route `/auth/*`, `/api/*`, and `/admin` through the Worker before serving assets. |
| `USAGE_ANALYTICS_ENABLED` | Start at `false`. Enable only after the separate migration check and approval. |
| Access smoke credentials | Separate GitHub environment secrets with narrowly scoped Access service-auth rules. Exclude them from browser traces, logs, and public workflow artifacts. |

Build using Node 24, the checked-in lockfile, and a pinned Wrangler version. Use the private identity build and explicitly omit any advertising configuration. Never place secrets in Wrangler configuration, Git, public Actions artifacts, shell arguments, or test reports. Use a pre-approved configuration template with placeholder IDs in source and inject actual staging identifiers only in the protected job.

## GitHub approval boundary

Use a manually initiated, single-concurrency deployment job from trusted deployment code with protected environment approval. The job should take the full tested commit SHA, verify it is on `development/v6-ultimate`, and require a successful regression and audit for the same commit before accessing credentials. Use `contents: read` for checkout and avoid pull-request or fork-triggered deployment.

GitHub requires a `workflow_dispatch` workflow to exist on its repository's default branch. PDFFun's `main` is protected by the owner's instruction. The clean option is an owner-approved, separate operations repository with a manual workflow on its own default branch. It may check out the exact public PDFFun development SHA with no write access to that repository. Confirm that the chosen GitHub plan and repository visibility support the needed protected environment approval. If required reviewers or secret protections are unavailable, keep the deploy credential outside Actions and use an authorized operator-controlled Wrangler deployment instead. This document neither adds a deployment workflow nor grants deployment authority.

[GitHub manual workflow requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) · [GitHub deployment protection rules](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)

## D1 and rollout, after explicit approval

1. Record the approved commit, staging resource IDs, Access policy and known-good staging version. Leave Sites revision 10 as-is. Confirm Access is active for the dedicated hostname and external unauthenticated requests receive the Access gate before adding app routes.
2. Prepare an empty staging-only D1 database. Run the ordered migrations `0001_identity.sql` and `0002_usage.sql` against the explicit staging database binding after approval. Use Wrangler's remote migration commands with an explicitly selected staging configuration and target. A production database ID or a Sites database binding is a hard stop.
3. Verify the migration history and query the expected identity tables, both usage tables, and the usage index. Confirm analytics reports disabled. Verify the app still reports disabled if either aggregate schema is unavailable. The migration is additive.
4. Deploy the exact tested Worker and private assets to staging through Wrangler. Check unauthenticated edge denials first. Then use an authorized browser to exercise Google sign-in, administrator and regular-user access, logout, and D1 session cleanup. Keep analytics disabled during these checks.
5. After confirming the schema on the deployed binding, obtain approval to enable analytics. Test one opted-in guest run, one signed-in run, opt-out, and the corresponding aggregate rows. Keep test data out of any production or Sites database.

[Wrangler D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

## Free-plan checks

Cloudflare documents 100,000 Worker requests per day and 10 ms CPU per invocation on Workers Free. D1 Free documents 5 million rows read and 100,000 rows written per day, up to 5 GB total account storage and 500 MB per database. Access has a free tier for up to 50 users. Verify the account's current plan, remaining allowances, and the limits below before any setup. Use no paid add-ons or usage-based upgrades. A custom hostname requires an existing approved zone or a separately approved domain.

Workers Static Assets on Free documents up to 20,000 files per version and 25 MiB per individual asset. The isolated staging template runs the Worker before every route so every asset is gated by the Worker as well as by Access. Account for those requests in the Free-plan budget. Opt-in usage and the staging allowlist limit D1 writes. Monitor both D1 rows written and dashboard rows read during authorized tests. Private operations repositories may have GitHub Actions minute limits and feature restrictions that differ from the public PDFFun repo.

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Static asset limits](https://developers.cloudflare.com/workers/static-assets/platform/limits/) · [Access plans](https://www.cloudflare.com/plans/zero-trust-services/)

## Rollback

Record separate rollback targets for the existing Sites preview and the new staging Worker. On staging, first disable analytics if enabled. Restore the known-good staging Worker version with Wrangler rollback if its bindings still match. If the staging resources or bindings changed, redeploy the known-good commit with its recorded staging configuration. Verify Access, sign-in, Super Admin, logout, and disabled analytics again. A Worker rollback does not reverse D1 migrations. The old code can leave the additive usage tables in place. Do not drop or restore a database without separate approval. If the first-ever staging deployment fails, remove its staging route or keep the Access gate closed. Leave Sites revision 10 and production in place.

[Cloudflare Worker rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)

## Operator setup handoff

The source includes an Access-gated [staging Worker](server/staging-worker.mjs) and an inert [Wrangler example](server/wrangler.staging.example.toml). The example has no route, disables the default Worker and preview URLs, keeps analytics off, and runs the Access check before serving any assets. Use those files for the isolated environment only. Worker-first routing makes all staging traffic count against the Workers Free request allowance.

1. In the approved Cloudflare Free account, select a dedicated hostname in an existing approved zone. In Zero Trust, create a self-hosted application for the entire hostname with an explicit operator allowlist. Record the team issuer and application AUD in the protected staging job. Verify unauthenticated denials before uploading PDFFun. If a live probe requires an origin, use an approved harmless placeholder behind Access and verify that the placeholder marker is unreachable when signed out.
2. In Workers & Pages, create a new D1 database named for the staging environment. Record its ID in protected staging variables. Do not reuse an existing D1 database. Add the approved database ID to the staging config, use a D1-only write token for the staging migration, and check the applied migration list with a read-only credential where available. Leave analytics off.
3. In Google Cloud, create a separate Web OAuth client for staging and register only the exact staging callback. Limit the consent screen to authorized test users. Store the Google secret and the authorized admin subject allowlist directly as Worker secrets. Keep their values out of chat and workflow output.
4. Create a separate GitHub operations repository with a protected staging environment and manual approval. Pin its deployment to a PDFFun development commit that passed the regression, audit, and private bundle checks. Save the approved staging account, hostname, Worker name, and D1 ID as environment variables. Scope each credential to its own task.
5. Before any upgrade, record the serving staging version and its config. Treat the first rollout as a new installation with no previous staging version. If it fails, keep Access closed and remove the new route. Leave the archived Sites version untouched.

## Card-free option on Workers Free

This alternative applies if the isolated account can activate Workers Free and D1 Free without a payment method or authorization for overage charges. Cloudflare Zero Trust, custom domains, and paid upgrades are outside this path. The account owner must check the account's actual onboarding requirements. Stop if either service requests a card, paid plan, or billing authorization.

Use a new Worker at its exact `https://<worker>.<account-subdomain>.workers.dev` origin. The [card-free Wrangler example](server/wrangler.cardfree.example.toml) enables only the default Worker hostname, disables version preview URLs, and sets `run_worker_first = true` for every path. It has no domain route, real database ID, or credential. The [password staging Worker](server/password-staging-worker.mjs) rejects every other origin, and rejects all traffic if its credential digest is missing or malformed. Do not expose a separate asset hostname. Keep cache overrides off and start with a fresh hostname.

### Configure the gate after approval

1. In Workers & Pages, confirm that the isolated account shows **Workers Free**, can reserve its own `workers.dev` subdomain, and offers **D1 Free** without a card. Check the account's limits. The public hostname will reveal an authentication challenge while the app stays gated. Unauthenticated requests can still consume the free request allowance.
2. Generate a random 32-byte secret encoded as a 43-character base64url string using a trusted password manager or a local cryptographic random generator. Keep the raw password in the password manager and distribute it only through a secure channel to approved testers. Store the lowercase hexadecimal SHA-256 digest of the exact password as the Worker secret `STAGING_GATE_SHA256`. Do not put the password or digest in chat, Git, workflow output, or the public config. The Basic Auth username is `pdffun-staging`.
3. Create a new isolated D1 database and use a separate Google OAuth Web client with the exact `workers.dev` callback. Verify both staging migrations before testing. The Worker forces analytics off even if an environment variable is changed. Keep preview and OAuth secrets separate from the Sites preview and production.
4. Review the exact Worker name, account, hostname and D1 ID before releasing. After separate deployment approval, verify that anonymous requests to the root, assets, tools, APIs and callback all return 401 before entering a password. Verify that preview URLs are unavailable, the authenticated assets are non-cacheable, and the service worker cannot register. Test the Google round trip in an authorized browser. If the browser shows a Basic Auth prompt at the callback, authenticate before retrying the app flow. Finish with all 101 tools, a regular member, Super Admin, sign-out, and mobile checks.
5. Browser Basic Auth may stay cached after PDFFun signs out. Testers should use a dedicated private browsing session and close it to clear the outer login. Rotate the staging gate credential when access changes. Roll back to a previously verified gated staging Worker version or disable its `workers.dev` route if verification fails. Never roll back to an ungated build.

The staging Worker suppresses service-worker installation and adds private, no-store headers to every authenticated response. The outer gate protects routes before the app or asset binding receives a request. Google sign-in remains a separate account and role check. PWA installation and offline caching continue to be tested in the local browser suite. This option is intended for a small staging group with a shared gate password. It does not provide Zero Trust identity policy or per-tester revocation at the perimeter.

[workers.dev routing](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [Preview URL controls](https://developers.cloudflare.com/workers/configuration/previews/) · [Run Worker before assets](https://developers.cloudflare.com/workers/static-assets/binding/) · [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 Free pricing](https://developers.cloudflare.com/d1/platform/pricing/)

## Free manual rollout without GitHub credentials

Use this path if GitHub environment reviewers or branch protection require a paid plan. The private operations repository can record the checklist, approved application commit, and rollout results. Leave Cloudflare, D1, staging-password, and Google secrets out of GitHub entirely. The public application CI remains a credential-free way to verify the exact candidate commit.

### Prepare before rollout approval

1. On a trusted local computer, check out the full reviewed commit SHA from the application development branch. Confirm the public regression, audit and private bundle checks passed for that SHA. Use Node 24, `npm ci`, and an explicit reviewed Wrangler version. Run `node scripts/check-private-worker-build.mjs` to prepare and check the private identity build. Record the SHA and a checksum of the reviewed staging configuration.
2. Review the local Wrangler configuration against the isolated Cloudflare account, exact approved `workers.dev` origin, and staging D1 database ID. Use the password-gated entry point and Worker-first routing for every asset. Keep preview URLs and analytics disabled. Keep the configuration and any identifiers intended for the operator out of the public application repository.
3. Keep the staging gate password and Google client secret in a password manager. Keep the staging gate digest available for interactive Worker secret entry. Prepare short-lived API tokens scoped to the isolated account. Use Workers Scripts edit access for Worker operations and a separate D1-only token for migrations. Use separate temporary local sessions. Enter tokens without echo, avoid command-line arguments and shell history, then clear them after use. Do not attach credentials to the operations repository or Actions.

### Execute only after the corresponding approval

1. With the D1 credential, confirm the exact account and staging database before any remote command. Apply ordered migrations `0001_identity.sql` and `0002_usage.sql` only on the separate staging binding. Check Wrangler's applied migration list and read the staging schema to verify the identity and usage tables. If the account or database differs, stop.
2. With the Worker credential, create or update the dedicated password-gated Worker with `workers_dev = false`, `preview_urls = false`, and no custom routes during initial provisioning. If a secret command creates a deployment version, keep that Worker unexposed. Add `STAGING_GATE_SHA256` and `GOOGLE_CLIENT_SECRET` interactively. Keep the analytics flag false. Keep `ADMIN_GOOGLE_SUBJECTS` unset until a staging account's Google subject has been verified.
3. Review the serving configuration, Worker version ID, and exact hostname before enabling the dedicated `workers.dev` route. Check unauthenticated requests to the root, an asset, a tool, `/api/me`, `/admin`, and the OAuth callback. Each must be challenged before content is served. Verify that protected responses are non-cacheable and preview URLs and service-worker registration remain disabled. Only then test the authorized browser flow.
4. Record the publicly serving staging version only after the checks pass. A first rollout has no previous staging version. If an exposure check fails, disable the staging hostname immediately. For later releases, keep the last verified gated version and its reviewed configuration for rollback, then repeat the access checks after a rollback. Worker rollback does not undo D1 migrations.

Production, Sites revision 10, and the existing live D1 database are outside this manual rollout.

## Consolidated Windows preflight

Run [Prepare-Staging.ps1](scripts/Prepare-Staging.ps1) once from the reviewed development checkout. Supply the approved account, database, subdomain and exact commit. It verifies the clean checkout, prepares the private assets, records config and migration checksums, and writes an ignored local config with both routes disabled. Use `-ExpectedConfigSha256` and `-ExpectedWranglerVersion` when those values have already been reviewed. The script never deploys or applies migrations.

Use `-VerifyCloudflare` in a trusted local terminal for two read-only checks. Enter the Workers and D1 credentials separately at masked prompts. The script checks the account's Workers subdomain and the D1 database name and UUID. These requests prove resource access and identity. Confirm the Free plan and exact token scope in the provider dashboard. The same flag is blocked in CI. Keep tokens, OAuth secrets, the gate password and its digest out of chat and workflow outputs.

### Backup and rollback record

Record the approved application commit, config checksum, both migration checksums, Wrangler version, staging account and database identifiers, and the deployed staging Worker version. For an existing staging database, take an approved staging-only backup before migration and keep it in access-controlled local storage. A first rollout from an empty database has no previous staging Worker version. If the initial security check fails, disable the staging hostname and keep preview URLs off. For a later rollout, restore the last verified gated Worker version with its reviewed bindings. Database recovery is a separate approved operation. Keep analytics off during rollback and repeat the signed-out access checks before giving testers access.
