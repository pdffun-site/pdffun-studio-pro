# PDFFun V6 security checklist

## Owner-only preview, 2026-12-11

- [x] Preview access is restricted to the owner.
- [x] Sites stores the replacement Google OAuth client secret and Super Admin allowlist as masked secrets. The active Worker uses environment revision 10.
- [x] The owner confirmed the previous exposed secret was disabled in Google Cloud and the replacement remains enabled.
- [x] After rotation, Worker logs recorded a completed Google callback, authenticated account access, and Super Admin HTTP 200 on the owner's Windows Chrome test.
- [x] Sign-out returned HTTP 303. Subsequent account and direct admin requests returned HTTP 401. D1 held one existing account and zero session rows after the test.

## Before wider deployment

- [ ] Verify that each active OAuth deployment uses a current secret in its hosting configuration.
- [ ] Deploy and validate the updated admin screens on the owner-only Worker. Sites source Git previously returned HTTP 502.
- [ ] Define retention and privacy controls before collecting tool usage. Keep document contents, filenames, and identifiers out of guest metrics.
- [ ] Complete localization, Android and PWA validation, then run the release security, performance, SEO and AdSense checks.
