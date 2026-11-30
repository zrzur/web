# API changelog

What changed in the Bot API and in these pages, newest first. The version is the one `GET /` reports in `zrzur`.

```bash
curl "https://api.zrzur.com/"
# answer, shortened: { "zrzur": "26.0.0", ... }
```

Every entry says whether existing bots must change. A removal is announced here with its date before it happens. Follow it in a feed reader: [RSS feed](/developers/api-changelog.xml).

## @zrzur/sdk 2.2.0 {#sdk-2-2-0}

**The SDK, not the API: nothing changes for bots that call the API themselves.** `@zrzur/sdk/bot` now has a complete object model for bots. Bots built on 2.1 keep working unchanged.

- New: `Client` with `GatewayIntentBits`, `Events` and caches, structures such as `Guild`, `GuildMember`, `Message` and `TextChannel`, `REST` and `Routes`, `SlashCommandBuilder` and the other command builders, layout and form builders, `PermissionFlagsBits` and `PermissionsBitField`, collectors and formatters.
- An option Zrzur does not have warns once or throws, and says what to use instead.
- See [SDKs](/developers/docs/sdk) and [A complete bot with the SDK](/developers/docs/tutorial-sdk-bot).

## Coming in the next release {#upcoming}

**Written and tested locally on 2026-11-21; not live on `api.zrzur.com` yet.** Existing bots keep working: nothing below removes a field. Three behaviours change, marked with **Changes**.

