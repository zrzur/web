# Modifications

This file records the changes Zrzur made to the upstream software, as required by
section 5(a) of the GNU Affero General Public License. Upstream: stoatchat/for-web at
`f080e84d8072478c8b7f494130dfdf52f5d60041` (2026-10-12). Latest summary: 2026-11-07.

Size of the change against that commit, before publication cleaning: 6246 files changed, 1349812 insertions(+), 202963 deletions(-).

- Product identity changed to Zrzur; redesigned interface with Zrzur tokens, IBM Plex type and full right-to-left support; Arabic, English and German as product languages.
- New: Discover, Designs and public pages, Creator Studio, lobby, paid features, developer documentation, plugin SDK, server tournaments.
- Account security (2026-12, proposal 0026): "Keep my account" at sign-in for an account its owner asked to delete, and the "This wasn't me" page (`/login/revert-email/:id/:token`) that undoes an e-mail change from the old address.
- Sensitive pictures (2026-12, proposal 0026): an on-device classifier (open_nsfw weights through onnxruntime-web, off until the server turns it on) blurs or hides flagged pictures per the person's and the server's choice; nothing is sent anywhere.
- Spam folders (2026-12, proposal 0026): message and friend requests the server marks as likely spam wait in their own folder, without notifications; limited-access and soft-limit messages.
- Passkeys (2026-12, proposal 0026): add, list and remove passkeys under Account > Security (each change asks for the password or two-factor code first), and "Sign in with a passkey" on the sign-in page.
- Removed: upstream hosts, donation links, Mutant Remix emoji option, upstream artwork.
- `packages/solid-livekit-components` is kept unmodified as a copy, no longer a submodule.
- 2026-12-10: server tags (Discord-style Server Tags, bought with Wings as perks, with badge packs) replace the team tag beside names.
- Camera background in calls (blur, Zrzur's own pictures or the person's own picture), with `@livekit/track-processors` and MediaPipe's selfie segmenter served by the app itself (`packages/client/vendor/mediapipe`).
- 2026-12-10: Pinned chats and channels (synced setting `pins`, up to 20), scheduled messages (composer menu, list to edit, send now or cancel) and silent messages (`@silent` prefix or "Send silently").
- 2026-12-11: server stickers (P7-07): Stickers page in server settings, a sticker picker in the message box, stickers drawn in messages (still frame when motion is reduced or data is saved), Manage Stickers permission, strings in seven languages.
- 2026-12-11: Leagues (proposal 0030): `/leagues` (seasons by state) and `/leagues/<season>` (table, how points work, prizes not yet decided), a league place chip on the team page, and a Leagues link on Discover › Tournaments.
- 2026-12-11: Invites to play and Ask to Join (proposal 0031): an "Invite to {game}" button in the message box on the desktop app, an invite card with Join and Not now, an Ask to join button on activities, notices to accept or decline, and a Join requests setting under Privacy.
- 2026-12-10: end-to-end encryption of direct messages and groups (proposal 0023), shown only where the server switches it on: `packages/e2ee-core` (MLS through OpenMLS, built to `packages/client/vendor/zrzur-e2ee/`), the encryption Worker and controller (`components/client/e2ee/`), Settings › My account › Encryption, the unlock dialog, the bar above the message box and the placeholder of an encrypted message; drafts and unsent messages of encrypted chats are kept off the device's storage.
- 2026-12-11: end-to-end encrypted calls in encrypted chats (proposal 0029), only where the server switches them on: the call key comes from the chat's MLS group (exporter, derived on each device, never sent; `e2ee-core` `refresh` renews it when a call starts), frames are encrypted with LiveKit's frame encryption, the key changes when the chat's members change during a call, a join this browser cannot encrypt is refused instead of becoming a plain call, and the call shows a lock or a warning.
- 2026-12-11: in-app tabs in the title bar (off by default, Settings → Advanced): a tab is an address and its own history, only the front tab is drawn.
- 2026-12-11: in-app tabs in the title bar (off by default, Settings → Advanced): a tab is an address and its own history, only the front tab is drawn. Split view shows two tabs side by side (a second, in-memory router for the side view).
- 2026-12-11: gift links (P7-14): buy Feather or Wings as a gift link in Settings → Subscriptions, send it to a friend in a DM, a gift card in chat with Redeem, and `/gift/<code>`.
- 2026-12-11: more connections and linked roles (P7-15): Spotify, Xbox and PlayStation cards and a Bluesky card (handle proof with a code) in Settings → Connections, their profile panels, a Linked role setting on each role, and Linked roles members take in their server identity.

Individual files generally carry no upstream header, so this file is the record of changes.
Git history was not carried over; this repository starts with a single initial commit.
- 2026-12-11: local prices (P7-06): the Plus page names the price region, and the staff console has a Prices tab to move a country between tiers.
- 2026-12-13: Screen layout (proposal 0038): an opt-in layout for tall screens, the window in two to four parts on top of each other, each showing where you are, any channel or conversation of its own, the channel list or the members; parts split, move, fold and resize.
- 2026-12-13: text direction of what people write: each message paragraph, line, list, quote and table in its own direction inside one box by the name; each line of the message box in its own direction; names put into translated sentences isolated; names in the voice panel, channel header, sidebars, member list, replies, search and notifications isolated.
- 2026-12-18: live progress bar in bot cards (proposal 0050): the embed's `progress` drawn as design C and moved once a second while on screen; text bars bots write drawn the same way.
- 2026-12-15: Discover listing requirements (K34): the Discovery page of a server and the Discover tab of a bot show what a listing needs (picture, banner, description) as a checklist, hold the submit button until all three are there, and explain the API's refusal.
- 2026-12-19: the move to the native desktop app (release 27): inside the 26.x desktop app (which has no updater) a message offers the new app with a link to zrzur.com/download; closed or used, it waits a week.
- 2026-12-31: the web looks like the native desktop app: flat colours and one box design, list measures and icons, call room and floating call card, message requests group, one side for all text.
- 2026-12-31: activities in the web app (`packages/client/components/activities`): the list, the running page in a sandboxed frame with the bridge of the desktop app, consent boxes, invitations and links, activities in chats, watching together. Loaded only where the server has them on.
