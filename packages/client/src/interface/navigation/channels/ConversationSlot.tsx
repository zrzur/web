import { type Accessor, type JSX, Show } from "solid-js";

/**
 * One place of the conversations' virtual list. When a conversation goes
 * (a group left, a team chat deleted with its team) the list can still ask
 * for a place past its new end for a moment: that place stays empty
 * instead of reading a conversation that is not there.
 */
export function ConversationSlot<T extends object>(props: {
  item: {
    item: T | undefined;
    style: JSX.CSSProperties;
    tabIndex: number;
  };
  /** The row; the place keeps it while the list moves another item in */
  children: (item: Accessor<T>) => JSX.Element;
}) {
  return (
    <div
      style={{
        ...props.item.style,
        width: "100%",
        "padding-block": "3px",
      }}
    >
      <Show when={props.item.item}>{(item) => props.children(item)}</Show>
    </div>
  );
}
