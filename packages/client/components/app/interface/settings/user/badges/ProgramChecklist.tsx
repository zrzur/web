import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useDate } from "../profile/CommunityParts";

import { Checklist, ErrorText } from "./parts";
import { ProgramEligibility, ProgramId, informationOnly } from "./programsApi";
import { useProgramText } from "./useProgramText";

/**
 * The checklist the server measured for one program and one server, bot or
 * person, in the reader's language: met, not met, checked by a person, or
 * information for the reviewer; and why applying is blocked, if it is. Each
 * line starts with a small coloured dot (no check marks or crosses). Used
 * by the apply dialog and by Server settings → Verified Server.
 */
export function ProgramChecklist(props: {
  program: ProgramId;
  eligibility: ProgramEligibility;
}) {
  const words = useProgramText();
  const date = useDate();
  return (
    <>
      <Checklist role="list">
        <For each={props.eligibility.checks}>
          {(line) => (
            <li
              role="listitem"
              data-check={line.code}
              data-met={
                informationOnly(props.program, line)
                  ? "info"
                  : line.met === undefined
                    ? "person"
                    : String(line.met)
              }
            >
              <span aria-hidden="true" />
              <span>
                {words.check(line, props.program)}
                <Show when={informationOnly(props.program, line)}>
                  {" · "}
                  <Trans>information for the reviewer, not a condition</Trans>
                </Show>
                <Show
                  when={
                    line.met === undefined &&
                    line.code !== "retention" &&
                    !informationOnly(props.program, line)
                  }
                >
                  {" · "}
                  <Trans>a person checks it</Trans>
                </Show>
              </span>
            </li>
          )}
        </For>
      </Checklist>
      <Show when={props.eligibility.blocked}>
        <ErrorText role="status">
          {words.failure(props.eligibility.blocked)}
          <Show when={props.eligibility.blocked_until}>
            {" "}
            <Trans>
              You can apply again from {date(props.eligibility.blocked_until)}.
            </Trans>
          </Show>
        </ErrorText>
      </Show>
    </>
  );
}
