import { useContext } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import { openLocalForm } from "@revolt/app/interface/channels/text/interactions/store";
import type { FieldValue } from "@revolt/app/interface/settings/server/tickets/api";
import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { SnackbarContext } from "@revolt/ui";

import { applicationApi } from "./applicationApi";
import { useApplicationLabels } from "./labels";
import { applyModal } from "./rules";
import { loadForms, openForms } from "./store";

/**
 * Apply to a server: with one form (a panel's `za:apply:<form>` button, a
 * link) its questions open at once, in the same window as a ticket's or a
 * bot's form, after its description and what it asks of the person
 * applying. Without one, a server with one open form opens it and a server
 * with several asks which first. The window checks required answers; the
 * server checks the rest, and its refusal is shown in that window in plain
 * words (account too new, waiting after a refusal…).
 */
export function useApply() {
  const { t } = useLingui();
  const client = useClient();
  const modals = useModals();
  // none in a message drawn on its own (a preview)
  const snackbar = useContext(SnackbarContext);
  const describe = useError();
  const labels = useApplicationLabels();

  return async (serverId: string, formId?: string, channelId?: string) => {
    const server = client().servers.get(serverId);
    if (!server) return;
    const list = await loadForms(client(), serverId);
    const open = openForms(list.forms);
    const chosen = formId ?? (open.length === 1 ? open[0]._id : undefined);
    if (!chosen) {
      modals.openModal({ type: "apply_application", server, channelId });
      return;
    }
    const form = list.forms.find((item) => item._id === chosen);
    if (!form) throw { type: "NotFound" };
    if (!form.open)
      throw { type: "ApplicationConflict", reason: "form_closed" };

    // the form's pickers list this server's members, roles and channels
    const channel =
      channelId ??
      server.channels.find((c) => c.type === "TextChannel")?.id ??
      "";
    const roleName = (id: string) => server.roles.get(id)?.name;
    openLocalForm(
      channel,
      applyModal(form, labels.rules(form, roleName)) as never,
      async (fields) => {
        try {
          await applicationApi(client()).apply(
            serverId,
            form._id,
            fields as FieldValue[],
          );
        } catch (error) {
          // the form window shows `error` as it is
          throw { error: describe(error) };
        }
        snackbar?.show({
          message: t`Your application was sent. You'll get a message when it's decided.`,
          replaceActive: true,
        });
      },
    );
  };
}
