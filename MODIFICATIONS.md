# Modifications

This file records the changes Zrzur made to the upstream software, as required by
section 5(a) of the GNU Affero General Public License. Upstream: stoatchat/for-web at
`f080e84d8072478c8b7f494130dfdf52f5d60041` (2026-10-12). Latest summary: 2026-11-07.

Size of the change against that commit, before publication cleaning: 6246 files changed, 1349812 insertions(+), 202963 deletions(-).

- Product identity changed to Zrzur; redesigned interface with Zrzur tokens, IBM Plex type and full right-to-left support; Arabic, English and German as product languages.
- New: Discover, Designs and public pages, Creator Studio, lobby, paid features, developer documentation, plugin SDK, server tournaments.
- Removed: upstream hosts, donation links, Mutant Remix emoji option, upstream artwork.
- `packages/solid-livekit-components` is kept unmodified as a copy, no longer a submodule.
- 2026-12-10: server tags (Discord-style Server Tags, bought with Wings as perks, with badge packs) replace the team tag beside names.
- 2026-12-11: in-app tabs in the title bar (off by default, Settings → Advanced): a tab is an address and its own history, only the front tab is drawn. Split view shows two tabs side by side (a second, in-memory router for the side view).

Individual files generally carry no upstream header, so this file is the record of changes.
Git history was not carried over; this repository starts with a single initial commit.
