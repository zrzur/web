# Modifications

This file records the changes Zrzur made to the upstream software, as required by
section 5(a) of the GNU Affero General Public License. Upstream: stoatchat/for-web at
`f080e84d8072478c8b7f494130dfdf52f5d60041` (2026-10-12). Latest summary: 2026-11-07.

Size of the change against that commit, before publication cleaning: 6246 files changed, 1349812 insertions(+), 202963 deletions(-).

- Product identity changed to Zrzur; redesigned interface with Zrzur tokens, IBM Plex type and full right-to-left support; Arabic, English and German as product languages.
- New: Discover, Designs and public pages, Creator Studio, lobby, paid features, developer documentation, plugin SDK, server tournaments.
- Removed: upstream hosts, donation links, Mutant Remix emoji option, upstream artwork.
- `packages/solid-livekit-components` is kept unmodified as a copy, no longer a submodule.
- 2026-12-10: end-to-end encryption of direct messages and groups (proposal 0023), shown only where the server switches it on: `packages/e2ee-core` (MLS through OpenMLS, built to `packages/client/vendor/zrzur-e2ee/`), the encryption Worker and controller (`components/client/e2ee/`), Settings › My account › Encryption, the unlock dialog, the bar above the message box and the placeholder of an encrypted message; drafts and unsent messages of encrypted chats are kept off the device's storage.
- 2026-12-11: end-to-end encrypted calls in encrypted chats (proposal 0029), only where the server switches them on: the call key comes from the chat's MLS group (exporter, derived on each device, never sent; `e2ee-core` `refresh` renews it when a call starts), frames are encrypted with LiveKit's frame encryption, the key changes when the chat's members change during a call, a join this browser cannot encrypt is refused instead of becoming a plain call, and the call shows a lock or a warning.

Individual files generally carry no upstream header, so this file is the record of changes.
Git history was not carried over; this repository starts with a single initial commit.
