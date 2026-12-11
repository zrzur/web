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

Individual files generally carry no upstream header, so this file is the record of changes.
Git history was not carried over; this repository starts with a single initial commit.
