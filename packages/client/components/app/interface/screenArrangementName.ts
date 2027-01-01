import { useLingui } from "@lingui/solid/macro";

import type { ArrangementId } from "@revolt/state/stores/screenLayoutLogic";

/** The names of the ready arrangements */
export function useArrangementName() {
  const { t } = useLingui();
  return (id: ArrangementId) =>
    ({
      gamer: t`Gamer second screen`,
      two: t`Two channels stacked`,
      streamer: t`Streamer`,
      reader: t`Forum reader`,
      own: t`Build your own`,
    })[id];
}
