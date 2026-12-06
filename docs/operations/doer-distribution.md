# Doer distribution (fork)

How Doer ships to users, for free. Agent-oriented rules live in
`AGENTS.md` ("Distribution (Doer fork)"); this page is the human checklist.

## What users get

- **Desktop app** (Windows x64, Linux x64, macOS arm64 + x64) from
  [GitHub Releases](https://github.com/LAG-4/doer/releases), with in-app
  auto-update. Mac releases use Developer ID signing and notarization when configured.
  Earlier releases used the persistent Doer update identity. Windows
  direct downloads remain unsigned unless a trusted signing service is configured.
- **Terminal**: `npx @lag4/doer-cli@latest`. The package also installs a short
  `doer` command. Same backend, no desktop app needed.
- **Website**: https://doer.lagaryan.click/download always shows the newest
  build per channel.

## One-time setup (all free)

1. **npm token**: on npmjs.com create a granular access token with publish
   access for the `@lag4/doer-cli` package (scope it to "All packages" until the
   first publish creates `@lag4/doer-cli`, then narrow it). Add it as the
   `NPM_TOKEN` secret in the GitHub repo (Settings → Secrets → Actions).
   Without it, `publish_cli` fails and no GitHub Release ships.
2. **Vercel**: the marketing site deploys from the repo (production tracks
   `lite`). Point `doer.lagaryan.click` at the production deployment
   (via Cloudflare as today).
3. **Public Gmail (optional)**: finish the production Google OAuth setup and
   verification described in [Operating Gmail](google-oauth.md). Keep
   `DOER_GMAIL_PUBLIC_READY` unset or false until Google approves public access
   and the packaged app has been checked. Other tools can ship while Gmail is
   unavailable in the default release.
4. **Apple signing**: export the Developer ID Application identity as a password-protected
   PKCS#12 and create a dedicated App Store Connect team API key with the Developer role.
   In GitHub Actions, set `DOER_APPLE_CSC_LINK` to the base64-encoded PKCS#12,
   `DOER_APPLE_CSC_KEY_PASSWORD` to its password, `DOER_APPLE_API_KEY` to the
   complete .p8 file, and `DOER_APPLE_API_KEY_ID` and `DOER_APPLE_API_ISSUER` to
   the corresponding IDs. Back up the credentials securely. Release jobs check the
   signed Mac ZIP and its stapled notarization ticket before publishing.
5. **Free Mac update identity**: configure `DOER_MACOS_UPDATE_SIGNING_P12` (base64
   PKCS#12) and `DOER_MACOS_UPDATE_SIGNING_PASSWORD` in GitHub Actions. The
   certificate must match `scripts/resources/macos-update-signing.pem`.
   Back up the encrypted identity and its password outside the repository.
   Never generate a replacement identity in a release job: installed Macs
   trust the existing certificate. Preflight and packaging reject a missing
   or mismatched identity rather than publishing another ad-hoc update.

No Apple, Azure, Clerk, Cloudflare Workers, Expo, or Discord accounts are needed.
Runners are free GitHub-hosted ones.

## Mac update migration

Older ad-hoc installations cannot validate releases signed by the persistent
update identity. Those users must download a release with the new signer and
replace the application once. Keep the app ID and data locations unchanged;
subsequent releases can use in-app updates with the same certificate.

First launch still uses Apple's per-app **System Settings → Privacy & Security →
Open Anyway** exception. Do not describe these builds as Apple-verified.
Local builds without the update identity retain ad-hoc seals; stable release
jobs require the identity. Developer ID builds continue to use the separate
Apple signing path.

For the first Developer ID release, users with an earlier Doer signing identity
need to download the new installer and replace the app once. The app ID and data
paths stay the same, so settings and Tasks carry over.

The pinned certificate expires in 2046. If its private key is lost, compromised,
or replaced, publish a new pinned identity and tell Mac users to replace the app
manually once; old installations cannot authenticate a new leaf certificate.
Restore the existing backed-up identity when recovering CI rather than rotating
it during an ordinary release.

## Keeping the website Doer (not T3)

The repo source on `lite` is Doer, but the live domain is owned by Vercel
dashboard settings, so it can show the upstream T3 site without any repo
change: if the production branch is `main` (a pure upstream mirror, synced
daily) or the domain sits on the upstream `t3code-marketing` project, every
upstream deploy overwrites Doer with T3. This happened on 2026-09-13, when
the live domain served a fresh upstream build (canonical `t3.codes`,
`pingdotgg/t3code` links) while `lite` still held the Doer pages.

- Vercel project `doer-marketing`: Settings → Git → Production Branch must
  be `lite`. Domains: `doer.lagaryan.click` only here, never on
  `t3code-marketing`.
- Upstream catch-up merges must resolve `apps/marketing` conflicts in favor
  of `lite`. `apps/marketing/src/lib/doer-branding.test.ts` fails CI when
  T3 copy, links, or metadata leak back in — keep it green, don't weaken it.
- `Doer site check` workflow fetches the live homepage daily and fails when
  it serves T3 content. When it fires, fix the dashboard (above) and
  redeploy the latest `lite` commit; no repo change is needed.

## Shipping

- **Stable only**: push a `vX.Y.Z` tag higher than `apps/desktop/package.json`
  (first release: `v0.0.41`), or Actions → Release → Run workflow with an
  optional `version` input (blank builds the `apps/desktop/package.json`
  version at the selected ref). No nightlies, no schedules.
- Never push a test tag: every accepted tag publishes for real (npm package +
  GitHub Release).
- **Recovery**: if desktop artifacts built but the release job couldn't
  publish, Actions → Publish release assets checks that the source run's
  quality gate and all desktop builds passed, then reuses its installers.
  It builds and publishes the matching CLI if npm does not have that version
  yet, before publishing the GitHub Release. Select a ref with the publishing
  fix; recovery rejects application changes since the original build.
  If GitHub returns "Resource not accessible by integration" for a source
  commit whose workflow files differ from `lite`, its Actions token cannot
  create or edit that release. From an authenticated account with the
  `workflow` scope, create a draft targeting the build commit. Run recovery
  with `upload_only` enabled, then publish the complete draft from that
  account. This keeps the built source commit and the release files intact.

## Identity (do not change casually)

- npm package `@lag4/doer-cli`, binaries `doer` + `doer-cli` (both must exist or
  `npx @lag4/doer-cli` breaks).
- Desktop app ID `click.lagaryan.doer`, URL schemes `doer://` / `doer-dev://`,
  artifacts `Doer-<version>-<arch>.*` (the site matches on the arch suffixes).
- Effect service IDs follow the package name (`@lag4/doer-cli/...` in `apps/server`);
  the `deterministicKeys` lint enforces this and the release gate runs it.
- Triage prompt and `.github/triage/PLAYBOOK.md` must stay byte-identical
  (there is a test); both point at `LAG-4/doer` on branch `lite`.

## Later, when it matters

- **OS-trusted builds**: set the Apple secrets above or add the Azure (`AZURE_*`) secrets for Windows.
- **Package managers** (winget, Homebrew, AUR) need manual registry
  submissions; wire them up only on request.

## Microsoft Store (AppX, free signing)

The two submission formats have different signing requirements. Policy 10.2.9
applies to the EXE/MSI installer-link route; it is not a diagnosis of an account
verification failure. A green build never guarantees certification.

- **Signed EXE (existing Win32 listing).** Add the `AZURE_*` Trusted Signing
  secrets and the release workflow signs the NSIS installer in place. No code
  change. Needs an Azure Trusted Signing account + certificate profile. Adding
  the secrets only enables the signing step: before shipping, verify the
  installer AND every shipped PE binary (all DLLs, node.exe, helpers) carry
  valid signatures.
- **Store AppX (free, separate packaged submission).** Build the unsigned
  `.appx` with Actions → Store AppX → Run workflow (choose an explicit app version,
  for example `0.0.58`, mapped to Store package `1.0.58` / manifest `1.0.58.0`; always a
  new version, never reuse a rejected one), upload it to Partner Center, and
  Microsoft signs it after certification. No Apple/Azure certificate needed.
  The `.appx` stays in CI artifacts: it is never attached to a GitHub Release
  and never mirrored to the download site.
- **Prerequisite for Store distribution:** the Store job builds the desktop
  app at the input version but publishes no npm package. Remote SSH hosts
  install `@lag4/doer-cli@<version>`, so run the normal release first to
  publish the matching CLI version; until that npm version exists, the Store
  package is install-only with no remote-backend support claim.

### Store version mapping

The Store requires a four-part Version with a nonzero first section and a
reserved trailing 0
(`https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements`),
but electron-builder packs `${app.version}.0` verbatim — so app `0.0.56`
would produce the invalid `0.0.56.0`. The build maps app major+1 (`0.0.56` →
Store `1.0.56` → manifest `1.0.56.0`; `1.0.0` → `2.0.0.0`), rejects
prereleases, and rewrites the packed manifest's Identity Version through the
supported `appxManifestCreated` hook (a staged `.cjs` file path, which
survives config JSON serialization where a function would not). The app keeps
its own version everywhere else; CI validates the unpacked manifest carries
the mapped quad. Updating an already-certified packaged listing requires a
mapped Store version strictly higher than the certified one.

### Package identity (four exact values, no substitutes)

The workflow takes four required inputs from Partner Center → the product →
Package identity, plus the reserved packaged app name. Do not reuse the old
`T3CODE_DESKTOP_APPX_*` repo vars (their listing is unconfirmed — they may
belong to a different submission — so never substitute them); the workflow
overrides them with your inputs and the build fails closed without all four.

- Name (Identity.Name), Publisher (`CN=<guid>`), Publisher display name.
- Display name: the reserved packaged app name. This is the fourth exact
  value needed in addition to the identity trio — do not assume it.

### Listing constraint

The existing Win32 app name may be held, so the new packaged submission may
require a DIFFERENT reserved name (e.g. Doer Alpha or another name you
reserve). The existing Win32 product cannot just accept the AppX via the same
URL form — packaged submissions are separate. Never delete the Win32 listing
automatically to free the name; create the new packaged submission with its
own identity and keep both until the Store build is certified. Migrating the
exact `Doer` name later (if ever) requires your explicit decision.

### runFullTrust justification (for the submission notes)

Electron apps ship with the `runFullTrust` capability (electron-builder adds
it automatically). Reviewers expect a reason: Doer runs a local Node server
sidecar, spawns terminal shells (node-pty/conpty), reads and writes across
the user's own folders, and embeds a WSL Linux runtime. None of this fits a
sandboxed capability set.

### Verify on Windows before submitting

1. Download the `doer-store-appx-<app-version>` CI artifact (package +
   `SHA256SUMS.txt` + unpacked `AppxManifest-<app-version>.xml`).
2. For local validation only, make a TEST-SIGNED COPY: sign the copy with a
   self-signed cert, install the cert into the machine's Trusted People
   store, then `Add-AppxPackage -Path <test-signed-copy.appx>`. This copy is
   validation-only — upload the ORIGINAL UNSIGNED CI `.appx` to Partner
   Center, never the test-signed copy.
3. Launch the sideloaded app and check `doer://` deep links, first-run
   folders under `~/.doer` (full-trust user folders), and the WSL backend.
4. Run the Windows App Cert Kit against the test-signed package and clear
   every failure, especially the branding checks (the build stages its own
   `StoreLogo`, `Square150x150Logo`, `Square44x44Logo`, `Wide310x150Logo`
   from the Doer icon — never Electron defaults).
5. Upload the **unsigned** CI `.appx` to Partner Center.

A green build is not a certification guarantee: WACK results, manual policy
review, and Store backend/subprocess behavior (especially WSL) still decide.
The Store build disables in-app self-update because the Microsoft Store
manages updates for Store packages (the app reports "Automatic updates are
managed by the Microsoft Store for the Store package."); Store installs
update through the Store only.

## Optional Microsoft sign-in

Register a Microsoft Entra public-client application with device-code sign-in
enabled and the supported account types your installation needs. Set
`DOER_MICROSOFT_CLIENT_ID` to its application ID on the server host, then restart
Doer. This is a public application identifier; no client secret is used.
The initial delegated permissions are `User.Read`, `Mail.Read`, `Calendars.Read`,
`Files.Read`, and `offline_access`. SharePoint is opt-in and additionally requests
`Sites.Read.All`. Your organization may require administrator consent.
Test consent with both personal and organization accounts before distributing
your registered configuration. Access and refresh tokens stay in the server's
protected secret store. Do not bundle account tokens in a release.
