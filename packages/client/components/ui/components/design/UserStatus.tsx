import type { API } from "@zrzur/sdk/solid";

export type Props = {
  /**
   * User we are dealing with
   * @default Invisible
   */
  status?: API.Presence;
};

/**
 * Overlays user status in current SVG
 */
const UserStatusGraphic = (props: Props) => {
  /**
   * Convert status to lower case
   */
  const statusLowercase = () => props.status?.toLowerCase() ?? "invisible";

  // Every status is a full dot in its colour, as in the desktop app: no
  // ring, crescent or bar.
  const fillVar = () => {
    const key = statusLowercase();
    return `var(--brand-presence-${key})`;
  };

  return <circle cx="27" cy="27" r="5" fill={fillVar()} />;
};

/**
 * Stand-alone user status element
 */
export function UserStatus(props: Props & { size: string }) {
  return (
    <svg viewBox="22 22 10 10" height={props.size}>
      <UserStatusGraphic {...props} />
    </svg>
  );
}

UserStatus.Graphic = UserStatusGraphic;
