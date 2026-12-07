import { T, msg as doerMessage } from "gt-react";
import { m as resolveDoerMessage } from "~/i18n/messages";
import { useRef, useState } from "react";
import { Switch } from "../ui/switch";
import { GmailConnectionControl } from "./GmailConnectionControl";
import { ComputerSettingsScope, useSettingsScope } from "./SettingsScopeContext";
import { SettingsRow, SettingsSection } from "./settingsLayout";
import {
  useScopedSettings,
  useScopedSettingsMixed,
  useUpdateScopedSettings,
} from "./useScopedSettings";

export function ConnectedToolsSettings({
  connectionsVisible = false,
}: {
  /**
   * While the experimental-connections master switch is off, the per-tool
   * switches and local Office rows hide. A connected Gmail account still
   * shows its Disconnect control so cleanup never needs re-enabling.
   */
  readonly connectionsVisible?: boolean;
}) {
  return (
    <ComputerSettingsScope>
      <ConnectedToolsControls connectionsVisible={connectionsVisible} />
    </ComputerSettingsScope>
  );
}

function ConnectedToolsControls({ connectionsVisible }: { connectionsVisible: boolean }) {
  const { target } = useSettingsScope();
  const settings = useScopedSettings();
  const update = useUpdateScopedSettings();
  const [requestConnection, setRequestConnection] = useState(false);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const toggle = async (
    key: "enableGmailAccess" | "enableLocalSpreadsheetAccess" | "enableLocalPresentationAccess",
    value: boolean,
  ) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    return (async () => {
      await update({ [key]: value });
      if (key === "enableGmailAccess") setRequestConnection(value);
    })().finally(() => {
      savingRef.current = false;
      setSaving(false);
    });
  };
  const mixedGmail = useScopedSettingsMixed(["enableGmailAccess"]);
  const mixedSpreadsheets = useScopedSettingsMixed(["enableLocalSpreadsheetAccess"]);
  const mixedPresentations = useScopedSettingsMixed(["enableLocalPresentationAccess"]);
  if (!connectionsVisible) {
    // Gated rows hide entirely. Gmail's control renders its Disconnect button
    // when an account is connected (and null otherwise), so cleanup stays
    // available without turning the master switch back on.
    return (
      <GmailConnectionControl
        key={target?.environmentId}
        environmentId={target?.environmentId ?? null}
        enabled={false}
      />
    );
  }
  return (
    <SettingsSection id="connected-tools" title={resolveDoerMessage(doerMessage("Tools"))}>
      <SettingsRow
        serverScoped
        settingKeys={["enableGmailAccess"]}
        mixed={mixedGmail}
        id="gmail-access"
        title={resolveDoerMessage(doerMessage("Gmail"))}
        description={
          <>
            <T>
              Doer asks before sending or changing mail. Mail used in Tasks may go to your AI
              provider. Gmail is shared across Spaces on this computer.
            </T>{" "}
            <a
              className="underline"
              href="https://doer.lagaryan.click/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              <T>Privacy policy</T>
            </a>
          </>
        }
        control={
          <Switch
            aria-label={resolveDoerMessage(doerMessage("Gmail"))}
            disabled={saving}
            mixed={mixedGmail}
            checked={mixedGmail ? false : settings.enableGmailAccess}
            onCheckedChange={(value) => void toggle("enableGmailAccess", value)}
          />
        }
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2 pt-1">
          <GmailConnectionControl
            key={target?.environmentId}
            environmentId={target?.environmentId ?? null}
            enabled={settings.enableGmailAccess}
            autoConnect={requestConnection}
            onConnectionAttempted={() => setRequestConnection(false)}
          />
        </div>
      </SettingsRow>
      <SettingsRow
        serverScoped
        settingKeys={["enableLocalSpreadsheetAccess"]}
        mixed={mixedSpreadsheets}
        id="spreadsheet-access"
        title={resolveDoerMessage(doerMessage("Spreadsheets"))}
        description={resolveDoerMessage(
          doerMessage(
            "Inspect .xlsx files and edit existing non-formula cells on the first sheet in this Space. Originals are backed up. File contents used in tasks may be sent to your chosen model.",
          ),
        )}
        control={
          <Switch
            aria-label={resolveDoerMessage(doerMessage("Spreadsheets"))}
            disabled={saving}
            mixed={mixedSpreadsheets}
            checked={mixedSpreadsheets ? false : settings.enableLocalSpreadsheetAccess}
            onCheckedChange={(value) => void toggle("enableLocalSpreadsheetAccess", value)}
          />
        }
      />
      <SettingsRow
        serverScoped
        settingKeys={["enableLocalPresentationAccess"]}
        mixed={mixedPresentations}
        id="presentation-access"
        title={resolveDoerMessage(doerMessage("Presentations"))}
        description={resolveDoerMessage(
          doerMessage(
            "Inspect .pptx slides and replace exact text in this Space. Originals are backed up. File contents used in tasks may be sent to your chosen model.",
          ),
        )}
        control={
          <Switch
            aria-label={resolveDoerMessage(doerMessage("Presentations"))}
            disabled={saving}
            mixed={mixedPresentations}
            checked={mixedPresentations ? false : settings.enableLocalPresentationAccess}
            onCheckedChange={(value) => void toggle("enableLocalPresentationAccess", value)}
          />
        }
      />
    </SettingsSection>
  );
}
