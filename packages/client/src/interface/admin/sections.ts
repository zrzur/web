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
  /** Plan step that builds it; undefined once it works */
  step?: number;
};

export const SECTIONS: Section[] = [
  { id: "overview", icon: "squares-four", any: ["platform.dashboard.read"] },
  {
    id: "tickets",
    icon: "headset",
    any: ["platform.support.read"],
    step: 6,
  },
  { id: "users", icon: "user-focus", any: ["platform.users.read"], step: 7 },
  { id: "servers", icon: "globe", any: ["platform.servers.read"], step: 10 },
  {
    id: "bots",
    icon: "robot",
    any: ["platform.reviews.bots", "platform.reports.resolve"],
    step: 11,
  },
  { id: "reports", icon: "flag", any: ["platform.reports.read"], step: 9 },
  {
    id: "discover",
    icon: "compass",
    any: ["platform.reviews.discover"],
    step: 12,
  },
  {
    id: "designs",
    icon: "paint-brush",
    any: ["platform.reviews.designs"],
    step: 13,
  },
  {
    id: "badges",
    icon: "medal",
    any: ["platform.badges.manage"],
    step: 14,
  },
  {
    id: "announcements",
    icon: "megaphone",
    any: ["platform.support.manage", "platform.settings.manage"],
    step: 14,
  },
  // billing is the founder's alone (owner, 2026-12-03)
  { id: "billing", icon: "currency-circle-dollar", any: [], ownerOnly: true, step: 15 },
  { id: "audit", icon: "clock-counter-clockwise", any: ["platform.audit.read"], step: 15 },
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
