# Changelog

All notable changes to Zrzur Web are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow the Zrzur product scheme `YY.M.N` described in the [README](./README.md#releases-and-changelog); release notes are also on [GitHub Releases](https://github.com/zrzur/web/releases).

## [Unreleased]

## [27.2.0] - 2027-01-02

### Added

- A voice room named in a message, by a mention or by its address, has a card under the text: its server, its name, who is in it right now, and **Join call**. A room that is full, locked or not open to you says so instead.
- Widgets for a tall screen, as in the desktop app: a clock, a picture, shortcuts, friends online, who is in voice, chats, coming events and mentions, beside the parts of Zrzur itself. **Arrange Zrzur** (Settings, Screen layout) lifts a part with the mouse or the keyboard, puts parts beside each other, and keeps arrangements under a name.
- Ten new fonts for display names, each with a character of its own in Latin and in Arabic letters: bubble, hero, castle, rocker, spooky, orbit, journal, block, royal and jolly; script and pixel are drawn anew and look the same on every computer. Effects are new too: **Neon** letters glow from within, **Cartoon** ones are lit from above in an outline, **Pop** stands on a solid shadow in a second colour, and **Jelly** has the gloss of a sweet.
- **Move from Discord**: sign in, pick your server, see what moves, build it: roles, channels, emoji, stickers, events and matching AutoMod rules. Members who link Discord under Connections get their old roles. Shown only where the server offers it (`features.discord_move`).

### Security

- Activities of other people open only in browsers that can keep a page from making direct connections, which would show your internet address (Chrome and Edge from 152). Elsewhere the app says so.

### Changed

- The drawings of server tag badges load with the first badge somebody sees, not with the app.
- The mark of every status is a full dot, as in the desktop app.
- Icons: trying again, turning back, syncing, history, zooming in and out, light and dark, and "opens elsewhere" are drawn anew with whole lines; the old ones broke into dashes at small sizes.
- Solid buttons and the corners of mentions look as in the desktop app.

### Fixed

- A message on its way out has your name in its style and your picture with its frame, like the message that takes its place.
- Frames also show on the bar of a running call, among the people at an event, in the lists for a new group and for forwarding, in the notifications on phones, on applications, in the call list of a tall screen, in the member list of the settings, on a server's lobby page, in teams, among friends you share, in the boxes before a call and for moderation, and among the speakers of a stage.
- A bot's card has one shape in every room, as in the desktop app. In a small one, such as the chat beside a call, the whole card is drawn smaller and nothing in it changes place. A row of emoji buttons stays on one line.
- Avatar frames also show in calls of every size, on a ringing call, under a voice room and in its lobby, in the mentions, saved messages and reminders and among the voters of a poll, where names now have their style too, as on the home page; and a nameplate stands behind its person in the list of conversations.
- Name styles show in replies, in forum posts, under a voice room and on the tiles of a call too.
- A frame or nameplate the server was too busy to send leaves nothing in its place and is asked for again after a moment; before, a broken-picture box stood round the face until the page was loaded again.
- The glow of a name ends softly instead of at the edge of a box, and a nearly black name can be read on the dark theme.
- Your own picture at the top of the settings wears its frame, and your name its style.
- The games and soundboard buttons of the small voice panel are filled like the ones beside them.
- A server named in two scripts shows letters of one: «س», not «سa».
- The games button of a call is filled like the buttons beside it.
- A call's notices (a blocked microphone, a device unplugged) stand in a line of their own; they ran under the buttons. A microphone the browser refuses stays shown as muted.
- The line of a poll's votes and time stays whole in a narrow chat.
- A `zrzur.cc` link to a channel you have shows the channel's name and opens in the app; it said "Remote channel".

## [27.1.0] - 2027-01-01

### Added

- Activities, where the server has them on: start or join one in a voice room or a chat, see who is in it, watch a video together, and leave it again. Pages run in a sandboxed frame on an address of their own (`VITE_SANDBOX_DOMAIN`), and boxes of the app ask before a page learns more, signs in or opens a link. Without that address only watching together is offered. A bot can answer a command or a button with its activity, commands that open one are in the list after `/`, and an address of an activity in a room, opened directly, shows what runs there with the way in.
- Forums, as in the desktop app: every post shows who wrote it, its first line, its first picture and the reaction most people chose. Search in the titles, sort by last activity or by date, filter by several tags, load older posts, and pinned posts stay on top. A new post takes files. Right-click a post to rename it, change its tags, archive, lock or pin it. On a server before 27.1 the list works as before. Inside a post its tags stand at the top and whoever started it is marked "Author".
- Message requests: a group at the top of the conversations holds first messages from people who are not friends.

### Changed

- An invitation in a message is a full card: the banner, the icon, the name with the server's tag, who is online and how many members there are, since when, the description, keywords behind **Show details**, and one wide button. Up to five invitations in one message.
- Cards of bots, gifts and events are equally wide.
- Server lobby: no bar above the banner.
- New channel, event, server, group and poll are made in steps, as in the desktop app: a line of steps on top, each choice with its sign and one line about it, and what was typed stays when going back.
- Event cards have the width of the other link cards; messages of one person under the "New" line stay together; the sign for new members sits on the line of the name.
- A server's picture is chosen and cropped in the shape servers have, a rounded square.
- The server's menu has **Create channel** and **Create category**, for who may do so.
- Cancel is a filled button beside the main one in every dialog.
- Polls: choose first, then vote; the results on request, after voting or when the poll is over. What won stands out in green.
- Right to left: a card made from a link starts on the right, also when the link is all there is.
- Bots' cards are up to 600 px wide, as in the desktop app.
- Embeds and bots' cards: the coloured stripe is equally wide to its ends and cut only by the card's corners, instead of thinning out along them. More room inside, titles and field names a size larger, a grey stripe where an embed has no colour.
- A link to an event is a full card: its picture, when it is, how many are interested, a few lines about it, the server and the place, and **Interested**, which answers right there.
- File sizes are written in the units of your language (Mo, МБ, م.ب).
- Your profile in the settings: the name, the pronouns and the text about you are written on the card itself, see-through and at the same place, so nothing changes its colour or moves when you click.
- Lobby: the server's banner has its own shape again (3 to 1, up to 320 px high) instead of a strip that showed only its middle.
- Encrypted chats: this browser remembers which chats are encrypted (until you sign out). Messages, edits, forwards and calls there go out encrypted or not at all. Polls, stickers and invites cannot be sent in them yet, and the app says so. After this update, encrypted messages ask to be unlocked once more.
- Icons: fifteen of them (microphone, three dots, the call icons, rules, clock and others) sat up to 2 pixels beside their middle; now every icon is in the middle of its button, and the microphone no longer jumps when it is muted.
- Calls: a set of icons of our own for the call's buttons (microphone, headphones, camera, sharing, room lock, hang up, answer), solid and larger, the same in the call, the voice panel, direct calls and the small call window, and the same as in the desktop app. Home is a house with a door.
- Voice settings: each device with its volume in one box, and the microphone test right under it.
- The same look as the desktop app: flat colours, one design for every box, 36 px rows in the lists, the same icons in headers, menus and settings, icons without a circle behind them, and buttons that give a little when pressed.
- Calls on a computer: the call's buttons sit under the call, with Invite at one end and More and Full screen at the other; tiles use the grid that makes them largest; under a large picture, four people in a row, two rows, then scrolling. More hides your own camera or people without video. The floating call card has three sizes (right-click it).
- Someone who shares their screen has a small red "Live" label.
- Text starts on the side of the app's language everywhere, in messages too; each line keeps its own word order. Messages are at most 800 px wide, and the send button is always there.
- Streamer mode and Screen layout have their own rows in the settings, under This device.
- Server lobby: a small bar for the first steps, and a plain banner in the lobby's colour when there is no picture.
- The repository's front page is shorter and its README says what is where: `doc/` and the documents are in `docs/`, how to contribute and the security policy in `.github/`, the emoji list script in `scripts/emoji`. Unused files of the original project are gone (git-town, Renovate, release-please, Nix, `.vscode`).
- More of the desktop app's look. Profiles: the status as a thought beside the picture, a colour banner where there is none, friends and servers in common listed at once, and Try again when a profile did not load. Notifications: a box like every other one, tighter rows. Designs: tiles in the theme's own colour. Discover's checklist says "Missing" in red. An event's page has the way back in its bar and its picture at one height.
- Starting Zrzur shows its mark alone, breathing calmly.
- A shared screen shown large keeps the picture clear: only microphone, headphones, More and hang up sit under it, and they fade out when the mouse rests.
- Server lobby: finished first steps have a green dot, and the banner is 200 px high unless the server chose another height.
- The sign-in pages have no button for light and dark any more; they keep the look chosen in the settings (dark at first).
- Drawings for gaming communities and in the frame guide have no plus shapes.

### Fixed

- A right click opens its menu at the pointer again. Since 26.5 it opened at the corner of whatever was clicked, far from the hand on a wide message.
- The red number of a mention goes away when the message it was in is deleted.
- File sizes read the same everywhere, in the unit of the language; a limit of exactly one megabyte is "1 MB".
- The stripe of an embed takes a plain colour only.
- Wrong words in the translations: Spanish said "Default permissions" where it meant "Everyone", French used one word for Cancel and Discard, Russian mixed genders in the theme mode; words with two meanings have a translation for each place, and French uses one kind of apostrophe.
- One of the ready profile pictures has tall eyes now, as in the desktop app, in place of plus-shaped ones.
- The sound shared with a screen is stereo and clear, and its quiet parts stay. It was sent like a microphone: one channel, a voice's quality.
- Invite and gift links: the Copy button follows the corners of its box, and waits as a quiet button until the link is there instead of a faded accent one.
- Bot commands in the chat of a voice room answer also when that room is the first thing opened; before, every command said "The bot did not respond in time" until a text channel had been opened once.

## [27.0.3] - 2026-12-24

### Fixed

- Discover server pages: in Arabic, a list in the description has its dots on the right, beside the lines, and each line keeps its own word order. A server whose rounded online number is 0 no longer says "0 online", on the page or in its preview.

## [27.0.0] - 2026-12-19

### Added

- Bot cards draw a real progress bar (proposal 0050, design C: 14 rounded segments in the card's colour, the times on either side). A bot can send the timing once in the embed's `progress` and the bar moves by itself, once a second while it is on screen; paused bars are dimmed. Text bars bots already write (`▬▬▬🔘▬▬▬ 0:44 / 3:39`) are drawn the same way, and hidden when the card has a live bar. In Arabic the bar starts on the right. The bot docs describe the field.
- Connections started from the desktop app (K46): when Steam, Twitch or Battle.net send a person back with a sign-in the desktop app started, this page hands it on to the app (`zrzur://app/connections/<service>/return`) and shows a "Back to the Zrzur app" card, instead of finishing the link in the browser. The one-use code is removed from the address at once.
- Role name styles (proposal 0052): a role can carry a name style (Server settings › Roles › the role › Name style: font, colours, effect, with light and dark previews). In that server the highest role with a style replaces the member's own name style in messages and the member list; a role style without colours keeps the role colour. A "Role name styles" switch on the Roles page (Manage Server) turns them off, so everyone shows their own style. Seven languages.
- Discover listing requirements (K34): the Discovery page of a server and the Discover tab of a bot show what a listing needs (picture, banner, description), each marked Added or Missing; the request stays off until all three are there.
- The move to the new desktop app: inside the 26.x desktop app, which cannot update itself, a short message says "A new Zrzur desktop app is here, faster and lighter." with a Download button that opens https://zrzur.com/download in the system browser. Downloading or closing it hides it for a week. It never shows in a browser or in the new app. Seven languages.

### Changed

- Built on `@zrzur/sdk` 2.5.0 (bot activity, gift codes sent in the request body, role name styles).
- Verified Server by identity, not size (K36): members and age are shown for the reviewer and no longer block. Ownership can also be proven by a verified or partnered Discord server (a one-time Zrzur code in its description, the mark comes at once) or by a verified account of the same brand elsewhere.
- A new team's crest starts with the shield, and symbols drawn with a cross are left out of the crest picker for new choices (a team that already has one keeps it).

### Fixed

- Linking an account: the errors for an account that is already linked, a failed sign-in and a service that does not answer name the right service (Twitch, GitHub, Battle.net, Spotify, Xbox, PlayStation, Steam, Bluesky) instead of always saying Steam.

### Security

- Gift links: looking at and redeeming a gift link send the code in the request body (`POST /billing/gifts/lookup`, `POST /billing/gifts/redeem`), never in the path, so proxy and access logs never hold a code that can still be redeemed. Needs a backend with these routes (deploy the backend first).

## [26.5.2] - 2026-12-14

Fixes after 26.5.1 for the video player and for writing in two views.

### Fixed

- Videos: there is only ever one video tab. A video opened from a message goes to the tab that already shows one; a copy of it, a second one or tabs saved with two come back as one. The video tab's menu has no Duplicate or new window.
- Videos: only one player plays in the whole app. Two video pages on screen at once never play together; the other shows "Show here".
- The video page: black around the video, always 16:9 and as large as fits; only the back arrow and the site's name in its header.
- "Watch in a new tab" under a video in a message sits under the player, on one line. On the video page, "Watch" is as tall as the link field.
- Message box: no more "Write here" bar after changing rooms. Every message box can be written in at once; the same channel open in two views shares one draft, and each view follows the other.

## [26.5.1] - 2026-12-14

Fixes after 26.5.0: on phones the last channels of a server can be reached again, and Arabic text lines up on its own side.

### Added

- A bot's activity ("Listening to Quran") shows on its profile, marked "Set by the bot"; the member list already showed it. (#156)

### Fixed

- Phones: the last channels of a long server list no longer hide under the tab bar. The list keeps exactly the room of the account card and the tab bar, measured, not guessed; it also holds with a call or a long status on the desktop. (#157)
- Arabic and English text each read in their own direction everywhere: names, statuses, channel names and messages. (#158)
- Messages: Arabic paragraphs start on the right in any interface language, and each paragraph is only as wide as its words. (#153, #154, #155)
- Title bar: the support button is an icon only, and the support heart is gone. (#151, #152)
- The production build gets 6 GB of memory, so it no longer runs out while building. (#150)

## [26.5.0] - 2026-12-12

Security and safety, stickers, scheduled messages, leagues, server tags, in-app tabs and more. Direct messages and groups can now be end-to-end encrypted, and accounts can use passkeys. New tools against spam and unwanted pictures. Also new: stickers, scheduled and silent messages, pinned chats, camera backgrounds, leagues, connections and linked roles, invites to play, server tags, public server pages, gift links and tabs. Several features need the server to switch them on; the backend changelog names the settings.

### Added

- End-to-end encryption for direct messages and groups (MLS), shown only where the server turns it on. Turn it on in Settings › My account › Encryption with 12 recovery words and, if you like, a passkey. Then unlock with either, lock, add or remove passkeys, or make new words. Lost both? "Start again" makes new keys; older messages stay unreadable, and the chats go on. Keys live only in a worker in the tab's memory, which locks when you close the tab, sign out, lock it or stay idle for 30 minutes. A reload of the same tab stays unlocked for up to 12 hours. Encrypted chats say so at their start, notifications say "Encrypted message" and never the text, and drafts of encrypted chats are not saved on the device. Files cannot be sent in encrypted chats yet.
- Encrypted calls in encrypted direct messages and groups, where the server turns them on: every audio and video frame is encrypted with the chat's key, which changes when someone joins or leaves. The app refuses to join rather than place a call in the clear, and warns when someone is not encrypted. Tested in Chrome only so far.
- Passkeys: add and remove them under Account › Security, and "Sign in with a passkey" on the sign-in page. Passkeys are offered only on a domain name or localhost, not on an IP address.
- Keep my account: signing in to an account you asked to delete shows the deletion date and lets you keep the account. "This wasn't me": the link sent to your old address after an e-mail change undoes the change and says what it does.
- Sensitive pictures: pictures in messages are checked on your own device when the server offers it. Under Privacy › Sensitive media you choose to blur, hide or show them for friends, others and servers. Servers have their own filter. A refused re-upload of a removed file says why and is not retried.
- Spam folders: message requests and friend requests the server marks as spam wait in a closed Spam folder that counts as nothing unread. A message request has Accept, Block, Report and Ignore above the message box. When an account is limited, a message says until when.
- Stickers: a server's own stickers (Server settings › Stickers, a Manage Stickers permission), and up to 15 of your own (more with Zrzur Plus) under Profile › My stickers, or saved from a message. The sticker button in the message box opens your stickers first, then the server's, in every chat. Moving stickers show a still frame while motion is reduced or data is saved.
- Scheduled messages: schedule a message from the message box's + menu, optionally silent. A clock in the message box counts them, and its list edits, sends now, cancels or says why one failed.
- Silent messages: start with `@silent` or choose "Send silently".
- Pinned chats: pin up to 20 direct messages, groups or channels to the top. Pins follow you to every device.
- Camera background in calls: blur, one of four pictures of our own, or your own picture (kept only in this browser), under Voice & Video › Camera. Everything is served by Zrzur. If the effect cannot start, the camera stays off rather than sending an unblurred picture.
- Leagues: the season list, each season's table and how points work, and the team's league place on its page.
- Connections to Spotify, Xbox, PlayStation and Bluesky in settings and on profiles. Linked roles in the role editor.
- Invites to play and Ask to Join (desktop app): "Invite to {game}" in the message box while you play, an invite card with Join, and "Ask to join" on someone's activity when their game takes people in and they allow it. A new Join requests privacy row is off by default.
- Server tags: wear a server's tag and badge beside your name, in messages, member lists and profiles. Set the tag up in Server settings › Server tag, with a live preview, 84 badges in groups and a colour. Clicking a tag opens the server's card, with Join. The tag is free until the server sets a price.
- Server Wings as a full page, with levels, perks, a comparison table, givers and questions. You can buy a Wing for a team.
- Gift links: buy Zrzur Plus or Wings for 1, 3 or 12 months as a link, copy it or send it to a friend. A gift link in a message shows as a card with Redeem. Gifts show the base price. The store is still closed, so nothing can be bought yet.
- Local prices: the Plus page names the region a lower price is for, and staff get a Prices tab.
- In-app tabs, off by default (Settings › Advanced). Tabs show in the title bar, each with its own history. Ctrl/Cmd+click opens a place in a background tab. You can pin, drag, reopen and duplicate tabs, and use split view with two whole views side by side. Every action has a changeable shortcut. The tab bar mirrors in Arabic.
- Public server pages: an owner can let a Discover server's page appear in search engines (Server settings › Discovery, off by default). The page shows the server in the visitor's language, with Join and Report.
- Copy a server setup from Discord: paste a template link, then "Bring your emoji" from your own computer.
- An Accessibility page under Look & language: reduce motion, text size, high contrast, transparency.
- Profile notes are kept with your account, the same on every device. Servers without notes keep them in the browser as before.
- Ten attachments per message.
- Server overview: the banner has its own section, with eight ready-made painted banners to pick from.
- A "Support Zrzur" button with a heart in the title bar (shown when `VITE_SUPPORT_URL` is set).
- Game overlay (desktop app on Windows): the page now handles the overlay's call controls, chat and notifications, feeds it camera and screen stills and what you play, and gains overlay settings.
- A reload during a call takes you back into the same voice room.

### Changed

- Server limits raised to 250 emoji, 250 roles and 500 channels.
- Teams: only a server's owner can make its team, and the team stays on that server. 2 Wings turn on every team feature. A Teams row is on Home and on the phone's You page, and your teams show as cards. The team's "Tag" is now its "Short name".
- In server voice rooms, the chat no longer shows "started a call" lines.
- Go to (Ctrl+K) is tidier, with a key guide at the foot.
- Mention badges show the real number up to 99.
- Arabic and German call the subscription Zrzur Plus everywhere; Feathers are only the server currency.
- The Wings and Feathers windows use the gold feather of Zrzur's art instead of a lightning bolt. No icon or badge uses a cross shape.
- The sign-in page fits short windows, and its showcase shows the app's icons behind the Zrzur mark.
- The account card's picture is 44 px inside the card.
- Designs lists show still pictures and play only the one pointed at. Home no longer downloads about 10 MB of animated designs on every start.
- The staff console shows case histories in words, links each appeal to its case, and closes duplicates properly.

### Security

- From the 26.5 security review:
  - The app can no longer be framed by other sites.
  - The web container serves no dotfiles, and a developer token is used only in a dev server.
  - Source maps are kept out of the image.
  - Error reports no longer include console lines, request bodies or cookies.
  - Locking or signing out deletes the key that let a tab reopen encryption after a reload.
  - Setting up encryption the first time asks for your password or two-factor code.
- The encryption core gives each device a random id and keeps a last-resort key, so a device can always be added to a chat.

### Fixed

- Reactions show at once, quick clicks send one request, the picker closes after a pick, and picking your own reaction again removes it.
- A context menu no longer closes on the press that opened it (macOS Ctrl+click).
- A refused upload marks the message as failed with its reason, instead of leaving it on "sending".
- Spam requests no longer count on the Home, Mentions or phone badges.
- Notifications for people without a picture show Zrzur's default avatar.
- Split view puts the keyboard in the message box of the view you click. Dragging a channel without the right to move channels no longer drags its link.
- A team member's profile you may not see says so at once, instead of loading for ever. Text people wrote lines up with the page side.
- Camera background pictures with see-through parts are no longer black.
- In an encrypted chat, a device added just before a new message could not read it.
- After a reload, encrypted messages open faster, without a "locked" flash.
- The settings dialog opens in browsers without audio worklets (some WebKit builds, plain-http pages): noise suppression loads only where it can run.
- Many right-to-left and translation fixes found in the visual review: game names, dates, arrows and statuses in Arabic, and the German and French wording.

## [26.4.1] - 2026-12-10

Fixes and small additions after 26.4.0: team tags that show what the team chose, a Server features section, and teams that follow their home server's level.

### Added

- Server settings has a Server features section, with switches for Tournaments and Applications.
- A team shows when its level comes from its home server.
- With applications switched on and no form yet, the Applications page says so. Managers get a Set up applications button instead of an error.

### Changed

- The team tag beside a name shows the team's current tag and colour. Its picture is the team's own logo, or its crest when it has no logo. The ready-made badge shows only for a team with neither.
- Server features are back in the channel list as before. Menu rows with an arrow open their submenu, and the trophy icon matches the icon set.
- The tournaments empty state has no box around it.

### Fixed

- A member could keep showing a team's old tag after the team changed it (for example "صقر" after the team chose "FLCN").
- An unread conversation of a team in the server rail shows the team's crest.

## [26.4.0] - 2026-12-09

A design pass over the whole app and the Night colours, with tournaments, teams, server applications, a calendar on Home and new sign-in pages: one colour family for every box, settings in clear groups, a private profile that shows nothing, seven languages with flags, and shortcuts that work everywhere.

### Added

- Teams (proposal 0008): create a team with a crest, name, tag, description, games, region and languages; its page shows the members with their roles, the record, the trophies and Join or Apply. Captains and co-captains invite players, answer applications and manage roles; the captain edits, hands over or disbands the team. The team's tag shows beside a person's name in chats, member lists and the profile (left to right inside Arabic), chosen under Profile → Team tag. Profiles list a person's teams, Discover has a Teams tab with "Recruiting now" and filters for game, region and language, and invites and answers arrive as notifications. A banner, a tag colour, more members, co-captains and questions come with the captain's Feather; without it the page shows the usual Feather hint.
- Teams are hidden when the server turns them off (`features.teams` in the root config): the Discover tab, the Teams section of profiles, the tag setting, the tags beside names and invite notices; `/teams` and `/team/<t>` show that Teams aren't available. Trophies show the tournament's name.
- Applications: a server can let members apply, for example to join the staff. In Server settings → Applications, managers switch them on, choose reviewer roles and a log channel, and make forms: the questions (the same field kinds as ticket forms, dragged into order), the roles given on acceptance, the form's own reviewers, who may apply (account age, days as a member, roles) and how long to wait after a refusal. A panel message with an Apply button opens the form; the server menu has Apply, Review applications with the number waiting, and My applications (withdraw a waiting one). Reviewers see each application with its answers, the applicant's account and member age and roles, vote and keep private notes (Level 3), and accept or refuse with a reason. Limits follow the server's level and show a lock where Level 3 gives more.
- The ticket form editor can also reorder fields by dragging their handle.
- Tournaments in servers (turned on in Server settings → Tournaments, with the server's default announcement channel, roles, referees and Discover listing): single and double elimination, league, and groups then knockout; solo or teams with a captain; registration with a waitlist, approval and check-in; a live bracket that mirrors in right-to-left; a match page with ready, score reports with screenshots, disputes and the referee's decision; organiser tools for the steps, seeding, referees, approvals and disqualifications, and a log of every decision. A new permission, Manage tournaments.
- Tournament messages in the announcement channel (registration open, started, results, the champion, your match is ready) link to the tournament and the match.
- Discover → Tournaments: search by game, region and status, a featured row, and how many start today, are open for sign-up and are live. Profiles show tournaments and trophies.
- A commentary room for a tournament: one or two commentators talk and can share their screen, everyone else listens and reacts in the room's chat.
- Registration questions (up to five, such as an in-game name or rank) and "I accept the rules"; organisers and referees see the answers.
- A map veto before each match: the captains ban and pick in turn on the match page, and the last map left decides.
- League times: captains propose and agree a time for each league or group match inside its round's days; organisers and referees can set it. Times show in your own time zone.
- Run a tournament again with the same settings, or every week (Level 3).
- A public, read-only page for every public tournament at /t/<id>, signed in or not, with a Copy link button on the tournament.
- Add to calendar: the tournament and your own scheduled matches as an .ics file.
- An MVP vote after the final; the most valuable player gets a star on their profile.
- Substitutes: up to two per team, swapped in by the captain between matches.
- Server levels (Wings): tournament and ticket limits come from the server's level, with a Level 3 lock beside what needs it.
- Team levels from Feathers (proposal 0008, 2026-12-07): any member gives the team Feathers (message ids still say Wings); level 1 (2) brings the tag and its badge, level 2 (7) the banner, tag colour, animated logo, 50 members and 5 co-captains, level 3 (14) a highlight in Recruiting now. The team page has a Feathers tab like a server's boost page and a "Your tag" box; the edit form has a badge picker (12 drawn badges) and colour, with a lock naming the level and a way to give Feathers. The tag pill now sits after the name with its badge and opens a small team card (View team, Join or Apply). Settings > Profile > Team tag shows a live preview and a "Show this tag" switch per team, locked below the team's tag level. Discover team cards match the server cards, with a drawn banner and monogram when a team has none, featured teams on top, skeletons and empty states.
- The "View invite" notice goes away once the invite is accepted, declined or withdrawn.
- Commentary room limits by server level: a commentator's screen share is sent at 720p 30 FPS on free servers and up to 1080p 60 FPS on Level 3; the room shows how long it has been on air and, on a free server (a set number of broadcast hours per server per day, UTC), the time left today, a calm notice ten minutes before the close, and "The broadcast ended" with a reopen button for organisers, referees and commentators. When Zrzur's own live rooms are full or busy, the message says so, without a Level 3 hint. Finished free tournaments past their history days keep the summary, final standings, champion and trophies.
- Teams get a crest instead of an uploaded logo (a banner can still be uploaded): a shape, a symbol from four collections (Arena, Sky, Levant, Beasts, plus the classic badges) and a colour, drawn flat and plain like a tag badge. An old logo shows until the captain picks a crest. Every team belongs to a home server, chosen when it is made. A team's chat shows its crest in the conversation list, the header and the title bar, with "Team chat" before the member count.
- Tournaments: a "Road to the final" tab for knockouts, the draw from both sides towards the final in the middle, which shows the game's art and then the champion's picture; it fits the screen and mirrors in right-to-left.
- Tournaments: more notices in the announcement channel, each with a link: check-in open and closing soon, called off, a new start time, moved up from or back onto the waitlist, a match that needs a referee and a result waiting for the other side to confirm.
- Tournaments: every player and team shows its own picture everywhere (the road, the match list, the match page, the entries and the champion): a person's avatar or Zrzur's default face, a team's logo or crest, never initials.
- Applications: a question builder with one open card at a time, a picker for every question kind and a meter of the questions used, shared with the ticket forms. A new "Pictures and files" question lets applicants send up to ten files, which reviewers open in the picture viewer. The server menu has one Applications row with the number waiting.
- Home opens with "Your calendar": the events you are going to, the tournaments you joined or added and your own entries, for this week or this month, with a link to the full calendar. Anyone can add private entries of their own (a title, a start, an optional end and a note); nobody else sees them.
- New sign-in and sign-up pages: the form on its own pane with the language and theme on top, and beside it on wide windows a preview of a voice room, an event and a tournament final. Password fields say when Caps Lock is on, and a new password shows a strength guide.
- Admin panel: pages for player teams, plugins, bug reports, beta features, billing and users, and safety cases that can be edited.
- Settings → Profile: the profile card is the editor; click the name, the pronouns, the bio, the banner or the picture to change it.
- On a stage, those who may change the topic click the topic itself; "On air" shows while someone speaks.
- Admin panel: a server's page now shows its invites, its bots, its reports, its categories and private channels, how many members each role has, and whether it is on Discover; an account's page lists the servers and bots it owns and the servers it is in. Owners, creators and reported things are links that open their own page.
- A private profile shows others only the plain picture, the name and the username: no banner, decoration, colours, badges, pronouns, online dot or status.
- Desktop settings: the game overlay (on, over every app, only who is speaking, corner, a "Try it" preview) and links to the other desktop-related settings.
- Appearance: eight dark themes to choose from.
- Enter in a confirmation window presses its main button, for example "Delete" when deleting a message.
- Threads open beside their channel on the computer, so you read and answer the thread without leaving the conversation (on phones and tablets they still open as a page; the button at the top of the panel opens one as a page too). Under the message it started from, a thread shows a card with its name, how many messages it has and its newest message, joined to the message by a line. A thread starts with its name in big, who started it and the message it came from.
- Every voice room has its chat beside the call (on phones in place of the call, which goes on in the small card): the room's own messages, or a text channel the server links to the room in its settings ("Chat in Zrzur Voice"), the same chat Zrzur Voice shows. A linked channel you can't see falls back to the room's own messages, with a note.
- Your name at the bottom of the channel list: the menu now has Edit profile and a Switch accounts list (the open account marked, one click to switch, Add an account, Manage accounts), and Copy user ID is always there.
- A small arrow beside the microphone and the headphones (or a right-click on them) opens a menu to pick the microphone or speaker, set the volume and open the voice settings; a running call changes over at once. The tooltips show the shortcut keys.

### Changed

- Colours: the Night package ("Night Raspberry") is the default look, a deep navy family with one raspberry for mentions and badges and a mint for voice. Themes saved with the earlier default colours move to it.
- Pinned messages, the thread list and search results open as a panel beside the conversation on the computer, like a thread or a voice room's chat.
- A profile without a banner takes the colour of the person's picture. Buttons, tabs and choices answer a hover and a press softly (not with reduced motion).
- Discover: a running tournament says LIVE only while one of its matches is being played. Filters read as words on every tab, and the empty states share one cheerful face.
- Gift and subscription prices say they include VAT; Wings and Feathers ask for consent before buying, and while the store is closed their windows say so instead of offering a purchase.
- Regions and languages to choose from cover the whole world.
- Every small box (menus, context menus, tooltips, dropdowns, dialogs, the voice and account panels and the message box) wears one colour with the settings cards' second tone, a light top fading into the base. The voice and account panels are a step darker.
- The page behind a dialog dims, also when animations are turned off.
- Settings are in clear groups, the profile starts with who you are, the settings menu has one icon style, and settings open below the title bar.
- The language page lists seven languages (English, Arabic, German, French, Spanish, Russian, Simplified Chinese), each with its flag; Arabic has the flag of the Arab League. The other translations stay in the app for later.
- French, Spanish, Russian and Simplified Chinese are now complete: every one of the 7,550 strings is translated, and CI fails if any offered language misses a string.
- Zrzur Plus: a comparison of Free and Plus in two plain columns. Billing history: each payment in one ordered row with its amount, a status, the invoice and the receipt.
- Keys in games: one short line per setting, the privacy note at the top, an hourglass for the release delay.
- Your room (temporary voice rooms): the limit, Locked and Hidden in one box, each row with its icon in the same place.
- Offline: only "Zrzur is reconnecting…" with a turning ring in the title bar; no panel.
- Screen sharing keeps the quality you picked: a weak connection no longer lowers or pauses a screen share, sent or watched, and viewers get the one picture the sharer sends. Servers at level 3 can share at 1080p and 120 FPS. A weak connection may make a share stutter instead of shrinking it.
- Connection details: three signal bars beside the title instead of a coloured "Good" pill.
- Show others / Hide others is a button beside Full screen (in a direct message call, in the stage's corner), shown only while one tile is large. The round button in the middle of the picture's bottom edge is gone.
- Icons: one style across the settings; message icons no longer look like an eye; a new keyboard drawing.
- Segmented choices fill their frame; key chips have no box inside a box.
- Channel mentions are a quiet tint; friend requests have one red count; accept and decline are coloured on hover.
- Reduce motion is honoured everywhere.
- The small box that opens on a badge is the profile's dark glass, the same as the status bubble beside it. The rest of the profile keeps its two tones.
- Menus, tooltips, dialogs and the message toolbar are a step darker: their light top is half as strong, and the toolbar wears the menu's colour (measured: the toolbar stood 1.26:1 off the page, now 1.06:1 like the menus).
- Windows that delete or remove show an icon beside their main button: the trash beside Delete, a ban mark beside Ban, a person leaving beside Kick and Remove, a door beside Leave and Log out. The delete window shows the message alone (no reactions) in a box that fades out when the message is long.
- The boxes inside windows (delete, reminders, interests, add a bot) are the same box as in the invite window. Cancel in the reminder window is a plain button.
- The status menu says what a status does: Do not disturb, no notifications or sounds; Focus, only mentions notify you.
- A hovered message and its toolbar share one colour; the search field wears the message box's colour.
- One Report button everywhere (Discover, a server's page, a bot's page, designs, the gallery): a flag and a word without a frame, red on hover.
- The Ad label on Discover is one small pill; it opens "Why am I seeing this?" itself, without a ? beside it.
- The desktop app's sign-ins are listed as "Zrzur Desktop on Windows" under Sessions, not as a web browser.
- A chosen card (Access, Overview) has the accent rim on the box colour instead of a lavender fill.
- Insights: an Arabic channel name keeps its # in front.
- A server's lobby: an unread channel shows a white dot as in the channel list instead of a pink frame; "Jump back in" sits in the reading column and no longer repeats a main channel; one or two tiles keep a tile's width. New members are faces on the card without a box each (six by default), questions have no box around their rows, and the managers' note at the foot is a quiet line. The header no longer repeats the server's name, the greeting is a quiet line, the progress ring is smaller, and a server picture has no light hairline around it. In Arabic, "#rules" and "#general" keep the # in front.
- The gift window: the search and the friend list share one box of the window's colour, friends are separated by space and a hairline, and the chosen friend has the accent rim and a filled check.
- Make your server: fewer words; the choices are the app's boxes; "copy a Discord server" is one quiet row with its own picture. The Discord copy window says what comes over and what stays behind in one line each.
- The Designs page loads about three times faster and scrolls without stutter: tiles measure themselves together with the page's layout instead of one by one, and the large profile cards in the gallery are drawn as they come near the screen or while the page is idle.
- Pictures and videos in the viewer have rounded corners and lift off the dimmed page.
- The + in the emoji picker opens the server's Emoji page, ready to upload, instead of the server overview.
- Server settings: the short notes under a group (Features, Tickets, Access) are plain muted text like every other note, not small bold white lines. The Channels page has New category and New channel as one pair of buttons, without the wrong "Text channels" title over counts that include voice rooms. A webhook row has small icon buttons with tooltips (copy, edit, send a test, new address, delete), as the emoji and invite rows do. A bot's date reads like the webhook dates ("Dec 5, 2026"). The server picture's size line has the same form as the banner's. A voice room is listed without a # in Insights and on invites.
- Zrzur Plus: the gift button is the same size and shape as the pink button beside it, in a soft pink. The gift window's note field looks like its search field; the start-now consent is in the size and colour of the notes around it.
- The login, sign-up and password pages are one window like the app's dialogs, with a centred title. Resend verification and Forgot password? sit in one quiet row under the fields; "New to Zrzur? Create account" is at the foot of the window instead of the top corner.
- Switch accounts: each account in a box of its own with space between them, the one in use framed and marked with a filled check, a small log-out button, and "Add an account" as the last, dashed box. It is reached from the account menu only; My account no longer repeats it.
- A gift's length (with its price) and an event's place are chosen from cards, each the app's box with an icon or price and a round mark, instead of a segmented bar.
- The banner on My account keeps its shape but is never taller than 176 px.
- A private channel or voice room shows the lock in the sidebar, not only a private category.
- Channels outside a category sit at the top of the list without a "Text channels" heading, in the sidebar and in server settings.
- Windows: Cancel and the other side buttons are plain text buttons; segmented choices (gift length, filters) sit in the box colour with a quiet raised choice.
- A role without a colour shows a plain grey dot. The custom invite link lists what is still missing as rows with a mark each, without a paragraph. A webhook's picture is as big as a bot's. Upload hints under pictures read "512 × 512 px · up to 2.5 MB" and wrap evenly.
- The GIF window without GIFs is a small note, without a search field.
- A voice room's limit goes up to 99 people, the most a voice room holds (the server refuses the 100th person).
- A member's roles window has the invite window's search field and its roles in one box; the server identity window shows the picture in a box with Change and Remove, and the names side by side.

### Security

- Several security fixes in the app, its links, the developer documentation, the server pages, the "Sign in with Zrzur" consent page and plugins. Details are shared privately with server operators.
- Container images are published only from the main branch.
- Safer links and message buttons: more links show the leaving warning before they open, and buttons in messages act only where they should.

### Fixed

- Save data now also covers the GIF picker (still pictures only, no moving previews), small icons and avatars shown in role lists, invites and bans, display-name fonts (not downloaded), your own camera in calls (sent smaller) and the small floating call card (it no longer receives a camera or screen you did not tap).
- Save data also changes a camera that is already running (and restores it when switched off), skips the screen-share still upload, and shows custom emoji small in the message box.
- Leaving a call lets go of the soundboard's decoded sounds and the audio device it held.
- Ctrl+Shift+9 (events) works while typing in the message box.
- The account banner shows whole; the banner's remove button no longer covers its text.
- Arabic: names and statuses read in their own direction.
- Arabic: a Latin name in a dropdown (a microphone, say) is shortened at its end, not its start.
- Language flags fill their frame; no gap above them.
- A private category's lock stands upright; only the arrow beside it turns when the category opens.
- Gift Plus: Send stays off until the start-now box is ticked (pressing it before only showed an error), the same in the Plus checkout. Pressing Send again after a lost answer finds the first order instead of starting a second payment. The friend you chose stays in the list while you search.
- Notifications: a conversation read here or on another device takes its notifications away, also from the Windows notification centre and from the phone (web push).
- The macOS desktop app no longer relies only on its web view's focus answer when it marks what you read: a visible window that has not lost focus counts as looking (to be confirmed on a Mac).
- Plus and Feathers have their names again in German, Arabic, French, Spanish, Russian and Chinese; the title bar names My events, Admin panel and Creator Studio.
- The server owner no longer sees Report server.
- Scrolling quickly through old messages no longer jumps: when the list let go of the newest messages, the view moved by up to two screens (measured 1831 px); it now stays on the message you were reading.
- Events: G, M, X and N are typed in a search or a reason instead of answering or opening a new event. When an organiser seated more people than the seat limit, the others are offered the waiting list instead of a Going the server turns down.
- Events, editing: moving a draft's start is saved; a running event's start can't be changed and says so; a helper's save no longer fails over the helpers list, which only managers see; an event whose channel was deleted asks where instead of moving to another channel; a blank title, a start more than a year ahead, an end in the past and a link that isn't http(s) are named before saving; choosing another ready start keeps what you wrote; a file that isn't a picture says so; the clash check waits until you stop typing the address.
- Events, lists: after a reconnect the lists load again; a failed load of the Events row tries again; new events show in the calendar and in My events without reloading; My events holds what you answered however far ahead; switching from one event to another starts the page fresh; an event deleted by someone else says it is gone; the attendee list never shows another filter's people; the organiser actions stay after the list reloads.
- Events, sharing: links from the desktop and phone apps open on the web (never `tauri://`); the share page names the day and time zone; a refused link name stays in the field; Join is hidden for a channel that is gone; event notification switches show an error with Try again instead of breaking, and quick presses are saved in order.
- Event links: an event link sent alone in a message shows the event (day, title, status, server and place, View event) instead of a website preview; short `/e/` links and app links both count, and a gone event says so.
- Polls: starting a poll needs the new Create polls permission (on for everyone by default, so nothing changes until a server turns it off; needs the server update that brings the permission). The permission editor lists Create polls and Manage events. A poll names its winning answers, keeps Arabic text right-to-left, says when you can't vote in the channel, and refuses an answer that is only an emoji or two answers that are the same.
- Desktop overlay: off until you turn it on in settings, and then shows only who is speaking.
- Desktop overlay: it empties when the call's connection is lost, and a page that starts tells the app there is no call, so the overlay no longer keeps people after a reload.
- The admin panel at `/admin` is closed to anyone who isn't staff: typing the address leads back to the app. When the panel can't reach the server it offers Try again, and its two-factor notice opens your account settings.
- Dragging a channel no longer shows the built-in Text channels and Voice channels headings.
- Volume sliders that go up to 300% mark where 100% is.
- Friends: the search box matches the chat's search; on a narrow window it is a button beside the tabs, and the tabs always show whole.
- Collection cards in Designs no longer show faces; the dock under them is darker.
- Dates and times follow the chosen language even when the languages are switched quickly.

## [26.3.6] - 2026-12-04

Tickets in seven languages, Ignore, official servers for verified bots, the staff admin panel, voice that rejoins after a network drop, private calls that end after three minutes alone, and settings grouped like Discord.

### Added

- Tickets: server settings for ticket kinds, rooms, rules and panels, a message studio for every message of a ticket, forms with every field type and a ticket bot. In a ticket: open, take, remind, close, reopen, transcript and delete. Every ticket text is in English, Arabic, German, French, Spanish, Russian and Simplified Chinese. ([#116](https://github.com/zrzur/web/pull/116), [#119](https://github.com/zrzur/web/pull/119))
- Ignore a person: their direct messages go quiet, nothing from them notifies or rings, and their messages fold behind "Show". Find it in the DM header, the user menu and Settings → Privacy & safety → Ignored. ([#117](https://github.com/zrzur/web/pull/117))
- Verified bots: link the bot's official server from its settings, and a Support server button on the bot's profile. ([#107](https://github.com/zrzur/web/pull/107))
- The staff admin panel at `/admin`: overview with service health, users, servers, support tickets, official accounts, staff ranks, the panel gate, emails, billing and the owners' data browser. Sign-in with a fresh code; every change asks for one again. ([#109](https://github.com/zrzur/web/pull/109), [#110](https://github.com/zrzur/web/pull/110), [#111](https://github.com/zrzur/web/pull/111))
- The admin panel lists every badge in Give badge, shows what is on Discover now, lists the reports about an account and edits every bot setting. An Admin panel entry sits in the home sidebar for those the panel gate lets in. ([#115](https://github.com/zrzur/web/pull/115), [#118](https://github.com/zrzur/web/pull/118))

### Changed

- Settings are grouped like Discord, with fewer top-level entries; Ignored, Blocked and My data are under Privacy & safety. ([#123](https://github.com/zrzur/web/pull/123))
- Voice: a call dropped by the network goes back into its room by itself once the network is back, for up to ten minutes. ([#105](https://github.com/zrzur/web/pull/105))
- Voice: a private call that only you are still in ends after three minutes alone, and says why. ([#106](https://github.com/zrzur/web/pull/106))
- Recovery codes can only be generated, not viewed again: new codes are shown once. ([#102](https://github.com/zrzur/web/pull/102))
- Clearer errors: admin actions that need an authenticator app say so, and sign-in limits say how many minutes to wait. ([#103](https://github.com/zrzur/web/pull/103), [#104](https://github.com/zrzur/web/pull/104))
- Ticket refusals say why instead of a general error; opening a second ticket takes you to the one already open. ([#119](https://github.com/zrzur/web/pull/119))

### Fixed

- The web image is published with its version, `stable` and `beta` tags like the backend images, so a self-hosted install can pull it. ([#120](https://github.com/zrzur/web/pull/120))
- The admin panel has German text, and its sign-in names the real cause of a refusal instead of "wrong code". Twelve Zrzur Shield strings have Arabic text. ([#114](https://github.com/zrzur/web/pull/114))

## [26.3.5] - 2026-12-01

- Lighter and faster: smoother scrolling, profiles, Designs and settings, and less memory in long sessions.
- Calls: "Voice connected" opens the connection's details (voice server, ping, packet loss, audio and video quality) and says why a picture is smaller than chosen; a screen share is watched at the quality its sharer picked, whatever the tile's size.
- Voice rooms update for everyone at once (joins, leaves, mutes) without a refresh, and mutes work in temporary rooms.
- Discover places: a purchase starts only when a place is free, and tiers whose waiting line is too long close.
- A warning's reason keeps its line breaks on the safety pages.

## [26.3.4] - 2026-12-01

- Privacy first: a private account shows people who aren't friends only the name, the picture and that the account is private; who may send friend requests, see the profile and see what you share is yours to choose. Settings are laid out anew, with a microphone test and clearer voice and video options.
- Designs: a calm gallery wall without gaps, kinds as plain text, no flash when switching, "Your look" beside the gallery, nameplates as in a server's member list, and paging. The Designer page is gone.
- Creator Studio: packs of about 500 designs with WebM videos inside, sent as drafts or published, a precise flash marker, select all and delete, paging and fixed templates.
- Long messages become a message.txt file, as on other chat apps.
- Temporary voice rooms: only the room's owner controls them, with live member search, mute and remove; Arabic room texts say «سيرفر».
- Developer portal: a bot's links and description can be edited any time, before or after verification; the authorize page shows the bot's description properly. Age 16 for everything except 18+ content.
- A locked voice room no longer shows its screen share to people outside it.
- Zrzur Plus and Feathers pages (the store stays closed; Zrzur Team gets Plus free).
- Developer docs for @zrzur/sdk 2.2.

## [26.3.3] - 2026-11-29

- Profile: the card takes its colour from the banner and opens in it at once; the account's facts go last; the status bubble is dark glass; creations show as they are worn, three tiles a row.
- Motion across the app, right to left included: reaction counts roll, badges pop, new messages, dividers and pictures ease in, with a setting to turn it down.
- Menus in one calm design in the site's own colours; tooltips with rounder corners.
- Errors that say what happened in plain words.
- Calls: a shared screen shows large and full screen in every call, a small pill on phones, and a word when the other person has not accepted your message request.
- Server list: precise drag and drop, folders in their colour. Notifications: a test button and quiet message requests. Sign-in: a banned or suspended person sees why.
- The voice and media players load when first shown, keeping the app's first download small.

## [26.3.2] - 2026-11-28

- AI noise suppression (DeepFilterNet 3, on the device) beside the enhanced filter, and a microphone test in Settings › Voice that plays a take as it is and through each filter.
- Screen share holds 720p at 30 FPS; on macOS Zrzur's own picker opens when screen access is allowed, and sound is offered on Windows only.
- Plain words for the new caps on making servers and bots (per day and per week, with the date it frees), friends, invite links and categories, in the seven languages.
- Each design tier (creator, Super Creator, the team) uploads with its own limits.
- Warnings written in several lines show their lines; a console warning against self-XSS scams; rooms refresh after a reconnect.

## [26.3.1] - 2026-11-26

The designs that were built into the app leave it (owner, 2026-11-26): only designs uploaded through Designs remain. The owner uploads the former built-in designs himself.

### Built-in designs leave the app; they come back as community designs (owner, 2026-11-26)

- Zrzur's own avatar decorations (149), nameplates (284: flags, themes, zodiac signs and the design pack), profile effects (88) and profile frames (9: Crystal cave and the set of 2026-11-25) are no longer part of the app. Each was exported as a file the Creator Studio takes; the owner uploads them as community designs (`c:<id>`), so they can be edited or deleted like any other.
- A built-in id still stored on a user draws nothing, everywhere (`userStyleOf`, the avatar, nameplate, effect and frame components): no tile, no broken image, no error. Saving never sends one back (`sendableStyle` sends only `c:<id>` for the four design fields, and an effect's file only with a creator's effect).
- The decoration, nameplate, effect and frame dialogs in Profile settings show None, the creator's design you wear, and (decorations) your favourites and recent ones, with one line saying more designs by creators are in Designs (new string in en, ar, de). The decoration categories Rings, Elements and Fun are gone with the built-in list.
- Designs: the Decorations, Nameplates, Effects and Frames walls show creators' designs only, and say the first one could be yours while there are none. Ready-made looks keep their theme, name font and colours (their decoration and nameplate are gone, and nine one-line descriptions were rewritten in en, ar, de). An old `decoration-<id>` or `nameplate-<id>` link says the design isn't available. "The Zrzur team" shows its looks; Favourites' empty notices show a heart instead of sample decorations. The frame guide no longer describes the built-in pixel frames.
- Name fonts, name colours and name effects, profile colours and looks stay: the Creator Studio has no upload type for them.
- Removed from the build and the precache: the 149 decoration SVGs, the 284 nameplate SVGs and 65 drift layers, the effect drawings, the pixel frames, the design pack's ids and names, and the nameplate light and drift. The source files were moved out of the repository for review, not deleted. The flag-icons notice left the third-party list with the flags.
- Needs the backend from this change: it refuses built-in ids and clears stored ones (`PENDING_CLEAR_BUILTIN_STYLE`).

## [26.3.0] - 2026-11-25

The official release of everything tested in 26.3.0-beta.1 to 26.3.0-beta.11, for everyone.


- **Wearing on a profile shows each design as it really looks** (owner, 2026-11-25). A nameplate takes a row of its own at its real shape, with the person's avatar and name on it as in the member list, moving when it moves. The square designs sit side by side under it (three on the card, four on the full profile): the decoration on the person's own avatar, the profile frame round a small copy of their card, the effect playing over a piece of their card (once when it comes into view, and again while the pointer or keyboard rests on it), and their name in its own font and colours. Under reduced motion, Save data or with profile effects off, each shows a still. Every tile keeps its name, its kind and the click that opens the design; right-to-left is mirrored. Everything new loads with Wearing itself, not with the app.

- **Creators delete their own designs, published ones too (owner, 2026-11-25):** Creator Studio shows Delete on every design you made except one a reviewer took down, which says why instead. The dialog says it is for good, the image goes, everyone wearing it loses it and how many people have used it; after it the list updates without a reload. Needs the backend from this release.
- **Delete for everyone (owner's ranks):** for Founder, Zrzur Staff and Platform Moderator (the owner decided these ranks may delete any design) and design admins (`cosmetics.manage_all`), as the server says in `can_delete_any`, a design's page, its quick view in Designs and the review queue show **Delete for everyone**. The dialog says the design and its image go for good, from everyone wearing it, and that the creator is told why with a statement they can appeal; a reason is required. Refusals show in plain words with the technical part under "Details". Needs the backend's `POST /community/items/{id}/erase` (owner, 2026-11-25).

### Profile frames may move (2026-11-25, owner's request)

* **Animated GIF, animated WebP and animated PNG frames are accepted** in Creator Studio, at the same exact 800 x 1020 px and up to 2.5 MB. There is no length limit; the server allows up to 240 frames.
* **The safe-zone check runs on every frame of the animation**, not only the first, so the art cannot pass over the name later in its loop. The browser's own decoder (`ImageDecoder`) reads the frames; a browser without it checks the first frame and the server checks them all on upload.
* The File check's Animation row says "Moves, allowed" in a neutral tone, with "People who turn motion off see it as a still picture." Specs, the frame guide (`/designs/frame-guide`) and the kit README (en, ar, de) say a frame may be still or moving.
* **Showing them:** a moving frame plays on the profile card, the full profile, the frame picker, Designs and Creator Studio. With reduced motion, Save data or profile effects off it is the media server's still of the file, and the moving file is never fetched. The frame's slices are now given as shares of the picture, so the smaller still is cut in the same places. Nothing is added to the precache.
* Needs the backend from this release; an older one refuses a moving frame (`frame_still`, now explained as "Moving frames are not open yet").

- The small profile card shows every badge on a row under the name, the same as the full profile, instead of the first three at the far end of the name row (owner, 2026-11-25).

### Profile frames: a design guide, a frame kit and uploads in Creator Studio (2026-11-25)

* **Creators make profile frames in Creator Studio**, the same way as other designs: New design → Profile frame, shown only while the server has community frames on (`features.community_frames`). The file must be one still PNG, WebP or GIF of exactly 800 × 1020 px, up to 2.5 MB, with the card's content clear: the app checks every pixel the way the server does (alpha above 16 of 255 inside the card less 10 px, except the crest window over the banner) before anything is uploaded.
* **Errors say what to fix:** "The art covers the name area" (or the banner, or the text area), "A frame file is exactly 800 × 1020 px", "A frame is one still picture", and the file limits, in the same panel. The server's own refusals (`covers_content`, `frame_size`, `frame_still`) get the same plain words.
* **Preview on your real profile card:** the picked file is laid round your own card exactly as others will see it, on a dark or light ground, with a "Show guides" switch that draws how far the art may reach, the safe zone and the crest window, and says what each means.
* **"How to design a profile frame"** at `/designs/frame-guide`, reachable from the Designs home (while frames are on), the frame type in Creator Studio, its file step and Specs and templates: the canvas and the card's place in it, the safe zone, the room on each side in pixels, what stretches, the 4 px grid and how a frame scales, the file rules, light and dark checks, do's and don'ts, the review rules and how to submit. Its pictures are drawn from the same numbers the upload checks.
* **The frame kit** (`/frame-kit/zrzur-frame-kit.zip`): `template.svg` with named layers (export area, reach area, stretch zones, 4 px grid, card outline, safe zone, crest window, labels), `template.png` at the exact size, `example-frame.png` (a finished frame that passes every check), a Zrzur palette as JSON and ASE, and a README in English, Arabic and German. The files are made by `scripts/designs/frame-kit.mjs`; a test keeps them equal to its output and to the upload's numbers. They are static files, not in the service worker's precache.

- Opening the app on a computer shows one loading screen, the logo alone, and then the whole app at once, instead of an empty rail and list with the greeting first (owner report 2026-11-25). Phones keep their quiet frame.

### Profile frames: eight more of Zrzur's own (2026-11-25, owner's request)

* **Eight new frames next to Crystal cave,** hand-made pixel art like it: Desert lanterns, Damascus jasmine, Autumn maple, Coral reef, Mushroom forest, and three Zrzur frames with the Zrzur logo as it is: Zrzur neon, Zrzur arcade and Zrzur flock (a starling murmuration). They are in Settings → Profile → Look → Profile frame and in Designs → Frames, with names in Arabic, English and German. Each is drawn round two opposite corners of the card in the same room as Crystal cave, turns round in right-to-left languages, never covers the name, the buttons or what you wrote, and its sparkles, bubbles, fireflies and neon glow twinkle except under reduced motion, Save data or with profile effects off (Autumn maple and Zrzur flock stay still).
* **Loaded only when shown:** each new frame is its own small file (5–9 KB compressed), fetched the first time someone wearing it is on screen; nothing of them is in the app's first load or in what the service worker installs, apart from their ids and names. They are drawn ahead of time (`frames/pixel/set/`, written by the internal design kit) and placed round a card of any size; on a very short card a corner is cut at the edge of the frame's room.
* Needs the backend from this release, which accepts the eight new ids (`USER_STYLE_PROFILE_FRAMES`); an older backend refuses to save them.

### Activity: real pictures, links and a short settings page (2026-11-25, owner's report)

* **Real pictures everywhere:** the profile card, the full profile and the member and DM line show each game's or app's own picture loaded only through Zrzur's image proxy or file server. A logo stands by itself, with no tile, background or frame; a Steam game's tall cover is the picture with a small rounded corner, centred in the same square so names line up. A hairline shadow in the text colour keeps a dark logo visible on a dark panel and a light one on a light panel. Without a picture, the first letter in a soft circle; never the generic laptop or controller icon. A picture that fails to load turns into the letter.
* **Links:** a program the desktop app saw shows its official page as one link with the site's name; an app's own buttons show as before. Both open through the link warning. On phones every link is a 44 px row.
* **The activity panel reads in layers:** "Playing" over the name, then the game's details and state on their own lines, then the time. Where it comes from moved into the time's tooltip, so the card stays short; the Steam credit stays.
* **Settings → Activity, much less text:** one short line per row instead of paragraphs. The legal privacy words (the same as the privacy policy) are one tap away under "Details", with `aria-expanded`. Each program in the list shows its real picture (the desktop app's list picture through the image proxy, or the program's own icon from your computer, which never leaves it), its name, "Running now" in the success colour, Rename and its switch. Browsers say "Browser · off until you turn it on". Connected apps show their own icon too.
* Needs the desktop app from this release for pictures, pages, local icons and browsers off; an older desktop app keeps working with letter tiles.

### Early Adopter is a ticket now, not the Zrzur mark (2026-11-25, owner's decision)

* **Early Adopter has a new drawing:** a cream admission ticket printed "01" in coral, with a torn-off stub, in the same enamel-pin style with a silver rim. Before, it was the Zrzur mark in pink-red, the same shape as Founder and Staff, so people took early members for Zrzur staff.
* The "01" and the stub are drawn bold so the ticket reads at 16 px in the member list, and none of Founder's gold is used.

### Badges: one text for every badge, Verified Bot Developer drawn, Verified Server Owner cancelled (2026-11-24, owner's report)

* **One source for badge texts.** A badge's name, what it means and how it is earned now come from one place and read the same in My Badges ("Badges you can earn"), the badge tooltip and profile row, and the public guide at `/badges`, which adds only the details below that line. Before, My Badges still said "Own a verified server. It is shown while you do." while the guide said something else.
* The texts follow the approved badge policy. **Verified Bot Developer:** by application, reviewed by the Zrzur team: a bot in at least 25 legitimate servers, running for at least 30 days, with verified ownership. **Verified Server** (the mark on a server): by application, reviewed by the Zrzur team: at least 10,000 genuine human members, 180 days, and proven ownership of the official website (DNS or website check). Partner, Content Creator, Community Builder, Big Community, Creator, Super Creator, Beta Veteran, Early Adopter, the years on Zrzur and the team badges are aligned the same way. No line tells you to apply while applications are closed, and none promises a review time.
* **Verified Bot Developer has its own drawing:** the `</>` of code inside a gear, in the same enamel-pin style; before, it was the same verified seal as Verified Server Owner and the two looked identical in My Badges.
* **Verified Server Owner is no longer given out** (owner's decision): it is gone from "Badges you can earn" and from `/badges`. People who already have it keep it, still drawn with the verified seal. The Verified Server mark on servers stays as it is.
* On `/badges`, the section "Programs you apply for" is now "Programs by application".
* **Verified Server is applied for in Server settings** (owner's decision): Overview → Verified Server, shown to the server's owner only and only while the server takes badge applications (otherwise nothing is shown). It gives the Verified Server line, the checklist the server measured for this server in your language, "Check and apply" with the domain check (a DNS TXT record or a file on the website), and the application's status with continue, withdraw and appeal. Before, the only way in was the Verified Server Owner tile in My Badges, which is gone.
* **Arabic on the badge screens:** badge names no longer break inside a word («مختبر مخضرم» on two lines); a name too long for its place ends in "…" with the whole name on hover. The tanween is written before the alif («يومًا») and «مختبر» without its kasra, because WebKit drew the mark torn off the alif or above the letter.

### Role colours show on nameplates in the member list (2026-11-24, owner's report)

* A member with a server role colour and a nameplate shows the role colour in the member list, plain or gradient. Before, the plate's ink drew every name on a plate white (dark themes) or dark (light themes), so the role colour never showed there.
* One rule everywhere: your own chosen name colour wins; otherwise the role colour shows, on a nameplate too; with "Show name styles" off, role colours still show. A plain role colour on a plate keeps the plate's soft halo so it reads on the art; a gradient role colour is no longer covered by that halo.

### Two-factor sign-in no longer loops (2026-11-24, owner's report)

* **The sign-in dialog sends the code itself and says what went wrong**, in the same dialog, with the server's answer under "Details". Before, a refused code closed the dialog and opened it again empty, with no message, and every later code went to the same used-up ticket, so even the right code never worked.
* **A refused code gets a new sign-in step at once**, made with the password already given, so the next code always counts: "This code didn't work. Wait for the next code and enter it once." A wrong recovery code says so in its own words.
* **Too many wrong codes:** the dialog closes and the password form says "Too many wrong codes. Wait 15 minutes and try again." When no new step can be had, it says "The sign-in step ran out. Please sign in again."
* The code field opens the number pad on phones, takes the code from the phone's suggestion (`one-time-code`) and drops spaces and line breaks, so `123 456` works. Confirm shows that it is busy and sends once.

### Profile frames fit the window (2026-11-24, owner's report)

* A profile frame (Crystal cave) shows whole on the card opened from the member list and on the full profile, at any window height: the card and the profile keep the frame's room from the window's edges, and the frame's pixels get smaller (3 px, then 2 px) on lower windows and phones.
* On a phone, a framed card and a framed full profile sit as a rounded card inset from the screen's edges; their Wearing tiles give a name and its line two lines instead of cutting them short ("Moon h…").
* Four rarely shown parts load the first time they are needed, so the files the app installs up front stay under their limit: the age gate of channels marked as mature, the banner of the conversation with Zrzur's official account, the voice message recorder and the cards of files waiting to be sent.

### Activity: says where it is detected, and its own icons (2026-11-24, owner's report)

* **Settings → Activity says where activity is detected**, in a new row at the top ("On this device"): in a browser, that the Zrzur desktop app detects it and to open Zrzur there; in a desktop app from before rich presence (26.2.0 and older), to update it; in a current desktop app, what it detects right now ("Detecting now: Playing Rust", or "nothing running"), live; with sharing off, that nothing is detected. Where the server reads Steam, the row says Steam works without the desktop app. Before, a browser or an old desktop app showed nothing at all once sharing was on.
* The desktop-only sections (games and apps on this computer, connected apps) show only in a desktop app that can detect; the row above explains the rest.
* **Icons:** Connections (linked accounts) shows a link and Activity a pulse, drawn like the entries around them; both used to show a game controller. The "Share what you are doing" row shows the pulse too. Games keep the controller.

### Badges: Content Creator and the public badge guide (2026-11-24, badge plan phase 5)

* **Zrzur badges** (`/badges`), open to everyone signed in or not: every badge given out today with its art, what it means, how it is earned (automatic, by application, given by the team) and the published criteria; no promised review dates. Reached from My Badges ("How every badge is earned").
* **Content Creator** badge (art: concept B "The take") and its application: name one channel, its kind of content and recent works, put the code you get in the channel's description or a pinned post, and send; a person on the team checks the channel by hand.
* "Check and apply" and "Your applications" show only while the server reports `badge_applications`.

### Badges: apply for Partner, Verified Server and Verified Bot Developer (2026-11-24, badge plan phase 4)

* **Check and apply** on the Partner, Verified Server Owner and Verified Bot Developer badges in My Badges: pick your server or bot, read the checklist the server measured, write what it is, prove control of your domain (Verified Server: a DNS TXT record or a file on the website) and send it. Reviews have no promised date.
* **Your applications** in My Badges: status, the reasons of a decision in your language, continue a draft, withdraw, and appeal a refusal once within 30 days.
* Arabic badge names and descriptions get more line height, so marks such as the kasra in «مختبِر مخضرم» no longer touch the next line (WebKit).

### Badges: community and creator rules (2026-11-24, badge plan phase 3)

* **Community Builder and Big Community** say what counts: genuine human members (no bots, deleted, banned or suspended accounts, accounts under 7 days or without a confirmed e-mail, members under a day), counted a few times a day, kept when the server shrinks.
* **Creator** stays for good once earned; **Super Creator** names its minimum of 25 approved designs and 180 days in the creator program, on the badge and in My Badges.
* **Beta Veteran:** the team approves it after a completed cycle with 3 reviewed feedback reports or 1 confirmed bug report; My Badges says so to a tester who completed the beta.

### Badges: one anniversary, Saha Champion retired, Discover bot marks (2026-11-24, badge plan phases 1 and 2)

* **One time-on-Zrzur badge:** profiles and My Badges show only the highest full year reached (One Year up to Ten Years, counted in UTC); Two and Four to Ten Years appear for the first time. Early Adopter and the anniversaries are hidden while "Member since" is hidden on the profile, and their texts say so.
* **Saha Champion retired:** no badge, art or text in the app; nobody held it.
* **Discover:** a verified bot shows the check inside its Bot label and no seal beside it; an official bot that is not verified never shows a verified mark.
* **Staff badge panel** (staff tools, still hidden): uses the admin console's routes with a staff session opened by an authenticator code, shows the changes waiting for a second staff member with Approve and Refuse, and picks an expiry with the app's date field.

### Your chosen name colour shows everywhere (2026-11-24, owner's report)

* **Fixed:** a name colour chosen in Settings → Profile → Name style did not show in a server's member list or on the profile. One rule now holds in every place: your own name colour (and its effect) wins over a server role colour; the role colour shows only when you chose none; with Settings → Advanced → Show name styles off every name is plain (role colours still show, they are the server's).
* **On a nameplate** in the member list, a name in its own chosen colour keeps it; the plate's white or dark ink is only for names without one and for the status line.
* **On a themed profile card** a colour that does not read on the theme is lightened, same hue, until it reads at 4.5:1 (a blue stays blue); it gave way to the card's white before. The card's ink is used only when no shade of a colour reads.
* **No grey box, no cut letters:** the boxes that cut a long name short with "…" were as tall as the line, so a Halo, Edge or Lifted effect was cut into a hard-edged grey block and slanted fonts (Script) lost the end of their last letter. Every box that clips a name now has 6 px of room on each side, pulled back by as much, so nothing moves: member list, message header, account bar, direct messages (desktop and phone), friends, the You menu, the user card and the full profile.

### Calls in direct messages and groups keep the chat visible (2026-11-23, owner's request)

* **Fixed:** calling someone in a DM hid the conversation. The call was the floating card laid over the top 40 % of the message list (or over all of it when expanded), and the messages did not move. The call is now a block above the messages, in the page itself: the conversation scrolls below it and the composer works during the call.
* **Desktop and tablet:** both people large and centred, with a ring that pulses while someone talks, microphone-off and deafened marks, and the other person's tile saying "Ringing…" until they answer. Cameras and shared screens use the call tiles. Under them: microphone and camera with a device menu each, share screen, More (deafen, full screen, fold, voice settings) and hang up. Drag the line under the call to make it taller or shorter (Arrow Up/Down, Home, End on the keyboard); Enter or a double-click folds it to a bar with the time, microphone and hang up.
* **Others are in the call, you are not:** a bar above the messages shows who, for how long, and Join or Join with video.
* **Phones:** the call fills the screen: minimise, the conversation's name and the call time, speaker, add people (groups); big tiles; a floating bar with camera, microphone, chat, more and hang up. Chat brings the conversation up under a short call strip; its handle goes back. Minimise returns to the app, and the floating call card opens the call again.
* **Asks before ringing (2026-11-24):** starting a call in a DM or group opens a short dialog titled with the person or group: "No one is here yet. Start the call and others can join.", with Start a call (or Start a video call) and Cancel. Joining a call that is already on, the Join bar and answering a ring do not ask.
* **Alone in the call (2026-11-24):** once connected with nobody else in, your own tile is large; the other members' faces sit under it at half strength until they join (up to five, else four and +N), with "Only you are here. The others can join while you stay in the call." and "Calling…" while they are rung. Same wording as the phone app.
* Reduced motion keeps the rings still. The call parts load the first time a call shows (precache shell 2,044,994 bytes).

### Name styles (2026-11-22, owner's request)

* **More ways to write your name:** a spectrum of three to five colours that runs round the name, and four effects on top of any colour: Halo, Edge, Lifted and Sheen. With a role colour in a server, your font and effect stay. Settings → Profile → Look → Name style; the dialog is laid out for phones first, with the preview pinned on top and drawn in the theme you use.
* **Motion only where one name is shown** (a profile, the editor); lists keep a still frame, and reduced motion stills everything.
* **Readable on light themes:** each colour is darkened, same hue, until it reads at 4.5:1 on the darkest light surface. The bright band of a Sheen is the lightest tint that still reads, never white. A themed profile card draws the name for its own deep surface, not the app's.
* **Settings → Advanced → Show name styles:** off, every name is plain. Your own preview in the editor still draws.
* **Saving keeps every part of the look:** one shared `sendableStyle` sends every choice the server stores (name effect and frame included); Designs uses it too.

### Profile frames: creators' frames wait for approval (2026-11-23)

* Creators' frames show only where the server has them open (`GET /` `features.community_frames`, off by default): Designs asks for none and opens no creator's frame page, and the frame dialog offers none. Zrzur's own Crystal cave is not affected.
* The frame drawings load the first time a frame is shown, so the app's first load carries no frame art. The drawing's big cluster sits at the start side in Arabic too (mirrored in RTL).
* The frame dialog's list items wrap the buttons (`role="listitem"` no longer on a button); Designs draws at most six frame tiles as your live profile, the rest as the sample card.

### A bot's bio shows on its edit page (2026-11-22)

* **Fixed:** in the Developer Portal, a bot's edit page showed an empty Bio field although the bot had one; Reset brought it back. The bio arrives with the profile, and the form copies it into the text editor from an effect that ran after the editor was made but before the editor's own effects had run once. The editor deferred its first look at the value, took the copied bio as already shown and never put it in the field. It now compares with the text it was made with, so a value set at that moment is shown. The same applies to the placeholder and name of every text editor, and to your own profile's Bio.
* A stored bio that ends in a new line no longer shows the unsaved-changes bar on its own: the editor's text is compared with the trimmed start value.

### Developer docs: bot dashboards must check who may manage (2026-11-22)

* The OAuth2 page (ar, en, de) has a section "Bot dashboards: check who may manage": `/oauth2/@me/servers` lists servers someone is in, not servers they manage; use `can_manage` or `?manageable=true`, check again with `members.canManage` before each change, and use Zrzur's permission bits, not Discord's.

### A long message stays editable (2026-11-22, user reports)

* **The message box stops growing at 40 % of the visible height** (above the on-screen keyboard and a docked emoji panel) and the text scrolls inside it. Before, the box only had a cap on its outer row (32 % of the screen) that did not hold the box itself: a long message grew it over the message list, the send button was pushed off screen on phones, and the text could not be scrolled, so earlier lines could not be reached to edit them; a swipe moved the conversation instead.
* **Desktop too:** the box used to grow up to the top of the window; it now also stops at 40 % of the window height and the text scrolls inside it (wheel or touchpad).
* **With a reply bar or a row of files above the box,** it stops at 20 % instead, so on a phone with the keyboard open the message list keeps room. On a very short screen the box never gets smaller than one row; the length counter near the limit stays inside it.
* **Editing a long message:** the edit box had no limit either and grew as tall as the message, past the window. It now stops at 40 % of the visible height and scrolls inside, like the message box. Its hint under the box ("Escape to cancel · Enter to save") was English in every language; it is now in Arabic, English and German.
* **The text column no longer shrinks to a sliver:** the poll, GIF and voice buttons are meant for an empty box, but they followed "can't send", so a message over the length limit brought all three back while the text was still there. In a 900 px window the text then had 22 px (one letter per line, and each key took up to 100 ms to lay out with 12 000 characters); it now keeps 120 px or more there.
* **A narrow message box keeps room for the text:** in a 900 px window with the member list the box is 284 px, and six buttons left the empty text field 22 px. Below 540 px (a container query on the box) the poll, GIF and voice buttons step into the "+" menu: a click, or Enter, opens it above the "+" (towards the text, also in Arabic) with Upload file, GIF picker, Voice message and Create poll, the same order as the phone sheet; GIF and voice are offered while the box is empty, as in the row. The GIF picker opens next to the "+" and Escape gives focus back to it; the "+" says whether its menu is open. Send and emoji stay. The text field keeps half of the box or more (142 of 284 px at 900, 342 of 484 at 1100). Phones keep their own "+" sheet. The GIF button uses the GIF icon.
* **Emoji on a phone with the keyboard open:** the emoji button kept the focus in the text, so the keyboard stayed up, the emoji panel was squeezed above it and the conversation between them shrank to about 130 px; the panel only looked right once the keyboard was closed by hand. Opening the panel on a phone now lets go of the text, so the keyboard goes down and the panel takes its place, full at once. A tap back into the text closes the panel and keeps the focus there, so the keyboard comes back (the panel used to pull the focus to the emoji button).
* **The GIF picker opened from the "+" menu** opens from the "+" towards the text, in Arabic too, instead of over the channel list.
* **The pin button of the channel header has a name** ("Pinned messages" in ar, en, de) for screen readers; it only had a tooltip.
* **Over the length limit** the counter only turned red and Send did nothing. A bar above the box, in the shape of the rules bar with a warning icon, now says how many characters to remove and what the limit is (ar, en, de, with Arabic plural forms); the text stays as it is. Screen readers hear once, when the text first goes over, that it is longer than the limit. The counter shows "−50" with the sign before the number in Arabic too.
* A swipe at the top or bottom of the text no longer carries on into the message list (only the message box and the edit box; other text fields are unchanged). The send button, the "+" and the emoji button stay in view in both directions (Arabic and English) and at 375 px, also with the emoji panel open and with the @ list open.

### Voice messages play to the end, one at a time (2026-11-22, bug reports)

* **No more stops part-way:** the sound of a voice message (and of an audio file) lived in its message row, and the row paused it when it went. The message list draws a row again for harmless reasons (the message above it is deleted, the "New" line comes or goes, so it joins or leaves a group), and each time the voice message stopped and had to be started again. The sound now lives outside the rows (`voicePlayback.ts`): a row drawn again picks up the same player, still playing. A playing clip plays on to its end even when scrolling took its row away; it stops at once when you open another channel or page. A paused clip that no row shows is let go after 1.5 s.
* **iPhones before iOS 18.4 play voice messages:** Safari plays Ogg only from 18.4 and WebM Opus only from 17.4, so voice messages recorded in Firefox or Chrome never played there ("Unavailable"). The media server now keeps an AAC copy of every voice message (backend, `?format=m4a`), and the app plays it, and draws the waveform from it, where `canPlayType` says the recording can't be played. New recordings are AAC in MP4 wherever the browser can record it.
* **One at a time:** starting a voice message, an audio file or a video pauses the one that was playing, so tapping the second of two voice messages always plays it, and tapping the first again brings it back.
* **Phones: seeking no longer starts a reply.** Dragging along the waveform counted as the sideways pull that replies to a message: the message box took the focus and the keyboard came up while you listened. The player is now outside that gesture; a pull on the rest of the message still replies.
* **One look for a file that failed**, in voice messages, audio files and videos alike: the play button shows the retry arrow, "Try again" stands where the time was, and screen readers hear one sentence as the button's description ("This file could not be played. Check your connection and try again.", ar/en/de). It is said aloud once, through one live region for all players, and only for the player you tapped: a page of files that fail together reads out nothing by itself. The tap loads the file again; the button is never greyed out for good. A browser that refuses to start without a tap no longer counts as a failure. "Unavailable" and "Couldn't play this media." are gone from the players.
* **Leaving a conversation stops its sound,** also a clip that is still playing after scrolling took its row away: one watcher on the address stops every clip of the conversation you left.
* **Phones:** the play button of a voice message is a 44 px touch target (the circle keeps its size).

### Tickets settings save from the page's save bar (2026-11-22, user report)

* **Root cause:** every part of Server settings › Overview joins the page's one save bar ("Unsaved changes · Reset · Save changes"), except Tickets. Its changes (category, who answers, kinds and their roles) had their own Save button at the very end of the Tickets part, under "First message in a ticket", out of view while you pick a kind's roles or the category, and leaving the page dropped them without a word.
* Tickets now joins the page's save bar: the bar appears as soon as something changed, stays in view, saves all of it, and holds the page while there are unsaved changes, as for the rest of Overview. Save stays off while a kind has no name. A refused save shows in plain words on the bar, with the details under the Tickets part.

### Forums show new posts and replies (2026-11-22, user report)

* **Root cause:** a forum has no messages of its own; every post is a thread, and threads are not in the server's channel list. The channel list, the server icon and the forum page only looked at the forum channel itself, so a new post or a reply in a post never lit anything.
* A forum's row in the channel list now shows the unread dot when one of its posts has something new, and the mention count when someone mentioned you in a post. The server icon and server folders count them too. Muted posts and archived posts without a mention stay quiet.
* Inside the forum, each post with something new carries a "New" label, and a post that mentions you shows its mention count. Opening a post marks it read. A post you never opened is new until you have seen it in the forum's list: opening the forum moves the forum's own read mark to its newest post, and the labels of that visit stay until you leave.
* Threads and forum posts follow their channel's notification level and mute.
* **Mark as read** (server menu, its shortcut, a category, a forum's own menu) also marks the forum's posts read on the server: each opened post with something new up to its last message, and the forum up to its newest post. The server's own "mark server read" skips channels without messages, which a forum always is, so the forum came back unread after a reload.
* A reload on a forum page no longer labels every post "New": the forum's read mark is taken once the unread state has loaded, and no label shows before.
* A muted forum adds neither the unread dot nor its mentions to the server icon. Screen readers hear "2 mentions" for a post's "@2". The labels sit on the 4 px grid.
* Posts are found through one shared index of the channel list (rebuilt only when a channel comes, goes or moves), not by every row walking the whole list.

### Notifications on phones: messages and DMs notify again (2026-11-22, user report)

* **Root cause:** Chrome on Android and home-screen apps on iOS refuse a notification built by the page (`new Notification()` throws "Illegal constructor"); they only show one through the service worker. The first-tap set-up took that refusal for "this browser has no notifications" and stored `unsupported` for good. From then on the phone showed no notification and played no message sound while the app was open, and Settings › Notifications hid both switches. With the app open the server sends no web push either (it pushes only to people who are offline), so a new DM showed only as the sender's picture in the list.
* The page now shows its notification through the service worker where the browser refuses the page's own (`components/client/pageNotification.ts`). A refused test notification means "unsupported" only when there is no service worker. Phones already stored as `unsupported` start over on the next tap and get their switches back.
* A tap on a notification brings the open app forward and opens the message there; only with no app open does a new window open (still only pages of this app).
* A message in a channel the app does not know yet no longer stops the notification code with an error.
* The one-time repair resets only the notification setting, never the push setting. A page of an older build that does not answer the worker's "open this" message within 1.5 s gets a new window, as before.

### Buttons keep working after the connection drops for a moment (2026-11-22, user report)

* **Installed app on phones: buttons no longer die "after a while".** Dialogs, sheets, panels and pages load the first time they open. When that first download failed (the network gone for a moment, often right after the app comes back from the background), Solid's `lazy()` kept the failure, and the button that opens the part did nothing from then on, however good the connection was, until the page was reloaded; in the installed app that meant closing it. The app's own `lazy()` (`components/common/lib/lazyPart.ts`) forgets a failed download, so the next press asks again (the service worker already tries each file three times; the part does not retry by itself, so no dialog turns up seconds late and opens twice). A part that loaded is never downloaded twice. `lazyRetry` (call parts, the + panel, channel details, search, threads) no longer keeps its empty fallback for good either, and badge art that failed to load is asked for again. ESLint now refuses `lazy` from `solid-js` in the client.
* **A window that could not be downloaded** leaves nothing invisible behind: it is taken off the list at once and a note says "Could not open. Check your connection and try again." (ar, en, de). Only a window whose own part failed is taken off: when a part inside an open window fails (insights, the sound library, the editor), a note with Try again takes its place and the window stays with what was typed. A part that did load and then breaks is no longer hidden behind an empty fallback; its error goes up as any other.
* **A page that could not be downloaded** no longer leaves an empty area: the app's empty state says "Could not open." and "Check your connection and try again.", with a Try again button that asks for the page once more.
* **Once loaded, a part draws at once** (no empty first frame after a preload or on reopening), and a preload the router does not wait for leaves no unhandled error.
* **A half-dead connection no longer hangs a part:** the service worker gives each of its three tries 9 s for the answer to start.
* **Safari and every browser on iPhone and iPad (WebKit) only:** a part that fails to download twice in a row when it is opened (hovering or preloading never counts), while the device is online, reloads the app once: only when the server answers, never during a call, at most once in 30 s. WebKit may keep the failed file until a reload. Chrome, Edge and Firefox never reload for this; they ask for the file again on the next press. A bug in a part's code is not treated as a lost download.

### Links to old messages land on phones and tablets (2026-11-22)

* **A link to a message opened by a page load shows that message:** on phones the channel is drawn while the live connection is still being made. When the connection came up while the page around the message was on its way, the list treated it as a reconnect, loaded the newest page and dropped the jump, so the newest messages showed instead (seen in about half the tries at 375 px; desktop draws the channel later and hit it rarely). The jump now lands (`history/controller.ts`).
* **Nothing sent while the connection was away is missed:** when the connection comes back while a first load, a jump or "Jump to present" is on its way, that request is no longer replaced. Once it has landed, the newest page is asked for again at the present, or the newer side when the reader is further back. A jump that fails meanwhile leaves the newer side to be asked again too.
* **A search result, a pin or a picture in the channel's details shows the conversation on phones and tablets:** on phones those lists are whole screens over the conversation, and on tablets (up to 840 px wide) a panel over its side. They stayed open after a tap, so the message was loaded and marked behind them. Every jump now closes them, also a second tap on the same result, pin or picture card (the address does not change then), and that second tap goes back to the message. Desktop keeps the search beside the conversation.

### Floating call card and new avatars (2026-11-22, bug reports #9 and #10)

* **Moving the floating call card no longer opens the call.** The small card that shows the call while you look at another page started a move on every press, and the press that ended a move was also a click on it. A press is now a tap until the pointer moves more than 5 px; a drag only moves the card and never opens the call, a clean tap still does. The microphone and hang-up buttons never start a drag. Pointer events with pointer capture, for mouse, touch and pen; the card takes no page scroll or zoom (`touch-action: none`) and is marked `-webkit-app-region: no-drag` so the desktop app's title bar cannot take the press (not yet checked in the desktop app).
* **Where it sits:** dropped, it goes to the nearest corner and stays there (remembered on the device). Corners are placed in pixels of the layout viewport (not `100vh`, which on a phone browser is taller than the visible page), clear of the header, the composer and the safe area, and kept on screen; a bottom corner sits above the bottom of what is really visible (`visualViewport`) and a top corner below its top, so an on-screen keyboard does not cover or hide it. When the window, the browser bar or the keyboard changes, the card goes back to its corner, at most once per frame; the safe-area insets are measured again only then. The card is narrower on a screen too small for it.
* **A profile save never fails quietly when the server asks to wait.** Saving the profile is paced by the server (2 saves in 10 s). The SDK already waited out a short 429 by itself, without a word; a save that takes longer than a moment now says "Saving… one moment." (ar/en/de) in the save bar, and a longer 429 the SDK gives up on is sent once more after the time the server names. The reads when the app and Settings open were counted: one `/users/@me/change-requests` when the app opens, the profile and the default avatar when Settings opens; none twice, and saves have their own bucket on the server.
* **Keyboard:** while the card has focus, the arrow keys move it to another corner (listed in Keyboard shortcuts, Ctrl+/).
* **A new avatar shows for others at once.** The SDK pin moves to the sdk-js fix: a newer copy of a known user from the gateway (the author of a new message, a reconnect) brings their new picture and names, and so does a member list or message page asked for after the last news of that user (for example after a reconnect); it is announced as `userUpdate`. The backend half (the change sent to every server the user is in) is in backend's changelog.

### Reorder servers with a finger on tablets and phones (2026-11-22, bug #11)

* **Long press, then drag:** on an iPad (Safari or the installed app), an Android tablet or a phone, rest a finger on a server or folder in the left rail for about a third of a second. It rises a little (and the device ticks where it can); then drag it up or down, into a folder or out of one, and let go. The rail scrolls by itself when you hold the server near its top or bottom. The new order is saved to your account as with the mouse. Before, dragging was switched off on every touch screen.
* **A long press no longer opens the browser's own menu:** iPadOS showed its link preview ("Open in New Tab") and opened a second page, and the server menu came up at the same time. The rail now keeps the press for itself: no link preview, no text selection, no dragging the icon out. A press that stays still opens the server's menu, as before; starting to drag closes it again.
* A quick swipe still scrolls the rail, and a tap still opens the server. On a computer nothing changes: a mouse drag reorders, a right-click opens the menu, and middle-click or Ctrl+click opens a server in a new tab.
* **A pen on a touch screen works like a finger:** an Apple Pencil on iPad (or a pen on any touch screen) rests on a server, channel or category to lift it, and a quick stroke scrolls. A pen on a desktop drawing tablet keeps the mouse's instant drag.
* **The phone's swipe between the lists and the page still works from a channel row;** once a row lifts, the swipe moves the row instead.
* **Channels and categories too:** people who may manage channels can now reorder them by finger in the server's channel list, with the same long press: lift a channel and drag it within its category or into another one, or lift a category by its name and move it. Holding still opens the channel's menu, a quick swipe scrolls, a tap opens the channel. The order is saved for everyone as with the mouse. Before, this was switched off on every touch screen.
* **Bigger tap areas on tablets and phones:** in the Home and server sidebars, the rows (Home, Friends, events, conversations), the category names, the small settings and add buttons, the server menu arrow, the account card's Mentions, Mute, Deafen and User settings buttons, and the phone's Add friend and Create a new group buttons now take a tap 44 px tall on touch screens. They look the same, and sizes for a mouse are unchanged.

### Keyboard shortcuts for everyday actions (2026-11-22, owner's request)

* **Mention by Shift+click:** Shift+click a person's name or picture (message author, member list, reply line, voice room, call tile, profile card) writes a mention of them into the message box at the cursor, with a space after it, and puts the focus there. Shift+click a role (in a message, a profile, a member list heading) or a channel (in the channel list or a link) mentions it, and a channel link no longer opens a new window on Shift+click. Without an open message box, or without the right to write, the click does what it did before. A tap on a phone never carries Shift: long press is unchanged.
* **Keys on a message:** on the message with keyboard focus (reached with ↑ and ↓ in the list; never by hovering or a click, so typing with the pointer over a message still goes into the message box), R replies, E edits (yours), Delete deletes (yours, asks first; Shift+Delete does not ask; on a Mac Backspace too), P pins or unpins (where you may; asks first), Ctrl+C copies the text as it reads (names, not ids) when nothing is selected, and says "Copied" to screen readers (or that it could not). Up and Down in the message list move the focus from message to message: one message is in the tab order (the one used last), each message is an article named by its author and time, with a visible focus ring and `aria-keyshortcuts` listing only the keys it takes. A reply by R is announced. Page Up and Page Down scroll the conversation from the message box too.
* **Quick switcher (Ctrl+K, ⌘K on a Mac):** one search over channels (with their server), conversations and groups, servers and friends; recent places first when nothing is typed, then places with mentions and unread ones, each with its mention count or unread dot. Names are matched however they are written (alef forms, tatweel, ta marbuta and ha, the article). Start with # for channels, @ for people, * for servers. ↑ ↓ choose, Enter opens, Esc closes. It works while typing in the message box too. On phones it is a full-width sheet. Recent places are kept on this device only, per account, and are forgotten on sign-out. Only channels you may view are listed.
* **Alt+↑/↓ in a draft of several lines** moves the line (the editor's job) instead of changing the channel; in an empty or one-line draft it still changes the channel.
* **New changeable shortcuts:** previous or next unread channel (Alt+Shift+↑/↓), upload a file (Ctrl+Shift+U), emoji picker (Ctrl+E), search this channel (Ctrl+F), your mentions (Ctrl+Shift+F; ⌘⌃I on a Mac), leave the call (Ctrl+Shift+H, only while in a call). A talk-from-other-apps key chosen before keeps working: if it is U or H, that talk key wins over upload or leave-call while it is on. Ctrl+B and Ctrl+I put bold and italic marks around the selection (and take them off again).
* **Each system has its own set:** macOS uses Command and Option (Command+Option+↑/↓ for servers, Command+Control+I for mentions); Linux keeps the Windows keys except where the desktop takes them: servers are Alt+Page Up/Down (Ctrl+Alt+arrows switch workspaces) and upload is Ctrl+Alt+U (Ctrl+Shift+U is IBus's Unicode entry). The system is read from the desktop app, then the browser's client hints, then `navigator.platform`. The Ctrl+/ screen shows this device's keys with its own symbols, and a switch shows the macOS, Windows or Linux set to read. Keys macOS, Windows and Linux keep for themselves are refused when you record a shortcut.
* All keys are matched by their place on the keyboard (`event.code`), so they work with Arabic and German layouts; a single-letter key never acts while you type.

### Profile frames (2026-11-21, owner's request)

* **A frame round the whole profile card:** Zrzur's own frames are hand-made pixel art, added one at a time; the first is Crystal cave (amethyst and teal crystals growing out of a stone shelf round two opposite corners of the card, with sparkles). Creators' frames are pictures on a fixed template. A frame is drawn round the card, the full profile and the phone profile and reaches past their edges (4 px pixels, 3 on a phone, smaller on preview cards); it reaches at most two pixels into the card. It never takes a click or a scroll, is hidden from screen readers and adds nothing to the layout. Its sparkles twinkle, but not under reduced motion, Save data or with profile effects off.
* **Where to choose it:** Settings → Profile → Look → Profile frame (a dialog with a preview), and Designs → Frames (try on, then Save, as the other kinds).
* **Saving a look no longer drops parts it did not name:** the three places that built the saved style each had their own list; they share `sendableStyle` now, which includes the frame.
* A bare `Dialog` can be `unclipped` so a frame reaches past it; the profile then clips its own corners.

### Rich presence (2026-11-22, shown only when the server has `features.rich_presence` on)

* **What people are doing right now:** one line under the name in the member list and the DM list ("Playing Star Kebab", "Using Visual Studio Code", "Listening to Spotify", with its own icon) when they have no status text, and an Activity part on the profile card and the full profile, in the same panel as the Steam games card: a 36 px picture tile (only from Zrzur's file server or proxy), name, details · state, "Started 12 minutes ago" or "Ends in 5 minutes", where it came from (the app, the desktop app, Steam) and up to two buttons (44 px on phones) that open through the link warning. A Steam picture carries Valve's credit line. The main activity first (the app's own report, then what the desktop saw, then Steam); a game reported twice shows once. Hidden while the person is offline or invisible. One clock ticks for all timers, only while one is on screen.
* **Off for everyone until chosen** (legal check RP-01..RP-05): once, after the server turns the feature on, a question "Show what you are playing?" with "Turn on" and "Not now" of the same weight; "Not now" only notes the answer. Under 18 or with no stated age the page says only friends see it (the server decides).
* **Settings → Activity** (web and desktop): "Share what you are doing" (off removes what others see at once; a line on what app and site names can reveal), "Show what you play on Steam", a preview of what others see, and the privacy facts. In the desktop app also: "Detect games and apps", the list of 88 games and apps with on/off and Rename, "Add a program" from the programs running, the apps that set an activity with Block and Forget (a new app waits with "<app> wants to show what you are doing on Zrzur." and Show / Block, with its program path), pairing for the browser extension (an expired code disappears), and "Games made for other chat apps" (says when Zrzur stepped aside). Rows are keyed by id, so a row keeps its input while the desktop updates. The privacy part uses the privacy policy's words. In a browser the page says it cannot see running programs.
* The desktop app's reports go to the server at most once every 4.5 s (the server takes 5 changes in 20 s), the newest of each kind wins, and both are sent again after a reconnect. A value the server refused (`ActivityRefused`, the connection stays) is never sent again; after a rate limit it is tried once the wait is over. A privacy change from another device reaches the desktop at once (`PrivacyUpdate`).
* Translations: a new dated translations file may only add strings (test), so "{0} left" (de) and "Game" (ar) keep their meaning; the activity's "Started {0}", "Turn on", "Not now", "Show" and "Block" have their own context.
* Developer docs: "Rich presence for games" (en, ar, de) with a runnable example (`@zrzur/sdk/rpc`).
* Every new text in English, Arabic and German.

### Custom invite links follow the rule (2026-11-21, owner's rule)

* Server settings → Invites and sharing says in one line who can have a custom link: official and partner servers, and servers with 1,000 members that are active (100 messages from 20 members in 30 days; the numbers come from the server). A server that can't have one sees why instead of the claim field: its members against 1,000 and its activity against the rule (and, with billing on, the Wings level as another way in).
* A server whose link counts down sees a banner with the date the link ends and what keeps it. A refused claim (`VanityNotEligible`) is explained in plain words in the same panel (ar, en, de).

### Bots in direct messages (2026-11-22, owner's request)

* **Start screen:** an empty conversation with a bot shows its picture, name, Bot label (with the verified check), its About text, up to five of its global commands ("What this bot can do") and a filled **Start** button with one line on what it does. Start sends the bot a `Start` interaction; its answer shows "… started the bot" above it. The card stays at the top of the conversation without the button once someone wrote or Start was pressed. Shown only when the server has `features.bot_dms`.
* **Bot links:** `/b/{id}?start=ref` (and `/bot/{id}?start`) open the conversation with the bot instead of the Add bot dialog, with Start carrying `ref`. In a conversation that already has messages, a Start bar sits above the message box. A value the server would refuse is dropped; the conversation still opens.
* **Message:** the bot's profile card has a Message button where people have the message box; Discover's bot page has Message beside Copy link.
* **Commands** button in the message box of a bot conversation (desktop and phone): opens the bot's command list, as typing `/` does.
* **Stop bot** in the conversation's header menu (desktop: a new "Bot options" button; phones: More) blocks the bot. The message box gives way to "You stopped … It can't send you messages." with **Restart bot**, which unblocks and presses Start again. The menu also has View profile.
* With `features.bot_dms` off nothing of this shows: no Start card, Commands button, Bot options, stopped notice or Message button for bots, and a bot link with `?start` opens Add bot as before. Discover's site reads the flag from the API.
* Phones: a conversation with a bot has no call buttons in its header, so the bot's name shows in full. Start, the Start bar and Restart are 44 px high on phones.
* A bot link with `?start` and the id of a person opens that person's profile.
* Developer docs: new page "Bots in direct messages" (ar, en, de) with the runnable example `dm-start.mjs`.

### Weak network: the lists show while a slow server answers (2026-11-22)

* **Computers and the desktop app open from the kept state when the line is slow:** phones already showed the servers, channels and messages kept from the last connection at once. Wider screens waited for the live connection's first answer, which takes 10–15 s for a busy account on a 400 kbps line. They now wait 1.5 s for it, then show what was kept, with "Connecting…" in the title bar, and the server's answer corrects it when it comes. On a good line the answer comes first and nothing changes (`components/client/Controller.ts`).
* **A reconnect resumes the session:** after a drop the app asks the live connection for the same session, and only the events missed in between come again, in order. Before, every reconnect downloaded the whole first answer once more (407 KB for a busy account, 14 s on a 400 kbps line). When the server can't resume (more than 2 minutes away, or it restarted), it sends the whole answer, as before (`Controller.ts`, `Instance.ts`; SDK `connect({ resume: true })`).
* **The fresh answer always wins:** when the server answered while the kept state was still being read from the device, the older kept state was put over the fresh one. It is now left out (`offline/index.ts`, every screen size).

### A friend request opens the sender's profile (2026-11-21)

* **From the phone Notifications page:** the sender's picture and the line "… sent you a friend request" are one button (44 px high) that opens their profile. Screen readers hear the sentence they see as its name, then "Open profile" (ar, en, de) as its description. Accept, Decline and Send message are separate buttons and are not touched by it. The page closes first so the profile is not under it; the profile has its own Accept.
* **From a notification:** `/friends?profile=<user id>` opens that person's profile on the Friends page (fetched when not in the cache) and takes the parameter off the address. An unknown or malformed id shows a short notice instead ("This profile could not be opened…"). The backend now sends this link with friend-request web pushes; the service worker still opens only links on its own origin. Signed out, the link goes through sign-in and still opens the profile (the page and query are kept for after login, as before).

### People on a private channel (2026-11-21, owner's request)

* **Add a person to a private channel without a role for them:** Channel settings → Permissions → "Who can see this channel" has a People list under the roles. On a private channel, "Add people" searches the server's members by name (Arabic letters folded as in the other searches) and lets the chosen person in with their own channel override; Remove takes away only that person's View bits, and the override goes when nothing else was set. On an open channel the list shows only the people it is hidden from. A person gets what a let-in role gets (View).
* **Plain words when the server says no,** in the same panel, with the detail under Details: you need "Manage permissions", you can't change someone ranked the same as you or above you, you can't give permissions you don't have. People who can't manage permissions don't get the buttons.
* The member picker of events now matches Arabic names with the folded letters too (أ/إ/آ/ا, ة/ه, ى/ي). A search of only tatweel, vowel marks or invisible marks no longer lists every member.
* **Keyboard and screen readers:** after an add, focus returns to Add people; after a remove, it moves to the next Remove (or Add people), and a polite announcement says who was added to or removed from the list. You are never offered to yourself, and your own row has no Remove. A refused pick keeps the search; closing the picker clears the message. The row of someone who has left the server reads "A member who left" instead of an id, and keeps Remove; the server answer for them says they are no longer in the server.
* **Threads** follow their channel's permissions, so a thread's Permissions page shows one line pointing to the channel (without a name while the channel isn't loaded) instead of the switch, the roles and the people.

### Speed: the first answer of the live connection comes compressed (2026-11-21)

* **Opening the app waits less on a slow connection:** the app asks the gateway for compressed frames (`compression: true` in `components/instance/Instance.ts`, SDK `Gateway` option). The first answer, which lists every server, channel and member, is about a sixth of its size where the server allows it; a server that does not compress sends text as before. Packets are still handled in the order they came.

### Speed: scrolling, switching and starting (2026-11-21)

* **Scrolling back and opening a channel or server stall less:** a channel keeps 150 rows or more, and the browser styled, laid out and painted every one of them each time a page of older messages came in or a channel opened. In Chromium engines (Chrome, Edge, the desktop app, Android) the content of rows out of view is now skipped (`content-visibility: auto` on an inner box of the message row, which keeps its last height). The hover toolbar is outside that box, and the box has room for avatar frames, so neither is cut. WebKit keeps drawing every row: there, rows above the reader that changed size moved the text. Timings are measured in the speed report of 2026-11-21.
* **Nothing moves on an estimate:** while a jump lands (a link to a message, a reply, the first unread message, coming back to a channel), every row is measured exactly. Rows added below the reader stay exact until they have been drawn once (`HistoryScroller.tsx`), so the text never shifts under a finger after a jump.
* **The connection to the API opens earlier:** the page asks the browser to connect to the API while the app's code is still downloading (`scripts/preconnectApi.mjs`; in Docker images the address is filled in at start by `docker/inject.js`). This saves up to one connection set-up on every start.
* **Starting is lighter:** every server, channel, member and user in the first answer of the live connection, and every fetched message, was turned into the app's shape by copying the object once per field. The SDK now fills one object (`@zrzur/sdk` hydration, 3x faster, same output).

## [26.2.0] - 2026-11-20

The official release for everyone. It brings the work of 26.2.0-beta.1 and 26.2.0-beta.2 below.

### Events: search behind one button, a calm calendar, a tidy New event (2026-11-20, owner's review)

* **Opening the calendar no longer looks like a reload:** the calendar read its month before it had loaded, which suspended up to the app's own loading screen, so the whole app showed its logo until the month came. On a slow connection that looked exactly like the page reloading. The calendar, the event page, the past events, My events, the numbers and the clash warning now read their data only once it is there (`events/settled.ts`). A DOM test fails on the old code, and the e2e answers the month slowly on purpose and checks that the page never reloads, navigates or gives way to the loading screen.
* **Taps on phones reached the wrong button:** a button styled with `all: unset` loses its `position: relative`, so the phones' invisible 44 px tap area spread over the whole page. In the phone calendar, the last day took every tap (the tabs, Today, Month/Week). The calendar's day and "more" buttons and the search's clear button now keep their position.
* **Search and the place filter behind one search button** in the header. It opens a panel under it (a sheet on phones) with the search field and All, Voice, Text, Elsewhere; a dot on the button shows when something is set. The search field and the place button are gone from the page.
* **Calendar:** the month sits on the one box surface with quiet lines between the days; days outside the month are muted; today is marked by the accent on the date only; event chips are easier to read. The toolbar is one line (arrows, month, then Today and Month/Week), with the short month name on phones. The week view matches.
* **New event:** grouped like Settings (Details, Time, Where, Cover, Who sees it, Helpers, Seats, Reminders). Cancel, Save draft and Publish come at the end of the form in one row that never wraps (Dialog `actionsAtEnd`). A row at the top shows the event as it will look in the list, in place of the ticket. **Cover:** upload your own picture (cropped to 16:9), change or remove it; the ready covers are a second choice below.

### Phone taps reach the right button (2026-11-20)

* **Three buttons no longer take every tap on phones:** the "Forwarded from" link, a game card in the Steam games dialog and a ticket in Contact support were styled with `all: unset`, which dropped the `position: relative` the phones' unseen 44 px tap area needs, so that area covered the page. They keep their position now, and a unit test (`components/ui/unsetTapArea.test.ts`) fails on any button with `all: unset` and no `position` in the same block.

### Events look like Settings (2026-11-19, owner's review of 26.2.0-beta.1)

* **Every box is a settings group:** the event's facts, your answer, your own options, the organiser's tools, sharing, seats, who is coming and the numbers are the same grouped rows as Settings (`SettingsSection`, `SettingsRow`, `SettingsFormPanel`), with the same headings, row height, corners and dividers. The lists show each event as a row with its day at the start, in one group per section, instead of a ticket.
* **Organiser tools in order:** Publish, Edit, Start now or End now, Copy as a draft; then a second group for Cancel and Delete, in red, each with a line on what it does. Nothing wraps onto a second line any more.
* **Who is coming:** the answers are buttons again (the chosen one filled), with the count in the label; the separate count line is gone.
* **Tabs, search and place filter in the header**, as on Friends (the same parts, now shared in `common/ListPageHeader.tsx`); on phones they get their own rows under the title. The place is picked from a menu.
* **No English in Arabic or German:** strings with a context (Numbers, Edit, Delete, Publish, Answer, Title, Voice, Text and others, also outside Events) were never added to the catalogs and showed in English or as an id. They are now in ar, en and de.

### Voice on a weak connection, clips and recorded rooms (2026-11-19, behind flags, off)

* **A call steps down on a weak connection** (`features.voice_weak_network.enabled`): the app watches packet loss, round trip time and the voice server's verdict every two seconds. Weak: lighter voice (24 kbps), video received and sent at its lowest layer, and a sign in the room. Very weak: video paused both ways, sound kept (16 kbps). It moves one level at a time, down after two bad samples and back up after ten good seconds. Opus FEC, DTX and RED were already on. The numbers are server settings; `lightVoiceBitrate()` gives low-data mode the same "lighter voice".
* **Voice clips** (`features.voice_clips`): with clips turned on by someone with Manage Channel, "Save the last 30 seconds" (Ctrl+Shift+5) shares the room's last seconds in its chat. Only voices of people who chose "Include my voice" are mixed, on the device of the person clipping; nobody is included before they choose.
* **Recorded rooms** (`features.voice_recordings`): an episode recorded on the device of the person who started it, saved in the room's chat. The same consent; recording time by Wings level.
* Everyone in the room sees when clips are on or a recording runs, and who started it. Everyone whose voice is in a clip or an episode can delete it.

### Links that open a dialog (2026-11-19)

* **An invite link inside a sentence opens the invite** when it is pressed in the app (also in a bot's private reply). Before, the press did nothing: the invite was only shown when the page was loaded at that address. The same fault is fixed for bot links.
* **The person stays where they are:** the invite, a bot or settings opens over the page in front of them instead of sending them to the last page they visited.
### Arabic first: what you type is found (2026-11-19)

* **Mentions, channels and roles in the composer** are offered however the name is typed: «احمد» offers «أحمد», «مصطفي» offers «مصطفى», «كريم» offers a name written on a Persian keyboard («کریم»), and the list no longer closes when a vowel mark is typed («هُد»). Latin text keeps its matching as before.
* **Every list filter** (friends, server members, bans, invite and group pickers, forward targets, gift and move pickers, the phone's channel and conversation filters, search filters, slash commands) compares names the same way: any form of alef, ta marbuta or ha, alef maqsura or ya, with or without vowel marks and tatweel, Arabic-Indic or Latin digits, with or without «ال». One helper: `components/common/lib/arabicFold.ts`. Nothing stored changes.
* **Names sort by the app's language**, not the browser's, and numbers in names count as numbers («قناة 2» before «قناة 10»).
* **A link that ends in Arabic** is drawn in one piece, left to right, inside an Arabic sentence.
* **Initials of an Arabic name** no longer join into a word: «مكتبة الأصدقاء» shows «م أ» (the article «ال» is skipped), not «ما».
* **A refused username says what a username may hold** (letters, digits, `_ . -`; no spaces, no vowel marks).
### When someone joins: roles for everyone and a welcome message (2026-11-19)

* **Server settings › Joining › When someone joins.** Pick up to five roles that everyone gets the moment they become a member, whichever way they came in (an invite, Discover, an approved request). Bots get none. A role that can manage the server or moderate shows a warning and needs a second yes before Save.
* **Welcome message:** off by default. Choose a channel and write the text; buttons add the member's mention, the server's name and a channel as a real link. A channel typed as `#name` is pointed out as plain text. A preview shows the message as a new member will see it.
* The server's welcome is posted by Zrzur as a system line, and its mention and channel link work (text system messages are now drawn as Markdown).

### Joining from an invite link (2026-11-19)

* **An invite link opens the server's own page**, for everyone, signed in or not: banner, picture, name, member count, description and who invited. Before, a person without an account got the log-in form with nothing about the server.
* **One button joins.** Signed in, it lands in the invite's channel with the message box on screen (phones showed the channel list first). A server that asks before letting people in takes a request and says so.
* **Without an account, the button opens three fields in place** (name, email, month and year of birth) when the server offers the short join path (`features.join_by_link`). The person is in the conversation at once; the confirmation email also sets the password. A strip across the app says by when to confirm. Where the server does not offer it, the usual sign-up opens and the person comes back to the invite afterwards.
* **The invite is remembered across logging in**, on the device, for a day. It was lost between the username and age steps.
* **A link that has ended says so**, as does one of a server that paused invites, with a way on. A lost connection is not blamed on the link.
* **Link previews:** `packages/public-pages` gains `SITE=invite`, which fills the head of `/invite/{code}` with the server's name, picture, description and a rounded member count for other apps' previews. Never the inviter, never a message. Invite pages carry `noindex`.
* The page of a server's custom link does not say "invited by".
### Save data (2026-11-19)

* **A new setting, Settings > Save data,** for weak or metered internet. It is off until you turn it on and is kept on the device, so a phone on mobile data and a computer on a home line can differ.
* **Pictures** show as a small preview (up to 480 px, a few kilobytes) with the full size on a chip; one tap loads the picture. This needs a file server that makes small previews (it says so in its greeting). On an older one, a large picture waits for a tap behind a placeholder with its size, and pictures up to 150 KB load as usual.
* **GIFs and videos** neither load nor play until tapped; a GIF shows its first frame with a play mark where small previews are made. Sound and video players fetch nothing before Play.
* **Link previews** show their text; their pictures wait for a tap.
* **Avatars, server icons and banners** never load as the animated original, and come small (96 px, banners 640 px) where small previews are made; custom emoji come small and still there too. Animated decorations, nameplates and profile effects stay still.
* **Nothing is downloaded ahead** for screens that were not opened.
* **Calls:** your voice is sent at 24 kbps instead of 64, and other people's cameras and screen shares wait for a tap ("Show camera", "Show screen"). Music mode keeps its own rate.
* **Offered once, never forced:** a device whose own data saver is on, or whose connection the browser rates as 2G, gets one short message with a "Turn on" button. Closing it is a no; it is not shown again.
* Not in this round: small previews of the pictures of link previews (the link proxy passes a site's file through unchanged), so those wait for a tap.
### Events: tickets, calendar, sharing, reminders (26.1.0-beta.5, 2026-11-19)

* **Every event is a ticket:** a stub with the day and the date, your answer stamped on it; the event that is happening is a green ticket with Join.
* **Calendar:** a month and a week view in a server's events and in My events, days in the reading direction, the week starting where your language starts it; a day's tickets under the grid. Phones show the days as numbers with a mark per event.
* **Search and places:** words in the title or the description, and voice, text or elsewhere, on every list.
* **Ready starts:** game night, tournament, watch party, questions, hangout fill the new-event form; a small ticket at the top shows how it will look.
* **Reminders:** an organiser picks up to three (a quarter of an hour, an hour, a day, a week before; a new event starts with a day and a quarter of an hour). Each person can switch the reminders of one event off on its page, and kinds of notices off for every event in Settings > Notifications > Events.
* **Sharing:** organisers make a short link (`/e/<name>-<code>`) with a name of their choice, and may open it to people outside the server (title, time and server only). Events for invited people get invitation links with a number of uses and an end. A link opens a page of its own, also for people who are not signed in.
* **Add to my calendar** saves the event as a calendar file; a repeating event keeps its local time.
* **Phones:** the way back in the header, tabs as one row of chips, the organiser's tools as one box of rows.

### Zrzur without a connection (2026-11-18)

* **The app opens offline** after one visit with a connection: the worker keeps the page of its build and uses it only when the network gives no answer (the network is always asked first, so a release is never served from the device while the server can be reached).
* **Saved conversations and messages can be read offline:** the servers, conversations and members of the last connection and the latest 50 messages of the 30 channels opened last are kept on the device, encrypted (AES-GCM under a key that cannot be read out), one store per account. When the connection is back, what changed meanwhile is corrected without reloading.
* **Messages written offline wait and send themselves** when the connection returns, in order. A message keeps one key for life, so a retry can never post it twice; a message the server refuses stays, marked, until you decide.
* **Pictures that cannot load offline** show a quiet placeholder of their own size instead of a broken mark, and load again by themselves.
* **Logging out removes** what the account kept on the device: saved conversations and messages, drafts and waiting messages. Signing in as someone else does the same for the account before.
* The worker still keeps no answer of the API and no session; a test checks it.
* Not kept in this round: attached files of a waiting message across a restart, and people's uploaded pictures.

### The app no longer reloads by itself (2026-11-18)

* A part of the app that failed to download (a phone's network dropping one request) reloaded the whole page: opening channel details, a settings page or anything else that loads on first use could look like a refresh. The page now reloads only when the server really has a newer release; otherwise the download is tried three times and the part that asked for it tries again or stays as it was.
* More of the parts used on a device are kept on it (400 files, was 150), so they are not downloaded again.
* Phones: the one-time notice about usernames leaves by itself after 12 seconds; it lay over the lower rows of lists and menus until closed.

### Owner's review before Beta 4 (2026-11-17)

* **One box look on desktop:** every box in user settings, server settings and the lobby has the settings card's border, corner and fill (sessions, support, feedback, connected apps, the account card, insights, the Discover box, the lobby's cards).
* **Nothing shown twice:** the channel list no longer has a second "Rules" row above the rules channel.
* **Category tools** (settings, add a channel) sit side by side and show when the pointer is on the category's row.
* **Typing a ticket kind's name** no longer throws the cursor out of the field after each letter.
* **System notes** (a ticket's first line) have a quieter mark that sits next to the text.
* **"Open a ticket" dialog:** the kinds are one list of choices in a card, with a title above it.
* **Phones:** one compact line on top of the channel list, no Discover button in the rail, rounded chosen channel row, every sheet and dialog rises from the bottom, a slim call line instead of the computer's call card, the channel details screen with tabs that scroll to their end and one empty state in the middle.

### Soundboard no longer blanks the app (2026-11-17)

* Opening the soundboard in a call put the whole app back on its loading screen until the sounds had loaded, which looked like a refresh. The sounds (and the stage controls) now wait inside their own space; everything else stays on screen.

### Temporary voice rooms and tickets (2026-11-17)

* **Room maker:** a voice channel can be switched to "Room maker" in its settings. Whoever joins it gets a voice room of their own next to it, named after them; they can rename it, set its user limit and remove it. The room goes when everyone has left.
* **Tickets:** switched on under Server settings, Overview, Tickets (category, the roles that answer, a first message). Members then find "Open a ticket" in the server's menu, under a name the server can set itself; it opens a private channel with the staff. A ticket's actions (take, save the conversation, close, reopen, delete) are behind one button in the channel header, and in the More sheet on phones. Whoever manages channels can delete a closed ticket for good.
* **Room controls:** the member a room was made for locks it, hides it, lets people in by name and hands it over, from a button on the call card (a line above the call bar on phones); the panel opens above the card and wears its look. A room maker can name its rooms ("Room of {name}"). When the room's member leaves, the room goes to whoever has been in it longest.
* **Ticket kinds, taking and a board:** a server can offer up to five kinds of ticket, each answered by roles of its own; the member picks one and writes a few words. The staff take a ticket ("Take ticket"), anyone in it can save the conversation as a text file. Server settings list the tickets you can see with their state and who took them.
* The ticket icon is Zrzur's own drawing.
* English, Arabic, German, French, Spanish, Russian and Chinese.

### Phones: one look for groups of rows (design pack, 2026-11-17)

* **You page on phones** follows the settings list: the profile on top without a frame, then filled groups of rows with bare icons and the value at the end of the row. Status is one row that opens its four choices under it; Friends shows the count; Settings is one row that opens the settings list. The statuses as four buttons, the About panel and the eight settings rows are gone from the phone page (wider screens keep theirs).
* **Every phone screen wears the colours of the settings list:** the page is the frame colour, every box (card, field, message box, group of rows) is one fill a step above it, a sheet is a hair above the page. One block in `styles.css` for screens up to 600 px; wider screens keep their colours.
* **Designs on phones:** every card is the width of the page, one under the other (two sizes side by side left a single small card with a hole beside it).
* **Notifications on phones:** the rows under each day are one filled group with a hairline between them.
* **Friends on phones:** the tabs are chips, people are one filled group with no frame, and the two actions of a row are bare icons with a 44 px target (they were ringed circles).
* **Settings pages on phones** sit on the same surface as the list they open from, and their groups are filled cards with no frame.

### Phones: page by page (2026-11-17)

* **Search on a phone:** no "Search results" title over a page with no results yet (the search field is the top row); "where" and "sort" are full-width rows of equal choices; before anything is typed the help is one line and the filters one card of rows on the page's own edge (it was a centred notice with a narrow column of examples).
* **A profile fills its sheet:** the banner runs to the sheet's edges and takes its corners, with the handle over it (it sat as a box inside the sheet).
* **Notifications:** a channel's name keeps its own direction in an Arabic line ("#Announcements" came out as "Announcements#").
* **Emoji picker on a touch screen:** the tip says "hold", not "right-click (or hold)".

### Phones: sheets in groups, and no Home page (2026-11-17)

* **Every sheet that opens from the bottom shows its rows in groups:** the rows of a group share one card with a hairline between them, and there is room between two groups. One rule for the message, server, channel and person sheets (it was one long flat list).
* **Message sheet:** six reactions and the picker in a row at the top, one tap each; then Reply, Forward, Copy and Delete as the four large buttons (Forward takes the place of React, which is the row above now).
* **Server sheet:** starts with the server (picture, name, members) and Invite, Server info and Settings as large buttons; the rest follows in groups.
* **Settings lists on phones** (your settings, a server's, a channel's): the rows of a section are one card, each row ends in an arrow, and no row is lit as "the open one" on a screen that is only the list.
* **A voice room opens as a sheet over the channel list:** who is in it, the microphone on or off, and Join. A press on a room used to join at once and leave the list.
* **The top edge of a sheet is clean.** A line along the top only thinned out to nothing round the corners; it is gone, both kinds of sheet (menus and dialogs) have the same 20 px corners, and the menus' sheet sits one step above the page like the dialogs' (it had the page's own colour).
* **Rows in a sheet and in a settings list are full-strength text** with the icon one step quieter (grey text on a grey card looked washed out).
* **Secondary text is one clear step above muted text** (dark themes: `#B6BACD`, was `#A1A5B8`, three points of lightness above muted and one level to the eye). This one reaches every screen, desktop too; muted text is unchanged.
* **Settings pages on phones: a select or a slider takes the whole width of its row** (it kept the 40 % of the screen it has in a wide window: a half-width select and a 120 px slider under a full-width title).
* **No Home page on phones.** The logo opens Messages, the app opens on the lists, and a swipe there no longer uncovers a page. What Home holds is one press away: servers on the rail, settings and designs under You. Wider screens keep Home.

### Phones: the details (owner review, 2026-11-17)

* **A press on a conversation always opens it.** When the system took a swipe over (its own Back gesture from the screen edge, a call coming in), no end of the touch reached the app and the slide between the lists and the page stayed held: the next press moved the address and the conversation stayed off screen until another swipe. The slide now lets go of such a touch, and a press made while it is still settling is carried out, not dropped.
* **Back from a conversation returns to the list of conversations** (it showed the Home page, which shares the list's address). In an installed app this is the only Back there is.
* **The logo opens the Home page** on phones; the Messages tab keeps the list of conversations. The tab bar stays under the Home page too.
* **Nothing stays lit after a touch.** Every `:hover` style now applies only where hovering exists (a build step, `scripts/postcssHoverOnly.cjs`, for hand-written `:hover`; `_hover` already did). On touch screens the row under the finger looked selected when a sheet opened (the message sheet showed "Start thread" in another colour), and buttons kept their hover colour after a press.
* **Lifting the finger of a long press no longer presses the row that appeared under it** (the message sheet could open "Start thread" by itself).
* **One look for "this one is on".** The chosen filter of Notifications was a white pill and the speaker button of a call a white tile, two more ways of saying what the chosen status and the chosen Friends tab say by being raised. Both are now the raised look; "you hear nothing" in a call uses the tint the call's own controls use for "off".
* **Leaving a call from the list side is a tile like the buttons next to it** (camera, screen, sounds), in the danger tint; it was a bare icon beside three tiles.
* **You page on phones:** the four statuses are two by two, all in view (one row cut "Online" off in German); Friends, Designs, Saved notes and Feather are rows with their one-line hint (the small tiles cut "Saved notes" short); and a new **Settings** group lists My account, Appearance, Notifications, Voice, Language, Sessions, Connections and All settings, each opening the settings on that page.
* **Server on a phone:** the member count has room above it (it sat 4 px under the header line).
* **"New unreads" in the channel list** is 44 px tall on phones (was 24) and uses the brand's own colours (mentions in the mention colour).
* **Server information:** Close is no longer the filled button; an information sheet has no main action.

### Phones: faster replies, and calls that fit the hand (2026-11-17)

* **Pull a message sideways to reply.** Away from the menu side (left in English, right in Arabic): the row follows the finger, an arrow fills, and letting go starts the reply with the message box ready. A short pull or a scroll does nothing; the other direction still slides the menu in.
* **The message sheet starts with what you do most:** Reply, React, Copy and Delete as four large buttons at the top of the long-press sheet. Delete used to be the eleventh row. It still asks before deleting.
* **Drag a call down to put it aside.** Anywhere on the call screen (the top row, a person's tile): the call goes on and the lists come back, as with the arrow.
* **Many people in a call:** the first rows could end up above the top edge where no scroll reached; the tiles now start at the top and scroll. Two people get two tiles of the same size. A camera fills its tile; a shared screen keeps its bars.
* **A call in a direct message or group:** people sit side by side in the strip over the conversation (the second person was cut off behind the buttons).
* **An incoming call on a phone:** the card sits under the status bar, the caller's name on its own row, and Decline, Video and Accept are three wide 48 px buttons.
* **No screen-share button where the browser cannot share** (phone browsers): it only showed an error. You still watch what others share.
* **Scrolling the list of rooms no longer drags a room away.** On a tablet, and on a phone whose browser is set to "desktop site", the finger that scrolls the channel list picked a channel up and could drop it somewhere else, changing the server's order. Reordering by dragging is now off wherever a finger is the main input (it was already off on phones in their normal mode).

### Install Zrzur on your phone (2026-11-17)

* **Install sheet.** On an Android phone, from the second visit, a sheet offers to install Zrzur; **Install** opens the browser's own install window. On iPhone and iPad it shows the three steps (Share, Add to Home Screen, Add). It shows once; closed, it stays away for 30 days. **Install the app** stays on the You page. Nothing shows inside the installed app or on a computer.
* **A new version never reloads the page by itself.** It used to, also in the middle of a message or a call. A page opened before the release now shows **Update** (a row above the tab bar on phones, the button in the top bar elsewhere; never during a call); a page opened after it takes the new version quietly.
* **Opened with no connection:** the installed app shows its own page, in the app's language, and opens by itself when the connection is back, instead of the browser's error page. No page, message or account data is kept on the device for this: the app is always loaded from the network.
* **Home screen:** the iPhone icon has a solid background (iOS painted black behind the transparent one), launch images for iPhone and iPad, a maskable icon at both sizes, and shortcuts to Messages, Discover and You on the icon's long-press menu.
* **Name:** the app is installed as زرزور when the app's language is Arabic and as Zrzur otherwise; Zrzur Beta installs under its own name. Both manifests describe the same app (`id`), so changing language never makes a second one.
* The service worker keeps scripts, styles and fonts only (it used to keep the app icons and the manifest too).
* **Phones: the tab bar stays under Discover and You.** Discover had no way back but a swipe, and an installed app has no browser Back button.
* **320 px phones:** the channel and conversation list no longer runs 12 px past the screen edge (its dates and buttons were cut), and a direct message keeps its name in the header (the video call moves into More there).
* **Sign-in on a 320 px phone in German:** the page was as wide as its longest row (the footer links) and the form ran 36 px past the right edge, hiding the theme button and "show password". The page is now exactly as wide as the screen and the footer links wrap.
* **Friends on a tablet (601 to 840 px):** the filters had shrunk to nothing and "Add friend" ran past the screen edge; the filters and the search take their own rows there, as on phones.
* **Tap targets:** accent colour swatches are 24 px (44 px on phones, were 22), the Emoji / GIF switch and emoji cells are 44 px on touch screens. The Beta badge text is 11 px (was 10).
* The message list can be reached with Tab and scrolled with the keyboard. A select in a settings row is named by the row's title and the value it shows (it was the title alone).
* Fixed: a thread's header showed garbled characters instead of the "›" between the channel and the thread.

### Design pack (2026-11-16)

* **250 new designs by Zrzur**, free for everyone: 125 avatar decorations, 67 nameplates and 58 profile effects, in 76 sets. Pixel art for games (arcade, quest, racing, a sunset coast, an arcade hall, a handheld console and more), nature and seasons, the Levant, rank emblems and a game HUD, ears, headphones and crowns, and pixel sets about Syria: the flag, Damascus and its sword, the Ghouta, Aleppo, Hama, Palmyra and the Syrian table. Every name is in English, Arabic and German.
* All drawn for Zrzur in code; nothing is taken from another app, game or brand. The Zrzur mark in "Zrzur in Pixels" is sampled from the mark itself, not redrawn.
* Decorations and nameplates are small files fetched only when they are on screen; they move only on hover or in a preview, and never with reduced motion. The effects' code loads only when an effect plays. Every effect passes the same flash, cover and solidness tests as the first thirty.
* **Designs wall:** drawn nameplates now come before the flags, which used to push them nine pages down.
* **Effect picker:** a still picture is drawn only when it comes near the screen; the picker holds over a hundred now.
* Fixed: the translation script stopped once the Arabic catalog passed 1 MB.
### Category settings (2026-11-15)

* **A category has its own settings**, like a channel: **Overview** (name, a one-line note shown when you point at the category, and the channels inside with whether each follows the category) and **Permissions** (who can see it, then every permission for everyone and per role, in the editor channels use).
* **Private category:** one switch hides the category from everyone except the roles you let in. People outside it no longer see its name in the channel list; a lock marks it for people who can.
* **Where it opens:** the gear on the category in the channel list, the category's menu, **Server settings › Channels**, and **Ctrl+Shift+E** with the category selected (listed in Ctrl+/).
* Channels with their own permissions can be made to follow the category again, one by one or all at once. A private category says which of its channels are still open to everyone.
* Deleting a category says what happens: its channels stay and the same people keep seeing them.
* One wording: a channel "follows" its category (was "synced with").
* The separate "Rename category" and "Edit permissions" dialogs are gone; both live in the category's settings.
* Fixed: `scripts/zrzur-translations.mjs` stopped with `ENOBUFS` once a catalog passed 1 MB.
### Installed app on iPhone: the screen is used to its bottom edge (2026-11-16)

* iOS 26 lays an app installed from the Home Screen out in a box that stops short of the bottom by the height of the status bar. The tab bar, sheets, dialogs and notices ended that much too high with a dead band below, and the message box sat above the keyboard with a gap. The app now measures the missing height and reaches the real bottom edge; the correction is 0 wherever the layout is already right.

### Creator Studio, rebuilt (2026-11-15)

* **Studio home** (`/designs/studio`): a small head instead of the big title, one **New design** button, a strip of numbers (published, in review, drafts, people wearing your designs, your design limit), what waits for you on top with the reviewer's note, a tab for every state (drafts, in review, needs you, published, withdrawn), search and a type filter, and one list.
* **New design in six steps:** type, file, preview and fit, details, rights, send. Each type shows what its file needs (size, format, weight, animation, safe area). A wrong file is refused in plain words before anything is uploaded.
* **Live preview:** the design on a profile card, in the member list, on a chat message and at every avatar size, on dark and light, with guide marks. A **file check** list says what is fine and what to fix (shape, transparent background, art over the face, an effect that does not move).
* **Fit:** scale and move a still image in its frame; it is uploaded at the frame's size.
* **Rights for every design**, not only effects: own work or licensed, parts by others (source and licence), parts made with AI tools, and the Creator Terms in force. Nothing is ticked for you.
* **A page per design** (`/designs/studio/{id}`): its state, the reviewer's note, its whole history, numbers, what you declared, and what you can do: make a new version, publish, withdraw, take a withdrawn design back as a draft, download your copy, delete for good.
* Shortcuts, listed under Creator Studio in the shortcuts screen: **N** new design, **F** search your designs, **G** guide marks, **D** dark or light, **Ctrl/Cmd+Enter** next step or send.
* The "Profile effect" type is offered only when the server takes effects.
* Fixed: replacing the image kept showing the first one in the preview. Fixed: a withdrawn design disappeared from the studio and could be neither published again nor deleted. Fixed: the name stayed that of the first file picked.
* A design that Zrzur staff withdrew says so, with the reason and where to appeal (Settings, Reports & standing), and offers no "take back": that button is only for a design you withdrew yourself.
* The confirmation follows the Creator Terms by type: an effect shows no real person; a decoration or nameplate shows none without their consent. Asked again, "I made it myself" is never answered for you.
* The live preview (`studio/LivePreview.tsx`) takes any image address, so other pages can show a design the same way.

### Calls ring (2026-11-15)

* **Incoming call:** a DM or group call now rings the other people wherever they are in the app: a card at the top with who is calling, **Decline**, **Accept with video** and **Accept** (Ctrl/Cmd+Shift+Enter and Ctrl/Cmd+Shift+Backspace, listed under Calls in the shortcuts screen), and the incoming ringtone. When the app is in the background, a system notification as well (the same one the web push replaces), and the desktop app flashes its taskbar button.
* **Caller:** the outgoing tone plays while people are rung. When everyone declines, or nobody answers within 45 seconds, the call ends and says so ("Lina declined the call.", "Lina didn't answer.").
* **Missed call:** a call nobody else joined shows "Missed call from Lina" in the conversation (the caller reads "Nobody answered your call").
* **DM header:** the call button says **Start a call** or **Join the call** (it said "Join the voice channel" in DMs), and DMs and groups get **Start a video call**.
* Screen readers name the muted and deafened icons in voice lists.
* Fixed: muting or deafening yourself was never shown to people looking at the voice channel from outside the call (the voice server does not report it). The app now tells the server (`PATCH /channels/{id}/voice_state`); the push-to-talk key is not a mute.

### Calls: faster and lighter (2026-11-15)

* Joining asks for the call token while the voice part of the app loads, and opens the microphone while the connection is made: one wait instead of three in a row.
* One connection to the voice server instead of two (`singlePeerConnection`, the voice server runs LiveKit 1.13).
* Video and screen shares are received at the size they are shown, and not at all while hidden; senders stop encoding sizes nobody watches (`adaptiveStream`, `dynacast`). Less bandwidth, CPU and battery in camera and screen share calls.
* Closing the screen share picker without choosing is no longer reported as an error.
* Fixed: hanging up while the voice filters or a microphone restart were starting left an unhandled "replaceTrack … peer connection is closed" error.
* Fixed: hanging up right after joining could throw "Failed to construct 'AudioWorkletNode'" (the noise filter was made on an audio context that had closed). Nothing is built on a closed context, and a noise filter that cannot be made leaves the microphone working without it.

### Soundboard: no page reload during a call (2026-11-15)

* A part of the app that fails to load during a call no longer reloads the page (the stale-build reload dropped the call; the owner saw it on Soundboard). It is tried once more, and if it still fails the sounds say so in place ("The sounds could not load…") and the call goes on. Outside calls the stale-build reload works as before.
* **Ctrl/Cmd+Shift+6** (Cmd+Ctrl+S on a Mac) opens and closes the soundboard during a server call; listed under Calls in the shortcuts screen, changeable there, reserved from plugins.

### Lobby: the server's description has its own box (2026-11-15)

* **"About this server" in the side column.** A server's description no longer sits under its name in the lobby's header as one raw block. It has a box of its own beside the page, above "Live now" and "New this week", formatted like on the server's Discover page: bold text, lists and links. A long description shows its first lines with "Show more".
* **The header keeps the name, the counts and the buttons.** A tagline set in Server settings, Lobby still shows under the name.

### Linked accounts: the consent names the US transfer (2026-11-15)

* **Consent cards** for Steam, Twitch, GitHub and Battle.net say, under "Keep in mind", that the company is in the United States and what that means for your data (GitHub leaves that sentence out; it is under the EU–US Data Privacy Framework), and that what you play or post can say something about your beliefs, health or sexuality. The box now reads "I agree that Zrzur copies this … and exchanges this data with {name} in the United States."
* **Asked once:** a link made before shows an "Updated consent" card in Settings. Twitch stays off your profile until you agree; GitHub and Steam Refresh show the card instead of reading the service; Battle.net shows it at the next **Confirm on Battle.net**. Steam links keep what they showed before.
* **Sign-in page that never opens:** if the page is still here 4 seconds after "Continue to …" or "Confirm on Battle.net" (desktop 26.1.0-beta1 blocks outside sites), the button comes back and the card says the sign-in page did not open, with a link to zrzur.com/download. Before, the button stayed off with no message.

### Invite and bot links show their card (2026-11-15)

* **Chat:** a message that is just a Zrzur invite link shows the server card with **Join**, and a bot link shows the bot card with **Add bot**, in every form the app hands out: `zrzur.cc/{code}`, custom server links, `zrzur.cc/b/{bot}`, and `/invite/{code}` or `/bot/{bot}` on the app. Inside a sentence the link opens the invite or the bot in the app, without the external-link warning. Lookalike hosts stay normal links.
* The website preview of these links (the app's page with the generic site description) is no longer shown, also on older messages.
* **Invite card:** an expired or unknown code says so in plain words; a server you are already in says "You're a member" and opens with **Open server**.
* A pasted link is no longer a link inside a link, so **Join** and **Add bot** on a card no longer also leave the chat.

### Designs open faster (2026-11-15)

* **Designs site:** the page asks for its own files with the first one, no longer the chat app's; its first designs and the server's settings are asked for at once, not after the language file. The loading screen no longer shows before the page.
* **Designs in the app:** Creator Studio, the review queue and the creators list download when opened; the wall waits for the first page from the server and is drawn once, a screenful at a time, instead of twice.
* **Phones:** the app no longer lays out the whole page while it starts (the side menu read the window width too early); fonts ask for all their weights at once.

### Profile, redesigned (2026-11-14)

* **Profile card:** 360 px wide with a close button; it ends with the message box and **View full profile**. Add friend sits on the banner's edge. About me ends at four whole lines.
* **Interests:** what a linked account shows is one panel: Steam name, games and hours, **View**, the most played games with pictures and hours. **Show more** opens two rows of the latest achievements. More linked services join as tabs above the panel.
* **Full profile:** 460 px wide. **Message** is its main button; badges sit on a row under the handle; every role shows under "Roles in <server>"; it ends with a message box and the user ID (one press copies it).
* **Games dialog:** bordered game cards with an achievements bar, achievement rows with even padding, and English names cut at their end in Arabic.
* Spacing follows the 4 px grid; text keeps 12 px from the edge of its chip, tile or panel; chosen profile colours tint the Interests panel too.

### Steam details on profiles (2026-11-14)

* **Profile card:** the Games section shows game icons, the three most played games with "Show all", the latest achievements as small icons, and a credit line. **View** opens a dialog with game pictures, hours and achievement counts, and the latest achievements with their description, game and day, filtered by game.
* **Settings → Connections:** game icons in the preview list, **Open preview** shows exactly what others will see, and people who linked before see a short "New on your Steam card" question before any new detail shows.
* Steam's pictures load only through Zrzur's media proxy; every Steam link opens through the link warning.

### Steam on your profile (2026-11-14)

* **Settings → Connections:** Connect Steam signs you in on Steam's own page, after a consent step that says what is copied and who sees it. You get a preview first; nothing shows until you switch it on, and any game can be unticked. Refresh and Disconnect are one press each.
* **Profiles:** a Games section with the Steam name, game count, hours played and the most played games with their achievements. A private Steam account shows one plain line. Everything comes from Zrzur's copy; viewers' browsers never contact Steam.

### Players from other sites stand on their own (2026-11-14)

* **More sites play in place:** Vimeo, TikTok, Instagram, Deezer, Dailymotion, Apple Podcasts, Kick, Mixcloud and Tidal links show their own player, after the same "Load" question as the others (one answer per site). The app loads them only from those sites' player addresses.
* **Spotify, Apple Music, YouTube, SoundCloud, Bandcamp, Twitch and Streamable links** show the site's own player alone, without our link card (site name, title, description, picture) around it. Before it loads, the card that asks to load it names the site and the title.

### macOS: the logo clear of the window buttons (2026-11-14)

* **Desktop app on macOS:** the Zrzur logo in the top bar starts after the red, yellow and green window buttons instead of under them.

### Short links for bots (2026-11-14)

* **A bot's add link is short:** `zrzur.cc/b/<bot id>` in the bot's settings and in the Developer Portal, the way server invites use `zrzur.cc/<code>`. The permissions chosen in the Developer Portal ride along. Old `app.zrzur.com/bot/<id>` links keep working.

### Official bots are called official everywhere (2026-11-14)

* **The "Official bot" label** shows in the member list, the server's member, app and webhook settings, the audit log and on replies only you can see. It used to show only on messages and the profile card; the other places said "Bot".
* **An official bot's profile** says "Run by the Zrzur team." in About this bot, instead of "Not verified by Zrzur".

### Developer documentation: second correctness pass, on the live site

* **Footer of the public sites (Discover, Designs, Developers):** the Impressum link pointed to an address that does not exist (404); it opens the imprint now, and the legal links open the website in the reader's language.
* **developers.zrzur.com:** links to the overview name the front page itself instead of an address that redirects; code reads left to right everywhere in the Arabic pages, also in the generated reference; every page has a description of its own, and no two pages share a title.
* **Corrected pages (en, ar, de):** Running in production said there is no resume; a command used while the bot is offline is refused at once (`ApplicationOffline`), not after 3 seconds; a thread's first message can carry components (Components page); members with Administrator; the `sounds` upload tag; people under 18 cannot be messaged first by a bot, and opening a restricted DM answers `403`; the Commands tab of the Developer Portal; the owner-name switch; a server's own command rules; removing link previews; a message carries no language. Permission names inside Arabic and German text use the app's own names.
* **`@zrzur/sdk` is on npm (2.0.0, 2026-11-14).** Every page that said the library could not be installed now gives `npm install @zrzur/sdk` (Node 22.3 or newer) and links the package. "Start your bot" and "Hello World" lead with the library; "Without a library" stays its own page. `@zrzur/bot` is named as not published and not installable.
* **SDK page:** the full list of the library's methods (servers, threads, forums, invites, connection).
* **Reference** regenerated from the released backend (`553e6029`) and the OpenAPI document api.zrzur.com serves: one more endpoint, `DELETE /channels/{target}/messages/{msg}/embeds`.
* **Checks:** `examples-check.mjs snippets` runs the code written inside the pages as written (12 JavaScript blocks, the Python bot, command and component JSON, 21 curl commands).

### Delete buttons are red; the X on a link preview (2026-11-14)

* **Buttons that delete or remove are a plain red** everywhere, instead of a muted rose that did not read as a warning.
* **The X on a link preview** sits in the preview's own corner and is a quiet grey control. It used to float beside the preview in a pink circle.

### Desktop app: screen share picker, Desktop settings, signing out in a call (2026-11-13)

* **Share your screen** (desktop app) is a new window: Screens and Windows are two tabs of preview pictures with the app's icon and name, one is always chosen, a double click or Enter starts, the arrow keys move. Screens are named in your language ("Entire screen", "Screen 2") instead of the system's own name. A window whose icon or picture the system cannot read shows a plain symbol, never a broken image. A single quality is said as text instead of a bar with one button; several are a menu.
* **Signing out ends the call.** A call used to stay connected after signing out (or after the session ended on another device), with its card still floating over the sign-in page.
* **Desktop settings** have titled groups and plain wording, say which settings change after a restart and offer "Restart now", and no longer show the Discord presence switch, which did nothing.

### Keys that work in games (2026-11-13)

* **Push to talk works while you play.** In the desktop app your push-to-talk key is heard while a game or any other app is in front, as a real hold: the microphone opens when the key goes down and closes when it goes up. The game still gets the key. No setup is needed; the old Ctrl+Shift toggle is used only where the desktop app cannot listen.
* **More keys for calls, in any app:** push to mute (hold), mute or unmute, deafen or undeafen. A bind can be a key, a combination, a modifier alone or a mouse side button. All are listed in the shortcuts screen (Ctrl+/).
* **Release delay** for push to talk (default 0.2 s), so the end of a word is not cut off; also in the browser.
* **Voice settings** show whether keys work in games right now, say in one line what is listened for (only your keys, nothing recorded or sent, only during a call), and have a test that shows a key being heard while another window is in front.
* **In the browser** the settings say plainly that keys work only while the Zrzur tab is active, and point to the desktop app.

### Badges beside the name (2026-11-13)

* **Profile card and full profile:** badges sit right after the name. The small card shows the three most important ones; the full profile shows all of them, on a second line where they don't fit beside the name. The box of badges under the username is gone.

### Discover server page (2026-11-13)

* **A side column holds the facts.** On a server's Discover page one frame beside the text holds the Join button with a line saying who may join, the invite link in a field with Copy inside it, and "Server details": online now, members, category, language and the tags. The row of fact boxes in the middle of the page is gone. On phones the frame comes right after the description. A bot's dialog shows its facts and tags the same way, above what the bot may do.
* **No link box (2026-11-15).** The field with the server's link and its Copy button is gone from the side column of a server's Discover page. The column holds the Join button, "Server details" with the tags, and "Report server".
* **Less on the page (2026-11-14).** The breadcrumb bar over the banner and the "Before you join" note with its "Discover rules" link are gone from a server's page. The main column holds the name, the description and similar communities; everything else is in the side column.
* **No report flag on cards (2026-11-14).** Discover cards end with the member count and one button. Reporting stays where the listing is read: "Report server" at the foot of the side column on a server's page, "Report" in a bot's dialog. Signed in, it opens the report dialog; without an account it leads to the public report form.
* **Descriptions are formatted.** A server's or bot's description on its Discover page shows bold text, lists and links the way the server info panel does (it showed the raw `**` and `-` marks). Cards, link previews and search results show the same text as plain words.
* **The link shown is the invite link.** A server with a custom link shows and copies that link (`zrzur.cc/<name>`), labelled "Invite link"; it showed the Discover page's own address under the bare word "Link". A server without one shows "Discover page". The address is never cut. (Removed again on 2026-11-15, see above.)
* **Members** see only "Go to server"; the "You're a member" notice is gone.
* **The official server** carries the official mark on its card, in the dialog and beside its name on the page (the card drew the verified seal).

### Message history: older and newer messages, and the way back to the present (2026-11-13)

* **Older messages are there before you reach them.** The next page is asked for while two screens of messages are still left, in both directions, so the grey placeholder rows no longer come on screen at a normal scrolling pace (they filled up to two thirds of the list on every page before).
* **On a phone, older messages load while you keep scrolling.** Pages used to wait until the touch scroll had fully stopped, so a reader who kept flicking ran into the placeholders. Older rows are now added under the finger and the scroll continues from where it was.
* **The list keeps as many messages as the screen needs** (five screens and two pages, at least 150), so a tall window with short messages no longer drops rows on one side only to ask for them again.
* **Nothing moves under your eyes.** While you read older messages, the list stays still when a message arrives, is edited or deleted, when a link preview or an image loads late, and when pages are added or dropped around you. One mechanism does this in every browser (it relied on the browser's own, which a phone did not always apply: a new message pushed the text up by its height).
* **"Jump to present" is a button** (keyboard focus, Enter and Space; Esc still jumps from anywhere). It shows as soon as you are more than a screen away from the newest message, not only after 150 messages, says how many messages arrived meanwhile ("3 new messages"), and is hidden whenever the newest message is on screen, so it never lies over it. The jump asks the server once and lands at the bottom in one step.
* **A channel is marked read only when you see its newest message.** It used to be marked read while you were scrolled up, as long as the newest page was loaded.
* **A page that cannot be loaded says so**, with "Try again", in the place where it is missing. It used to ask the server again without pause (about 60 requests a second) and showed placeholders for good. A request without an answer after 20 seconds counts as failed.
* **Links to a message** (a reply, a search result, a pin, a link, "Jump to the beginning") load the page around it once (twice before), show it in the middle of the list (a long message from its start) and mark it. Clicking the same reply again jumps again. Near the newest or the first message the list knows it has reached that end instead of showing placeholders there.
* **After the connection comes back** while you read older messages, nothing moves and the missed messages load as you scroll down; at the bottom the list refreshes without going blank first.
* **Coming back to a channel** where you were reading older messages returns to the same message. A channel kept in the background no longer forgets that it has older messages after 50 new ones arrived.
* **Esc works while the pointer rests on something with a tooltip** (a message's time, an avatar). The tooltip took every Esc press and could not be closed by it, so "jump to the newest message" and the other Esc actions did nothing there.
* "New messages since … / Jump to the beginning" is two buttons with names (jump, dismiss) the keyboard and screen readers reach.
* Inside: the loaded part of a channel's history, the running request, failures and the unseen count have one owner (`components/app/interface/channels/text/history/`: `window.ts`, `reader.ts`, `controller.ts`, with unit tests) and `Messages.tsx` draws its state; `HistoryScroller` replaces `ListView2`.

### Memory over a long session (2026-11-13)

* **The app no longer grows for as long as it is open.** Four things stayed in memory and are released now: every message ever fetched; the message box of every channel visited, with that channel's page; the video and its listeners after every call; and the call's room itself.
* **Less processor use at rest.** The loading placeholder above the messages shimmers only while it is on screen. It used to animate out of sight all the time: about a quarter of a processor core while the app only showed a channel.
* **Messages:** the twelve channels left most recently open again exactly as they were. A channel left longer ago loads again from its newest message. Once more than 1000 messages are in memory, those of other channels are let go after six minutes, unless they are on screen (search results, pins) or in the open mentions box.

### Design audit of the whole app (2026-11-13)

* **Arabic: arrows point the right way.** Direction icons are mirrored in one place only. A second flip beside some components had turned them back: "Back" on sign-up, in settings on phones, in channel search and in category permissions, the chevrons on the lobby and in "Create your server", breadcrumbs on Designs and Discover, the calendar's month arrows, and Forward in the message toolbar (it looked the same as Reply).
* **Arabic: filter words read correctly.** `from:`, `has:` and the other search filters keep their own direction in the suggestion list and in hints (they showed as `:from`). Left and right paddings that ignored the reading direction now follow it: member list titles, mention pills, the search sidebar, the settings sidebar, toasts placed at a side, and the feather fans on Feather and Wings cards.
* **Suggestions while typing** (mentions, emoji, channels) are a floating list like every menu: readable on light themes (it was white on white there), names shorten with "…" instead of being cut off, rows are 44 px on phones.
* **Light themes:** names on a nameplate in the member list are readable (dark ink with a light halo; they were white on white).
* **Sign-up:** a box to tick, "I accept the Terms of Service and the Community Guidelines and have read the Privacy Policy", replaces the sentence that said creating the account accepts them. The form is not sent while the box is empty and says so under it. The "Your email stays private" note that covered the form is gone.
* **Direct messages** show the person's display name in the title bar, the forward list, Home, the server rail and the voice bar (some showed the username).
* **Message menu:** "Select messages" is neutral and sits above the red rows; red stays for what removes something.
* **Create channel:** even spacing, the private switch is a boxed row on the same edges as the fields, and the type tiles are flat with a neutral raised choice.
* **Lobby:** the main button is the flat action colour like every other button (no gradient, no coloured shadow), and the action row lines up with the banner and the cards.
* **Fields:** one focus ring everywhere (select, birth month and form fields matched the text field); the `#` before a channel name is readable while typing.
* **Emoji and GIF picker:** section titles no longer sit on a darker band, 12 px gutters, paddings follow the reading direction.
* **Profile card:** "Zrzur since …" and "in … since …" each stay whole instead of breaking in the middle; section titles are sentence case.
* **Phones:** the status choices on You wrap instead of being cut off at the edge; the Home server row stops at the page gutter; small targets are 44 px (search back, error details, role chips and member actions in server settings, drag handles, Designs category words); the "edit roles" circle is a circle again.
* **Targets on desktop:** switches and sliders are 24 px targets; the role drag handle has a focus ring.
* **Search results:** the scope and sort controls start at the same edge as the title.

### Developer documentation as its own website

* **developers.zrzur.com.** Where `VITE_DOCS_URL` names it, the Bot API documentation is a website of its own: one address per page (`/gateway#resume`), no account, in English, German and Arabic, with the sections of a page listed beside it and links to the page before and after. The server (`npm run docs`, the public-pages server) sends each page with its own title, description, canonical address, the same page in the three languages, structured data and its text as plain HTML, so search engines and readers without JavaScript get the page; `/sitemap.xml` lists all of them. Without `VITE_DOCS_URL`, and in the desktop app, the documentation stays at `/developers/docs` in the app.
* **From the app.** The Developer Portal's Documentation card and help links open the site; `/developers/docs/<page>#<section>` in the web app forwards to the same page and section there.
* **"Start your bot"** is a Markdown page like the others. Lists and numbered steps show their markers again. Search puts an exact match first.

### Developer documentation: corrected against the running API

* **Gateway:** resuming a session is documented as it works (`resumable`, `session_id`, `seq`, `Resume`, `Resumed`, `InvalidSession`, the limits); close code `1013` and the reason of `4014`.
* **Reference regenerated** from the published backend and the gateway's own schema: 29 more endpoints (polls, command rules per server, soundboard, stages, server search, insights), 15 more events, two permissions, seven error types, the new rate-limit buckets. A bot reads its own settings with `GET /bots/{bot_id}`.
* **Corrected:** a thread's first message takes `embeds` and `components`; `GET /channels/{target}` answers `404 NotFound` outside the server; global commands work in a direct message with the bot; poll durations are 1, 4, 8, 24, 72, 168 or 336 hours; bots cannot vote; the SDK needs Node 22.3 and its source is public.
* **Said plainly:** webhooks, polls, forwarding and scheduled events are switched on per installation (`features` in `GET /`), and which of them were off on api.zrzur.com when the pages were checked.
* **Checks:** `scripts/bot-api/check-names.mjs` (every name in `code` exists in the API), `check-languages.mjs` (the three languages carry the same code, links, anchors and numbers), and live checks for resume, threads with a card, polls and commands in a direct message.

### Fixes

* **Copy username** on a profile says "Copied!" only when the browser took the text. When the browser refuses (no clipboard permission), nothing changes and the page no longer throws an error.

### Accessibility

* **Drag handles** (role order, profile extras) are buttons to screen readers: each says what it moves ("Drag to reorder Moderators"). Before, the handle was a plain element with a label, so screen readers had nothing to announce.

### Events and Lobby off by default

* **Deleting a repeating event:** the card offers "Delete this time" and "Delete the whole series", each with its own confirmation and button. Deleting the series ends it (before, Delete wrote the next weekly occurrence and the card looked unchanged). After "Delete this time" a short line under Upcoming says "Deleted. The next one is on <date>." for a few seconds.
* **Events and Lobby** are off in every server. The owner (Manage Server) turns each on in Server settings > Overview > Events and lobby; the switch saves at once and the row appears at the top of everyone's channel list. The Lobby row no longer shows to managers while the lobby is off; the switch on the Lobby design page also saves at once. Events need the platform flag and the server's switch; while a server has them off its events page says "Events are off in this server." (managers get a button to the settings) and Ctrl+Shift+9 does nothing.

### Sound library

- Server settings, Soundboard: a Library tab next to Upload with ready-made sounds (Kenney, CC0). Pick a category, search by name in the page language or in English, listen (one at a time, at your soundboard volume; a file is fetched only when played) and Add under the library name in your language, which you can change first. Sounds the server has show as Added; without Manage Soundboard there is no Add. The tab is its own chunk; the Soundboard page fetches it and the library list as it opens (and again on hover or focus of the tabs if that failed), so the tab opens at once; long lists show 24 sounds at a time. A library the server has not stored yet says to try again in a minute. Strings in en, ar, de, fr, es, ru and zh-Hans.

### Design polish

* **Calls on desktop:** every call button is in the voice card under the channel list (camera, screen and soundboard as icons, mute, deafen and hang up), so the room shows no second row of them and no second "Connected"; notices (reconnected, a device unplugged, rejoin) still show in the room. Phones and full screen keep the room's own bar, which now fits a 375 px screen.
* **Soundboard card:** opens right above the voice card, as wide as it and in its colours; its tiles act like the card's buttons. A server without sounds offers six library sounds to whoever may add them: pressing one adds it and plays it.
* **Sound library:** the listen button is the quiet play triangle of the notification sounds, a speaker while it plays.
* **Add a bot:** two steps. First who the bot is, what adding it allows and the server (or group); then every permission it asks for, each untickable, with whether it is verified, who made it and since when. A group is added from the first step.

* **Soundboard in a call:** a small card right over the call's controls with the sounds as tiles (emoji and name), two rows first and "See all" for the rest; a playing tile is outlined, Escape closes the card.

* **Show more (Discover and Designs):** in the website's way: a dark panel with a soft pink-red glow from its lower edge, a thin pink-red edge and a small patch of the flock's dots fading from one top corner (the reading end, so it flips in Arabic); brighter on hover.

* **Select messages:** no longer a button in the desktop channel header; it starts from a message's own menu (on phones also from the header's More sheet), with a check-box icon instead of the list icon. While selecting, "Select all" picks every loaded message a bulk delete still takes (newest first, at most 100).
* **Event date and time:** the day and the time sit on one line at one height; the pair is named by its heading ("Starts", "Ends") instead of a separate "Time" label.

* **Stage:** someone who may manage the stage takes the floor with Speak; the "Ask to speak" button is only for listeners.

* **Timestamps:** `<t:SECONDS:FORMAT>` in a message shows the moment in the reader's time zone and language with all seven letters (`t` `T` `d` `D` `f` `F` `R`, default `f`); the tooltip gives the full date in words, relative times share one 30 s clock, numbers that are not a real date stay as text, and reply previews render them too.

* **Beta label:** with `VITE_RELEASE_CHANNEL=beta` (runtime, like `VITE_HOST`) a quiet "Beta" label sits under the logo at the top of the server list and in the settings version line; the Home tooltip says "Beta version: some things may still change." A container without the variable is a stable release; a local build without it is a beta.
* **Login:** the three-dot bubble above the sign-in card is gone; it read as an unlabelled box or a stuck loader on phones. The button already shows waiting, done and error.
* **Player embeds:** the click-to-load card no longer repeats the site name and the title shown by the link embed above it; "Privacy policy" is its own target next to Load (44 px on phones), and the card takes the height its words need, so nothing is cut off on a narrow screen.
* **Profile colours:** theme and name colours use a design-system colour well instead of the browser's colour box. A unit test keeps colour, date and time inputs inside the design-system folder.
* **Home:** the greeting is readable on the light theme (it was white on white without a profile colour); "New from creators" uses the same heading as the other Home sections.
* **Discover and Designs:** "All", the footer links and the Designs captions are 44 px targets on phones.

### Features

* **Copy a server setup:** Create server has a new row for people who run a community elsewhere. Paste a server template link from Discord (or the template text), see the categories, channels and roles that will be built and what will not come over, name the server and build it. The result gives an invite link and a short message to post in the old community. Messages, members, bots and emoji do not move, and the dialog says so before and after. Shown only when the server has `features.server_import` on; with `server_import_link` off the dialog asks for the template text. Arabic, English and German.
* **Copy a server setup, the Settings look:** every box in its steps is now the grouped rows of the Settings screens (what comes over and what stays, the counts, the channels under their categories, the roles, what will not come over, the rules switch), with no green text. Back is the plain text button beside the main one, as Cancel is in the other create dialogs.
* **Connected apps:** user settings → Connected apps (was "Authorized apps", which left settings for a full page) lists the apps you let use your account, with their avatar, what each may do in plain words and the day you connected it; "Revoke access" asks once in the row before it acts. Old `/oauth2/authorized` links open this page in settings. Short label in all seven languages. "My account" at the top of the sidebar is marked by the ring around the avatar only, without the side bar the other rows have.
* **Server insights:** Server settings → Insights (Manage Server) shows members, joins and leaves, messages, active members and time in voice as a bar per day for 7, 30 or 90 days, counted in your time zone, plus where joins came from and the busiest channels. Only totals, never who: every count from 1 to 4 but the member total reads "fewer than 5" (joins, leaves, messages, sources, channels, active members, voice time), bots are neither active members nor voice time, and messages count only in channels you can see. Shows the day counting started. The page loads on its own when opened (with its own loading line) and asks once per range; bars use neutral ink, not the action colour. In Arabic the time axis runs right to left, like the text. SDK pin: packages/stoat.js at sdk-js `8e010b7`.

### Brand

* **Poll icon:** polls have their own icon (result bars) in the message box, the poll window and the "poll ended" line; the checklist stays for selecting messages.
* **Poll windows:** the create, end and voters windows no longer show an empty red error box when nothing is wrong.
* **Event delete:** the confirm button uses the danger style instead of a red-and-blue test look.
* **Tab icon:** the app, Discover and Designs use the red Zrzur logo with no background in the browser tab, the same as zrzur.com.

### Performance

* **Designs, one page at a time:** the Designs wall (in the app and on the Designs site) shows 24 designs and the creators list 12 creators; "Show more" adds the next page below without moving the page, waits on the button while the next page loads and ends with one plain line. Before, the wall grew by itself while you scrolled, to 308 tiles and 340 images, and scrolling stuttered. Decoration art now loads lazily and decodes off the main thread.
* **Smaller install:** the app shell the service worker installs is back under its 2,000,000-byte budget (1,996,898). dayjs was bundled twice (the Arabic and British English date files pulled in the ESM copy), the maths parser now loads with KaTeX on the first message with `$$`, and moderators' selection mode loads on first use. A build over budget now names its biggest files.

### Security

* **Page policy:** the web server sends a real Content-Security-Policy, built from the container's addresses and the API root (files, link proxy, events, voice nodes): scripts only from the app (no inline scripts, no eval), connections only to this instance's services, frames only for the embedded media players and hCaptcha, no plugins, no framing by other sites. The open `Access-Control-Allow-Origin: *` is gone. Extra origins: `CSP_CONNECT_EXTRA`, `CSP_FRAME_EXTRA`, `CSP_IMG_EXTRA`; `CSP_API_URL` when the container reaches the API under another address.
* **Noise filter from the app itself:** the RNNoise worklet and its WebAssembly are served from `/assets/rnnoise/` (vendored, `vendor/rnnoise/SOURCES.md`) instead of jsDelivr, so the page policy allows no public CDN. The plugin sandbox's boot script is allowed by its hash; game frames follow `VITE_SANDBOX_DOMAIN`; the API root is read again every 15 to 30 s until it answers; `CSP_VOICE` names voice hosts.
* **Sign-in step-up:** when the server asks for a captcha after many wrong passwords for an address, the login form runs it on the next try.

### Features

* **In common on profiles:** the card and the full profile show the servers and friends you share with someone (only servers you are in; nothing for someone blocked), as chips that open the server or the friend's profile; a plain line when there is nothing. Loaded lazily, once a minute at most per person.
* **Status emoji and expiry:** "Set your status" takes an emoji (unicode or a custom emoji from your servers) and "Clear after" (never, 30 minutes, 1 hour, 4 hours, today). The emoji shows before the text in the member list, DM list, friends, account bar, user menu and profile. An expired status is hidden on read; the server's clear updates other clients, no timer runs in the app.
* **Voice extras:** stage channels (create channel, Stage: a panel above the call with the topic, speakers, raised hands; audience members raise and lower a hand and never open their microphone; moderators with Mute Members set the topic, invite to speak, move speakers back and end the stage after a second press); a soundboard (call button and panel with the server's sounds, played on every listener's device from one cached decode, Settings, Voice, Soundboard for volume or mute, Server settings, Soundboard to add, listen to and remove sounds up to 5.2 s, permissions Use and Manage soundboard in the permission editor); stream previews (the sharer's client sends a 320x180 still of at most 20 KB every 30 s; hovering a sharer in the channel list before joining shows it). All new UI loads lazily. Review round 1: the labels are our own (Ask to speak, Put hand down, Give the floor, Back to listeners, Close the stage); stage and soundboard state live in a lazy store fed by the client's `voiceEvent`, the soundboard choices are a lazy device setting, and the call extras attach from the lazy call audio, so the app shell grows by 1,486 bytes instead of 5,819; sounds keep at most 5.2 s decoded, under a 16 MB budget; a missing stream preview is asked for again; stills wait for a new frame; 44 px targets on phones; one emoji per sound, shown like other emoji; audit log lines for sounds and closed stages; strings in en, ar, de, fr, es, ru and zh-Hans.
* **Bot profile, one request:** a bot's card and full profile read its public page and commands through the SDK's cache: the card's parts share one request, reopening it sends none and shows About at once. "Created by" now follows the owner's choice (`show_creator`): other readers see the maker's name only (the server no longer sends them the owner's id), the owner sees their own profile there; before, it named the owner of every bot. About and Created by no longer wait for the commands, and a placeholder keeps Roles from jumping while they load. Bot invite links and the `/bot/{id}` page share the same cached request.
* **Polls:** "Create poll" (the poll button next to GIF and emoji, a right-click on +, the + sheet on phones, or Ctrl+Shift+8 / ⌘⇧8 in the message box focused last, listed in the shortcuts screen and reserved from plugins) writes a question, two to ten answers with an emoji each if you like (add, remove, move up or down), how long it stays open (1 hour to 2 weeks) and whether people may pick more than one, with a preview. In the chat a poll is a card of large answer rows: press one to vote (radio buttons or checkboxes for screen readers, one tab stop, arrow keys move, focus stays put), live shares and counts, your choice marked, "N votes · Ends in …" or "Final results", and "See who voted" per answer. The author or a moderator ends it early from the message menu, after a confirm. When it closes, a reply names the winner. Shown only while the server has `features.polls` on. Strings in Arabic, English, German, French, Spanish, Russian and Simplified Chinese.
* **Change your shortcuts:** on the shortcuts screen (Ctrl+/) press a shortcut's key caps, then new keys: mute, deafen, Create poll, previous/next channel and server, mark the server as read, open events, streamer mode and Ctrl+/ itself. A clash offers to swap, keys the browser or the system keep and plain typing keys are refused in plain words, a browser shortcut asks first; reset one or all. The shortcuts and the push-to-talk key follow the account to every device (synced settings), and the desktop app's "talk from other apps" uses the same key (not offered when Ctrl+Shift with it is a Zrzur shortcut). Keys are matched by position, so Arabic, German and other layouts work; your own shortcuts win over plugins. Every key press is one table lookup.
* **Streamer mode:** one switch in My account and Ctrl+Shift+L (⌘⇧L; listed in Ctrl+/) hides your email (also in the change-email confirmation), your tag (account header, user menu, change-username dialog, your row in server members, mention suggestions), invite links and codes (copying the dotted link still gives the real one), reporter emails in the safety dashboard, and DM and group previews in notifications. Optionally on while you share your screen (off by default): on before the capture starts, off again when it ends or is cancelled, never left on after a reload. A small sign at the top shows it is on; pressing it turns it off. Strings in Arabic, English, German, French, Spanish, Russian and Simplified Chinese.
* **Ctrl+/ on German, Spanish, Italian and Nordic keyboards:** the shortcuts screen opens with Ctrl+/ where "/" is Shift+7 (it was matched by the US slash key only).
* **Server events:** an Events row at the top of a server's channel list shows how many events are coming up (Alt+Shift+E opens them, listed in Ctrl+/). The events page shows what is happening now and what is next, each card with its cover, the time in your language and time zone, the place, the interested count, an Interested toggle, a copy-link button and, for managers, Edit, Start now, End now, Cancel event and Delete. Schedule and edit in one dialog with the new design-system date and time picker (calendar grid with keyboard and RTL arrows, quarter-hour times, no native date input), a voice channel, text channel or other place, weekly / two-weekly / monthly repeat and a cover. While an event runs, a Happening now banner in the server joins the voice channel, opens the text channel or opens the link after the leaving-Zrzur warning. Shown only when the server has `features.server_events` on. Strings in en, ar, de, fr, es, ru and zh-Hans. Review round: the shortcut is Ctrl+Shift+9 (by key position, reserved for plugins, not while typing or with a dialog open); Schedule/Save sends once however often it is pressed; the date picker names the time zone, keeps times off the quarter hours and has 44 px days on phones; repeating events offer Cancel this time and Cancel the whole series with their own wording; only Manage Server sees the manager actions; Copy link uses this Zrzur's app address and says when copying failed; the event time zone is sent so repeats keep local time; words like Cancelled, Ends and Keep it have their own event context in all seven languages.
* **Message search with filters:** the search box understands `from:`, `mentions:`, `has:` (link, file, image, video, embed, sound), `before:`, `after:`, `during:` (a day, YYYY-MM-DD, or a message id), `in:` and `pinned:`, and suggests members, channels and values as you type. Search this channel or the whole server; server results come grouped by channel, each one jumps to its message. The keywords stay English in every language, the chips and hints are in Arabic, English and German.
* **Call audio:** the microphone is published as Opus with DTX and RED (lost packets are rebuilt instead of heard as clicks) at the server's voice bitrate, with audio first when a screen share competes for bandwidth. New in Settings, Voice: High quality audio for music, 128 kbps stereo with every voice treatment off.
* **Screen share:** pick 720p 30 FPS, 1080p 30 FPS or 1080p 60 FPS (60 only with Feather or a server level that allows it) and what you share: Text and slides stay sharp, Video and games stay smooth. Every share also sends smaller layers, so viewers on weak connections get a smaller picture instead of a frozen one; system or tab sound where the browser allows.
* **Call stability:** a lost connection says so while reconnecting, a finished reconnect says Reconnected, and when it gives up there is a Rejoin button. Coming back online retries at once. An unplugged headset moves the call to the default device and says so, and back when it is plugged in. Tiles mark a weak or lost connection.
* **Input sensitivity:** in voice activity, Settings, Voice has Automatic (on by default) or a threshold slider on a live level meter. Below the threshold the call carries silence (the microphone stays on, the speaking ring follows), with a 300 ms hold so word ends are not cut. Works with every noise suppression setting; stored on this device.
* **Talk from other apps (desktop app):** a switch in Settings, Voice, off by default. When on, during a push-to-talk call Ctrl+Shift (⌘⇧ on a Mac) with the push-to-talk key turns talking on and off while Zrzur is in the background, with a sound each way; it is listed in the shortcuts screen and the call card shows Talking (toggle on). Mute, deafen and changing rooms turn it off; presses while muted do nothing. Keys other apps use with Ctrl+Shift for editing (A, C, F, N, T, V, W, X, Z, arrows, Space, Home/End, PageUp/PageDown) cannot be used. Browsers keep the in-window key.
* **Forward a message:** Forward in the message menu and the hover actions opens a window to pick a conversation, group or channel you can write in (searched by name, most recent first, arrow keys and Enter), with an optional note. The copy shows a "Forwarded" frame with a link to the original when it came from a server channel you can open (never for direct messages, groups or messages sent under another name); it cannot be edited. Enter sends to the first result when none is chosen. Mature messages offer only mature places. Shown only while the server has `features.forwarding` on. Strings in Arabic, English and German; the keys are in the shortcuts list.
* **Developer docs open at once:** `/developers/docs/*` has its own route outside the app, so a link or a reload shows the page without waiting for the connection, signed in or not. The Developer Portal no longer bundles the docs.
* **Bot docs, 18 gaps fixed:** what a modmail bot author had to find by trying is now on the pages, checked against the backend: the direct-message channel shape, the 4014 fallback and when an intent switch counts, thread first-message rules, `Attachment` options in `resolved.attachments`, `<#id>` channel links, the messages answer and `sort=Oldest` catch-up, a sample `GET /`, which answer means "not installed", plain HTTP before SDK lines. New page: API changelog. The reference names only the bot SDK and its badge matches its live check.
* **Command editor in the Developer Portal:** a form replaces the pasted JSON list: slash and menu commands, options of every type with choices and limits, names in ar/en/de, default member permissions from a list, and a preview. The same rules as the server, field by field; JSON import and export under Advanced.
* **Privileged intents show the saved state:** each switch shows what the server saved, confirms the change and says it counts from the bot's next connection.
* **Bots inside the app:** adding a bot from Discover or a profile asks for its default permissions (it used to join with no role), and any of them can be unticked; the dialog names the maker and says whether Zrzur verified the bot. A verified bot has a check mark in its Bot label everywhere. Server settings, Apps opens a page per bot (who added it and when, its permissions, role and scopes, its commands here) with rules for who may use its commands and where, and Remove uninstalls it. Slash commands and the Apps menu work in a DM with a bot. A command typed in full then Enter is chosen instead of sent as text, and a bot's global and server copy of one command show once. Autocomplete says when it is asking, when nothing matches and when the bot did not answer; a failed button shows why next to it; private answers survive a reload until they expire. Discover and the profile list a bot's real commands; the profile shows verified, server count, privacy and terms. Audit log has an Apps filter and a Bot tag; webhooks can be filtered by bots or people; Settings links Authorised apps.
* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.

* **Select messages and delete them together:** moderators (Manage Messages) start from the message menu, the channel header or More on phones; a click selects, Shift-click selects a range (at most 100), Esc stops. Delete asks first with the count; Delete recent takes the last 10, 50 or 100 messages, from anyone or one member. Messages older than 7 days are left out and the dialog says how many; errors show in plain words in the same dialog. Both shortcuts are listed in Ctrl+/.
* **Server default notifications:** Server settings, Overview: All messages or Mentions only for members who never chose a level (Manage Server). The server and channel notification menus gain Server default, Suppress @everyone and @here, and Suppress role mentions; a mention by name always notifies.
* **Plugins are off for now:** the server decides with `features.plugins`, and anything but a clear yes means off. Off, the app shows no plugin entry in Settings, starts no plugin host, makes no sandbox or iframe and asks the server for nothing about plugins, also for people who installed one. Their installs stay stored and come back when the server turns plugins on. `PluginsDisabled` has plain words in Arabic, English and German.
* **Three new themes:** High Contrast, Paper and Desert Dawn are built into Settings, Appearance, after the four packs. High Contrast keeps its larger text, clear focus rings, underlined links and reduced motion.
* **Creator effects:** creators upload profile effects in Creator Studio, with a rights box, the reason for any refusal in the same screen and a template. The Effects tab on Designs shows Zrzur's effects and approved uploads together; an uploaded effect is worn from Designs and plays on the card and the full profile. Anyone can report one from the profile menu, with an urgent flashing reason.
* **Their creations and Wearing** show for an active creator even with their page closed, and take effects too.
* **Create a server in three short steps:** start from scratch or from the Gaming community or Friends template, say who the server is for, then give it a name and an icon. The server opens ready, with categories, text and voice channels, and roles with their rights. Who can join stays in Server settings. It opens on the first channel members can write in.
* **Creating a server is quick:** a template goes to the server as one request instead of up to 20, so it no longer waits on rate limits (20 seconds down to under a second for Gaming community). The dialog shows a short Setting up state; the server arrives finished or not at all, so the steps counter, Continue setup and Leave setup are gone.
* **Channel list:** the Text channels and Voice channels headings show only when they have channels under them.
* **Official accounts:** the app reads the server's `official` mark instead of one fixed id, shows Zrzur, Zrzur Support, Zrzur Safety and Zrzur Updates in the language of the app, and removes React, Reply, Pin, Copy message link, the hover bar and Close chat for them. Copy text and Mark as unread stay. Their picture has a new address, so browsers fetch the current logo.
* **Official bot label:** a bot Zrzur runs itself shows Official bot instead of Bot, on messages and profiles.
* **Suspended creators:** the studio says why, since when, and has an appeal; each design has Download a copy. Their designs load with their session, because the public no longer gets them. Needs backend `feat/backend-round`.
* **Creator privacy:** public cards show a name and avatar, never `username#tag`, and link to a creator's page only if they opened it. The setting's text says so.
* **Bot verification:** the form asks for the bot's privacy policy and terms, https only.
* **Badges:** eight new badges with their own art. Super Creator and Elite Bug Hunter get shapes of their own, and badges are 24 px on the profile card.

* **Profile upgrade:** The card follows a new order, with Show more on long text and a Full profile link. People choose which sections show and in what order, add up to five links (real site address, generic icon, link warning) and interests from a fixed list. Ten original Zrzur profile effects with a picker: one play, at most 4 seconds, never under reduced motion, with a viewer setting of its own.
* **Thread and forum permissions:** Roles and channel overrides have Create threads, Send messages in threads and Create forum posts, and Server settings can switch threads or forums off. People without the right see no button for it: no New thread, New post, Start thread, Reply or Edit, and the composer says why. A switched-off thread can still be read, and people can delete their messages and remove their reactions there.
* **Developer docs for everyone:** `/developers/docs` opens without an account, in Arabic, English and German. New guides cover applications, the gateway, every event, commands, components, OAuth2, errors, rate limits, token safety and running in production, with one complete bot in a single file that needs only Node.

* **Discover cards, one size:** every server and bot sits in the same card on one even grid, in the app and on the site, with the members, the flag and Join in a last row that lines up across the page. The online count and a bot's commands moved off the card to its details, and the side list of categories gave way to the words above the wall.
* **Logo:** the laughing face (version B) is now the logo everywhere: app icons, browser tab, loading screen, header, notifications and share images.
* **Creator Studio:** people with the creator rank get a row under Saved notes in the conversations list, and the studio opens as a chapter of Designs. The choice to show your name on the public Designs site moved to Profile settings, and a creator's page no longer shows their username and tag.
* **Discover speaks the language of Designs:** the same sky of dots and soft light, a big title, filter words, a side column and a varied wall of banner cards, in place of the flying flock and the moving sign. The app and the Discover site are now one design, checked side by side by a test; nothing moves while the page rests.
* **Discover as a directory:** one public header without a second bar, a deep dark page with a soft glow, real numbers on every card (members, online, servers), and a side column of topics. Bot cards show their commands.
* **One badge design:** badges look the same in profiles, member lists, the server header, server info, settings, Discover and Feather, on one size scale, and server info shows a server's badges. Press a badge on a phone to read what it means.
* **Sessions:** the page lists your devices by last use, marks this device, and closes any one or all the others from a confirmation that shows errors in place. It also explains that unused sessions log out by themselves, and it says so when the list cannot load.
* **Zrzur Assistant settings:** Server settings → Apps → Zrzur Assistant, with an overview, module cards and tabs for each module. The page shows only when `VITE_ASSISTANT_URL` and `VITE_ASSISTANT_BOT_ID` are set.
* **The app, new look:** flat surfaces, IBM Plex by default, sentence-case labels, three steps of ink between rail, channel list and chat. Home has a sky with the flock, one lit bird for each friend online, and a new account gets one clear way to start plus three others. Messages group tighter, keep their reading direction but stay against the author's edge, and the send button only fills when there is something to send. Sign in is one column under the flock. Empty places show the controller's moods. On the web the top location bar only appears when it has news; the desktop app keeps its window bar. The "Get the app" rail button and the disabled Donate row are gone for the soft launch, and Feather only shows on You when it is offered.
* **Players from other sites:** each site asks once on this device, and Privacy settings can forget those choices.
* **Reading direction:** every line of a message follows its own direction in any interface language, and a font someone chose stays when the default changes.
* **Designs gallery:** a dark sky of real designs flying as a flock over one dense wall of frames, looks, nameplates and colours, each with who made it. A tap tries a design on and it flies to you in the dock, on every page; the separate fitting room is gone and old links open the wall. A side column lists creators and collections, and creators live as nests in the sky.
* **Designs:** the site is rebuilt around the designs. The home page is one large live profile that wears the look you choose; decorations show in a conversation, nameplates in a member list, colours on a paint chart and name styles on a type specimen. Collections group looks by mood. The fitting room previews on rest and shows a design on the profile, in chat and in the member list. Creators get posters and a cover, and Creator Studio is a bench with a large canvas, dark and light grounds, guide marks, drag and drop and a checklist before publishing. Anyone can test an image in the Studio without uploading it.
* **Discover, new look:** a hero with a flock that wheels on Servers and falls into ranks on Bots, with real listings perched in it; category tiles with their own drawings; listings without a banner get a drawing for their category. One lead listing, a ranked list of popular ones, a listing appears once on the page. Search answers on the keystroke and understands Arabic as people type it. A chosen filter is raised, not pink.
* **Bot page on Discover:** what it does, the commands its description names, how it shows up in a chat, and in plain words what it may do on a server, with its privacy and terms links.
* **Server page on Discover:** a strip with who is online, members, language and category; the Join card stays in view on desktop.

### Bug Fixes

* **No more stalls when opening a channel or a server:** each message no longer searches every channel for a thread it started (one shared index instead), and the floating layer no longer redraws itself for every element with a tooltip that appears or goes; it draws only what has opened. Channel lists no longer measure every row each time they open or change; drag and drop measures only once a drag starts.
* **When the app's files fail to load** (a new release replaced them, or the connection dropped), the page reloads once, then says so in plain words in Arabic, English or German with a Try again button, instead of staying blank.
* **Faster first load:** the first file is now 11 KB (brotli) and starts the app, its shared files and the language file all at once instead of one after another. The Discover and Designs sites load their own small part instead of the chat app, and the sign-in pages load only on a sign-in address. The SDK's event emitter loses a bundled copy of util.inspect it used for one error text. Discover and Designs start with a small language file holding only their own messages (24 KB instead of 84 KB brotli in Arabic) and add the full one when the browser is idle.
* **Roles and private channels:** the app worked out channel permissions in a different order from the server, so a role allowed to view channels server-wide could open a private channel while the app said it could not. Channel settings → Permissions now starts with **Who can see this channel**: a Private channel switch and, for each role, whether it can see the channel, with Let in or Hide. On a role, View channel says that Allow also opens private channels. The role picker and the member list offer only the roles and members the server lets you change (your own roles, and members and roles below your highest role; never a bot's role), and say why a change failed.
* **Your own messages are never news to you:** a message you send, here or from another device, no longer makes the channel unread, adds a mention, raises a notification or sound, or brings up the "New messages" bar. When the newest message in a channel is yours, the bar and the divider go, also for read marks the server kept from before this fix. Reading a channel on one device clears it on your other devices. Web push stays quiet while an open Zrzur window is visible (the page decides, and never notifies for the channel you are reading), and one push per channel replaces the last. Needs backend `fix/own-message-unread` and the SDK change of the same date.
* **Designs scrolls lightly:** every nameplate tile kept a resting light layer (two animated boxes) that Chrome had to place on every frame, and tiles sliding under a still pointer while the wall scrolled each started their effect and changed the mirror. The light layer now exists only while a plate is hovered or focused, effects and the mirror wait until the pointer rests on a tile for 200 ms (clicks and the keyboard act at once), and the shadow under decorations is kept for large ones. Measured on the wall: endless animations 37 to 0, frame callbacks while scrolling about 22 to 2 a second, layer work 754 to about 490 ms.
* **Nameplates in the member list have room:** a plate filled its whole row, so two plated members touched. A plate now keeps 3 px above and below (a 6 px gap between rows), keeps its shape from that height and sits at the emblem end.
* **Nameplates come in gently:** a plate was hidden up to a third of the row and then appeared over a short stretch, which read as a hard edge. It now starts as a faint trace beside the avatar, rises on an even curve that stays low under the name, and is whole from the middle of the row to its emblem, in both reading directions.
* **One Arabic word for roles:** the Arabic app said both «رتبة» and «دور» for a role. Every role is now «دور / أدوار», as on the Roles page; «رتبة» stays only where it means rank («الأعضاء الأدنى رتبة»).
* **Moving avatar decorations move again:** on a profile the still picture loaded first, and browsers keep one copy of an SVG picture per address whatever follows `#`, so the moving copy reused the still one and never moved. The moving copy and the right-to-left nameplate now have their own addresses.
* **Updates reach every browser:** a browser could stay on an old copy of the app after a release or a server address change (for example "Connection lost" against an old WebSocket address), until the user cleared the site's data by hand. The container now moves the app's files to a folder named after the build and its addresses, so any change gives every file a new address; caches and the service worker can no longer hand out old copies. A new service worker takes over at once and the page reloads onto it. The app's files are cached for a year, the page, the service worker and the manifest are always checked.
* **Errors in plain words:** a refused form says what the field needs ("Description: Between 20 and 1000 characters.") in Arabic, English and German. Text from the server's validator, source paths, error types and JSON no longer reach a screen; Details keeps the error type and one plain line.
* **Bot limit:** reaching it says the limit and the day you can make another bot.
* **Profile settings:** boxes have the same padding and save bar as their siblings. A link that isn't https says so next to the field before anything is sent. A chosen interest is filled, and the limit of 10 shows. Settings rows keep text 12 px from the border of their box.
* **Switches on phones:** every switch is a 44 px target at 600 px wide and under, the three-way permission switch too.

* **Official account:** Zrzur#0001 is not a person: no card, profile, Add friend, block or report in any menu, and Add friend says so in plain words.
* The server choice when adding a bot and the redirect URI in the Developer Portal use the app's own menu, like every other menu, in all themes and in Arabic.
* **Faster to open:** Home greets a returning person at once and no longer waits for the Designs strip, which now comes last on the page. Switching channels keeps the channel list and leaves the message box alone, and the code for channels and settings loads when the app is idle.
* **Discover search and filters:** typing on a server page keeps the field; a category keeps your search and comes off when pressed again; paid top-row places get equal room; report links open in your language and never carry your search.
* Profile names and badges mirror in Arabic. Bot and Official tags are neutral, the feather is the Feather badge everywhere, and Early Supporter, Elite Bug Hunter, Paw and Feather art is fixed.
* **Discover scrolls smoothly:** cards no longer move or fade on hover, so nothing on them animates under the pointer while the page scrolls. The look at rest is unchanged.
* **Reporting and ad labels:** a paid server's own page says it is an ad, similar communities are never paid places, and a design can be reported from its page and its dialog, without an account through the public form.
* **Discover search and filters:** typing on a server page keeps the field; a category starts a fresh list and comes off when pressed again; paid top-row places get equal room; report links open in your language and never carry your search.
* **E-mail verification:** only a bad token says the link is invalid. A rate limit or lost connection now shows that error instead, because the link in the mail still works.
* **Developer Portal:** bots can receive interactions at their own address: a new **HTTP interactions** dialog on the bot page makes the signing secret, tests the address and says in plain words why one was refused. The developer docs gain Interactions over HTTP, intents, threads, forums, invites, typing and rate-limit pages; the events, welcome and many-servers tutorials now ask for the intents they need.
* Webhooks in server and channel settings: one screen with channel, creator, created and last used; rename, icon, move channel, test message, new address, delete with confirmation. The address is shown once, right after it is made. When the server has webhooks off, the screen says so.

* Arabic says «سيرفر» everywhere; three strings the merges left untranslated now read in Arabic and German.
* Select menus work with the keyboard: open with the arrow keys, move with arrows and Home/End, pick with Enter; Esc closes only the menu, also inside dialogs, and Tab stays inside the dialog.
* Errors never show raw technical text: network failures say "Can't reach Zrzur", details sit under "Details", limit messages no longer say "up to 0", and Arabic limit and slow-mode messages use the right plural forms.
* The settings save bar stacks on phones, so long languages do not overlap the buttons.
* Removing a forum tag moves focus to "Keep" and back; Esc cancels the confirmation.
* Forum tag and lobby question fields keep what you type; a closed dialog no longer blocks clicks.
* A select menu closed in the same frame it opened no longer leaves an invisible copy that eats clicks; the exit always unmounts it.
* On phones the "pending friend requests" tooltip no longer covers the server menu and blocks taps (tooltips never catch clicks); the text has proper plural forms in English, Arabic and German.
* A plain "too many requests" answer says "Try again in N seconds" again.
* Marking a server as read no longer ends as an unhandled "Failed to fetch" when the request fails; replacing the client stops the old one's background unread sync.
* Unread state: an ack stays until its request has settled and a mention after an ack is no longer lost (SDK 2.0.0). The 3-tries-in-a-row limit for a refused session is for bots and apps that reconnect by themselves; the web app does not auto-reconnect and handles its own retries.
* Start-up: a server database error no longer logs you out (it retries with backoff); a failed first "does this account exist" question is retried instead of connecting blindly; dismissing an error keeps a session the server still knows.
* Screen readers: tooltips name the control inside them instead of a plain wrapper, visible text stays a control's name, the message box and every image in an embed have a name, member and form lists are real lists.
* Discover: the listing name is the button for keyboards and screen readers; the whole card still opens the details for a pointer.
* Discover by keyboard: Esc leaves a server's page and returns to the same card; focus stays on the page when a view changes (categories, "All", Load more, the bar's search while typing); the search shows its focus ring again; focused cards stop clear of the sticky bar; Space switches Servers and Bots; Esc in a dialog opened from a listing closes only that dialog.
* Server header: the arrow is the "Server menu" button (the row still opens the menu).
* Readable contrast for the Lobby row while the lobby is off and for the active phone tab.

### Trust & Safety (DSA)

* Review dashboard: a statement of reasons with facts, ground (rules or law), countries and the two automation answers; what was typed for one case never goes out with the next, every field resets after an action, and the case reloads after every failed action so a retry is not refused.
* Review dashboard: the confirmation comes after the checks; a legal hold shows when no copy of the content exists.
* Settings > Feedback & reports: each decision shows the whole statement of reasons. A decision that does not say what it followed hides that line; decisions older than statements show "Terms of Service" translated.

## [26.0.0] - 2026-11-08

* Every "Source code" link (Settings, sign-in page, Discover) points to the tag or commit of the running build; Settings also shows the server's version and commit. The build writes `THIRD-PARTY-NOTICES.txt` (licence texts of everything bundled) and Settings links it. Build args `ZRZUR_GIT_COMMIT` / `ZRZUR_GIT_TAG`.
* Channel settings explain that "Mark as Mature" is paused while mature content is blocked.
* Phones: the channel header keeps the channel name; settings, threads and pins are in a More sheet. The top strip with the server name is gone (it only appears for a connection problem, with a 44 px Reconnect button). Pinch zoom works again, and a tapped message no longer stays highlighted. German "Erwähnungen" fits the tab bar.
* Phones, round 2: hover styles apply only where hovering exists (checked in the built CSS); pinch-zoom no longer drags the menu open or moves the composer; the connection bar waits 1.5 s before showing "Connecting…", shows at once when the device is offline, and fits any language; the composer row keeps room for the message (GIF in the + sheet); Friends has its filters and search on their own rows; Home shows servers as one swipeable row.

## Upstream history (Stoat)

The entries below come from the upstream Stoat project (formerly Revolt) before the fork. They are kept as they were.

## [0.16.3](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.16.2...stoat-for-web-v0.16.3) (2026-10-13)


### Reverts

* Message toolbar not appearing on hybrid devices after PR 1715 ([#1726](https://github.com/stoatchat/for-web/issues/1726)) ([aa10325](https://github.com/stoatchat/for-web/commit/aa1032597b62e71571f1828877d65504c4be5506))
* Message toolbar not appearing on hybrid devices after PR 1719 ([aa10325](https://github.com/stoatchat/for-web/commit/aa1032597b62e71571f1828877d65504c4be5506))

## [0.16.2](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.16.1...stoat-for-web-v0.16.2) (2026-10-12)


### Bug Fixes

* add polyfills to prevent startup crash on Safari &lt; 18.4 ([#1700](https://github.com/stoatchat/for-web/issues/1700)) ([b5e4b3e](https://github.com/stoatchat/for-web/commit/b5e4b3e89c9948cd4f93de58586595707af8f11c))
* Attachment width & colors ([#1717](https://github.com/stoatchat/for-web/issues/1717)) ([18a474d](https://github.com/stoatchat/for-web/commit/18a474de87fb3a7a4efa3003d258c7aa5ed7a0b4))
* break out of nested client when Discover iframe navigates to the app ([#1711](https://github.com/stoatchat/for-web/issues/1711)) ([fba5de3](https://github.com/stoatchat/for-web/commit/fba5de33c3572f3ed5c9d31b00842473c590dc1e))
* Changing from home to a text channel no longer re-fetches upwards ([#1723](https://github.com/stoatchat/for-web/issues/1723)) ([9aad54e](https://github.com/stoatchat/for-web/commit/9aad54ef64359fc5dc05dc4d7f95a903e1334a59))
* Channel will no longer be stuck when moving back and forth ([#1699](https://github.com/stoatchat/for-web/issues/1699)) ([91397cd](https://github.com/stoatchat/for-web/commit/91397cd6db14ff04b6971643104aef38a50278eb))
* **ios:** keep the message box above the keyboard ([#1719](https://github.com/stoatchat/for-web/issues/1719)) ([4e50383](https://github.com/stoatchat/for-web/commit/4e50383e3f65f93fff758c0dcbbf696338f468a6))
* **ios:** long press, sticky hover and stuck tooltips ([#1715](https://github.com/stoatchat/for-web/issues/1715)) ([f80785f](https://github.com/stoatchat/for-web/commit/f80785fe960369cfc666232118a588a4a3d23d37))
* **ios:** stop message list jumping and pull-to-refresh while scrolling ([#1716](https://github.com/stoatchat/for-web/issues/1716)) ([1af30e5](https://github.com/stoatchat/for-web/commit/1af30e5f80b224768426d593ef027382b5730cb0))
* scrollToNearestMessage handles message not found ([#1718](https://github.com/stoatchat/for-web/issues/1718)) ([8cd4875](https://github.com/stoatchat/for-web/commit/8cd48758a419e1f679c9f12cdb219821c5ca6553))
* **ui:** avoid evaluating floating accessor in cleanup ([#1720](https://github.com/stoatchat/for-web/issues/1720)) ([531a3b2](https://github.com/stoatchat/for-web/commit/531a3b220aa2e74bce69e674b2c6eed0574af04d))
* **ui:** suppress ping badges in muted channels  ([#1688](https://github.com/stoatchat/for-web/issues/1688)) ([398c8a5](https://github.com/stoatchat/for-web/commit/398c8a51d57100af522bcbc583190c26009c1e9c))
* Update stoatjs for better websocket handling, less reconnects ([#1707](https://github.com/stoatchat/for-web/issues/1707)) ([019e27d](https://github.com/stoatchat/for-web/commit/019e27daf4f9987fcca2a28bdd9fb20829b787e2))

## [0.16.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.16.0...stoat-for-web-v0.16.1) (2026-10-01)


### Bug Fixes

* Ack on refocus ([#1681](https://github.com/stoatchat/for-web/issues/1681)) ([74f8a6d](https://github.com/stoatchat/for-web/commit/74f8a6d91a985785a9c8ca4c6072569010dbdb06))
* add "quiet zone" for TOTP QR code ([#1671](https://github.com/stoatchat/for-web/issues/1671)) ([48b1fcd](https://github.com/stoatchat/for-web/commit/48b1fcd7f299abeba86977ce6cb49c42bf191a9b))
* Autocomplete now adds ZWNJ on regional indicators ([#1686](https://github.com/stoatchat/for-web/issues/1686)) ([c3c43a4](https://github.com/stoatchat/for-web/commit/c3c43a4828d05b294242b84148c10b7eb1a2fb27))
* Delete modal no longer crashes when deleting system messages ([#1674](https://github.com/stoatchat/for-web/issues/1674)) ([eec37d5](https://github.com/stoatchat/for-web/commit/eec37d5b7f7237ffd14bf5b233f191758c47c8e8))
* Dialog buttons round again ([#1680](https://github.com/stoatchat/for-web/issues/1680)) ([494b73e](https://github.com/stoatchat/for-web/commit/494b73ea0e33db8fb77dd6966a1a0c6fd1b32e77))
* Disable gifbox if no embed perms ([#1682](https://github.com/stoatchat/for-web/issues/1682)) ([05f9300](https://github.com/stoatchat/for-web/commit/05f93002605afe0cef0e7e6e45bff2598996bfbd))
* image/video lightbox has context menu now ([#1619](https://github.com/stoatchat/for-web/issues/1619)) ([380f059](https://github.com/stoatchat/for-web/commit/380f059f065e5affac851d0a9998f0f50885d471))
* Standalone Regional indicators stay separate now due to ZWNJ ([#1666](https://github.com/stoatchat/for-web/issues/1666)) ([1bcd45c](https://github.com/stoatchat/for-web/commit/1bcd45c5e4366c69f0871ba71c10b476e8bec684))
* **voice:** prevent call drops on screen share ([#1679](https://github.com/stoatchat/for-web/issues/1679)) ([b8aa4fb](https://github.com/stoatchat/for-web/commit/b8aa4fbfb6978a5dce20cde9e1c756d087120fc5))
* **voice:** prevent calls dropping on screen share by updating livekit-client to 2.22.3 ([b8aa4fb](https://github.com/stoatchat/for-web/commit/b8aa4fbfb6978a5dce20cde9e1c756d087120fc5))

## [0.16.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.15.3...stoat-for-web-v0.16.0) (2026-09-25)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Add discover buttons and flow for bots and servers ([#1572](https://github.com/stoatchat/for-web/issues/1572)) ([fbba89e](https://github.com/stoatchat/for-web/commit/fbba89e68977ff60ed911fef401723914d9bbf3c))
* add functionality to mark attachments as spoilers ([#1597](https://github.com/stoatchat/for-web/issues/1597)) ([de5379b](https://github.com/stoatchat/for-web/commit/de5379b12c37af0a5b777998693565c5cfe3f86d))
* add public bot toggle to bot editor ([#1482](https://github.com/stoatchat/for-web/issues/1482)) ([2c5bcb4](https://github.com/stoatchat/for-web/commit/2c5bcb4108eaaf9745a91ab8f3f16cc6a4b0037f))
* Add regional indicators and more emoji shorthands ([#1203](https://github.com/stoatchat/for-web/issues/1203)) ([a914137](https://github.com/stoatchat/for-web/commit/a914137f8d0ea731b18cfc62b69cc58682e37325))
* Add the ability to rename emojis and rebuild emoji ui ([#1648](https://github.com/stoatchat/for-web/issues/1648)) ([b8f9e57](https://github.com/stoatchat/for-web/commit/b8f9e57100d3676cef7994ecbf494a316c2b6361))
* add timeout to member context menu ([#1384](https://github.com/stoatchat/for-web/issues/1384)) ([ca0dc59](https://github.com/stoatchat/for-web/commit/ca0dc59917fcfbcd1e152e5737d9c7227eee5172))
* Call layout v2.0 ([#1555](https://github.com/stoatchat/for-web/issues/1555)) ([e507617](https://github.com/stoatchat/for-web/commit/e50761785bf50a9b7cb829c40d33c06acee09256))
* Enhance Playwright version validation in default.nix ([#1616](https://github.com/stoatchat/for-web/issues/1616)) ([643b8f0](https://github.com/stoatchat/for-web/commit/643b8f02b275ed34e92214627a73f18c317185ca))
* image cropping ([#1600](https://github.com/stoatchat/for-web/issues/1600)) ([b4c03e1](https://github.com/stoatchat/for-web/commit/b4c03e14fc9b338ba28413c671213f1101688e8f))
* new login experience ([#1655](https://github.com/stoatchat/for-web/issues/1655)) ([56e7191](https://github.com/stoatchat/for-web/commit/56e7191cdfbffca2c4c28920e9c6459e0213a973))
* redesign channel drag and drop ([#1642](https://github.com/stoatchat/for-web/issues/1642)) ([4979021](https://github.com/stoatchat/for-web/commit/49790210c5afe8233b973b48640eac9484710b8c))
* server folders in the server list ([#1589](https://github.com/stoatchat/for-web/issues/1589)) ([b0354d9](https://github.com/stoatchat/for-web/commit/b0354d9590a8af9f47f03340584a163299739501))
* show embed icon for user/bot embeds (if present) ([#1494](https://github.com/stoatchat/for-web/issues/1494)) ([1f49fd8](https://github.com/stoatchat/for-web/commit/1f49fd8dadb68ac2ae35ae7321466157a9babd06))
* show embed icon for user/bot embeds (if present) ([#1494](https://github.com/stoatchat/for-web/issues/1494)) ([3450d2a](https://github.com/stoatchat/for-web/commit/3450d2a2eb1acc6fb775e290c73e18595d77eb54))
* show embed icon for user/bot embeds (if present) ([#1494](https://github.com/stoatchat/for-web/issues/1494)) ([919baec](https://github.com/stoatchat/for-web/commit/919baec99d627544747c99916f426110aae7493e))
* unread channel call to action ([#1643](https://github.com/stoatchat/for-web/issues/1643)) ([0b79a34](https://github.com/stoatchat/for-web/commit/0b79a34d67b67bb124dd6c1a0f59d6123b02b7bf))


### Bug Fixes

* Allow re-viewing existing invite codes ([#1488](https://github.com/stoatchat/for-web/issues/1488)) ([1677503](https://github.com/stoatchat/for-web/commit/1677503619e62ac298c5b1b3b20855d1f32c216a))
* auto-scroll when reaching edge in channel list ([#1630](https://github.com/stoatchat/for-web/issues/1630)) ([38c3465](https://github.com/stoatchat/for-web/commit/38c34655589684743cdcce4a505b16c96212f2a7))
* border radius on connected button groups ([#663](https://github.com/stoatchat/for-web/issues/663)) ([edd72eb](https://github.com/stoatchat/for-web/commit/edd72eba37ab6a493bb94763aec564c2d924ff67))
* correctly handle hidden channels being re-ordered ([#1639](https://github.com/stoatchat/for-web/issues/1639)) ([10e5934](https://github.com/stoatchat/for-web/commit/10e593484504351f1ba902a70f30baed7bd01633))
* Don't allow message prefix to overflow to prevent bounce on sending ([#1598](https://github.com/stoatchat/for-web/issues/1598)) ([04afce2](https://github.com/stoatchat/for-web/commit/04afce2b5ec4a8da0d91255fdbaabf753057e311))
* don't fetch all users for reactions ([#1612](https://github.com/stoatchat/for-web/issues/1612)) ([eab09bc](https://github.com/stoatchat/for-web/commit/eab09bcabb9985a7c416608cf16129c8fd3ac181))
* Fresh installs should no longer overwrite syncs ([#1622](https://github.com/stoatchat/for-web/issues/1622)) ([33a9465](https://github.com/stoatchat/for-web/commit/33a9465d850536815f712fce0d23fb8312f0ddd4))
* guard against bot.user being undefined in delete confirmation dialog ([#1567](https://github.com/stoatchat/for-web/issues/1567)) ([2071036](https://github.com/stoatchat/for-web/commit/2071036d4c5765b9afaf4ac588dab3156d92343b)), closes [#1508](https://github.com/stoatchat/for-web/issues/1508)
* Icon buttons have radii again ([#1659](https://github.com/stoatchat/for-web/issues/1659)) ([194e77b](https://github.com/stoatchat/for-web/commit/194e77b2529597c10eed4243e07291ab97bcaefb))
* ignore text in attachment file DnD zone & don't flicker ([#1614](https://github.com/stoatchat/for-web/issues/1614)) ([772f584](https://github.com/stoatchat/for-web/commit/772f584cd8dcbb5d0cd620891c677d33188327cd))
* image cropper ([#1658](https://github.com/stoatchat/for-web/issues/1658)) ([f02e0e1](https://github.com/stoatchat/for-web/commit/f02e0e1ae36ad632d597f18fb90e625317887b25))
* **instance:** Don't show remote channel on selfhosted for own origin ([#1649](https://github.com/stoatchat/for-web/issues/1649)) ([6411c8e](https://github.com/stoatchat/for-web/commit/6411c8ee179958bfa887cb07cb6baae85fbfc677))
* **instance:** Webhook link should use API URL instead of frontend URL ([#1654](https://github.com/stoatchat/for-web/issues/1654)) ([162b339](https://github.com/stoatchat/for-web/commit/162b339e5c83c4fc75e4c06e135fa6e3cf0d7862))
* keep server drag ghost pinned on scroll ([#1657](https://github.com/stoatchat/for-web/issues/1657)) ([5831df7](https://github.com/stoatchat/for-web/commit/5831df75ed244b3fc81b057d1499768047f7a5cb))
* keep the channel list from jumping to the top ([#1583](https://github.com/stoatchat/for-web/issues/1583)) ([4b18d9e](https://github.com/stoatchat/for-web/commit/4b18d9e77790cef725111aa8cd5aaad63aba1b52))
* let channels be reordered right after expanding a category ([#1641](https://github.com/stoatchat/for-web/issues/1641)) ([aa5dab1](https://github.com/stoatchat/for-web/commit/aa5dab163677c85234c495fb4d535c159b246cf9))
* Make scrolling between channels more consistent ([#1599](https://github.com/stoatchat/for-web/issues/1599)) ([8ea8992](https://github.com/stoatchat/for-web/commit/8ea89922104e49dbf27a5258c785444eb18cfa8b))
* Mobile-friendly changes for emoji picker ([#1301](https://github.com/stoatchat/for-web/issues/1301)) ([9d2d64c](https://github.com/stoatchat/for-web/commit/9d2d64c3295e4df82a5f992b853f6b2089dfaa43))
* pick the drop slot from the cursor ([#1640](https://github.com/stoatchat/for-web/issues/1640)) ([d53a94b](https://github.com/stoatchat/for-web/commit/d53a94b47e5d268587dce7e609e14f7cf3b12dd9))
* remove delete button from DMs list ([#1644](https://github.com/stoatchat/for-web/issues/1644)) ([9f8e6c4](https://github.com/stoatchat/for-web/commit/9f8e6c4fc491626399ba754f9c81084bf992f142))
* Remove touch listeners on tooltip ([#1651](https://github.com/stoatchat/for-web/issues/1651)) ([0d3ef9a](https://github.com/stoatchat/for-web/commit/0d3ef9aee1c795a01829d80b5542a4e931c938d5))
* **ui:** Update tooltip content based on friend requests ([#1631](https://github.com/stoatchat/for-web/issues/1631)) ([35aebf4](https://github.com/stoatchat/for-web/commit/35aebf4366baa024cb572d51bb0d03bfaf64bec1))
* use approximate_member_count instead of a hardcoded server list ([#1650](https://github.com/stoatchat/for-web/issues/1650)) ([81bfccd](https://github.com/stoatchat/for-web/commit/81bfccd8e38365e48994034ea593f5f66c78c923))
* use live updates in GIF search ([#1628](https://github.com/stoatchat/for-web/issues/1628)) ([eeddbf7](https://github.com/stoatchat/for-web/commit/eeddbf75df2d32a8da21303b8c86b4c985176917))
* Visual padding issues ([#1558](https://github.com/stoatchat/for-web/issues/1558)) ([b8cf336](https://github.com/stoatchat/for-web/commit/b8cf336b3ef754477328533798770ae337e2e69f))
* Voice outline works in pip again ([#1603](https://github.com/stoatchat/for-web/issues/1603)) ([36296b1](https://github.com/stoatchat/for-web/commit/36296b17e16979025559f39a17924eac3224a1b3))
* Webhook link should use API URL instead of frontend URL ([162b339](https://github.com/stoatchat/for-web/commit/162b339e5c83c4fc75e4c06e135fa6e3cf0d7862))
* website embed title overflowing card, double icon on embed ([#1575](https://github.com/stoatchat/for-web/issues/1575)) ([6664cb2](https://github.com/stoatchat/for-web/commit/6664cb2e81b19cb89942e97e88ec03139253d7a6))

## [0.15.3](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.15.2...stoat-for-web-v0.15.3) (2026-08-28)


### Bug Fixes

* actually fetch the user in the background without blocking rendering ([6ee204c](https://github.com/stoatchat/for-web/commit/6ee204c1aab970704c895d5ce14ac9067a484cf3))
* actually fetch the user in the background without blocking ui ([#1554](https://github.com/stoatchat/for-web/issues/1554)) ([6ee204c](https://github.com/stoatchat/for-web/commit/6ee204c1aab970704c895d5ce14ac9067a484cf3))
* Combine slowmode and typing indicators into one ui ([#1541](https://github.com/stoatchat/for-web/issues/1541)) ([c2eb345](https://github.com/stoatchat/for-web/commit/c2eb34560dfce89ce71ce7dc55d003108e688182))
* Ensures virtualMic finds pipewire sink with or without prefix ([#1545](https://github.com/stoatchat/for-web/issues/1545)) ([342920b](https://github.com/stoatchat/for-web/commit/342920b952bd080d3e4719eb64f9439d86bab0df))
* External link and invite paths on self-hosted ([#1521](https://github.com/stoatchat/for-web/issues/1521)) ([039ba1c](https://github.com/stoatchat/for-web/commit/039ba1cb8fa62bab966f8a636ef817b4cef87723))
* Make slowmode tooltip work ([#1547](https://github.com/stoatchat/for-web/issues/1547)) ([61d0972](https://github.com/stoatchat/for-web/commit/61d097230a93de8fccc0cdfcaa424d4601f96a08))
* missing file size in banner ([#1544](https://github.com/stoatchat/for-web/issues/1544)) ([db55975](https://github.com/stoatchat/for-web/commit/db55975a8964ae119aa8f8b6e6a8b9ea19f675b2))
* Normalize regex format ([#1538](https://github.com/stoatchat/for-web/issues/1538)) ([cc84f9e](https://github.com/stoatchat/for-web/commit/cc84f9e4187eb308a2aac938a640944e791b6e8a))
* Reset screenshare encoding after changing resolution ([#1532](https://github.com/stoatchat/for-web/issues/1532)) ([10df7bf](https://github.com/stoatchat/for-web/commit/10df7bf72d33596d7d1a628b6120aa38bdaaae90))
* Show file size validation errors ([#1518](https://github.com/stoatchat/for-web/issues/1518)) ([1eafe60](https://github.com/stoatchat/for-web/commit/1eafe601b08beb72ba0425e8bbb98a1686e9f334))
* unknown users when full member list is not loaded ([#1529](https://github.com/stoatchat/for-web/issues/1529)) ([609274d](https://github.com/stoatchat/for-web/commit/609274d4b37fba572eab7338391a5b7a09759ce9))

## [0.15.2](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.15.1...stoat-for-web-v0.15.2) (2026-08-18)


### Bug Fixes

* Default to enhanced noise suppression (rnnoise) ([#1512](https://github.com/stoatchat/for-web/issues/1512)) ([4a1c872](https://github.com/stoatchat/for-web/commit/4a1c87270a8de1e77f474fc28d278e40b4ed3ba2))
* Limit camera to 720p ([#1513](https://github.com/stoatchat/for-web/issues/1513)) ([0c29ea9](https://github.com/stoatchat/for-web/commit/0c29ea9c7e511fb83cec7274ad853e29db3bab71))
* limit users in voice call preview to 3, like on android ([#1509](https://github.com/stoatchat/for-web/issues/1509)) ([fc7a020](https://github.com/stoatchat/for-web/commit/fc7a020139c3c7c69f7ae785b4a2b816cd5211af))

## [0.15.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.15.0...stoat-for-web-v0.15.1) (2026-08-17)


### Bug Fixes

* allow selecting channel description in ChannelInfoModal ([#1496](https://github.com/stoatchat/for-web/issues/1496)) ([9b09d43](https://github.com/stoatchat/for-web/commit/9b09d43517e6fbcbd8e22408e5a1262209a1c4fe))
* Always ensure the stream starts as below 720p ([#1497](https://github.com/stoatchat/for-web/issues/1497)) ([f30e7cd](https://github.com/stoatchat/for-web/commit/f30e7cd7b42b4e6a9465ec500f5a6b759e110ecb))
* emoji/gif picker search input cannot regain focus ([#1502](https://github.com/stoatchat/for-web/issues/1502)) ([52932fe](https://github.com/stoatchat/for-web/commit/52932fe27be6a4082a72a966c73340b35e74c9f6))
* icons showing up incorrectly ([#1500](https://github.com/stoatchat/for-web/issues/1500)) ([86674a2](https://github.com/stoatchat/for-web/commit/86674a21f1fcd9ee21fa3bcfeb34fa6a866f12aa))
* Increase autocomplete box size ([#911](https://github.com/stoatchat/for-web/issues/911)) ([c1cdf9d](https://github.com/stoatchat/for-web/commit/c1cdf9d21319a2fddcf0ced7ba80a3280d8b4249))
* Make device not go to sleep while in a call ([#1498](https://github.com/stoatchat/for-web/issues/1498)) ([7a3d22d](https://github.com/stoatchat/for-web/commit/7a3d22d9828a36e3dafb4072cbdb42e4c2c60c81))
* make file paste/drop respect permissions ([#1225](https://github.com/stoatchat/for-web/issues/1225)) ([065252f](https://github.com/stoatchat/for-web/commit/065252fc7bca8c60bca959c65f9e05421daebd54))
* Show each font in its own font ([ed51b00](https://github.com/stoatchat/for-web/commit/ed51b003fcb8bb06a0193d1b58c618935a7b418a))
* Show previews of fonts in the appearance menu font dropdowns ([#1454](https://github.com/stoatchat/for-web/issues/1454)) ([ed51b00](https://github.com/stoatchat/for-web/commit/ed51b003fcb8bb06a0193d1b58c618935a7b418a))
* unable to remove display name from profile ([#1493](https://github.com/stoatchat/for-web/issues/1493)) ([0846404](https://github.com/stoatchat/for-web/commit/0846404840dda679913a04af5bbd930c93789338))

## [0.15.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.14.1...stoat-for-web-v0.15.0) (2026-08-12)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* "add bot" on ProfileActions ([#1261](https://github.com/stoatchat/for-web/issues/1261)) ([2df4d1a](https://github.com/stoatchat/for-web/commit/2df4d1acf9da831a811ac538e085462500bea6f0))
* Add a virtual mic for linux wayland screen sharing ([#1438](https://github.com/stoatchat/for-web/issues/1438)) ([973cd4b](https://github.com/stoatchat/for-web/commit/973cd4b90d43880f5be154c041c21aa0e74a3daf))
* Add duration strings for easy translations  ([#1452](https://github.com/stoatchat/for-web/issues/1452)) ([df747ce](https://github.com/stoatchat/for-web/commit/df747cefaac771326fd24657f9f44685816bdfde))
* Add voice input slider, add voice processor and update livekit-rnnoise-processor ([#1338](https://github.com/stoatchat/for-web/issues/1338)) ([55152e0](https://github.com/stoatchat/for-web/commit/55152e0217a56f08dec54a9f456bead8888c8b45))
* Instance context to enable routes and reactivity w/ consistent interface ([#1315](https://github.com/stoatchat/for-web/issues/1315)) ([1c6dd0d](https://github.com/stoatchat/for-web/commit/1c6dd0d5d2fbbf4a97f8eccc6d2ec4af3523d134))
* overhaul role management ui ([#1444](https://github.com/stoatchat/for-web/issues/1444)) ([65add39](https://github.com/stoatchat/for-web/commit/65add39c377277104aa506e293dece1bfede5577))
* show bot owner on profile cards when applicable ([#1016](https://github.com/stoatchat/for-web/issues/1016)) ([ecfb740](https://github.com/stoatchat/for-web/commit/ecfb740bbb9884985971588d69c2d66b94cd9a17))
* show file size limits where applicable ([#884](https://github.com/stoatchat/for-web/issues/884)) ([0bb5166](https://github.com/stoatchat/for-web/commit/0bb51665e97e4ab52898a3912f96d6ca12c2e606))
* update icons to symbols in more places ([#1445](https://github.com/stoatchat/for-web/issues/1445)) ([54f7270](https://github.com/stoatchat/for-web/commit/54f727095ec4a90ce988b408f1b0d9b5baf70b5b))


### Bug Fixes

* add MFA verification flow to email change modal ([#1432](https://github.com/stoatchat/for-web/issues/1432)) ([3ce44a7](https://github.com/stoatchat/for-web/commit/3ce44a7a144a81aec8836011ed358ed74e823939))
* client locks up when using channel/server up and down keybinds ([#1469](https://github.com/stoatchat/for-web/issues/1469)) ([207b883](https://github.com/stoatchat/for-web/commit/207b883a5b3eef277c7cf634212cb78b99045bbd))
* cursor not visible in texteditor2 code blocks ([#1473](https://github.com/stoatchat/for-web/issues/1473)) ([cedd69e](https://github.com/stoatchat/for-web/commit/cedd69e3751b4e12722a1d23e3768c7f7f84d915))
* cursor not visible in texteditor2 codeblocks ([cedd69e](https://github.com/stoatchat/for-web/commit/cedd69e3751b4e12722a1d23e3768c7f7f84d915))
* don't crash rendering messages that produce no markdown outpu ([e8761fd](https://github.com/stoatchat/for-web/commit/e8761fdb479c2fdab1f402a50c9e0c9cfb836ccd)), closes [#459](https://github.com/stoatchat/for-web/issues/459)
* don't crash rendering messages that produce no markdown output ([#1459](https://github.com/stoatchat/for-web/issues/1459)) ([e8761fd](https://github.com/stoatchat/for-web/commit/e8761fdb479c2fdab1f402a50c9e0c9cfb836ccd))
* don't reopen the authenticator setup modal over its own error ([#1463](https://github.com/stoatchat/for-web/issues/1463)) ([4e6988a](https://github.com/stoatchat/for-web/commit/4e6988a3ab5478edacdae86e152b317b68aec5b6))
* Downgrade VITE_HOST exception to error, use an api check ([#1471](https://github.com/stoatchat/for-web/issues/1471)) ([aec1f2f](https://github.com/stoatchat/for-web/commit/aec1f2f85ff5ce0d5234ebcc1d8846e6af860c09))
* Fix memory leak w/ new timer system in State ([#1460](https://github.com/stoatchat/for-web/issues/1460)) ([e6b0a1c](https://github.com/stoatchat/for-web/commit/e6b0a1cea1e87e2e953bf43d28a219c3c1ca64f0))
* **instance:** Docker build injection fail ([#1442](https://github.com/stoatchat/for-web/issues/1442)) ([84194ea](https://github.com/stoatchat/for-web/commit/84194eae4c1497d8337acfa356495237b3fb93a5))
* **instance:** Don't jump back to New Tab page on first-load backend connect error ([#1443](https://github.com/stoatchat/for-web/issues/1443)) ([7844284](https://github.com/stoatchat/for-web/commit/784428494190da6f197c08e237e7f3a14e5d6ab0))
* **instance:** Stoat host check bug ([#1462](https://github.com/stoatchat/for-web/issues/1462)) ([f2d4199](https://github.com/stoatchat/for-web/commit/f2d41996bb9162df72a91fe4516bb21005127528))
* keybind input queue not clearing when focus is dropped ([#1484](https://github.com/stoatchat/for-web/issues/1484)) ([dd1cd5a](https://github.com/stoatchat/for-web/commit/dd1cd5a716bc42607c209195e0994dfe4862f102))
* PWA mobile rotation-lock fix & system bar theme color ([#1364](https://github.com/stoatchat/for-web/issues/1364)) ([1bc31a6](https://github.com/stoatchat/for-web/commit/1bc31a6560a4add112f6cdad0b11bc8d1b597799))
* Remove the lingui submodule ([#1476](https://github.com/stoatchat/for-web/issues/1476)) ([2da772c](https://github.com/stoatchat/for-web/commit/2da772c65d398834c57e1c02d1ff7a6759ed1031))
* Remove the lingui submodule because i forgor ([2da772c](https://github.com/stoatchat/for-web/commit/2da772c65d398834c57e1c02d1ff7a6759ed1031))
* Update service worker precache with new locales ([#1451](https://github.com/stoatchat/for-web/issues/1451)) ([4636634](https://github.com/stoatchat/for-web/commit/46366344b2b0d625c78f94ddecc6a8488a317d73))
* wrong order of cards in UserCard ([#1480](https://github.com/stoatchat/for-web/issues/1480)) ([fbca76c](https://github.com/stoatchat/for-web/commit/fbca76ca75de8998e7732b82411bd5f5f06bff7a))

## [0.14.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.14.0...stoat-for-web-v0.14.1) (2026-08-01)


### Bug Fixes

* Add file size validation and emoji name validation ([#1423](https://github.com/stoatchat/for-web/issues/1423)) ([8310119](https://github.com/stoatchat/for-web/commit/8310119cf928c6960024142b80905ee29b7ff2f6))
* Add image type filter to image inputs, export type from draft ([#1422](https://github.com/stoatchat/for-web/issues/1422)) ([9322cd2](https://github.com/stoatchat/for-web/commit/9322cd21204efd11f92405487203e3151dffa256))
* Add no cache to the index.html to force cache busting ([#1416](https://github.com/stoatchat/for-web/issues/1416)) ([951676c](https://github.com/stoatchat/for-web/commit/951676ca18a61fa9b966adbc6913d582912ade1f))
* Enable MFA modal is now cancelable ([#1417](https://github.com/stoatchat/for-web/issues/1417)) ([0f41f87](https://github.com/stoatchat/for-web/commit/0f41f871ab53ec779b0e75582303c9f69777eac4))
* HTML formatting ([#1427](https://github.com/stoatchat/for-web/issues/1427)) ([7a60989](https://github.com/stoatchat/for-web/commit/7a60989767c643c772371b3d64d3af808db76b76))
* Make messages non-selectable on ios to enable context menus ([#1418](https://github.com/stoatchat/for-web/issues/1418)) ([025346d](https://github.com/stoatchat/for-web/commit/025346dfb891d1bfc2de22c0090563ef447ecfc5))
* Make the mute icon not red when streaming your own stream ([#1420](https://github.com/stoatchat/for-web/issues/1420)) ([995cc2f](https://github.com/stoatchat/for-web/commit/995cc2fdabfd18dc395fdb4c571406d9363fa402))
* **messaging:** show edited indicator in compact mode ([#1424](https://github.com/stoatchat/for-web/issues/1424)) ([3dfd9c0](https://github.com/stoatchat/for-web/commit/3dfd9c0313e50865ea81cb61481104dc7b355f8a)), closes [#1337](https://github.com/stoatchat/for-web/issues/1337)
* Pip will no longer error when exiting call ([#1421](https://github.com/stoatchat/for-web/issues/1421)) ([0c8473f](https://github.com/stoatchat/for-web/commit/0c8473f536429ac16ab538cf0d9c730c7222d661))
* Sometimes I18n provider would load before activate ([#1413](https://github.com/stoatchat/for-web/issues/1413)) ([cb49651](https://github.com/stoatchat/for-web/commit/cb4965162c17266688fec5d9931705bb5bec552b))
* wrong text colour on the emoji info thingy ([#1411](https://github.com/stoatchat/for-web/issues/1411)) ([c7d39d1](https://github.com/stoatchat/for-web/commit/c7d39d1feacf2eeaeddfd5a0ff95e69d7aa8d9c0))

## [0.14.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.13.1...stoat-for-web-v0.14.0) (2026-07-28)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Add create channel/category opts to respective context menus ([#1076](https://github.com/stoatchat/for-web/issues/1076)) ([8992d07](https://github.com/stoatchat/for-web/commit/8992d079c39099666fb5c073146b3d7a18ee25d2))
* add emoji name and where it is from at the bottom of emoji picker ([#1289](https://github.com/stoatchat/for-web/issues/1289)) ([54b6631](https://github.com/stoatchat/for-web/commit/54b6631bc95d5e4025f7083aeb5079a5c46fec03))
* edit bot username from bot management ui ([#1386](https://github.com/stoatchat/for-web/issues/1386)) ([99e7c6b](https://github.com/stoatchat/for-web/commit/99e7c6b7784ab5471d5c6b3cff569a3ab10cd6c2))


### Bug Fixes

* ability to send DM's to bots ([#1409](https://github.com/stoatchat/for-web/issues/1409)) ([0004174](https://github.com/stoatchat/for-web/commit/0004174e79cb71621992fd96f2f674eb59db9d0d))
* cache material symbols to prevent them from breaking on bad conn ([#1303](https://github.com/stoatchat/for-web/issues/1303)) ([d17b1ea](https://github.com/stoatchat/for-web/commit/d17b1ea35696303461b379dde77ea965310e7f95))
* Don't error out if one of your livekit nodes is down ([#1403](https://github.com/stoatchat/for-web/issues/1403)) ([270c53d](https://github.com/stoatchat/for-web/commit/270c53d96f564070e00cb464c072f8c11208415b))
* Fix bio reactivity in profile editing for users and bots ([#1387](https://github.com/stoatchat/for-web/issues/1387)) ([d078535](https://github.com/stoatchat/for-web/commit/d0785351e700882c0ea5c94e40b73ee6757d38f7))
* Fix fullscreen logic in voice calls to allow context menus ([#1398](https://github.com/stoatchat/for-web/issues/1398)) ([71b35e4](https://github.com/stoatchat/for-web/commit/71b35e4e09eca502d982ebfba2d58d9e98e4ca4f))
* Fix keyboard flicker via VirtualKeyboard API ([#1375](https://github.com/stoatchat/for-web/issues/1375)) ([22affad](https://github.com/stoatchat/for-web/commit/22affad09afa45da86eb76b733c87db6c5c2252c))
* hide avatar and pronoun fields in edit identity modal if not self ([#1408](https://github.com/stoatchat/for-web/issues/1408)) ([45de132](https://github.com/stoatchat/for-web/commit/45de1326c6831dd54e53e7a34311fad8a53324e2))
* IOS context menus work now ([#1400](https://github.com/stoatchat/for-web/issues/1400)) ([e03b5d7](https://github.com/stoatchat/for-web/commit/e03b5d7558ac0a960c6aed96eacb25a4277c886a))
* Jump ui to last message when pressing up to edit last message ([#1390](https://github.com/stoatchat/for-web/issues/1390)) ([60ecb51](https://github.com/stoatchat/for-web/commit/60ecb515d1e035de20292209a21b3625f014987a))
* Links in spoilers & multi-line spoilers ([#1056](https://github.com/stoatchat/for-web/issues/1056)) ([581c89b](https://github.com/stoatchat/for-web/commit/581c89b1d9c55bda1a3759978c78a25e72890854))
* Make copy file link and open file use preview url ([#1389](https://github.com/stoatchat/for-web/issues/1389)) ([57cbfe5](https://github.com/stoatchat/for-web/commit/57cbfe5e20711b4a45837f28dff4e2ce2baf4368))
* Minify PandaCSS & Switch to Terser ([#1406](https://github.com/stoatchat/for-web/issues/1406)) ([38ab7e0](https://github.com/stoatchat/for-web/commit/38ab7e07450fc12b317f0dcd76c1be73666f170f))
* Move server list syncing to TextChannel to fix unable to @ members ([#1392](https://github.com/stoatchat/for-web/issues/1392)) ([ffafe8e](https://github.com/stoatchat/for-web/commit/ffafe8ee40e4321c51270d6f11800d56e073f7a1))
* No longer logs out in dev sometimes ([#1407](https://github.com/stoatchat/for-web/issues/1407)) ([0b5b95e](https://github.com/stoatchat/for-web/commit/0b5b95e439f4a238e253e7b13c5c964f46064e88))
* Partially fix autocomplete, still broken for some plugins ([#1396](https://github.com/stoatchat/for-web/issues/1396)) ([0cfe9f1](https://github.com/stoatchat/for-web/commit/0cfe9f1ff9ae5ea0660de2aea78a21e97a412d34))
* PWA scope is set to "" in non-production builds ([#1376](https://github.com/stoatchat/for-web/issues/1376)) ([fc30735](https://github.com/stoatchat/for-web/commit/fc3073575dc66fe3303a910c15e8c4c1cd02eab1))
* Remove console log for notifications, they work fine now ([#1399](https://github.com/stoatchat/for-web/issues/1399)) ([300699b](https://github.com/stoatchat/for-web/commit/300699b766a0d0a521fb356a7a1f8a76fe9dfd0b))
* Update pronouns UI to be a little more gooder ([#1405](https://github.com/stoatchat/for-web/issues/1405)) ([7bde584](https://github.com/stoatchat/for-web/commit/7bde584261b7c659598aa833295ee15d8ca43935))
* Update stoat.js and send MFA ticket to session delete ([#1388](https://github.com/stoatchat/for-web/issues/1388)) ([42a9292](https://github.com/stoatchat/for-web/commit/42a929290a4e000e1fca9dc3c4baf87bac79e729))
* Use admin.stoatinternal.com for admin links ([#1394](https://github.com/stoatchat/for-web/issues/1394)) ([3821f29](https://github.com/stoatchat/for-web/commit/3821f299414c828316fb39673290f69edae4bd95))
* User profile is clickable again ([#1401](https://github.com/stoatchat/for-web/issues/1401)) ([7ff8816](https://github.com/stoatchat/for-web/commit/7ff88162ad4d32e6c670c4d6f8dac3138f685aa6))
* You can click user card buttons again ([#1404](https://github.com/stoatchat/for-web/issues/1404)) ([56f5d7b](https://github.com/stoatchat/for-web/commit/56f5d7b8b607c12fd912260b7da0ab27fcd68117))

## [0.13.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.13.0...stoat-for-web-v0.13.1) (2026-07-23)


### Bug Fixes

* Correct message preview color in Appearance menu & Add pronouns ([#1368](https://github.com/stoatchat/for-web/issues/1368)) ([11c851f](https://github.com/stoatchat/for-web/commit/11c851fc8c469540d31308d88c4410a255c7e6ae))
* remove marginInlineStart(70px) when opened in a macOS browser ([#1367](https://github.com/stoatchat/for-web/issues/1367)) ([a0f0231](https://github.com/stoatchat/for-web/commit/a0f0231706bd499290a9e1ad3b903564b02ddec9))
* Update livekit sdk to get restrictOwnAudio for screenshare ([#1360](https://github.com/stoatchat/for-web/issues/1360)) ([13c346a](https://github.com/stoatchat/for-web/commit/13c346a69970ecb218668ff86bd3264af9d5ae38))

## [0.13.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.12.1...stoat-for-web-v0.13.0) (2026-07-21)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add pronouns ([#1340](https://github.com/stoatchat/for-web/issues/1340)) ([16cf0e2](https://github.com/stoatchat/for-web/commit/16cf0e275d21bced5fc14c8467bcd7475f91fe61))
* pin message modal ([#1270](https://github.com/stoatchat/for-web/issues/1270)) ([c692b9d](https://github.com/stoatchat/for-web/commit/c692b9d69d81f8f75478e0594bffb8cdcfc7bbcd))


### Bug Fixes

* Hopefully fix translations so they can finally work again? ([#1353](https://github.com/stoatchat/for-web/issues/1353)) ([d2ece96](https://github.com/stoatchat/for-web/commit/d2ece968c5a1f6b48bd3e5a2382fe53a32d85fe2))
* Remove draft log ([#1363](https://github.com/stoatchat/for-web/issues/1363)) ([d441c72](https://github.com/stoatchat/for-web/commit/d441c72e3f735f4e5a532ddd2d4464332a2ecd22))

## [0.12.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.12.0...stoat-for-web-v0.12.1) (2026-07-18)


### Bug Fixes

* Add pwa_scope variable to dockerfile ([#1351](https://github.com/stoatchat/for-web/issues/1351)) ([3db55f3](https://github.com/stoatchat/for-web/commit/3db55f36da32ca996fa418e7770920ce8265be49))

## [0.12.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.11.0...stoat-for-web-v0.12.0) (2026-07-17)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Add a latency checker for all available livekit nodes and choose ([64bdbbb](https://github.com/stoatchat/for-web/commit/64bdbbbac47046fd0dead3391d526bd5b7c91820))


### Bug Fixes

* Add a latency checker for all available livekit nodes and choose ([#1345](https://github.com/stoatchat/for-web/issues/1345)) ([64bdbbb](https://github.com/stoatchat/for-web/commit/64bdbbbac47046fd0dead3391d526bd5b7c91820))

## [0.11.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.10.0...stoat-for-web-v0.11.0) (2026-07-15)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add legal links to the settings page ([#1288](https://github.com/stoatchat/for-web/issues/1288)) ([19866fc](https://github.com/stoatchat/for-web/commit/19866fc3209828dbe2a66121ae3a6679eca3d673))
* helpful loading screen ([#1327](https://github.com/stoatchat/for-web/issues/1327)) ([a9dde04](https://github.com/stoatchat/for-web/commit/a9dde041d6b4d1d77443571a72cf5631c0eda58f))
* Show an icon when users are in voice, video, or screenshare ([#1324](https://github.com/stoatchat/for-web/issues/1324)) ([9d5028c](https://github.com/stoatchat/for-web/commit/9d5028cc5290b8868a952aa0fd7967a4a42bf3e9))
* show the message that is being deleted ([#1320](https://github.com/stoatchat/for-web/issues/1320)) ([fa1a99f](https://github.com/stoatchat/for-web/commit/fa1a99fbc857df5b8d3c46f8b679eb590f044ec8))


### Bug Fixes

* Allow overwriting pwa scope for production ([#1343](https://github.com/stoatchat/for-web/issues/1343)) ([551f07e](https://github.com/stoatchat/for-web/commit/551f07ef425bfd230ec2efbc1aae1576fbfd7431))
* clicking message on profiles and context menu should work now ([#1334](https://github.com/stoatchat/for-web/issues/1334)) ([45134ba](https://github.com/stoatchat/for-web/commit/45134ba647080fba774a3efcc98498197c96ea39))
* Make gifbox videos embed correctly ([#1329](https://github.com/stoatchat/for-web/issues/1329)) ([035a385](https://github.com/stoatchat/for-web/commit/035a38563cf67ad8af3824a1d32437ea7031f431))
* user could report priviledged accounts ([#1319](https://github.com/stoatchat/for-web/issues/1319)) ([9405255](https://github.com/stoatchat/for-web/commit/94052551cc5507a288069fae6ec551ed47a52d24))

## [0.10.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.9.1...stoat-for-web-v0.10.0) (2026-06-30)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add ability to copy links from messages ([#1161](https://github.com/stoatchat/for-web/issues/1161)) ([ff8f37d](https://github.com/stoatchat/for-web/commit/ff8f37d735b2cbcd2cd4757e10b49f312e6a851f))
* Add TranslatedError and use it in register error ([#1317](https://github.com/stoatchat/for-web/issues/1317)) ([dc17de0](https://github.com/stoatchat/for-web/commit/dc17de083bceb954bb798c45b9cf0b3a7b43f5ee))
* android nag screen ([#1276](https://github.com/stoatchat/for-web/issues/1276)) ([96f48f6](https://github.com/stoatchat/for-web/commit/96f48f68f5228d2b384d86e2f5d99c6ddf236a05))
* implement server sidebar in EmojiPicker ([#1250](https://github.com/stoatchat/for-web/issues/1250)) ([c51bbc3](https://github.com/stoatchat/for-web/commit/c51bbc331b03fb717d6b533328970a370de1bc8a))
* make gif picker ready for the box ([#1295](https://github.com/stoatchat/for-web/issues/1295)) ([fb7fe04](https://github.com/stoatchat/for-web/commit/fb7fe040c3cc1b9c44b6990ca2d4c10370f73275))
* Mobile UI for web ([#835](https://github.com/stoatchat/for-web/issues/835)) ([5765187](https://github.com/stoatchat/for-web/commit/57651874172fc31ce713c761d03465072ab530f1))


### Bug Fixes

* Add a confirmation snackbar for when changing your password ([#1306](https://github.com/stoatchat/for-web/issues/1306)) ([df89f31](https://github.com/stoatchat/for-web/commit/df89f319f83f739958f444f22e246bab2fea3a79))
* Add lingui extract to dockerfile ([#1291](https://github.com/stoatchat/for-web/issues/1291)) ([54ac572](https://github.com/stoatchat/for-web/commit/54ac572278a4c7c8dde9e0619d2cd653dccdb895))
* collected messages array staying on preemt breaking chat ([#1310](https://github.com/stoatchat/for-web/issues/1310)) ([6c24e46](https://github.com/stoatchat/for-web/commit/6c24e46d0d0d8ad855dff0ab5486b3c09e899d98))
* defean typo ([#1285](https://github.com/stoatchat/for-web/issues/1285)) ([a52c2a9](https://github.com/stoatchat/for-web/commit/a52c2a94a2fe2cfd19463657386699e0b40cd58f))
* double divider in user context menu for bots ([#1260](https://github.com/stoatchat/for-web/issues/1260)) ([e7df477](https://github.com/stoatchat/for-web/commit/e7df4777cd0bffd7b8069a02d11ba1c2802accfd))
* Enable PWA for dev build for testing ([2b50b0d](https://github.com/stoatchat/for-web/commit/2b50b0d58c83099d4b6868bb1c14d675e059bdb8))
* Make collected messages only collect if channel matches ([#1294](https://github.com/stoatchat/for-web/issues/1294)) ([cef4c0f](https://github.com/stoatchat/for-web/commit/cef4c0fe3374d5228d52f15bdb4d7c85040fb08b))
* Make dockerfile copy packages before installing ([#1284](https://github.com/stoatchat/for-web/issues/1284)) ([7f9d285](https://github.com/stoatchat/for-web/commit/7f9d285fede2b73e5cd6158d02e603ca290901e1))
* make feedback links and language contribute links work ([#1304](https://github.com/stoatchat/for-web/issues/1304)) ([dce8941](https://github.com/stoatchat/for-web/commit/dce89411f9c9732d592b525f0f09f272df8f4cd4))
* Make the message box fetch messages on reconnect ([#1305](https://github.com/stoatchat/for-web/issues/1305)) ([558ebd1](https://github.com/stoatchat/for-web/commit/558ebd14bd5d851f82bf099b4d3bbc81908c24a1))
* Messages should now show up if you send a message viewing history ([#1286](https://github.com/stoatchat/for-web/issues/1286)) ([30e0306](https://github.com/stoatchat/for-web/commit/30e03068f4dada6eaffb75d43bf51dfd73c6292b))
* More efficient CSS breakpoints & adjusted breakpoints to match Material specs ([#1273](https://github.com/stoatchat/for-web/issues/1273)) ([9e73700](https://github.com/stoatchat/for-web/commit/9e737009d583b20bb17cada96d1fbf831ca416e8))
* play GIFs inline on iOS instead of forcing fullscreen ([#1290](https://github.com/stoatchat/for-web/issues/1290)) ([ac87ebb](https://github.com/stoatchat/for-web/commit/ac87ebb2eaf954ba50866937afe303fc4b5625c0))
* Profile modal not opening on mobile & not always closing ([#1311](https://github.com/stoatchat/for-web/issues/1311)) ([fbe11c9](https://github.com/stoatchat/for-web/commit/fbe11c96d8f7bf615eb805921ff8270e06334117))
* Profile modal not opening on mobile w/ touch & not closing when pressing Message or Edit Profile ([fbe11c9](https://github.com/stoatchat/for-web/commit/fbe11c96d8f7bf615eb805921ff8270e06334117))
* slowmode timer goes to 0 now, and shows up above replies ([#1282](https://github.com/stoatchat/for-web/issues/1282)) ([312d6e6](https://github.com/stoatchat/for-web/commit/312d6e6ebebd9beb353ae5ff0eed0b3f803be58e))
* stop system messages from being reportable ([#1262](https://github.com/stoatchat/for-web/issues/1262)) ([5c3da83](https://github.com/stoatchat/for-web/commit/5c3da83d460400cc608afcc2bb5a898348bd2c37))
* use correct length check for mutual groups ([#1254](https://github.com/stoatchat/for-web/issues/1254)) ([d42da62](https://github.com/stoatchat/for-web/commit/d42da62ff91030e96f0b7b6ab125adb1cf616779))
* use correct query in groups length ([d42da62](https://github.com/stoatchat/for-web/commit/d42da62ff91030e96f0b7b6ab125adb1cf616779))
* use override switch for server wide role permissions ([#1313](https://github.com/stoatchat/for-web/issues/1313)) ([8432dca](https://github.com/stoatchat/for-web/commit/8432dca1de12adbda7fb177a9639704a45fa848f))
* use u200B instead of uF800 ([#1268](https://github.com/stoatchat/for-web/issues/1268)) ([684a46c](https://github.com/stoatchat/for-web/commit/684a46c9ecd83f388e29f984dc49f952e6e20de8))

## [0.9.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.9.0...stoat-for-web-v0.9.1) (2026-06-20)


### Bug Fixes

* Add base path to service worker registration check ([#1279](https://github.com/stoatchat/for-web/issues/1279)) ([c3f91f9](https://github.com/stoatchat/for-web/commit/c3f91f9779888efc24e94c27c652bfaa3c2f2723))
* Pass atEnd as a signal to fix acks when clicking on a channel ([#1281](https://github.com/stoatchat/for-web/issues/1281)) ([0f3d024](https://github.com/stoatchat/for-web/commit/0f3d024e49c91099fca29fe3a4a4ad8f85c47799))

## [0.9.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.8.0...stoat-for-web-v0.9.0) (2026-06-19)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add gif providers regex to detect gif providers ([#1243](https://github.com/stoatchat/for-web/issues/1243)) ([26b248e](https://github.com/stoatchat/for-web/commit/26b248e0ea3f8a886e5e3071aa97929fa555b7c3))
* add NFKC normalization to autocomplete ([#1267](https://github.com/stoatchat/for-web/issues/1267)) ([79dc800](https://github.com/stoatchat/for-web/commit/79dc800e8c5f06d6e5b655c36028088b664e1995))
* add toggle for password field visibility ([#1252](https://github.com/stoatchat/for-web/issues/1252)) ([57dbb08](https://github.com/stoatchat/for-web/commit/57dbb087eb1f4df4c877d003fcc6d5ccff07ae6a))
* add toggle for password visibility ([57dbb08](https://github.com/stoatchat/for-web/commit/57dbb087eb1f4df4c877d003fcc6d5ccff07ae6a))


### Bug Fixes

* add missing onSuccess to DeleteRole.tsx ([#1248](https://github.com/stoatchat/for-web/issues/1248)) ([89e8705](https://github.com/stoatchat/for-web/commit/89e87057f652ee1270dd6fa27e0440b4e1fb1797))
* call logout request on logout ([#1197](https://github.com/stoatchat/for-web/issues/1197)) ([21c64ce](https://github.com/stoatchat/for-web/commit/21c64cedbeb52857f5c467e488a9dd7215edb52e))
* Force touch keyboard to resize content window on mobile ([#1253](https://github.com/stoatchat/for-web/issues/1253)) ([c399afd](https://github.com/stoatchat/for-web/commit/c399afdd9ee63d4efb22d8fd91e7f163cb394a0d))
* Persist 'member' prop from preview card to full profile view ([#1216](https://github.com/stoatchat/for-web/issues/1216)) ([54bb75b](https://github.com/stoatchat/for-web/commit/54bb75bd19a8f9672b3a624c1f74eac54350644d))
* prevent all invites from disappearing on deletion ([#1249](https://github.com/stoatchat/for-web/issues/1249)) ([9915ab0](https://github.com/stoatchat/for-web/commit/9915ab0f5cba647410667d289293a2a0dc2f1ecf))
* use `mise assets` for prod release ([#1278](https://github.com/stoatchat/for-web/issues/1278)) ([90f0fe8](https://github.com/stoatchat/for-web/commit/90f0fe8f73000fd50d55e4882d1cd46b1f9c79e3))

## [0.8.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.7.0...stoat-for-web-v0.8.0) (2026-06-16)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Add push notifications to the service worker of the PWA ([#882](https://github.com/stoatchat/for-web/issues/882)) ([d5abc61](https://github.com/stoatchat/for-web/commit/d5abc61575b5b23a492fae2d323de5a734e6e2f0))
* add role icons to member sidebar ([#1194](https://github.com/stoatchat/for-web/issues/1194)) ([2f0c50a](https://github.com/stoatchat/for-web/commit/2f0c50af7dee26bb2e2ead39f51633ac184f3123))
* add screenshare audio with muting capabilities ([#1055](https://github.com/stoatchat/for-web/issues/1055)) ([f44c42f](https://github.com/stoatchat/for-web/commit/f44c42f6f7c7b3ba14147bcd08dd786831c6fb7e))
* Add sounds ([#1206](https://github.com/stoatchat/for-web/issues/1206)) ([5b51f05](https://github.com/stoatchat/for-web/commit/5b51f05d9f51e6d2c530e9f0ca40cd60eb5d1599))
* Device resize hooks (prep for Mobile/Tablet UI) ([#1196](https://github.com/stoatchat/for-web/issues/1196)) ([ffc1e4e](https://github.com/stoatchat/for-web/commit/ffc1e4eec9a3551fc535455343b3ef0d96374ea7))
* slowmode in text channels ([#1166](https://github.com/stoatchat/for-web/issues/1166)) ([291950b](https://github.com/stoatchat/for-web/commit/291950b61b3e63f58e13686cd1cbe3c6cfccd233))
* Video device option in voice settings ([#1086](https://github.com/stoatchat/for-web/issues/1086)) ([45b7a96](https://github.com/stoatchat/for-web/commit/45b7a9613e4741ba828280756daff54c1f93cbc2))
* Voice Call Button in header ([#1025](https://github.com/stoatchat/for-web/issues/1025)) ([5c91d55](https://github.com/stoatchat/for-web/commit/5c91d550a64e0b717de155becf28f265e987f73c))


### Bug Fixes

* Add button action timeout to solve click-through issue on touch devices ([#1092](https://github.com/stoatchat/for-web/issues/1092)) ([3faddcc](https://github.com/stoatchat/for-web/commit/3faddcce38d721e168357c8b46dae73b6e8ff656))
* Config fixes for TSConfig root dir & VSCode search ignores ([#1195](https://github.com/stoatchat/for-web/issues/1195)) ([fbd65f5](https://github.com/stoatchat/for-web/commit/fbd65f566d94f1234ee8cdc0350aa64e71b2e8d9))
* Don't show video option if video is off ([#1219](https://github.com/stoatchat/for-web/issues/1219)) ([f979a22](https://github.com/stoatchat/for-web/commit/f979a222b9729626431a6c75962c6003a78b81d1))
* Failing build due to TS possible null error ([#1247](https://github.com/stoatchat/for-web/issues/1247)) ([0acdff6](https://github.com/stoatchat/for-web/commit/0acdff680aebcbf902be55137ce4424c60957bac))
* Fix regression for member side bar caching ([#1220](https://github.com/stoatchat/for-web/issues/1220)) ([ad6e0e2](https://github.com/stoatchat/for-web/commit/ad6e0e2e5a86809818ea700b769e148d954cd7b2))
* Make dialogs appear above User Card & User Profile, modals consistently auto-dismiss User Card ([#1029](https://github.com/stoatchat/for-web/issues/1029)) ([29b053c](https://github.com/stoatchat/for-web/commit/29b053cd4da0416015383d23f91a8d341c6697b6))
* message replies with attachments ([#1265](https://github.com/stoatchat/for-web/issues/1265)) ([e81ad16](https://github.com/stoatchat/for-web/commit/e81ad167b6547428fc0da831b9d7e707fb8b115d))
* monospace and interface font not being saved ([#1036](https://github.com/stoatchat/for-web/issues/1036)) ([967d727](https://github.com/stoatchat/for-web/commit/967d72766ef7ee24296b3ab4b3b8e4b151d6b732))
* Mute users when they deafen ([#1210](https://github.com/stoatchat/for-web/issues/1210)) ([1abb9e3](https://github.com/stoatchat/for-web/commit/1abb9e3f67732d058e7281aad3b5a0c85e026280))
* Off-center loading progress wheel is now nice n centered ([#1200](https://github.com/stoatchat/for-web/issues/1200)) ([e76cb3b](https://github.com/stoatchat/for-web/commit/e76cb3baf8a4c0a0ba47ca81a7ea5e3d9b8a91c6))
* prevent edited message from saving with the same content ([#1221](https://github.com/stoatchat/for-web/issues/1221)) ([d50a97c](https://github.com/stoatchat/for-web/commit/d50a97c3ede7ecf46886978033eb5e94cc763c78))
* **profile:** avatar toggle closes status menu properly ([#1126](https://github.com/stoatchat/for-web/issues/1126)) ([09e6d16](https://github.com/stoatchat/for-web/commit/09e6d16f700488c245a4edfb4344e486b41b94de))
* role icons not removing when pressing save ([#1192](https://github.com/stoatchat/for-web/issues/1192)) ([e36b909](https://github.com/stoatchat/for-web/commit/e36b9092fd50696a543f6293a2a5953ae8244805))
* Spacing around emoji/link/markdown in reply preview ([#1022](https://github.com/stoatchat/for-web/issues/1022)) ([8ca71f2](https://github.com/stoatchat/for-web/commit/8ca71f2a6c5d8faf0531fe337594408b7ce91879))
* Strip HTML from error strings ([#1059](https://github.com/stoatchat/for-web/issues/1059)) ([308f411](https://github.com/stoatchat/for-web/commit/308f411a4bbcfd0f4f70b4c80ac755ffc7d5c521))
* Update resize observer implementation in VoiceCallCard ([#1218](https://github.com/stoatchat/for-web/issues/1218)) ([3f36e8a](https://github.com/stoatchat/for-web/commit/3f36e8ad351185e819ed0e779422770c639d6fc4))
* Use a much more acceptable sound for message notifications ([#1259](https://github.com/stoatchat/for-web/issues/1259)) ([4bf46dc](https://github.com/stoatchat/for-web/commit/4bf46dcf7bd1cff16dbc3a65729ab822d474ad0b))
* Use correct formatter, remove bad line from tsconfig.json ([829edf2](https://github.com/stoatchat/for-web/commit/829edf29558c4b6f24195df75a9d2b454616935b))


### Reverts

* "chore(deps): update dependency @lezer/highlight to v1.2.3" ([#1242](https://github.com/stoatchat/for-web/issues/1242)) ([4bbc06c](https://github.com/stoatchat/for-web/commit/4bbc06c5e2e37c38caee5275c0dee3bd64a05966))

## [0.7.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.6.0...stoat-for-web-v0.7.0) (2026-05-21)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* changelogs ([#1175](https://github.com/stoatchat/for-web/issues/1175)) ([e5ab20b](https://github.com/stoatchat/for-web/commit/e5ab20bda7a8b67c55255c937aeb13b9a959067a))
* role icons ([#1173](https://github.com/stoatchat/for-web/issues/1173)) ([ae04583](https://github.com/stoatchat/for-web/commit/ae0458349cf2f7568bf2cfa2e7c8148d7f00ed07))


### Bug Fixes

* bypass canSend() check if passing `useContent` for gifbox ([#1174](https://github.com/stoatchat/for-web/issues/1174)) ([f2649e2](https://github.com/stoatchat/for-web/commit/f2649e248090192e2f33c5072448a1795c04bd0c))
* Checkboxs firing multiple onClick events when nested inside a CategoryButton ([#937](https://github.com/stoatchat/for-web/issues/937)) ([2208cb9](https://github.com/stoatchat/for-web/commit/2208cb912216bc7db23a5a1efbcbcf5ba40d188f))
* focus the text box when typing anything but space ([44e7501](https://github.com/stoatchat/for-web/commit/44e7501c2d86d5c714e83a544751c90fe370b1d8))
* focus the text box when typing anything but space  ([#1179](https://github.com/stoatchat/for-web/issues/1179)) ([44e7501](https://github.com/stoatchat/for-web/commit/44e7501c2d86d5c714e83a544751c90fe370b1d8))
* make remove all reactions action require ManageMessages permission ([#1150](https://github.com/stoatchat/for-web/issues/1150)) ([9a54a4d](https://github.com/stoatchat/for-web/commit/9a54a4de5212e8a65d16ac0d16312a98a41ed2c7))
* Make the sync store only update if remote is different than local ([#1031](https://github.com/stoatchat/for-web/issues/1031)) ([78facb8](https://github.com/stoatchat/for-web/commit/78facb83985e51739c1cc2a775809b4a601b9a38))
* remove member option was not showing correctly ([#1170](https://github.com/stoatchat/for-web/issues/1170)) ([5aba840](https://github.com/stoatchat/for-web/commit/5aba84040abd7c8f6fdb677e3df5f578d180dc1b))
* Render channel links as in app scope as well ([#1172](https://github.com/stoatchat/for-web/issues/1172)) ([96bfb69](https://github.com/stoatchat/for-web/commit/96bfb69ad20a6f45f3164978e55bc9c82d52e277))
* Sync settings on login instead of on load ([#1190](https://github.com/stoatchat/for-web/issues/1190)) ([f437ce5](https://github.com/stoatchat/for-web/commit/f437ce5a70023d9ae4fb8da80d6d776d2f4b7671))
* update emoji mapping generator to remove ALL varsels ([#1187](https://github.com/stoatchat/for-web/issues/1187)) ([a23c8dc](https://github.com/stoatchat/for-web/commit/a23c8dcee062426a5ec4f6b66f3a8ee408ce338f))

## [0.6.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.5.0...stoat-for-web-v0.6.0) (2026-05-16)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Add an error for messages being too long and a countdown ([#1131](https://github.com/stoatchat/for-web/issues/1131)) ([e146e26](https://github.com/stoatchat/for-web/commit/e146e26167f5ef3aa5287674a2f30e6f1b22d47c))
* add message deletion options to ban member dialog ([#1128](https://github.com/stoatchat/for-web/issues/1128)) ([bb04578](https://github.com/stoatchat/for-web/commit/bb0457829da1a0be9c30c7336c2a5989c30b2c73))
* add snackbar UI component and directive ([#1146](https://github.com/stoatchat/for-web/issues/1146)) ([7da41cd](https://github.com/stoatchat/for-web/commit/7da41cd1add3874060e2065260286cc4f022432a))
* allow removing members from groups ([#1110](https://github.com/stoatchat/for-web/issues/1110)) ([aed01b8](https://github.com/stoatchat/for-web/commit/aed01b83132a1728a5d201f2f44694b56f57be28))
* quick access user profile and DM in context menu ([#989](https://github.com/stoatchat/for-web/issues/989)) ([748d140](https://github.com/stoatchat/for-web/commit/748d140ce00658a18136809af121ab87afd6c17e))
* screen picker for windows desktop screen sharing ([#1124](https://github.com/stoatchat/for-web/issues/1124)) ([7c1f1e6](https://github.com/stoatchat/for-web/commit/7c1f1e6ad0c7bd78f0ccdbaa67eca9e8b4ba207f))
* Screen share settings UI modal ([#1111](https://github.com/stoatchat/for-web/issues/1111)) ([84677f8](https://github.com/stoatchat/for-web/commit/84677f8f8f2b3c50fd7b012c0c9172b78f10ee7a))
* Use default upload file size limit from configuration ([#1130](https://github.com/stoatchat/for-web/issues/1130)) ([42071c2](https://github.com/stoatchat/for-web/commit/42071c24c6c3223d969e28a1ce53463bf5cb96b1))


### Bug Fixes

* [@mentions](https://github.com/mentions) in DMs show users not in the DM ([#1149](https://github.com/stoatchat/for-web/issues/1149)) ([8294108](https://github.com/stoatchat/for-web/commit/8294108f5441a833ec7cd2d6728b599913394b5a))
* also check if the member is the owner on UserProfileRoles.tsx ([#1053](https://github.com/stoatchat/for-web/issues/1053)) ([a7a70ee](https://github.com/stoatchat/for-web/commit/a7a70ee7ef0be019a26ebbfe05b2c42172c9958b))
* apply shared scrollbar styles to chat input ([0b94704](https://github.com/stoatchat/for-web/commit/0b94704c061dfacb8e0d1f7558ef0c920c52d8f6))
* autoscrolling bug on chrome and desktop when adding messages ([#1160](https://github.com/stoatchat/for-web/issues/1160)) ([60a6e5e](https://github.com/stoatchat/for-web/commit/60a6e5e5ea5b530781a190f68c2ec266c2deaa23))
* chat input custom scrollbar ([#1060](https://github.com/stoatchat/for-web/issues/1060)) ([0b94704](https://github.com/stoatchat/for-web/commit/0b94704c061dfacb8e0d1f7558ef0c920c52d8f6))
* fix translation for hide/show others ([99540ef](https://github.com/stoatchat/for-web/commit/99540eff494a861e8b4fe9e38b78df367863e504))
* Map edit message up keybind before default keybinds in texteditor2 ([#1159](https://github.com/stoatchat/for-web/issues/1159)) ([fca0570](https://github.com/stoatchat/for-web/commit/fca0570d21f8a73420559ed5797109fc861a8f2c))
* properly check if link is in scope of app ([#1037](https://github.com/stoatchat/for-web/issues/1037)) ([b42324b](https://github.com/stoatchat/for-web/commit/b42324bd194a5a2d81ab3c0a9b3a466826f55af6))
* Remove unused voice hook to fix lint error ([#1148](https://github.com/stoatchat/for-web/issues/1148)) ([80e8138](https://github.com/stoatchat/for-web/commit/80e81385c8e24640420687f73ce88605b27be29b))
* show friendly errors ([#1142](https://github.com/stoatchat/for-web/issues/1142)) ([ca39fda](https://github.com/stoatchat/for-web/commit/ca39fda3721b6a1ecd4e57fe7ee7d0ecc7029145))
* translate hide/show others correctly ([#1121](https://github.com/stoatchat/for-web/issues/1121)) ([99540ef](https://github.com/stoatchat/for-web/commit/99540eff494a861e8b4fe9e38b78df367863e504))
* Use 'new-password' field in account creation form ([#1052](https://github.com/stoatchat/for-web/issues/1052)) ([ef5428e](https://github.com/stoatchat/for-web/commit/ef5428eec624bb1a5ec4022a56adb464d6ca1fb9))

## [0.5.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.4.0...stoat-for-web-v0.5.0) (2026-04-12)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Remember mic mute setting ([#1087](https://github.com/stoatchat/for-web/issues/1087)) ([899a6c1](https://github.com/stoatchat/for-web/commit/899a6c11bf8714fff31771926b7ad807301741d7))


### Bug Fixes

* drag indicator using wrong colour on dark mode ([#1094](https://github.com/stoatchat/for-web/issues/1094)) ([cfe0800](https://github.com/stoatchat/for-web/commit/cfe0800c866c303061e16f9502a9898d18002465))
* Make the invite code box not disabled to fix missing invite ([#1078](https://github.com/stoatchat/for-web/issues/1078)) ([336dce1](https://github.com/stoatchat/for-web/commit/336dce15d808a1590e982047c0f76768c44233b8))
* perfectly center notification badge number inside the DM list circle ([#1051](https://github.com/stoatchat/for-web/issues/1051)) ([df7ed0b](https://github.com/stoatchat/for-web/commit/df7ed0ba5a124fdfaa379bdc5b090caac5738b83))
* **scrollable:** only show scrollbar on hover when content overflows ([#1095](https://github.com/stoatchat/for-web/issues/1095)) ([d1344eb](https://github.com/stoatchat/for-web/commit/d1344eb3767f4353e459449cb7744355e88270e6))

## [0.4.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.3.0...stoat-for-web-v0.4.0) (2026-04-10)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* Accept autocomplete suggestion w/ tab ([#1003](https://github.com/stoatchat/for-web/issues/1003)) ([cfdbcd3](https://github.com/stoatchat/for-web/commit/cfdbcd37c096af390858383ef28ae6984a53edf6))
* Accept autocomplete suggestion w/ tab, or accept emoji with a seocnd ':' ([cfdbcd3](https://github.com/stoatchat/for-web/commit/cfdbcd37c096af390858383ef28ae6984a53edf6))
* add automatic gain control to voice processing options ([#953](https://github.com/stoatchat/for-web/issues/953)) ([b169f94](https://github.com/stoatchat/for-web/commit/b169f945682c191744a46ce4537a20e465d05fba))
* Add invite_only support, add invite code field ([#1013](https://github.com/stoatchat/for-web/issues/1013)) ([50e9a38](https://github.com/stoatchat/for-web/commit/50e9a38229cc58c630fb03736fbeff961b2a4b3e))
* Add Toggleable Enhanced Noise Suppression Using RNNoise ([#783](https://github.com/stoatchat/for-web/issues/783)) ([15c19df](https://github.com/stoatchat/for-web/commit/15c19df95390d01967089d3727c76ca4223aecdf))
* copy username from modal/card ([#1044](https://github.com/stoatchat/for-web/issues/1044)) ([2d91cca](https://github.com/stoatchat/for-web/commit/2d91cca7dade23a927e872b4b42078b540343e95))
* new voice ui better suited for video and screen share with focus feature ([#1090](https://github.com/stoatchat/for-web/issues/1090)) ([1dd3270](https://github.com/stoatchat/for-web/commit/1dd32704619b8d4bf88ae8921159ff3d9912ce01))


### Bug Fixes

* add missing jest-mocks package.json COPY in Dockerfile ([#994](https://github.com/stoatchat/for-web/issues/994)) ([1e595d8](https://github.com/stoatchat/for-web/commit/1e595d8b1e775e871a1f0d4c66e70c41679ddb51))
* add VITE_GIFBOX_URL to Docker build and runtime injection ([#995](https://github.com/stoatchat/for-web/issues/995)) ([039e9ca](https://github.com/stoatchat/for-web/commit/039e9ca58430d4f10e51c35dcfe98e97f22727f4))
* apply shared scrollable styles to autocomplete tooltip ([0a97cdb](https://github.com/stoatchat/for-web/commit/0a97cdbbf10d8af6eb3fc917aa003204629c61d1))
* Bypass email registration page if the server configuration has email disabled ([#760](https://github.com/stoatchat/for-web/issues/760)) ([ec8b30f](https://github.com/stoatchat/for-web/commit/ec8b30fab6523eddb9fc81085f2e013e85e4d6f5))
* Change underlined element for username click-to-copy ([#1058](https://github.com/stoatchat/for-web/issues/1058)) ([e9a60b6](https://github.com/stoatchat/for-web/commit/e9a60b603096115d8aded7f8f8c7ea5b054acd4a))
* Dark theme flashbangs ([#1020](https://github.com/stoatchat/for-web/issues/1020)) ([c6bce05](https://github.com/stoatchat/for-web/commit/c6bce055d71c88f8c44eeaed89f00b579c741d23))
* ensure mfa ticket is created before deleting server ([#876](https://github.com/stoatchat/for-web/issues/876)) ([161a205](https://github.com/stoatchat/for-web/commit/161a2059a96e8b0b0d0d33b5ae6698007b3064b0))
* hide alert if server is muted ([#849](https://github.com/stoatchat/for-web/issues/849)) ([8fc3b5e](https://github.com/stoatchat/for-web/commit/8fc3b5ef003e0b11e6a3f3f651b0591e03e603b0))
* info timestamp wrapping causing additional space below messages ([#719](https://github.com/stoatchat/for-web/issues/719)) ([d993343](https://github.com/stoatchat/for-web/commit/d99334318c0f561b92de3a926fbf702cb88294f6))
* Ko-Fi link homepage ([1273de4](https://github.com/stoatchat/for-web/commit/1273de485fe4554ba968f1c4559d751fcdd7071a))
* Ko-Fi link on Homepage ([#1082](https://github.com/stoatchat/for-web/issues/1082)) ([1273de4](https://github.com/stoatchat/for-web/commit/1273de485fe4554ba968f1c4559d751fcdd7071a))
* Limit the length of various fields ([#801](https://github.com/stoatchat/for-web/issues/801)) ([cf1e9b6](https://github.com/stoatchat/for-web/commit/cf1e9b6e7cdae2a197c6734fd538e8f88263dd0e))
* Make ProfileJoined.tsx adhere to locale ([#972](https://github.com/stoatchat/for-web/issues/972)) ([42d46f3](https://github.com/stoatchat/for-web/commit/42d46f35b87fd9b5f45b80a55e10eb2f3d48c80b))
* May fix dark theme flashbangs as reported in [#606](https://github.com/stoatchat/for-web/issues/606) ([c6bce05](https://github.com/stoatchat/for-web/commit/c6bce055d71c88f8c44eeaed89f00b579c741d23))
* Role autocomplete ([#1075](https://github.com/stoatchat/for-web/issues/1075)) ([e0362e4](https://github.com/stoatchat/for-web/commit/e0362e4ca15954aaae996bda261e5322ddbf0f55))
* Server deletion using wrong credentials ([161a205](https://github.com/stoatchat/for-web/commit/161a2059a96e8b0b0d0d33b5ae6698007b3064b0))
* unify autocomplete scrollbar styling via shared scrollable classes ([#1062](https://github.com/stoatchat/for-web/issues/1062)) ([0a97cdb](https://github.com/stoatchat/for-web/commit/0a97cdbbf10d8af6eb3fc917aa003204629c61d1))
* zoomed-in browser view hiding thumbnails ([#885](https://github.com/stoatchat/for-web/issues/885)) ([f4304f1](https://github.com/stoatchat/for-web/commit/f4304f14a54bfd55ce0a76ed20d9b52969885b5c))

## [0.3.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.2.1...stoat-for-web-v0.3.0) (2026-03-03)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add button to rename categories ([#633](https://github.com/stoatchat/for-web/issues/633)) ([c3042a0](https://github.com/stoatchat/for-web/commit/c3042a094e4159705b176e4d312d9018cdcb97bb))
* add delete bot button back to ViewBot component ([#808](https://github.com/stoatchat/for-web/issues/808)) ([64fd6af](https://github.com/stoatchat/for-web/commit/64fd6af7b7e2aeea76bc564025062ce73bef93e9))
* add support for all possible languages for codeblock syntax highlighting ([#796](https://github.com/stoatchat/for-web/issues/796)) ([fd373b2](https://github.com/stoatchat/for-web/commit/fd373b219beb149c9df776adbaff79180733d172))
* Adds a Docker Build for the Web Client ([#697](https://github.com/stoatchat/for-web/issues/697)) ([6c5970f](https://github.com/stoatchat/for-web/commit/6c5970f9865b3bfb5cdbcfceb99676f1a40cc3b8))
* Enable video with an env var ([#847](https://github.com/stoatchat/for-web/issues/847)) ([928e898](https://github.com/stoatchat/for-web/commit/928e898bc16446dcbe50f720541fd5983fc80d91))
* make gifbox URL configurable via VITE_GIFBOX_URL env var ([#695](https://github.com/stoatchat/for-web/issues/695)) ([eeca7c9](https://github.com/stoatchat/for-web/commit/eeca7c903d3152a4dc176f652e52d89ce9763e36))
* start Stoat in tray on startup ([#802](https://github.com/stoatchat/for-web/issues/802)) ([cd1497b](https://github.com/stoatchat/for-web/commit/cd1497b76d8221d55cf57fd04845f940477913a5))


### Bug Fixes

* Docker Build for AMD64 ([#838](https://github.com/stoatchat/for-web/issues/838)) ([addb6b7](https://github.com/stoatchat/for-web/commit/addb6b7c84bf3852691f3311470e714bbe9b5522))
* give message box a maximum height ([#762](https://github.com/stoatchat/for-web/issues/762)) ([f015b12](https://github.com/stoatchat/for-web/commit/f015b12d4a8cb0b2414a137ae874d9c45f4e7ebf))
* hidden drop down when in dialog ([#819](https://github.com/stoatchat/for-web/issues/819)) ([af84fe1](https://github.com/stoatchat/for-web/commit/af84fe175450e61fc0ef60a81808a0a7813074cf))
* ignore deleted role IDs ([#777](https://github.com/stoatchat/for-web/issues/777)) ([57e9ff5](https://github.com/stoatchat/for-web/commit/57e9ff5fa16a863021d6a44d0a538b970cc3b93a))
* incorrect i18n strings causing client lockup ([d07af16](https://github.com/stoatchat/for-web/commit/d07af166e4ff0a67afe1b52b9a39828cb7193580))
* incorrect language format locking up app when blocked user types in chat ([#948](https://github.com/stoatchat/for-web/issues/948)) ([d07af16](https://github.com/stoatchat/for-web/commit/d07af166e4ff0a67afe1b52b9a39828cb7193580))
* Preserve message ID in anchor links ([#714](https://github.com/stoatchat/for-web/issues/714)) ([4ad6990](https://github.com/stoatchat/for-web/commit/4ad69901e7cfca355d08c042ef52960fe5fe6cd1))
* remove version date because it is not being updated ([#749](https://github.com/stoatchat/for-web/issues/749)) ([eb9667d](https://github.com/stoatchat/for-web/commit/eb9667dfa1d4db4edc5e3c4f4b3d33a620f5c901))
* Updated README.md to include connecting to official backend ([#751](https://github.com/stoatchat/for-web/issues/751)) ([b7d120c](https://github.com/stoatchat/for-web/commit/b7d120c0978e26924aa628ef9c594c4844556086))
* use correct start path for PWA ([#718](https://github.com/stoatchat/for-web/issues/718)) ([a113e21](https://github.com/stoatchat/for-web/commit/a113e2171224aa1938cd2b37793c43aa10397842))

## [0.2.1](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.2.0...stoat-for-web-v0.2.1) (2026-02-13)


### Bug Fixes

* hot fix stoat dev server, more explicit errors (for tom 💜) ([#713](https://github.com/stoatchat/for-web/issues/713)) ([213707a](https://github.com/stoatchat/for-web/commit/213707a1f91a911c26956b97dc31cee90bb18b09))
* prioritize masquerade name on displayed username ([#706](https://github.com/stoatchat/for-web/issues/706)) ([8fea866](https://github.com/stoatchat/for-web/commit/8fea866f585ee46d69625504280a13856fd0d7da))

## [0.2.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.1.0...stoat-for-web-v0.2.0) (2026-02-12)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* create invite button in invite management tab ([#596](https://github.com/stoatchat/for-web/issues/596)) ([0e93bf8](https://github.com/stoatchat/for-web/commit/0e93bf85b2159e63d1b28bc5c15997ee2bcca9fd))
* new stable message list view ([#580](https://github.com/stoatchat/for-web/issues/580)) ([f9cda02](https://github.com/stoatchat/for-web/commit/f9cda02c280a6094a8fd889566c10d1536c6d714))
* save 'next path' if login is required to app ([#611](https://github.com/stoatchat/for-web/issues/611)) ([37e6dd9](https://github.com/stoatchat/for-web/commit/37e6dd965ff78b38abd4c721424d7121303e8cbe))
* stoat branding! ([#688](https://github.com/stoatchat/for-web/issues/688)) ([b3852b9](https://github.com/stoatchat/for-web/commit/b3852b9db72a278f7a9512d87d9295c3e1efe6f8))


### Bug Fixes

* aggressively cull members list (workaround) ([#685](https://github.com/stoatchat/for-web/issues/685)) ([cfbeb7c](https://github.com/stoatchat/for-web/commit/cfbeb7ce4c94f7799168f17aea48bf667f254903))
* always darken background behind invite modal ([#612](https://github.com/stoatchat/for-web/issues/612)) ([8229f1e](https://github.com/stoatchat/for-web/commit/8229f1e80ed2f602fafa4b7cc4acd2e5de4b08a7))
* call removeFriend() on "Cancel friend request" button click ([#623](https://github.com/stoatchat/for-web/issues/623)) ([a9fd6f6](https://github.com/stoatchat/for-web/commit/a9fd6f627efeecb829bd76d235f1529827a7f73b))
* checkboxes doubble toggle, autostart and made toggle logic reusable ([#666](https://github.com/stoatchat/for-web/issues/666)) ([5feb3b0](https://github.com/stoatchat/for-web/commit/5feb3b07a6af47fbc6bcb29539d9d74ef31704ec))
* do not run lingui on release please branches ([#692](https://github.com/stoatchat/for-web/issues/692)) ([9a5ecba](https://github.com/stoatchat/for-web/commit/9a5ecba9236310f2b25bd5dbad0a37c151fdc812))
* don't show legacy redirect on desktop ([#613](https://github.com/stoatchat/for-web/issues/613)) ([46b3e9a](https://github.com/stoatchat/for-web/commit/46b3e9a4ca72bf52debcc925927bd0092b8ca919))
* email field autocomplete not working for some browsers ([#671](https://github.com/stoatchat/for-web/issues/671)) ([f9684e2](https://github.com/stoatchat/for-web/commit/f9684e2d083d1988bf7cb23a0df5552f0c9fffe4))
* prioritize displayname over username on messages ([#595](https://github.com/stoatchat/for-web/issues/595)) ([9ffc252](https://github.com/stoatchat/for-web/commit/9ffc25250f4ec530459bcf21e93a8fbe33b38093))
* reacting to messages when pack is set ([#645](https://github.com/stoatchat/for-web/issues/645)) ([d368a5f](https://github.com/stoatchat/for-web/commit/d368a5f5b85f568eba014cd6397bcda54e4b8f7a))
* use old-admin subdomain instead of legacy-admin ([#637](https://github.com/stoatchat/for-web/issues/637)) ([bfe96e9](https://github.com/stoatchat/for-web/commit/bfe96e9c8be4461db6441899fda6b3bff310be3d))

## [0.1.0](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.0.14...stoat-for-web-v0.1.0) (2026-01-21)


### Features

* **Administrator:** a role permission that gives every right in every channel, private ones too, whatever their settings say. It sits first under Admin on a role (never on Everyone or a channel), says the role can do everything except what only the owner can do, and only an administrator or the owner can switch it. Who can see this channel marks such a role as seeing every channel.


* add custom accent picker for appearance ([#535](https://github.com/stoatchat/for-web/issues/535)) ([72ef98b](https://github.com/stoatchat/for-web/commit/72ef98b51f66f2d96f41c8dd52616bd675631062))
* add system message channel config options ([#564](https://github.com/stoatchat/for-web/issues/564)) ([c807475](https://github.com/stoatchat/for-web/commit/c807475a614b3442953d9daabc03be628f84c01b))
* animate profile picture on hover ([#553](https://github.com/stoatchat/for-web/issues/553)) ([8427333](https://github.com/stoatchat/for-web/commit/8427333f54ec7f342b5e4d5e796e06f23dc49de5))


### Bug Fixes

* allow pinning messages in directmessages ([#583](https://github.com/stoatchat/for-web/issues/583)) ([3388af3](https://github.com/stoatchat/for-web/commit/3388af30c3b591f959544666db8efd48fdcaa0d8))
* check m3Variant in theme clean function ([#571](https://github.com/stoatchat/for-web/issues/571)) ([493ebef](https://github.com/stoatchat/for-web/commit/493ebefa0752a683cbe09072719320ccca8c56fb))
* codemirror bounding box not taking full composer height ([#550](https://github.com/stoatchat/for-web/issues/550)) ([96ceca1](https://github.com/stoatchat/for-web/commit/96ceca1d1b1a77b08afb538b276d7e6eda819de7))
* hide server settings cog and hide settings action in ServerInfo modal ([#542](https://github.com/stoatchat/for-web/issues/542)) ([2f7142f](https://github.com/stoatchat/for-web/commit/2f7142fdc126ee5f0a3bb450d490dc4f5b24f8b8))
* make reset token button functional ([#568](https://github.com/stoatchat/for-web/issues/568)) ([08af789](https://github.com/stoatchat/for-web/commit/08af789658c6dbd91e2d595a2140b877b99b931a))
* mention context menu option not appearing ([#567](https://github.com/stoatchat/for-web/issues/567)) ([81160f4](https://github.com/stoatchat/for-web/commit/81160f459de0fe8b685d2e5dddf3ae96e1ab7af1))
* properly use emoji preference on textEditor ([#540](https://github.com/stoatchat/for-web/issues/540)) ([f0dad75](https://github.com/stoatchat/for-web/commit/f0dad75d30ee04cdb1b218e15f1c3804b53d9611))
* Report Content Message overflows with embeds.  ([#538](https://github.com/stoatchat/for-web/issues/538)) ([92358b3](https://github.com/stoatchat/for-web/commit/92358b3b2e2766e24429936f2bc1ec7965e9bf97))
* Safari avatars not loading ([#551](https://github.com/stoatchat/for-web/issues/551)) ([e5400a0](https://github.com/stoatchat/for-web/commit/e5400a007b9edafe9f981ac0aba23b49461b46ca))
* use ch unit instead of px to avoid wrapping ([#560](https://github.com/stoatchat/for-web/issues/560)) ([5edaf86](https://github.com/stoatchat/for-web/commit/5edaf86ee36c5d9d415eb5f2427a24d2549d71be))

## [0.0.14](https://github.com/stoatchat/for-web/compare/stoat-for-web-v0.0.13...stoat-for-web-v0.0.14) (2025-11-19)


### Bug Fixes

* don't try to render age gate if channel is missing entirely ([#525](https://github.com/stoatchat/for-web/issues/525)) ([a12d9c1](https://github.com/stoatchat/for-web/commit/a12d9c1799278343cedad487bf0e006013bc5658))
* hardware acceleration config button ([#524](https://github.com/stoatchat/for-web/issues/524)) ([ed90f66](https://github.com/stoatchat/for-web/commit/ed90f664cadc6b11d31521e2d5e9bf1fe081a511))
* links in settings, spellchecking, bot creation, U.S. dayjs locale, confirm msg delete by enter ([#521](https://github.com/stoatchat/for-web/issues/521)) ([5ac1409](https://github.com/stoatchat/for-web/commit/5ac140985602b578ddddcf38d10493d9a15dc42a))
* prevent duplicate link warning modals ([#516](https://github.com/stoatchat/for-web/issues/516)) ([1f39479](https://github.com/stoatchat/for-web/commit/1f394793ef2499eaf2700336b408791104b856e9))
* reset profile bio from latest data ([#515](https://github.com/stoatchat/for-web/issues/515)) ([7f0d46e](https://github.com/stoatchat/for-web/commit/7f0d46e8dc71d2824ba9262f1b6aec946ae90506))
* sliders in appearance not rendering ([#518](https://github.com/stoatchat/for-web/issues/518)) ([f6a0377](https://github.com/stoatchat/for-web/commit/f6a0377227519428ef560e82a45e3d69265d4db1))
* truncate UserMenu status text ([#517](https://github.com/stoatchat/for-web/issues/517)) ([1332562](https://github.com/stoatchat/for-web/commit/133256223ccf6c8826ef63b6b234a1d7319a4fa3))

[Unreleased]: https://github.com/zrzur/web/compare/v27.2.0...HEAD
[27.2.0]: https://github.com/zrzur/web/releases/tag/v27.2.0
[27.1.0]: https://github.com/zrzur/web/releases/tag/v27.1.0
[27.0.3]: https://github.com/zrzur/web/releases/tag/v27.0.3
[27.0.0]: https://github.com/zrzur/web/releases/tag/v27.0.0
[26.5.2]: https://github.com/zrzur/web/releases/tag/v26.5.2
[26.5.1]: https://github.com/zrzur/web/releases/tag/v26.5.1
[26.5.0]: https://github.com/zrzur/web/releases/tag/v26.5.0
[26.4.1]: https://github.com/zrzur/web/releases/tag/v26.4.1
[26.4.0]: https://github.com/zrzur/web/releases/tag/v26.4.0
[26.3.6]: https://github.com/zrzur/web/releases/tag/v26.3.6
[26.3.5]: https://github.com/zrzur/web/releases/tag/v26.3.5
[26.3.4]: https://github.com/zrzur/web/releases/tag/v26.3.4
[26.3.3]: https://github.com/zrzur/web/releases/tag/v26.3.3
[26.3.2]: https://github.com/zrzur/web/releases/tag/v26.3.2
[26.3.1]: https://github.com/zrzur/web/releases/tag/v26.3.1
[26.3.0]: https://github.com/zrzur/web/releases/tag/v26.3.0
[26.2.0]: https://github.com/zrzur/web/releases/tag/v26.2.0
[26.0.0]: https://github.com/zrzur/web/releases/tag/v26.0.0
