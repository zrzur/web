import { For, Match, Show, Switch, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { Button, Dialog, DialogProps, useSnackbar } from "@revolt/ui";

import {
  type Application,
  applicationApi,
  sentAt,
} from "../../../src/interface/applications/applicationApi";
import { useApplicationLabels } from "../../../src/interface/applications/labels";
import { replaced } from "../../../src/interface/applications/store";
import { Modals } from "../types";

/** The server sends this many at once */
const PAGE = 50;

/**
 * The signed-in person's applications in every server, newest first, with
 * their state and the reason of a decision; a waiting one can be
 * withdrawn. Opened from the server menu.
 */
export function MyApplicationsModal(
  props: DialogProps & Modals & { type: "my_applications" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const snackbar = useSnackbar();
  const labels = useApplicationLabels();

  const [list, setList] = createSignal<Application[]>([]);
  const [more, setMore] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal<string>();

  async function load(before?: string) {
    setLoading(true);
    setError(undefined);
    try {
      const page = await applicationApi(client()).mine(before);
      const seen = new Set(list().map((item) => item._id));
      const fresh = page.filter((item) => !seen.has(item._id));
      setList((now) => (before ? [...now, ...fresh] : page));
      setMore(fresh.length > 0 && page.length >= PAGE);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }
  onMount(() => void load());

  async function withdraw(application: Application) {
    setBusy(application._id);
    try {
      await applicationApi(client()).withdraw(
        application.server,
        application._id,
      );
      setList((now) => replaced(now, { ...application, status: "Withdrawn" }));
      snackbar.show({
        message: t`Your application was withdrawn.`,
        replaceActive: true,
      });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(undefined);
    }
  }

  const when = (application: Application) => {
    const at = sentAt(application);
    return Number.isNaN(at)
      ? ""
      : new Intl.DateTimeFormat(i18n().locale, {
          dateStyle: "medium",
        }).format(at);
  };

  return (
    <Dialog
      size="md"
      iconName="clipboard-check"
      show={props.show}
      onClose={props.onClose}
      title={<Trans context="server applications">My applications</Trans>}
      description={
        <Trans>Applications you sent to servers, and what was decided.</Trans>
      }
      actions={[{ text: <Trans>Close</Trans>, variant: "text" }]}
    >
      <Stack data-testid="my-applications">
        <Switch>
          <Match when={error()}>
            <Note role="alert" data-error="">
              <TranslatedError error={error()} />
            </Note>
          </Match>
          <Match when={!loading() && !list().length}>
            <Note role="status">
              <Trans>You haven't sent any applications yet.</Trans>
            </Note>
          </Match>
        </Switch>
        <Show when={list().length}>
          <Rows>
            <For each={list()}>
              {(application) => (
                <Row data-testid={`my-application-${application._id}`}>
                  <RowText>
                    <strong dir="auto">
                      {application.title ||
                        client().servers.get(application.server)?.name ||
                        t({ message: "Application", context: "server applications" })}
                    </strong>
                    <small dir="auto">
                      {[
                        application.title
                          ? client().servers.get(application.server)?.name
                          : undefined,
                        when(application),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    <Show
                      when={
                        application.status !== "Pending" && application.reason
                      }
                    >
                      <Reason dir="auto">{application.reason}</Reason>
                    </Show>
                  </RowText>
                  <Status data-status={application.status}>
                    {labels.status(application.status)}
                  </Status>
                  <Show when={application.status === "Pending"}>
                    <Button
                      size="sm"
                      variant="text"
                      isDisabled={!!busy()}
                      onPress={() => void withdraw(application)}
                    >
                      <Trans>Withdraw</Trans>
                    </Button>
                  </Show>
                </Row>
              )}
            </For>
          </Rows>
        </Show>
        <Show when={more()}>
          <Button
            size="sm"
            variant="tonal"
            isDisabled={loading()}
            onPress={() => void load(list()[list().length - 1]?._id)}
          >
            <Trans>Load more</Trans>
          </Button>
        </Show>
      </Stack>
    </Dialog>
  );
}

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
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

const Row = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "56px",
    paddingBlock: "10px",
    paddingInline: "16px",
    "& + &::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },
  },
});

const RowText = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": {
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflowWrap: "anywhere",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-secondary)" },
  },
});

const Reason = styled("span", {
  base: {
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

/** The state as a quiet pill: the colours the app already gives states */
export const Status = styled("span", {
  base: {
    flex: "none",
    paddingInline: "8px",
    minHeight: "20px",
    display: "inline-flex",
    alignItems: "center",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-secondary)",
    fontSize: "12px",
    fontWeight: 600,
    "&[data-status=Accepted]": { color: "var(--z-success, #55DCC8)" },
    "&[data-status=Refused]": { color: "var(--z-danger)" },
    "&[data-status=Pending]": { color: "var(--z-fg-primary)" },
  },
});

const Note = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "&[data-error]": { color: "var(--z-danger)" },
  },
});
