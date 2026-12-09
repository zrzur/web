import type { IconName } from "@revolt/ui/icons/Icon";

/**
 * The panel's sections, in menu order. A section shows for someone who
 * holds any of `any` (server permission names); `ownerOnly` sections only
 * for the owner and the founder, `orOwner` ones for them as well as for
 * the permissions. Hiding is for comfort only: the server refuses every
 * route without its permission anyway.
 */
export type SectionId =
  | "overview"
  | "tickets"
  | "bugs"
  | "users"
  | "servers"
  | "teams"
  | "bots"
  | "plugins"
  | "reports"
  | "discover"
  | "designs"
  | "badges"
  | "announcements"
  | "official"
  | "emails"
  | "billing"
  | "services"
  | "audit"
  | "team"
  | "data"
  | "settings";

/** The headings of the menu */
export type SectionGroup = "work" | "reviews" | "platform" | "talk" | "run";

export type Section = {
  id: SectionId;
  group: SectionGroup;
  icon: IconName;
  any: string[];
  ownerOnly?: boolean;
  /** Also for the owner and the founder, whatever they hold */
  orOwner?: boolean;
};

export const SECTIONS: Section[] = [
  {
    id: "overview",
    group: "work",
    icon: "squares-four",
    any: ["platform.dashboard.read"],
  },
  {
    id: "tickets",
    group: "work",
    icon: "headset",
    any: ["platform.support.read"],
  },
  // bug reports and the private security reports
  {
    id: "bugs",
    group: "work",
    icon: "bug",
    any: ["platform.support.read", "platform.security.read"],
  },
  {
    id: "users",
    group: "platform",
    icon: "user-focus",
    any: ["platform.users.read"],
  },
  {
    id: "servers",
    group: "platform",
    icon: "globe",
    any: ["platform.servers.read"],
  },
  // the players' teams (proposal 0008)
  {
    id: "teams",
    group: "platform",
    icon: "trophy",
    any: ["platform.servers.read"],
  },
  {
    id: "bots",
    group: "reviews",
    icon: "robot",
    any: ["platform.reviews.bots", "platform.reports.resolve"],
  },
  // plugin releases waiting for review, and the catalogue
  {
    id: "plugins",
    group: "reviews",
    icon: "code",
    any: ["platform.reports.read", "platform.users.read"],
  },
  {
    id: "reports",
    group: "work",
    icon: "flag",
    any: ["platform.reports.read"],
  },
  {
    id: "discover",
    group: "reviews",
    icon: "compass",
    any: ["platform.reviews.discover"],
  },
  {
    id: "designs",
    group: "reviews",
    icon: "paint-brush",
    any: ["platform.reviews.designs"],
  },
  {
    id: "badges",
    group: "reviews",
    icon: "medal",
    any: ["platform.badges.manage"],
  },
  {
    id: "announcements",
    group: "talk",
    icon: "megaphone",
    any: ["platform.support.manage", "platform.settings.manage"],
  },
  // the accounts Zrzur speaks with
  {
    id: "official",
    group: "talk",
    icon: "seal-check",
    any: ["platform.official.manage"],
  },
  // the emails Zrzur sends: what each looks like, and what went out
  {
    id: "emails",
    group: "talk",
    icon: "envelope",
    any: [],
    ownerOnly: true,
  },
  // billing: the owner, and ranks the server lets read it
  {
    id: "billing",
    group: "run",
    icon: "currency-circle-dollar",
    any: ["platform.billing.read"],
    orOwner: true,
  },
  // whether every service and voice server answers, and the load
  {
    id: "services",
    group: "run",
    icon: "pulse",
    any: ["platform.operations.read"],
  },
  {
    id: "audit",
    group: "run",
    icon: "clock-counter-clockwise",
    any: ["platform.audit.read"],
  },
  {
    id: "team",
    group: "run",
    icon: "users-three",
    any: ["platform.staff.read"],
  },
  // every collection of the database, read and edit (owner, 2026-12-03)
  { id: "data", group: "run", icon: "archive", any: [], ownerOnly: true },
  // the panel gate (owner only, inside) and the beta program
  {
    id: "settings",
    group: "run",
    icon: "gear-six",
    any: ["platform.settings.read", "platform.settings.manage"],
    orOwner: true,
  },
];

/** The menu's order: the headings, and the sections under each */
export const GROUP_ORDER: SectionGroup[] = [
  "work",
  "reviews",
  "platform",
  "talk",
  "run",
];

/** The sections someone sees */
export function visibleSections(
  permissions: string[],
  owner: boolean,
): Section[] {
  return SECTIONS.filter((section) =>
    section.ownerOnly
      ? owner
      : (section.orOwner && owner) ||
        section.any.some((permission) => permissions.includes(permission)),
  );
}
