import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { mediaSafetyOn } from "@revolt/client/sensitiveMedia";
import { useError } from "@revolt/i18n";
import {
  Column,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  Text,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSaved } from "./savedNotice";

/**
 * Sensitive-media filter for the whole server (proposal 0026): members'
 * apps blur pictures their own device flags, also for members who chose to
 * see them. It only tightens; nothing is checked on the server.
 */
export function ServerMediaFilter(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const describeError = useError();
  const saved = useSaved();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const canManage = () => props.server.havePermission("ManageServer");
  const on = () => props.server.mediaFilter;

  async function toggle() {
    if (!canManage() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      await props.server.edit({ media_filter: !on() } as Parameters<
        Server["edit"]
      >[0]);
      saved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Show when={mediaSafetyOn(client())}>
      <Column gap="lg">
        <SettingsSection>
          <SettingsRow
            icon={<Icon name="eye-slash" size={20} />}
            title={t`Blur sensitive pictures for everyone`}
            description={t`Members' devices check pictures and blur the ones that may be sexual, even for members who chose to see them.`}
            disabled={!canManage() || pending()}
            onClick={() => void toggle()}
            control={(ids) => (
              <Toggle
                checked={on()}
                disabled={!canManage() || pending()}
                onChange={() => void toggle()}
                aria-labelledby={ids.labelId}
                aria-describedby={ids.descriptionId}
              />
            )}
          />
        </SettingsSection>
        <SettingsNote>
          <Trans>Nothing is checked on Zrzur's servers.</Trans>
        </SettingsNote>
        <Show when={error()}>
          <span role="alert">
            <Text size="small">{error()}</Text>
          </span>
        </Show>
      </Column>
    </Show>
  );
}
