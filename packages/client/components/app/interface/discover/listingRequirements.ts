/**
 * What Discover needs before it lists a server or bot (K34): a picture
 * (server icon / bot avatar), a banner and a description. The API refuses a
 * request or an approval without them with a `FailedValidation` naming each
 * missing item (`icon` or `avatar`, `banner`, `description`) as `required`,
 * and leaves listed items without them off Discover.
 */

export type ListingRequirement = "picture" | "banner" | "description";

export const LISTING_REQUIREMENTS: ListingRequirement[] = [
  "picture",
  "banner",
  "description",
];

/** Which requirements are met, from what the server or bot has now */
export function listingChecklist(item: {
  picture?: unknown;
  banner?: unknown;
  description?: string | null;
}): Record<ListingRequirement, boolean> {
  return {
    picture: !!item.picture,
    banner: !!item.banner,
    description: !!item.description?.trim(),
  };
}

const FIELD: Record<string, ListingRequirement> = {
  icon: "picture",
  avatar: "picture",
  banner: "banner",
  description: "description",
};

/**
 * The requirements the API says are missing, when it refused for that
 * reason; otherwise undefined. Takes the error as thrown (the raw answer
 * text, or its parsed body).
 */
export function listingRefusal(
  error: unknown,
): ListingRequirement[] | undefined {
  let body = error;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return undefined;
    }
  }
  const answer = body as {
    type?: unknown;
    fields?: { field?: unknown; rule?: unknown }[];
  } | null;
  if (answer?.type !== "FailedValidation" || !Array.isArray(answer.fields)) {
    return undefined;
  }
  const missing: ListingRequirement[] = [];
  for (const problem of answer.fields) {
    const requirement =
      typeof problem?.field === "string" ? FIELD[problem.field] : undefined;
    if (!requirement || problem.rule !== "required") return undefined;
    if (!missing.includes(requirement)) missing.push(requirement);
  }
  return missing.length ? missing : undefined;
}
