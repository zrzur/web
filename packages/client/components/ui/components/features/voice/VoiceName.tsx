import type { ServerMember, User } from "@zrzur/sdk/solid";

import {
  type UserStyle,
  hasOwnNameColour,
  nameStyle,
} from "../profiles/userStyle";

/**
 * Somebody's name in a voice room, in the style it has everywhere else in
 * the server: their role's name style, else their own. A role colour keeps
 * their own colour away, as in the chat, and is not drawn here itself: the
 * line says who speaks.
 */
export function VoiceName(props: {
  name?: string;
  user?: User;
  member?: ServerMember;
  /** on the dark plate of a tile, in a light theme too */
  plate?: boolean;
}) {
  const surface = () => (props.plate ? ("dark" as const) : undefined);
  const style = () => {
    const role = props.member?.nameStyleRole?.nameStyle;
    if (!role)
      return nameStyle(props.user?.style, {
        colour: ownColour(),
        surface: surface(),
      });
    const worn: UserStyle = {
      name_font: role.name_font ?? undefined,
      name_colour: role.name_colour,
      name_effect: role.name_effect ?? undefined,
    };
    return nameStyle(worn, {
      colour: hasOwnNameColour(worn),
      surface: surface(),
    });
  };
  const ownColour = () => !props.member?.roleColour;

  return <span style={style()}>{props.name}</span>;
}
