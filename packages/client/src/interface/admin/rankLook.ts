import type { IconName } from "@revolt/ui/icons/Icon";

import type { AccessRank } from "./adminApi";

/**
 * How a rank looks in the admin panel: one colour and one icon per
 * department, gold for the owner and the founder, violet for Leadership.
 * Only a look: what someone may do is the server's to decide.
 */
export type RankLook = {
  color: string;
  icon: IconName;
};

const FOUNDER: RankLook = { color: "#E8B931", icon: "medal" };
const LEADERSHIP: RankLook = { color: "#8B5CF6", icon: "star" };
const STAFF: RankLook = { color: "#9CA3AF", icon: "shield" };

const DEPARTMENTS: Record<string, RankLook> = {
  safety: { color: "#EF4444", icon: "gavel" },
  support: { color: "#22C55E", icon: "headset" },
  designs: { color: "#EC4899", icon: "paint-brush" },
  developers: { color: "#14B8A6", icon: "code" },
  discover: { color: "#3B82F6", icon: "compass" },
  community: { color: "#F97316", icon: "megaphone" },
  billing: { color: "#F59E0B", icon: "currency-circle-dollar" },
  translation: { color: "#06B6D4", icon: "translate" },
  team: { color: "#6366F1", icon: "users-three" },
};

/** The look of one rank */
export function lookOfRank(rank: Pick<AccessRank, "key" | "depts">): RankLook {
  if (rank.key === "leadership") return LEADERSHIP;
  const dept = rank.depts.find((d) => d !== "all");
  return (dept && DEPARTMENTS[dept]) || STAFF;
}

/** The look of the department itself (for section headings) */
export function lookOfDepartment(dept: string): RankLook {
  return DEPARTMENTS[dept] ?? STAFF;
}

/**
 * The look someone wears in the panel: the founder and owners in gold,
 * otherwise their highest rank (lowest level number)
 */
export function lookOfPerson(person: {
  owner: boolean;
  founder: boolean;
  ranks: AccessRank[];
}): RankLook {
  if (person.founder || person.owner) return FOUNDER;
  const highest = [...person.ranks].sort((a, b) => a.level - b.level)[0];
  return highest ? lookOfRank(highest) : STAFF;
}
