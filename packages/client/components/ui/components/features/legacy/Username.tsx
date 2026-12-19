import { Show, splitProps } from "solid-js";

import { typography } from "../../design/Text";
import { ColouredText } from "../../utils/ColouredText";
import { nameRoom } from "../profiles/nameRoom";

import { UserStyle, hasOwnNameColour, nameStyle } from "../profiles/userStyle";
import { roleInk } from "./roleInk";

type Props = {
  /**
   * Username
   */
  username?: string;

  /**
   * Text colour (a server role colour, maybe a gradient)
   */
  colour?: string;

  /**
   * The user's chosen name style
   */
  userStyle?: UserStyle;

  /**
   * The name style of their highest role that has one, in a server where
   * role name styles are on (`ServerMember.nameStyleRole`, proposal 0052).
   * It replaces their own style there.
   */
  roleStyle?: RoleNameStyle;
};

/** A role's name style as the server sends it (`API.RoleNameStyle`) */
type RoleNameStyle = {
  name_font?: string | null;
  name_colour?: string[];
  name_effect?: string | null;
};

/**
 * A display name in a list or a message header.
 *
 * Which colour a name takes, the same rule in every place:
 * 1. The colour of their highest role that has one (`roleColour`): in a
 *    server, the rank shows (owner, 2026-11-26, replacing the rule of
 *    2026-11-24). Their font and the effects that need no colour of their
 *    own (halo, edge, lifted) stay.
 * 2. Their own chosen name colour, with its effect, when no role of theirs
 *    has a colour (and everywhere outside a server).
 * 3. The text colour around it.
 *
 * A role's name style (proposal 0052) replaces their own style in its
 * server: its font and effect, and its colours when it has any (then the
 * role colour gives way to them); a role style without colours keeps the
 * role colour. Their own style does not show there at all.
 *
 * With "Show name styles" off (`view.plain`) nothing chosen is drawn: no
 * font, no colour, no effect. A role colour is the server's, not a name
 * style, so it still shows.
 *
 * The name sits in boxes that cut it short with an ellipsis; `nameRoom`
 * gives its glow and slanted letters room inside them. `data-own-colour`
 * and `data-role-colour` keep a nameplate's ink off a name in its own or a
 * role colour (MemberSidebar, plateInk.ts).
 *
 * @deprecated this seems unideal
 */
export function Username(props: Props) {
  const [local, remote] = splitProps(props, [
    "username",
    "colour",
    "userStyle",
    "roleStyle",
  ]);

  // a role's name style replaces their own (proposal 0052)
  const roleStyle = (): UserStyle | undefined =>
    local.roleStyle
      ? {
          name_font: local.roleStyle.name_font ?? undefined,
          name_colour: local.roleStyle.name_colour,
          name_effect: local.roleStyle.name_effect ?? undefined,
        }
      : undefined;
  const style = () => roleStyle() ?? local.userStyle;
  // a role style's own colours win over the role colour
  const colour = () =>
    hasOwnNameColour(roleStyle()) ? undefined : local.colour;
  // a role colour comes first; their own colour shows only without one
  const own = () => !colour() && hasOwnNameColour(style());

  return (
    <span
      // a name reads in its own direction: in Arabic "_0" showed as "0_"
      dir="auto"
      {...remote}
      class={`${typography({ class: "label", size: "large" })} ${nameRoom}`}
      data-name-room=""
    >
      <Show
        when={colour()}
        fallback={
          <span
            style={nameStyle(style())}
            data-own-colour={own() ? "" : undefined}
          >
            {local.username}
          </span>
        }
      >
        <span
          style={{
            ...nameStyle(style(), {
              colour: false,
              // a plain role colour: the effect sits on each letter
              ink: colour()!.includes("gradient") ? undefined : colour(),
            }),
            // the halo, edge or lift is drawn from this box's own colour: the
            // role's, not the ink round it. On a nameplate that ink is white,
            // and a white blur round a short name read as a grey box behind
            // it (owner, 2026-11-29)
            color: roleInk(colour()!),
          }}
          data-role-colour=""
        >
          <ColouredText colour={colour()!}>{local.username}</ColouredText>
        </span>
      </Show>
    </span>
  );
}
