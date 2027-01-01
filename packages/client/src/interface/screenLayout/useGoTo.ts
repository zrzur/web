import { paramsFromPathname, useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";

/**
 * Goes to a place in the main page: a server where you last were in it, a
 * voice room opened, never joined
 */
export function useGoTo() {
  const navigate = useNavigate();
  const state = useState();
  return (path: string) => {
    const { serverId, channelId } = paramsFromPathname(path);
    navigate(
      serverId && !channelId && /^\/server\/[^/]+\/?$/.test(path)
        ? state.layout.getLastActiveServerPath(serverId)
        : path,
    );
  };
}
