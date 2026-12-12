import { Show, createMemo } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import {
  ContextMenuButton,
  ContextMenuDivider,
  ContextMenuSubMenu,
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
 * The server menu's Applications row, after the ticket entry: a submenu
 * with Apply (when a form is open), the review page (for reviewers) and
 * the person's own applications; the row carries the number waiting.
 * Nothing while applications are off in the server.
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

  const count = () => (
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
  );

  // only with something to do in it: a form open to apply to, or
  // applications to review. A member of a server with no open form saw a
  // row with nothing in it but their own list (owner, 2026-12-09: what is
  // not in use does not show)
  const useful = () => on() && (reviewer() || openForms(forms()).length > 0);

  return (
    <Show when={useful()}>
      {/* one row that opens the three, like Notifications: it keeps the
          menu short and carries the number waiting (owner, 2026-12-08) */}
      <ContextMenuSubMenu
        icon={<Icon name="file-user" size={20} />}
        data-testid="applications-menu"
        buttonContent={
          <SubLabel>
            <span>
              <Trans context="server applications">Applications</Trans>
            </span>
            {count()}
          </SubLabel>
        }
      >
        <Show when={openForms(forms()).length}>
          <ContextMenuButton
            icon={<Icon name="file-pen" size={20} />}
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
            icon={<Icon name="inbox-check" size={20} />}
            data-testid="applications-review"
            onClick={() => {
              navigate(`/server/${props.server.id}/applications`);
              state.appDrawer()?.setShown(true);
            }}
          >
            <Trans>Review applications</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuButton
          icon={<Icon name="file-clock" size={20} />}
          data-testid="applications-mine"
          onClick={() => openModal({ type: "my_applications" })}
        >
          <Trans context="server applications">My applications</Trans>
        </ContextMenuButton>
      </ContextMenuSubMenu>
      <ContextMenuDivider />
    </Show>
  );
}

const SubLabel = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    whiteSpace: "nowrap",
    "& > span:first-child": { flex: 1, minWidth: 0 },
    // the menu row grows every span; the count keeps its own size
    "& > span:last-child:not(:first-child)": { flexGrow: "0 !important" },
  },
});
