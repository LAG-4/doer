# Import browser sessions

Import cookies from another browser into the desktop app's [preview browser](./browser.md) so you can reuse existing signed-in sessions.

## Import a profile

1. Close the source browser.
2. Open **Settings → Browser → Browser profiles → Add profile** and choose a browser under **Import from**.
3. Allow any OS keyring unlock prompt.

This is a one-time copy—later login changes stay separate, and some sites may still require signing in again.

## Platform notes

- **macOS (Safari)**: Requires temporary **Full Disk Access** (grant in System Settings, quit/reopen Doer if macOS requires it, then reopen the import wizard). You can revoke Full Disk Access afterward.
- **Windows**: Supports Firefox, Zen, and Helium profiles using standard encryption. Other Chromium browsers use app-bound encryption and cannot be imported.
- Partitioned cookies are skipped on all platforms. Administrators can disable cookie import via [managed policy](./managed-policy.md#other-capabilities).

## Sign-in and recovery

If a site asks for sign-in or verification, use **Sign-in and site problems**
in the desktop browser panel. Pause Doer before taking control, complete the
step on the site, then choose **I'm ready to continue**. Review and send the
continuation request. Passwords and sign-in codes belong on the site's page.

If the site is blocked or its session is lost, choose **This site isn't working**
to ask for another source or a manual handoff. The Task keeps its completed
work. For job sites that do not support automation, ask Doer to prepare your
application materials and tracker, then submit the application yourself.
