import { type Accessor, createEffect, createSignal, on } from "solid-js";

import { type ApplicationForm, formBody } from "./applicationApi";

/** The same value written with its keys in one order, so that the order
 * the server sends them in does not count as a change */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}

/** Whether two forms would be saved the same */
export function sameForm(a: ApplicationForm, b: ApplicationForm) {
  return (
    JSON.stringify(canonical(formBody(a))) ===
    JSON.stringify(canonical(formBody(b)))
  );
}

/**
 * What the form page edits: a copy of the saved form (`stored`, or an empty
 * form while it is new). The copy follows the saved form until someone
 * changes it; `dirty` is true only while it differs from what is saved.
 */
export function createFormDraft(
  stored: Accessor<ApplicationForm | undefined>,
  empty: () => ApplicationForm,
) {
  const [draft, setDraft] = createSignal<ApplicationForm>(empty());
  // the saved form the copy was taken from (none until it has loaded)
  const [base, setBase] = createSignal<ApplicationForm>();

  const dirty = () => {
    const from = base();
    return !!from && !sameForm(draft(), from);
  };

  createEffect(
    on(stored, (now) => {
      if (!now) return;
      // an untouched copy takes the newest saved form; an edited one stays
      const edited = dirty();
      setBase(now);
      if (!edited) setDraft(now);
    }),
  );

  return {
    draft,
    setDraft,
    dirty,
    /** What was saved becomes the copy and what it is compared with */
    saved(form: ApplicationForm) {
      setBase(form);
      setDraft(form);
    },
    /** Drop the changes */
    reset() {
      const from = base();
      if (from) setDraft(from);
    },
  };
}
