# OpenCode

Install and authenticate OpenCode on the machine running your environment, then
enable it in **Settings > Providers**. See [provider setup](./install.md#providers).
Doer works with both OpenCode 1 (v1.14.19 or newer) and OpenCode 2 (v2.0.0 or
newer), including when you connect an existing OpenCode server. It detects which
version is running and speaks the matching API automatically.

## Default model

New threads default to the OpenCode free model: Big Pickle (`opencode/big-pickle`)
first, then any other `*-free` Zen model when Big Pickle isn't in the catalog.
When no free model is available, the first reported model is used.

## Automatic installation

When OpenCode is enabled and no `opencode` binary is found, Doer installs it
automatically into `<Doer home>/tools/opencode` and never touches your global
installs (no sudo). It tries `npm install @opencode/cli` first (the OpenCode 2
line; it falls back to `opencode-ai` when that fails); on machines without
npm — the usual non-developer machine — it downloads the official release for
your system with curl instead (macOS and Windows included) and unpacks it into
the same managed directory. Either way it needs network access. If the automatic
install fails, the provider card says so — install it manually instead:

```bash
curl -fsSL https://opencode.ai/install | bash
```

then use **Refresh provider status** in **Settings > Providers**.

Doer looks for the binary on PATH first, then in `~/.opencode/bin` (where the
script above installs it), then in its managed directory. A GUI-launched server
often sees a sparse PATH, so a script-installed OpenCode is still detected.
To use a different binary, set **Binary path** in the provider settings; a
custom path is used verbatim and is never auto-installed.

## OpenCode 2

- OpenCode 2 ships as a separate package (`@opencode/cli`, e.g. `npm install -g @opencode/cli`). Doer's update button upgrades your installed package without switching 1.x to 2.x.
- When you steer an active turn in OpenCode 2, T3 asks OpenCode to move blocking shell commands and eligible Code Mode scripts to the background. OpenCode can then read your message while the work continues. Queuing a message leaves the work in the foreground.
- Do not run 1.x and 2.x side by side on the same machine—OpenCode 2 converts the shared database on first run. Existing 1.x threads continue on 2.x.

## Local or external server

Leave **Server URL** empty to let T3 Code start OpenCode locally. A password in
provider settings applies to both that server and T3 Code's connection. With no
password setting, the local server uses `OPENCODE_SERVER_PASSWORD` from its
environment.

To use an existing OpenCode server, set **Server URL** and its password in provider
settings. T3 Code uses only that configured password for an external server; it
does not forward a local `OPENCODE_SERVER_PASSWORD`. If connection or version checks
fail, check the URL, credentials, and OpenCode version, then refresh provider status.

- **Compaction**: Send `/compact` manually, or configure `compaction` (`auto`, `buffer`, `keep.tokens`) in `opencode.json` on OpenCode 2.
- **Background compaction**: Turn on **Settings → Labs → Background compaction** to prepare a summary before the context fills up. Preparing a summary uses tokens even if you never need it.
  - On OpenCode 1.x, Doer prepares the summary in a copy of the session.
  - On OpenCode 2.3.1+, OpenCode prepares the summary itself. The switch takes effect the next time Doer starts the OpenCode server. It leaves running sessions alone and respects `compaction.background: false` and `compaction.auto: false`. If you set **Server URL**, configure background compaction on that server instead.
    - If Doer can't parse `OPENCODE_CONFIG_CONTENT`, for example because it contains an unquoted `{env:CONFIG}` substitution, it passes the value to OpenCode unchanged. Background compaction can stay on even with Labs off. To disable it, set `compaction.background` to `false` in OpenCode's configuration.
  - On OpenCode 2.1.4 through 2.3.0, only OpenCode's experimental `background_compaction` flag controls this feature. Earlier 2.x versions lack it. Upgrade to 2.3.1 or later to use the Labs switch.
- **Approvals**: Follows [permission modes](./permission-modes.md); **Auto** behaves like **Supervised**. Reading `.env` / `.env.local` asks for approval in restricted modes (`.env.example` is allowed). **Allow for workspace** applies across all OpenCode sessions sharing that workspace—use **Allow once** on shared servers.
- **Refreshing provider status**: After upgrading OpenCode outside Doer or changing credentials or config, select **Refresh provider status** (web/desktop) or **Refresh providers** (mobile). This lets Doer detect the new version and settings. Local helper caches clear after 30 seconds of inactivity. External servers may need a restart. Project-specific models in `opencode.json` load when opening that project's model picker.
