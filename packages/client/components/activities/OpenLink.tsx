/**
 * The address of an activity itself (`/activities/<bot>`): its card over
 * the home screen. It starts nothing.
 */
import { createEffect, onCleanup } from "solid-js";

import { useNavigate } from "@revolt/routing";

import { activityApi } from "./api";
import { readActivityLink } from "./links";
import { using } from "./store";

export default function OpenActivityLink(props: { address: string }) {
  const navigate = useNavigate();
  let gone = false;
  onCleanup(() => (gone = true));
  let done = false;
  // the store is attached a moment after the page is drawn
  const timer = setInterval(() => void open(), 100);
  const late = setTimeout(leave, 10_000);
  onCleanup(() => {
    clearInterval(timer);
    clearTimeout(late);
  });
  function leave() {
    clearInterval(timer);
    if (!gone) navigate("/app", { replace: true });
  }
  async function open() {
    const by = using();
    if (!by || done) return;
    done = true;
    const link = readActivityLink(props.address);
    if (!link || !("anywhere" in link)) return leave();
    const { app, link: id, came } = link.anywhere;
    try {
      const api = activityApi(by.client);
      const got = id
        ? await api.linkCard(app, id)
        : { app: await api.card(app), link: undefined };
      if (gone || using() !== by) return;
      leave();
      by.show({
        view: "card",
        channel: by.callRoom(),
        card: got.app,
        came: { ...came, custom: got.link?.custom_id ?? came.custom },
      });
    } catch {
      leave();
    }
  }
  createEffect(() => void open());
  return null;
}
