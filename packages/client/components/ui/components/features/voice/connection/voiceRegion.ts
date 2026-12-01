import { useLingui } from "@lingui/solid/macro";

import { nodeCity, nodeForUrl } from "@revolt/rtc/voiceNodes";

type VoiceNode = { name: string; public_url: string };

/**
 * The voice server a call is on, for people: the city of the node
 * ("Frankfurt") when it is known, else the node's own name in capitals
 */
export function useVoiceRegion() {
  const { t } = useLingui();

  const city = (key: string | undefined) => {
    switch (key) {
      case "frankfurt":
        return t`Frankfurt`;
      case "amsterdam":
        return t`Amsterdam`;
      case "london":
        return t`London`;
      case "paris":
        return t`Paris`;
      case "vienna":
        return t`Vienna`;
      case "new_york":
        return t`New York`;
      case "singapore":
        return t`Singapore`;
      case "dubai":
        return t`Dubai`;
    }
  };

  return (nodes: VoiceNode[] | undefined, url: string | undefined) => {
    const node = nodeForUrl(nodes, url);
    const name = node?.name;
    return {
      /** The node's name ("fra") */
      node: name,
      /** "Frankfurt", or "FRA" for a node with an unknown name */
      region: city(nodeCity(name)) ?? name?.toUpperCase(),
    };
  };
}
