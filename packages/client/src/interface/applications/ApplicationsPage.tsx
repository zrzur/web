import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { Navigate, useNavigate, useParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  Avatar,
  Button,
  EmptyState,
  FloatingSelect,
  Header,
  MenuItem,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { HeaderIcon } from "../common/CommonHeader";
import {
  ListCount,
  ListDivider,
  ListPhoneFilters,
  ListSpacer,
  ListTab,
  ListTabs,
} from "../common/ListPageHeader";

import { ApplicationDetail, Status } from "./ApplicationDetail";
import {
  type Application,
  type ApplicationForm,
  type ApplicationStatus,
  type ApplicationView,
  type RawMember,
  type RawUser,
  applicationApi,
  sentAt,
} from "./applicationApi";
import { isolate, useApplicationLabels } from "./labels";
import { personAvatar, personName } from "./people";
import { tally } from "./rules";
import {
  applicationsAvailable,
  applicationsOn,
  isReviewer,
  keepPending,
  lastChange,
  pendingCount,
  recount,
  replaced,
  retryForms,
  serverFormList,
  serverFormsState,
} from "./store";

/** Applications loaded per page (the server's page may be shorter) */
const PAGE = 50;

/**
 * A server's applications, for its reviewers: a list filtered by state and
 * form, page by page, and one application at `/applications/<id>` with its
 * answers, votes, notes and the decision. Opened from the server menu
 * ("Review applications").
 */
export function ApplicationsPage() {
  const params = useParams();
  const client = useClient();
  const server = createMemo(() => client()!.servers.get(params.server));

  return (
    <Show
      when={server() && applicationsAvailable(client())}
      fallback={<Navigate href={server() ? `/server/${params.server}` : "/"} />}
    >
      <Show
        when={applicationsOn(client(), server()!.id)}
        fallback={<ApplicationsOff server={server()!} />}
      >
        <Review server={server()!} focus={params.application} />
      </Show>
    </Show>
  );
}

/** Applications are off here: one plain line, and for managers the switch */
function ApplicationsOff(props: { server: Server }) {
  const { openModal } = useModals();
  return (
    <Page data-testid="applications-off">
      <Header placement="primary">
        <Title>
          <Icon name="file-user" size={20} />
          <h1>
            <Trans context="server applications">Applications</Trans>
          </h1>
        </Title>
      </Header>
      <Body>
        <Off>
          <p>
            <Trans>Applications are off in this server.</Trans>
          </p>
          <Show when={props.server.havePermission("ManageServer")}>
            <Button
              size="sm"
              variant="filled"
              onPress={() =>
                openModal({
                  type: "settings",
                  config: "server",
                  initialPage: "applications",
                  context: props.server,
                })
              }
            >
              <Trans>Open server settings</Trans>
            </Button>
          </Show>
        </Off>
      </Body>
    </Page>
  );
}

type Tab = ApplicationStatus | "all";

function Review(props: { server: Server; focus?: string }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const state = useState();
  const { openModal } = useModals();
  const { layout } = useDevice();
  const labels = useApplicationLabels();
  const phone = () => layout() !== "desktop";
  const api = () => applicationApi(client());
  const base = () => `/server/${props.server.id}/applications`;

  const formList = () => serverFormList(client(), props.server.id);
  /** The forms whose applications the reader reviews */
  const forms = () =>
    formList().forms.filter(
      (form) => formList().manager || formList().reviews.includes(form._id),
    );
  const formOf = (id: string): ApplicationForm | undefined =>
    formList().forms.find((form) => form._id === id);
  const reviewer = () => isReviewer(formList());
  /** Until the forms are in, whether the reader reviews here is unknown */
  const formsState = () => serverFormsState(client(), props.server.id);
  const waiting = () => pendingCount(client(), props.server.id) ?? 0;

  const [tab, setTab] = createSignal<Tab>("Pending");
  const [form, setForm] = createSignal("");
  const [list, setList] = createSignal<Application[]>([]);
  const [more, setMore] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<unknown>();
  // the applicants as the list sent them
  const [people, setPeople] = createSignal<Record<string, RawUser>>({});
  const [members, setMembers] = createSignal<Record<string, RawMember>>({});
  const nameOf = (user: string) =>
    members()[user]?.nickname ||
    people()[user]?.display_name ||
    people()[user]?.username ||
    personName(client(), props.server.id, user);

  async function load(after?: string) {
    setLoading(true);
    setError(undefined);
    try {
      const page = await api().list(props.server.id, {
        status: tab() === "all" ? undefined : (tab() as ApplicationStatus),
        form: form() || undefined,
        after,
      });
      if (page.pending !== undefined)
        keepPending(props.server.id, page.pending);
      setPeople((now) => ({
        ...now,
        ...Object.fromEntries(page.users.map((user) => [user._id, user])),
      }));
      setMembers((now) => ({
        ...now,
        ...Object.fromEntries(
          page.members.map((member) => [member._id.user, member]),
        ),
      }));
      const seen = new Set(after ? list().map((item) => item._id) : []);
      const fresh = page.applications.filter((item) => !seen.has(item._id));
      setList((now) => (after ? [...now, ...fresh] : page.applications));
      setMore(fresh.length > 0 && page.applications.length >= PAGE);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  // a new filter, or a change seen over the gateway, loads the first page
  createEffect(
    on(
      () => [tab(), form(), lastChange(props.server.id)] as const,
      () => void load(),
    ),
  );

  // the application opened, from the list or loaded on its own (a link)
  const [opened, setOpened] = createSignal<ApplicationView>();
  const [openError, setOpenError] = createSignal<unknown>();
  createEffect(
    on(
      () => [props.focus, lastChange(props.server.id)] as const,
      ([focus]) => {
        setOpenError(undefined);
        if (!focus) return setOpened(undefined);
        const known = list().find((item) => item._id === focus);
        if (known && opened()?.application._id !== focus)
          setOpened({
            application: known,
            member: members()[known.user],
            user: people()[known.user],
            reviewer: true,
          });
        api()
          .get(props.server.id, focus)
          .then(setOpened)
          .catch((err) => {
            if (!known) setOpenError(err);
          });
      },
    ),
  );

  function changed(next: ApplicationView) {
    setOpened(next);
    setList((now) => replaced(now, next.application));
    recount(client(), props.server.id);
  }

  const open = (application: Application) =>
    navigate(`${base()}/${application._id}`);

  const date = (ms: number) => labels.date(ms);

  const tabs: { id: Tab; label: () => string }[] = [
    { id: "Pending", label: () => labels.status("Pending") },
    { id: "Accepted", label: () => labels.status("Accepted") },
    { id: "Refused", label: () => labels.status("Refused") },
    { id: "Withdrawn", label: () => labels.status("Withdrawn") },
    { id: "all", label: () => t`All` },
  ];

  const tabsEl = () => (
    <ListTabs role="tablist" aria-label={t`Filter applications`}>
      <For each={tabs}>
        {(item) => (
          <ListTab
            role="tab"
            aria-selected={tab() === item.id}
            data-testid={`applications-tab-${item.id}`}
            onClick={() => setTab(item.id)}
          >
            {item.label()}
            <Show when={item.id === "Pending" && waiting()}>
              <ListCount>{waiting()}</ListCount>
            </Show>
          </ListTab>
        )}
      </For>
    </ListTabs>
  );

  const formFilter = () => (
    <Show when={forms().length > 1}>
      <FilterWidth>
        <FloatingSelect
          aria-label={t`Form`}
          value={form()}
          onChange={(e) => setForm(e.currentTarget.value)}
        >
          <MenuItem value="">{t`All forms`}</MenuItem>
          <For each={forms()}>
            {(item) => <MenuItem value={item._id}>{item.title}</MenuItem>}
          </For>
        </FloatingSelect>
      </FilterWidth>
    </Show>
  );

  return (
    <Page data-testid="applications-page">
      <Header placement="primary">
        <Title data-grow={props.focus ? "" : undefined}>
          <Show
            when={props.focus}
            fallback={
              <Show
                when={state.appDrawer()}
                fallback={<Icon name="file-user" size={20} />}
              >
                <HeaderIcon>
                  <Icon name="file-user" size={20} />
                </HeaderIcon>
              </Show>
            }
          >
            <BackLink
              href={base()}
              onClick={(click) => {
                click.preventDefault();
                navigate(base());
              }}
              data-testid="applications-back"
            >
              <span>
                <Trans context="server applications">Applications</Trans>
              </span>
              <Icon name="caret-right" size={16} />
            </BackLink>
          </Show>
          <h1>
            <Show
              when={props.focus && opened()}
              fallback={
                <Trans context="server applications">Applications</Trans>
              }
            >
              {nameOf(opened()!.application.user) ||
                t({ message: "Application", context: "server applications" })}
            </Show>
          </h1>
        </Title>
        <Show when={!props.focus && !phone()} fallback={<ListSpacer />}>
          <ListDivider />
          {tabsEl()}
          {/* the form filter sits with the tabs, at the header's end */}
          <Show when={forms().length > 1}>
            <HeaderFilter>{formFilter()}</HeaderFilter>
          </Show>
        </Show>
      </Header>
      <Show when={!props.focus && phone()}>
        <ListPhoneFilters>
          {tabsEl()}
          {formFilter()}
        </ListPhoneFilters>
      </Show>
      <Body>
        <Switch>
          <Match when={formsState() === "loading"}>
            <Rows
              aria-busy="true"
              aria-label={t`Loading`}
              data-testid="applications-loading"
            >
              <For each={[0, 1, 2]}>{() => <SkeletonRow />}</For>
            </Rows>
          </Match>
          <Match when={formsState() === "failed"}>
            <Problem role="alert" data-testid="applications-error">
              <strong>
                <Trans>The applications could not be loaded.</Trans>
              </strong>
              <Button
                size="sm"
                variant="tonal"
                onPress={() => retryForms(client(), props.server.id)}
              >
                <Trans>Try again</Trans>
              </Button>
            </Problem>
          </Match>
          <Match when={!reviewer()}>
            <Off>
              <p>
                <Trans>
                  Only this server's reviewers see its applications.
                </Trans>
              </p>
            </Off>
          </Match>
          {/* no form yet: the server answers the list with a refusal, so
              say what to do instead of showing it as an error */}
          <Match when={!formList().forms.length}>
            <Off data-testid="applications-no-forms">
              <p>
                <Trans>
                  There is no application form yet. Make one, and members can
                  apply.
                </Trans>
              </p>
              <Show when={props.server.havePermission("ManageServer")}>
                <Button
                  size="sm"
                  variant="filled"
                  onPress={() =>
                    openModal({
                      type: "settings",
                      config: "server",
                      initialPage: "applications",
                      context: props.server,
                    })
                  }
                >
                  <Trans>Set up applications</Trans>
                </Button>
              </Show>
            </Off>
          </Match>
          <Match when={props.focus}>
            <Switch>
              <Match
                when={opened()?.application._id === props.focus && opened()}
              >
                {(view) => (
                  <ApplicationDetail
                    server={props.server}
                    view={view()}
                    form={formOf(view().application.form)}
                    onChange={changed}
                  />
                )}
              </Match>
              <Match when={openError()}>
                <Problem role="alert">
                  <strong>
                    <Trans>This application could not be loaded.</Trans>
                  </strong>
                  <TranslatedError error={openError()} />
                </Problem>
              </Match>
              <Match when={true}>
                <Skeleton aria-busy="true" aria-label={t`Loading`} />
              </Match>
            </Switch>
          </Match>
          <Match when={error()}>
            <Problem role="alert" data-testid="applications-error">
              <strong>
                <Trans>The applications could not be loaded.</Trans>
              </strong>
              <TranslatedError error={error()} />
              <Button size="sm" variant="tonal" onPress={() => void load()}>
                <Trans>Try again</Trans>
              </Button>
            </Problem>
          </Match>
          <Match when={loading() && !list().length}>
            <Rows aria-busy="true" aria-label={t`Loading`}>
              <For each={[0, 1, 2]}>{() => <SkeletonRow />}</For>
            </Rows>
          </Match>
          <Match when={!list().length}>
            <EmptyState
              art="pending"
              title={
                tab() === "Pending"
                  ? t`No applications are waiting`
                  : t`No applications here`
              }
              description={t`When members apply with one of the server's forms, their applications show up here.`}
            />
          </Match>
          <Match when={true}>
            <Rows data-testid="applications-list">
              <For each={list()}>
                {(application) => (
                  <Row
                    type="button"
                    data-testid={`application-row-${application._id}`}
                    onClick={() => open(application)}
                  >
                    <AvatarDecoration
                      decoration={
                        client().users.get(application.user)?.style?.decoration
                      }
                      file={
                        client().users.get(application.user)?.style
                          ?.decoration_file
                      }
                      size={36}
                    >
                      <Avatar
                        size={36}
                        src={personAvatar(
                          client(),
                          props.server.id,
                          application.user,
                        )}
                        fallback={nameOf(application.user)}
                      />
                    </AvatarDecoration>
                    <RowText>
                      <strong dir="auto">
                        {nameOf(application.user) || t`Someone`}
                      </strong>
                      <small>
                        {[
                          application.title || formOf(application.form)?.title,
                          date(sentAt(application)),
                          application.votes?.length
                            ? t`Yes ${labels.number(tally(application.votes).yes)} · No ${labels.number(tally(application.votes).no)}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .map((part) => isolate(part!))
                          .join(" · ")}
                      </small>
                    </RowText>
                    <Status data-status={application.status}>
                      {labels.status(application.status)}
                    </Status>
                    <Icon name="caret-right" size={16} />
                  </Row>
                )}
              </For>
            </Rows>
            <Show when={more()}>
              <LoadMore>
                <Button
                  size="sm"
                  variant="tonal"
                  isDisabled={loading()}
                  data-testid="applications-more"
                  onPress={() => void load(list()[list().length - 1]?._id)}
                >
                  <Trans>Load more</Trans>
                </Button>
              </LoadMore>
            </Show>
          </Match>
        </Switch>
      </Body>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    width: "100%",
    minWidth: 0,
    height: "100%",
    background: "var(--z-bg-chat)",
    color: "var(--z-fg-primary)",
  },
});

const Title = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "0 0 auto",
    minWidth: 0,
    "&[data-grow]": { flex: "1 1 auto" },
    "--z-icon-color": "var(--z-fg-secondary)",
    "& h1": {
      margin: 0,
      minWidth: 0,
      fontSize: "18px",
      fontWeight: 650,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Body = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    width: "100%",
    maxWidth: "1008px",
    marginInline: "auto",
    padding: "24px",
    _phone: { padding: "12px 16px" },
  },
});

const BackLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flex: "none",
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    textDecoration: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    "&:hover": { color: "var(--z-fg-primary)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _phone: { minHeight: "44px" },
  },
});

/** The form filter in the header, after the tabs */
const HeaderFilter = styled("div", {
  base: {
    flex: "none",
    marginInlineStart: "auto",
    paddingInlineStart: "12px",
    "& > div": { width: "200px" },
  },
});

const FilterWidth = styled("div", {
  base: { width: "min(220px, 100%)", flex: "none", _phone: { width: "100%" } },
});

const Off = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    fontSize: "15px",
    lineHeight: "24px",
    "& p": { margin: 0 },
    border: "var(--z-box-border)",
  },
});

const Problem = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    fontSize: "14px",
    lineHeight: "20px",
    border: "var(--z-box-border)",
  },
});

const Rows = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
  },
});

const Row = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "60px",
    paddingBlock: "10px",
    paddingInline: "16px",
    border: "none",
    background: "none",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-fg-muted)",
    "& + &::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "none",
      boxShadow: "inset 0 0 0 2px var(--z-focus)",
    },
  },
});

const RowText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": {
      fontSize: "14px",
      fontWeight: 600,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": {
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const LoadMore = styled("div", {
  base: { display: "flex", justifyContent: "center" },
});

const SkeletonRow = styled("div", {
  base: {
    height: "60px",
    background: "var(--z-bg-raised)",
    animation: "pulse 1.6s ease-in-out infinite",
    _motionReduce: { animation: "none" },
    "& + &": { borderTop: "1px solid var(--z-border-subtle)" },
  },
});

const Skeleton = styled("div", {
  base: {
    height: "240px",
    borderRadius: "var(--z-radius-md, 14px)",
    background: "var(--z-bg-raised)",
    animation: "pulse 1.6s ease-in-out infinite",
    _motionReduce: { animation: "none" },
  },
});
