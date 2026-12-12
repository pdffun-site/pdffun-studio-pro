# Android release preparation

PDFFun ships a browser-based PWA with local processing. The manifest has a stable application ID and scope, standalone display, maskable icon, and launcher shortcuts to Merge PDF, My Workspace, and All Tools. The build tests check the PNG dimensions and each shortcut route.

## APK path

Use the free, open-source Bubblewrap CLI and the Android SDK to package the public PWA as a Trusted Web Activity. Use an approved application ID and pin a reviewed Bubblewrap version. Create a separate local Android signing key and keep it and its password out of Git and CI. A locally signed APK is sufficient for sideload testing on an authorized Android device. App-store publication is separate.

A Trusted Web Activity must verify the exact HTTPS origin with Digital Asset Links. Plan a public `/.well-known/assetlinks.json` file containing the approved Android package ID and signing certificate fingerprint. Test the association on a separately approved verification origin when available. The credential-gated Worker deliberately suppresses service-worker registration and cannot serve as an anonymous Digital Asset Links endpoint. Changes to the production origin require separate approval.

## Device acceptance

- Install and update the signed APK on a test device.
- Confirm URL verification and launcher icon and shortcuts.
- Exercise Android document selection, PDF output and downloads, and large-file memory behavior.
- Verify small-screen layout and dark/light modes, and install offline support where service-worker caching is allowed.
- Verify the 101-tool catalog, optional registration, and local processing.
- Keep the prior APK and its signing key available for rollback. Verify the new version on the device before distribution.

This preparation does not publish an APK, upload a signing key, or modify any live origin.

## Offline test APK

Development CI builds `pdffun-offline-test.apk` with the installed Android SDK and a disposable test signing key. It bundles the public-source tool files in private build mode and has no Internet permission. It omits Google sign-in, analytics, advertising, and the service worker. No domain association is needed for this test wrapper. CI verifies the APK signature, package contents, and alignment.

On an Android 8.0 or newer test device, sideload the APK from a trusted Actions artifact, then confirm document selection, native saving and output reopening. The test wrapper caps an individual export at 16 MiB. Its test key changes between builds, so installing a later test build can require removing the previous test app. Preserve this APK only for QA and use a stable owner-controlled key for a future release.
