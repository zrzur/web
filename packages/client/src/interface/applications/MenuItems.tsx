import { Show, createMemo } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";

import {
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";

import { ListCount } from "../common/ListPageHeader";

import {
  applicationsOn,
  isReviewer,
  openForms,
  pendingCount,
  serverFormList,
} from "./store";
import { useApply } from "./useApply";

/**
 * The server menu's applications entries, after the ticket entry: Apply
 * (when a form is open), the review page with the number waiting (for
 * reviewers) and the person's own applications. Nothing while applications
 * are off in the server.
 */
export function ApplicationMenuItems(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal, showError } = useModals();
  const navigate = useNavigate();
  const state = useState();

  const on = () => applicationsOn(client(), props.server.id);
  const apply = useApply();
  const list = createMemo(() =>
    on() ? serverFormList(client(), props.server.id) : undefined,
  );
  const forms = () => list()?.forms ?? [];
  const reviewer = () => !!list() && isReviewer(list()!);
  const waiting = () =>
    reviewer() ? (pendingCount(client(), props.server.id) ?? 0) : 0;

  return (
    <Show when={on()}>
      <Show when={openForms(forms()).length}>
        <ContextMenuButton
          icon={<Icon name="clipboard-check" size={20} />}
          data-testid="applications-apply"
          onClick={() => {
            apply(props.server.id).catch(showError);
          }}
        >
          <Trans context="server applications">Apply</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={reviewer()}>
        <ContextMenuButton
          icon={<Icon name="list-checks" size={20} />}
          data-testid="applications-review"
          actionIcon={
            <Show when={waiting()}>
              <ListCount
                data-testid="applications-pending"
                aria-label={t`${plural(waiting(), {
                  one: "# application waiting",
                  other: "# applications waiting",
                })}`}
              >
                {waiting()}
              </ListCount>
            </Show>
          }
          onClick={() => {
            navigate(`/server/${props.server.id}/applications`);
            state.appDrawer()?.setShown(true);
          }}
        >
          <Trans>Review applications</Trans>
        </ContextMenuButton>
      </Show>
      <ContextMenuButton
        icon={<Icon name="file-text" size={20} />}
        data-testid="applications-mine"
        onClick={() => openModal({ type: "my_applications" })}
      >
        <Trans context="server applications">My applications</Trans>
      </ContextMenuButton>
      <ContextMenuDivider />
    </Show>
  );
}
