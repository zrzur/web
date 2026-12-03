import { useLingui } from "@lingui/solid/macro";

import type { Tone } from "./kit";

/**
 * Words for the values the server sends (statuses, categories, kinds), in
 * the person's language. An unknown value is shown as it came.
 */
export function useLabels() {
  const { t } = useLingui();

  const category: Record<string, string> = {
    Harassment: t`Harassment`,
    HateOrThreats: t`Hate or threats`,
    Spam: t`Spam`,
    ScamFraud: t`Scam or fraud`,
    Impersonation: t`Impersonation`,
    MaliciousLinks: t`Malicious links`,
    Malware: t`Malware`,
    PrivacyViolation: t`Privacy violation`,
    PersonalInformation: t`Personal information`,
    SexualContent: t`Sexual content`,
    SelfHarm: t`Self-harm`,
    IllegalContent: t`Illegal content`,
    BotAbuse: t`Bot abuse`,
    MisleadingApplication: t`Misleading app`,
    UnauthorisedContent: t`Unauthorised content`,
    IntellectualProperty: t`Intellectual property`,
    Underage: t`Underage`,
    Other: t`Other`,
  };

  const caseStatus: Record<string, string> = {
    Submitted: t`New`,
    Queued: t`Queued`,
    UnderReview: t`Under review`,
    MoreInfoRequired: t`Waiting for more information`,
    Escalated: t`Escalated`,
    ActionTaken: t`Action taken`,
    NoViolation: t`No violation`,
    Duplicate: t`Duplicate`,
    Closed: t`Closed`,
    Appealed: t`Appealed`,
    AppealResolved: t`Appeal decided`,
  };

  const priority: Record<string, string> = {
    Low: t`Low`,
    Normal: t`Normal`,
    High: t`High`,
    Urgent: t`Urgent`,
  };

  const actionKind: Record<string, string> = {
    Warning: t`Warning`,
    RemoveMessage: t`Remove the message`,
    SuspendAccount: t`Suspend the account`,
    BanAccount: t`Ban the account`,
    DisableBot: t`Disable the bot`,
    RemoveDiscoverListing: t`Remove from Discover`,
    SuspendCommunityItem: t`Suspend the design`,
    SuspendCreator: t`Suspend the creator`,
    ClearActivity: t`Clear the activity`,
    BlockActivityApp: t`Block the activity app`,
    BlockActivityPicture: t`Block the activity picture`,
  };

  const targetKind: Record<string, string> = {
    User: t`Account`,
    Message: t`Message`,
    Server: t`Server`,
    Channel: t`Channel`,
    Bot: t`Bot`,
    Application: t`App`,
    CommunityItem: t`Design`,
    Attachment: t`File`,
    Invite: t`Invite`,
    Webhook: t`Webhook`,
    DiscoverServer: t`Server in Discover`,
    DiscoverBot: t`Bot in Discover`,
  };

  const ticketStatus: Record<string, string> = {
    Open: t`Open`,
    Answered: t`Answered`,
    Closed: t`Closed`,
  };

  const ticketCategory: Record<string, string> = {
    account: t`Account`,
    billing: t`Billing`,
    safety: t`Safety`,
    bug: t`Bug`,
    feature: t`Idea`,
    other: t`Other`,
  };

  const wordCategory: Record<string, string> = {
    Harassment: t`Harassment`,
    HateOrThreats: t`Hate or threats`,
    SexualContent: t`Sexual content`,
    Spam: t`Spam`,
    Other: t`Other`,
  };

  const review: Record<string, string> = {
    Pending: t`Waiting`,
    UnderReview: t`Under review`,
    Approved: t`Approved`,
    Denied: t`Refused`,
    Refused: t`Refused`,
    Removed: t`Removed`,
    Revoked: t`Withdrawn by staff`,
    ChangesRequested: t`Changes asked for`,
    Withdrawn: t`Withdrawn`,
    Expired: t`Expired`,
    Upheld: t`Kept`,
    Overturned: t`Overturned`,
    Draft: t`Draft`,
    PendingReview: t`Waiting for review`,
    Published: t`Published`,
    Rejected: t`Rejected`,
    Suspended: t`Suspended`,
    Archived: t`Archived`,
    Submitted: t`Sent`,
    InReview: t`Under review`,
    MoreInfo: t`More information asked`,
    Ended: t`Ended`,
    Held: t`Held`,
    Clear: t`Clear`,
    Released: t`Released`,
    Active: t`Active`,
  };

  const program: Record<string, string> = {
    partner: t`Partner`,
    verified_server: t`Verified server`,
    verified_bot: t`Verified bot`,
    content_creator: t`Content creator`,
  };

  const designKind: Record<string, string> = {
    Decoration: t`Avatar decoration`,
    Nameplate: t`Nameplate`,
    Effect: t`Profile effect`,
    Frame: t`Frame`,
  };

  const pick =
    (map: Record<string, string>) => (value: string | undefined | null) =>
      value ? (map[value] ?? value) : "—";

  return {
    category: pick(category),
    caseStatus: pick(caseStatus),
    priority: pick(priority),
    actionKind: pick(actionKind),
    targetKind: pick(targetKind),
    ticketStatus: pick(ticketStatus),
    ticketCategory: pick(ticketCategory),
    wordCategory: pick(wordCategory),
    review: pick(review),
    program: pick(program),
    designKind: pick(designKind),
  };
}

/** The colour of a status */
export function toneOf(status: string | undefined | null): Tone {
  switch (status) {
    case "Submitted":
    case "Pending":
    case "PendingReview":
    case "Open":
    case "Held":
    case "Queued":
      return "warn";
    case "Escalated":
    case "Urgent":
    case "Denied":
    case "Refused":
    case "Rejected":
    case "Suspended":
    case "Removed":
    case "Revoked":
    case "Failed":
      return "bad";
    case "UnderReview":
    case "InReview":
    case "MoreInfoRequired":
    case "MoreInfo":
    case "ChangesRequested":
    case "Answered":
      return "info";
    case "Approved":
    case "Published":
    case "ActionTaken":
    case "Released":
    case "Clear":
    case "Paid":
    case "Active":
    case "Upheld":
      return "good";
    default:
      return "neutral";
  }
}

/** A `name#1234` handle, or the id when the account is unknown */
export function who(handle: string | null | undefined, id: string): string {
  return handle || id;
}
