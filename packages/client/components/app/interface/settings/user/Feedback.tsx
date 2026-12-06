import { Trans } from "@lingui/solid/macro";

import { Column, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

/**
 * Feedback: a bug report, or a suggestion written to the team. Both reach
 * the team inside Zrzur; there is no public tracker yet.
 */
export function Feedback() {
  const { navigate } = useSettingsNavigation();
  return (
    <Column gap="xl">
      <SettingsSection>
        <SettingsRow
          icon={<Icon name="bug" size={20} />}
          title={<Trans>Report a bug</Trans>}
          description={
            <Trans>
              Send a bug or a private security report to the Zrzur team and
              follow its status. Verified reports earn Bug Hunter.
            </Trans>
          }
          navigational
          // its own page under this one (feedback/report), as any settings
          // page with more to it opens
          onClick={() => navigate("feedback/report")}
        />
        <SettingsRow
          icon={<Icon name="chat-centered-text" size={20} />}
          title={<Trans>Suggest a feature or send feedback</Trans>}
          description={
            <Trans>
              Write to the Zrzur team. Your message is read by people and you
              get the answer in Contact support.
            </Trans>
          }
          navigational
          onClick={() => navigate("support/new/feature")}
        />
      </SettingsSection>
    </Column>
  );
}
