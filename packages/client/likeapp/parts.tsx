import { For, createSignal } from "solid-js";
import { ContextMenu, ContextMenuButton, ContextMenuDivider } from "@revolt/app/menus/ContextMenu";
import { Markdown } from "@revolt/markdown";
import { Button, Checkbox, Dialog, MenuButton, TextField, Toggle } from "@revolt/ui/components/design";
import CallMoreMenu from "@revolt/ui/components/features/voice/callCard/CallMoreMenu";
import CallCardMenu from "@revolt/ui/components/features/voice/callCard/CallCardMenu";
import { Icon } from "@revolt/ui/icons/Icon";
import { MessageRequestsGroup } from "../src/interface/navigation/channels/MessageRequests";
const text = "مرحبا بالجميع في زرزور\n\nWelcome to the server!\n\n- أول شيء\n- second thing\n\n1. ثاني\n2. two\n\n> اقتباس من هنا";
export default function Parts() {
  const [on, set] = createSignal(true);
  return <div style={{ display: "flex", gap: "24px", padding: "24px", "align-items": "flex-start" }}>
    <div style={{ width: "260px", background: "var(--z-bg-sidebar)", "padding-block": "12px", display: "flex", "flex-direction": "column", gap: "2px" }}>
      <For each={[["users", "Friends"], ["notebook", "Saved notes"], ["ticket", "Tickets"], ["trophy", "Tournaments"]] as const}>{([i, n], k) => <MenuButton size="list" attention={k() === 1 ? "selected" : "normal"} icon={<Icon name={i} size={20} />}>{n}</MenuButton>}</For>
      <MessageRequestsGroup count={3}>x</MessageRequestsGroup>
    </div>
    <div style={{ width: "240px" }}><ContextMenu><ContextMenuButton icon={<Icon name="bell-slash" size={18} />}>Mute server</ContextMenuButton><ContextMenuButton icon={<Icon name="bell-ringing" size={18} />}>Unmute server</ContextMenuButton><ContextMenuDivider /><ContextMenuButton destructive icon={<Icon name="sign-out" size={18} />}>Leave server</ContextMenuButton></ContextMenu><br /><CallMoreMenu /><br /><CallCardMenu buttons /></div>
    <div style={{ width: "380px" }}><div data-message-text><Markdown content={text} /></div><br /><div style={{ display: "flex", gap: "8px", "align-items": "center" }}><Button>Save</Button><Button variant="tonal">Cancel</Button><Toggle checked={on()} onChange={set} /><Toggle checked={!on()} onChange={() => 0} /><Checkbox checked={on()} onChange={() => 0} /><Checkbox checked={false} onChange={() => 0} /></div></div>
    {new URLSearchParams(location.search).has("dialog") && <Dialog show onClose={() => 0} title="Create channel" actions={[{ text: "Cancel" }, { text: "Create" }]}><TextField label="Channel name" value="general" /></Dialog>}
  </div>;
}
