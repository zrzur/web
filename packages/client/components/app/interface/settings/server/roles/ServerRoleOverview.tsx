import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useMutation } from "@tanstack/solid-query";
import { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import {
  Avatar,
  Button,
  Column,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import {
  createSortList,
  sortListStyles,
} from "@revolt/ui/components/utils/sortList";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../../Settings";
import { RolesArt } from "./RolesArt";
import {
  dismissNotice,
  everyoneCanMasquerade,
  noticeDismissed,
  withoutMasquerade,
} from "./masqueradeNotice";

/**
 * Menu to see all roles
 */
export function ServerRoleOverview(props: { context: Server }) {
  const { navigate } = useSettingsNavigation();
  const { t } = useLingui();
  const { openModal, showError } = useModals();

  // role name styles (proposal 0052): on unless the server switched them off
  const roleStylesOn = () => !props.context.roleNameStylesDisabled;
  const canSwitchStyles = () => props.context.havePermission("ManageServer");
  const switchStyles = useMutation(() => ({
    mutationFn: (on: boolean) =>
      props.context.edit({ role_name_styles_disabled: !on }),
    onError: (error) => showError(error),
  }));

  // the order just dropped, shown until the server's own order comes back
  const [moved, setMoved] = createSignal<string[]>();
  const change = useMutation(() => ({
    mutationFn: (order: string[]) => props.context.setRoleOrdering(order),
    onError: (error) => {
      setMoved(undefined);
      showError(error);
    },
  }));
  createEffect(
    on(
      () => props.context.orderedRoles,
      () => setMoved(undefined),
      { defer: true },
    ),
  );
  const roles = () => {
    const order = moved();
    const all = props.context.orderedRoles;
    if (!order) return all;
    const byId = new Map(all.map((role) => [role.id, role]));
    const placed = order.flatMap((id) => byId.get(id) ?? []);
    return placed.length === all.length ? placed : all;
  };
  const roleIds = createMemo(() => roles().map((role) => role.id), undefined, {
    equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  const roleById = createMemo(
    () => new Map(props.context.orderedRoles.map((role) => [role.id, role])),
  );

  // servers from before Zrzur may let everyone post under another name
  // bumped when the notice is closed, so it is read again
  const [closed, setClosed] = createSignal(0);
  const dismissed = () => closed() >= 0 && noticeDismissed(props.context.id);
  const showMasqueradeNotice = () =>
    !dismissed() &&
    props.context.havePermission("ManageRole") &&
    everyoneCanMasquerade(props.context.defaultPermissions);

  const turnOffMasquerade = useMutation(() => ({
    mutationFn: () =>
      props.context.setPermissions(
        "default",
        withoutMasquerade(props.context.defaultPermissions),
      ),
    onError: showError,
  }));

  function closeNotice() {
    dismissNotice(props.context.id);
    setClosed((n) => n + 1);
  }

  // roles at or above your highest role can't be moved or edited by you
  // (the server refuses it too); the owner can do everything
  const locked = (rank: number) =>
    rank <= (props.context.member?.ranking ?? Infinity);

  /** Puts the role at `from` at `to` and sends the new order */
  function moveRole(from: number, to: number) {
    const ids = roles().map((role) => role.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setMoved(ids);
    change.mutate(ids);
  }

  // the same hand as the channel list and the seeding: the whole row moves
  const sort = createSortList({ onMove: moveRole });
  onCleanup(() => sort.dispose());

  /** Alt + arrow up or down moves the focused role by one */
  function moveByKey(event: KeyboardEvent, index: number) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown"))
      return;
    const list = roles();
    const to = index + (event.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= list.length || locked(list[to].rank)) return;
    event.preventDefault();
    moveRole(index, to);
    const row = event.currentTarget as HTMLElement;
    queueMicrotask(() =>
      row.parentElement?.children[to]
        ?.querySelector<HTMLElement>("[role=button]")
        ?.focus(),
    );
  }

  function createRole() {
    openModal({
      type: "create_role",
      server: props.context,
      callback(roleId) {
        navigate(`roles/${roleId}`);
      },
    });
  }

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>Order</Trans>}
        // no roles: the picture stands on the page, not in a box, and the
        // one "Create role" is the button above (owner, 2026-12-11)
        bare={!props.context.orderedRoles.length}
        description={
          <Show
            when={change.isPending}
            fallback={
              <Trans>
                Drag to reorder. Roles higher in the list rank above lower ones.
              </Trans>
            }
          >
            <Trans>Saving the new order…</Trans>
          </Show>
        }
        aside={
          <Button size="sm" shape="square" onPress={createRole}>
            <Icon name="plus" size={16} />
            <Trans>Create role</Trans>
          </Button>
        }
      >
        <Show
          when={props.context.orderedRoles.length}
          fallback={
            <NoRoles data-testid="no-roles">
              <RolesArt />
              <h3>
                <Trans>No roles yet</Trans>
              </h3>
              <p>
                <Trans>
                  Roles group members and give them permissions and a colour.
                </Trans>
              </p>
            </NoRoles>
          }
        >
          <RoleList
            ref={(el) => onCleanup(sort.listen(el))}
            class={sortListStyles}
            data-testid="role-order"
          >
            <For each={roleIds()}>
              {(id, index) => {
                // by id: the server sends new role objects on every change,
                // and a row must outlive them (a move may be under way)
                const entry = {
                  get item() {
                    return roleById().get(id)!;
                  },
                };
                return (
                  <div
                    data-sort-item
                    data-sort-fixed={locked(entry.item.rank) ? "" : undefined}
                    data-testid="role-row"
                    onKeyDown={(event) =>
                      !locked(entry.item.rank) && moveByKey(event, index())
                    }
                  >
                    <SettingsRow
                      icon={
                        <RoleMarker>
                          <Show
                            when={!locked(entry.item.rank)}
                            fallback={
                              <Handle data-locked="">
                                <Icon name="lock-simple" size={16} />
                              </Handle>
                            }
                          >
                            <Handle
                              title={t`Drag to reorder ${entry.item.name}`}
                            >
                              <Icon name="dots-six-vertical" size={16} />
                            </Handle>
                          </Show>
                          <Dot
                            style={{
                              background: entry.item.colour || "transparent",
                            }}
                            data-empty={!entry.item.colour}
                          />
                        </RoleMarker>
                      }
                      title={
                        <TitleLine>
                          <span
                            style={{ color: entry.item.colour ?? undefined }}
                          >
                            {entry.item.name}
                          </span>
                          <Show when={entry.item.icon}>
                            <Avatar
                              shape="rounded-square"
                              src={entry.item.icon!.previewUrl}
                              size={20}
                            />
                          </Show>
                        </TitleLine>
                      }
                      description={
                        locked(entry.item.rank)
                          ? t`At or above your highest role: only someone higher can change it.`
                          : undefined
                      }
                      onClick={
                        locked(entry.item.rank)
                          ? undefined
                          : () => navigate(`roles/${entry.item.id}`)
                      }
                      navigational={!locked(entry.item.rank)}
                    />
                  </div>
                );
              }}
            </For>
          </RoleList>
        </Show>
      </SettingsSection>

      {/* role name styles on or off for the server (proposal 0052) */}
      <SettingsSection title={<Trans>Name style</Trans>}>
        <SettingsRow
          icon={<Icon name="text-aa" size={20} />}
          title={<Trans>Role name styles</Trans>}
          description={
            <Trans>
              Members show the name style of their highest role that has one,
              instead of their own. Off: everyone shows their own.
            </Trans>
          }
          disabled={!canSwitchStyles() || switchStyles.isPending}
          onClick={() => switchStyles.mutate(!roleStylesOn())}
          control={(ids) => (
            <Toggle
              checked={roleStylesOn()}
              disabled={!canSwitchStyles() || switchStyles.isPending}
              onChange={(on) => switchStyles.mutate(on)}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
      </SettingsSection>

      <SettingsSection title={<Trans>Default permissions</Trans>}>
        <Show when={showMasqueradeNotice()}>
          <SettingsRow
            icon={<Icon name="warning-circle" size={20} />}
            title={<Trans>Everyone can post under another name</Trans>}
            description={
              <Trans>
                Members can send messages with any name and picture, for example
                “Admin”. Turn this off unless your server needs it; you can
                still give it to a role.
              </Trans>
            }
            control={() => (
              <NoticeActions>
                <Button
                  size="sm"
                  variant="text"
                  onPress={closeNotice}
                  isDisabled={turnOffMasquerade.isPending}
                >
                  <Trans>Keep it</Trans>
                </Button>
                <Button
                  size="sm"
                  onPress={() => turnOffMasquerade.mutate()}
                  isDisabled={turnOffMasquerade.isPending}
                >
                  <Trans>Turn off</Trans>
                </Button>
              </NoticeActions>
            )}
          />
        </Show>
        <SettingsRow
          icon={<Icon name="users" size={20} />}
          title={<Trans>Everyone</Trans>}
          description={
            <Trans>What every member can do before any role is added.</Trans>
          }
          onClick={() => navigate("roles/default")}
          navigational
        />
      </SettingsSection>
    </Column>
  );
}

/** The empty roles page: the drawing, a word on roles and the way to start */
const NoRoles = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    paddingBlock: "24px 32px",
    paddingInline: "16px",
    textAlign: "center",
    "& svg": { marginBlockEnd: "8px" },
    "& h3": {
      margin: 0,
      color: "var(--z-header-primary, var(--z-fg-primary))",
      fontSize: "20px",
      fontWeight: 700,
      lineHeight: "28px",
    },
    "& p": {
      margin: "0 0 12px",
      maxWidth: "380px",
      color: "var(--z-fg-secondary)",
      fontSize: "14px",
      lineHeight: "22px",
    },
  },
});

const RoleMarker = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
});

