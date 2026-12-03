import type { IconName } from "@revolt/ui/icons/Icon";

/**
 * The panel's sections, in menu order. A section shows for someone who
 * holds any of `any` (server permission names); `ownerOnly` sections only
 * for the owner and the founder. Hiding is for comfort only: the server
 * refuses every route without its permission anyway.
 */
export type SectionId =
  | "overview"
  | "tickets"
  | "users"
  | "servers"
  | "bots"
  | "reports"
  | "discover"
  | "designs"
  | "badges"
  | "announcements"
  | "billing"
  | "audit"
  | "team"
  | "settings";

export type Section = {
  id: SectionId;
  icon: IconName;
  any: string[];
  ownerOnly?: boolean;
};

export const SECTIONS: Section[] = [
  { id: "overview", icon: "squares-four", any: ["platform.dashboard.read"] },
  {
    id: "tickets",
    icon: "headset",
    any: ["platform.support.read"],
  },
  { id: "users", icon: "user-focus", any: ["platform.users.read"] },
  { id: "servers", icon: "globe", any: ["platform.servers.read"] },
  {
    id: "bots",
    icon: "robot",
    any: ["platform.reviews.bots", "platform.reports.resolve"],
  },
  { id: "reports", icon: "flag", any: ["platform.reports.read"] },
  {
    id: "discover",
    icon: "compass",
    any: ["platform.reviews.discover"],
  },
  {
    id: "designs",
    icon: "paint-brush",
    any: ["platform.reviews.designs"],
  },
  {
    id: "badges",
    icon: "medal",
    any: ["platform.badges.manage"],
  },
  {
    id: "announcements",
    icon: "megaphone",
    any: ["platform.support.manage", "platform.settings.manage"],
  },
  // billing is the founder's alone (owner, 2026-12-03)
  { id: "billing", icon: "currency-circle-dollar", any: [], ownerOnly: true },
  {
    id: "audit",
    icon: "clock-counter-clockwise",
    any: ["platform.audit.read"],
  },
  { id: "team", icon: "users-three", any: ["platform.staff.read"] },
  { id: "settings", icon: "gear-six", any: [], ownerOnly: true },
];

/** The sections someone sees */
export function visibleSections(
  permissions: string[],
  owner: boolean,
): Section[] {
  return SECTIONS.filter((section) =>
    section.ownerOnly
      ? owner
      : section.any.some((permission) => permissions.includes(permission)),
  );
}
