import { useLingui } from "@lingui/solid/macro";

import type { SectionId } from "./sections";

/** The name of each part of the panel, in the reader's language */
export function useSectionName() {
  const { t } = useLingui();
  return (id: SectionId) =>
    ({
      overview: t`Overview`,
      tickets: t`Tickets and support`,
      bugs: t`Bug reports`,
      users: t`Users`,
      servers: t`Servers`,
      teams: t`Player teams`,
      bots: t`Bots`,
      plugins: t`Plugins`,
      reports: t`Reports and safety`,
      discover: t`Discover`,
      designs: t`Designs`,
      badges: t`Badges and programs`,
      announcements: t`Announcements`,
      official: t`Official accounts`,
      emails: t`Emails`,
      billing: t`Billing`,
      services: t`Services`,
      audit: t`Audit log`,
      team: t`Team and ranks`,
      data: t`Database`,
      settings: t`Settings`,
    })[id];
}