- **Any bot can ask for verification.** `POST /bots/{target}/verification` no longer needs 25 servers that count or a bot 30 days old: the owner needs a confirmed e-mail and to be 16 or older. The bot's servers and age are shown to the reviewers instead. `GET /bots/{target}/verification` now also answers `checks`, the lines the team looks at, and a refused request names the missing ones in `not_eligible:`. See [Server limit and verification](/developers/docs/applications#limits).
- **A bot's links belong to the bot, and a request can change.** `PATCH /bots/{id}` takes `privacy_policy_url`, `terms_of_service_url`, `website_url` and `support_url` at any time; a request reads them from the bot and now needs a description on the bot's profile. `PATCH /bots/{id}/verification` changes the open request, `DELETE` withdraws it, and a new status `ChangesRequested` sends it back with the team's note (answer with `"resubmit": true`, no waiting time). A verified bot can ask again for new privileged intents. See [Server limit and verification](/developers/docs/applications#limits).
- **A bot's banner on its public profile.** `GET /bots/{target}/invite` answers `banner`, the id of the bot's profile banner, when it has one. A GIF or animated WebP banner plays.
- **Security: the OAuth2 server list says who may manage.** `GET /oauth2/@me/servers` lists every server the person is in, not the servers they manage. Each entry now has `owner`, `can_manage` and `permissions` (server-wide, a decimal string), and `?manageable=true` lists only the servers they can manage. A bot dashboard must check `can_manage`, and check again with the bot token before every change. See [OAuth2](/developers/docs/oauth2#dashboards).
- **Changes: server-wide bits in interactions come from the server.** In `user_permissions`, Manage Server, Ban Members, Administrator and the other server-wide bits are what the person holds on the server; a channel override no longer adds or removes them. Channel bits still follow the channel.
- **Changes: an install gives the default permissions.** An install without `?permissions=` (`POST /bots/{target}/invite`, OAuth2) gives the bot its `default_permissions` through a role of its own, as an install from the Developer Portal does. The installer gives the part they hold, with Manage Roles. An explicit `?permissions=` works as before; `?permissions=0` gives no role, and the add dialog sends it when everything is unticked. Without Manage Roles the installer adds the bot without a role. The OAuth2 consent page shows the default permissions as the most the bot gets when the link names none; approving sends no value, so an installer without Manage Roles adds the bot without a role. See [Start your bot](/developers/docs/getting-started#install-the-bot).
- **A refused public answer leaves the interaction open.** When the server refuses a public answer (the bot may not write in the channel), the interaction is not used up: answer it again, for example privately. The same for `UpdateMessage`. A deferred answer stays as public as it was deferred: when finishing it is refused, it stays deferred, so fix the cause (the bot's permissions in the channel) and finish it again.
- **Changes: a suspended or banned owner stops their bots.** Their tokens get `401 InvalidSession` on the API, the file service and the gateway, open connections receive `Logout`, and they are added to no server or group. They work again when the owner's standing is restored.
- **Deleting a bot** takes it out of its group DMs and closes its connections at once.
- **Bots and refused requests.** A bot with a real token is never blocked by the address rule for refused requests, and its `403`s do not count towards it. See [Rate limits](/developers/docs/rate-limits#limits).
- **Webhooks.** A new token and a test message have their own bucket, `webhook_manage`, 5 per 10 seconds for each webhook. See [Webhooks](/developers/docs/webhooks#managing).
- **Bot names with spaces.** `POST /bots/create` and `PATCH /bots/{bot_id}` take a `name` with one space between words ("Liro Bot"): it becomes the bot's display name, and its username has `_` for the spaces (`Liro_Bot`). A name without a space works as before; a double space or a space at either end is refused (`FailedValidation`, rule `format`).
- **Smaller fixes.** An unchanged command sync no longer sends `ApplicationCommandsUpdate` to every server. `PATCH /bots/{bot_id}` checks everything before it changes anything and refuses unknown `default_permissions` bits. The file service answers a reset token with `401 InvalidSession`. Follow-ups sent at the same moment stay within 5. A bot that leaves a server no longer shows in its Apps list. The Discover bot routes answer `404 NotFound` for someone else's bot, like every other bot route.
- **OpenAPI.** The document has a `Bot Token` security scheme (`x-bot-token`), and an MFA ticket is listed on top of signing in, not instead of it.
- **New pages and sections.** [Webhooks](/developers/docs/webhooks); AutoMod, the soundboard, scheduled events, on-join settings and server tools on [Servers](/developers/docs/servers#automod); stages, clips and recordings on [Voice calls](/developers/docs/voice#stages). Scheduled events are documented as a bot feature.
- **`@zrzur/sdk`.** A failing async event handler or collector handler goes to the error handler of the client instead of ending the bot; `login()` fails instead of waiting for ever; heartbeat every 20 s and 60 s without a Pong, as on the [Gateway](/developers/docs/gateway) page; new `off()`. The full list is in the SDK's changelog.

## Since 26.0.0 {#since-26-0-0}

**Live on `api.zrzur.com`, checked on 2026-11-14.** `GET /` still reports `26.0.0`. Existing bots keep working: nothing below removes a field or changes one.

- **Gateway: resume.** Every packet after `Ready` carries `seq`, counted per session from 1. Send `Authenticate` with `"resumable": true` and `Ready` carries `session_id`. After a drop the session is kept for 2 minutes, with at most its last 1000 events and 4 MiB of them. On a new socket, send `Resume` as the first message: the events after `seq` arrive in order, then `Resumed`. If the session is gone you get `InvalidSession` with `"resumable": false`; then send `Authenticate` on the same socket and catch up over REST. `GET /gateway/schema` lists the close codes and the resume limits. See [Gateway](/developers/docs/gateway#resume).
- **A bot reads its own settings.** `GET /bots/{bot_id}` with the bot's own id and token returns its `privileged_intents`. Another bot's id answers `IsBot`.
- **Clearer intent refusals.** The `4014` close reason names what the server read, for example `Disallowed intents: MESSAGE_CONTENT (switched on: none)`. If the server cannot read the bot's settings, it sends `InternalError` and closes with `1013`: try again later, do not stop.
- **Threads: a richer first message.** `POST /channels/{target}/threads` takes `embeds` and `components` next to `content`, with the rules of sending a message: Send Embeds applies, and a role ping without Mention Roles is refused with `403 MissingPermission` and no thread is kept. See [Channels](/developers/docs/channels#threads).
- **"Not installed" answers 404.** `GET /channels/{target}` answers `404 NotFound` to anyone who is not in the channel's server, like the server itself and like a channel that does not exist. Members without access still get `403 MissingPermission`. See [Errors](/developers/docs/errors#not-installed).
- **Commands in a direct message.** A person can use a bot's global commands that need no server permission in their direct message with the bot.
- **Command rules per server.** People with Manage Server and Manage Roles can allow or deny an app's commands for roles, members and channels: `GET` and `PUT /servers/{server_id}/applications/{application_id}/permissions`, and `PUT /servers/{server_id}/applications/{application_id}/commands/{command_id}/permissions`.
- **Polls, scheduled events, soundboard and stages.** New routes and gateway events, listed in the reference of [Messages](/developers/docs/messages#polls), [Servers](/developers/docs/servers), [Voice calls](/developers/docs/voice) and in the [Event reference](/developers/docs/events). Two new permissions: `UseSoundboard` and `ManageSoundboard`. Polls, forwarding and scheduled events are switched on per installation (`features` in `GET /`); on `api.zrzur.com` they were off when this page was checked.
- **SDK 2.0.0 on npm (2026-11-14).** `npm install @zrzur/sdk` installs the official library ([@zrzur/sdk on npm](https://www.npmjs.com/package/@zrzur/sdk)). It resumes by default for bots, waits out a `429`, and waits for the reset when a bucket is empty. See [SDKs](/developers/docs/sdk).

## Documentation, 2026-11-09 {#docs-2026-11-09}

No change to the API. These pages now say what a bot author had to find out by trying:

- The docs open at once, without signing in and without waiting for a connection.
- [Event reference](/developers/docs/events#channels): the channel types, and how to tell a direct message from a server message.
- [Gateway](/developers/docs/gateway#intent-off): what to do when a privileged intent is off, and when a switch counts.
- [Without a library](/developers/docs/raw-http): the Node example sends `intents: 33`, like the text and the Python example.
- [Channels and webhooks](/developers/docs/channels): plain HTTP comes first, the body of `POST /servers/{server}/channels` with `private` and `category`, and the rules of a thread's first message.
- [Slash commands](/developers/docs/commands#attachments): where an `Attachment` option's file arrives, and why its id cannot be sent again.
- [Messages](/developers/docs/messages#read-messages): channel links `<#id>`, the answer of `GET /channels/{target}/messages` and its order.
- [Overview](/developers/docs/overview#base-urls): a sample `GET /` answer.
- [Errors](/developers/docs/errors#not-installed): which answer means "the bot is not in that server".
- The reference names only the bot SDK, and its status badge agrees with the check below it.

## 26.0.0 (2026-11-08) {#v26-0-0}

The first Zrzur release. Everything in these pages describes it.

- **Interactions:** slash commands with options, choices, sub-commands, localised names and autocomplete; user and message menu commands; buttons, selects and forms; private, deferred and follow-up answers. Buttons and forms also work in a direct message with the bot.
- **Interactions over HTTP**, signed requests to your own address.
- **Gateway intents** decide what a connection receives. `MESSAGE_CONTENT`, `SERVER_MEMBERS` and `PRESENCE` are privileged and switched on in the Developer Portal. `GET /gateway/schema` describes every event.
- **Threads and forums:** `POST` and `GET /channels/{target}/threads`, `PATCH /channels/{target}/thread`, with the permissions `CreateThreads`, `CreateForumPosts` and `SendMessageInThreads`.
- **Over REST:** `POST /channels/{target}/typing`, and pinned messages through `POST /channels/{target}/search` with `pinned: true`.
- **Webhooks:** tokens are shown once, start with `zrzur_wh_` and can be replaced.
- **Rate limits:** a `429` body has `retry_after` in milliseconds and `global`. Every error has a stable `type`.
- **OAuth2** with PKCE.

## Next {#next}

- [Status and coverage](/developers/docs/coverage)
- [Errors](/developers/docs/errors)