/** The roles, one row each, as the section's own rows */
const RoleList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    // the hairline between rows, as between the section's rows
    "& > [data-sort-item] + [data-sort-item]::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInlineStart: "16px",
      insetInlineEnd: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
      zIndex: 1,
    },
    "&[data-sorting] > [data-sort-item]::before": { display: "none" },
  },
});

const Handle = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    // the same handle as in profile settings: a 24 px target (44 px on
    // phones) with a focus ring; the drawn grip stays 16 px
    flexShrink: 0,
    width: "24px",
    height: "24px",
    // the target grows around the grip without moving the row's content
    margin: "-4px",
    borderRadius: "6px",
    cursor: "grab",
    "--z-icon-color": "var(--z-icon-muted)",
    _hover: { "--z-icon-color": "var(--z-icon-hover)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[data-locked]": { cursor: "default" },
    "@media (max-width: 600px)": {
      width: "44px",
      height: "44px",
      margin: "-14px",
    },
  },
});

const Dot = styled("span", {
  base: {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    flexShrink: 0,
    // a role with no colour: a plain grey dot, as on the member chips
    // (a dashed ring looked like a loading spinner; owner, 2026-12-06)
    "&[data-empty=true]": {
      background: "var(--z-fg-muted) !important",
    },
  },
});

const TitleLine = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
  },
});

const NoticeActions = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
  },
});
