# SDKs

`@zrzur/sdk` is the official Zrzur library for bots and apps: TypeScript, ESM, Node 22.3 or newer (or Deno 2.2 or newer). Version 2.2 gives bots a complete object model: a client with caches and events, classes for servers, members, channels and messages, builders for everything a message or command can hold, and typed permissions.

```bash
npm install @zrzur/sdk
```

The package is [@zrzur/sdk on npm](https://www.npmjs.com/package/@zrzur/sdk), and its source is at [github.com/zrzur/sdk-js](https://github.com/zrzur/sdk-js). A bot also works with no library at all: [Without a library](/developers/docs/raw-http) has every call.

## Entry points {#entry-points}

| Import                         | What                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `@zrzur/sdk/bot`               | Bots: the client, builders, structures, `REST` and `Routes`, plus the short router of version 2.1                         |
| `@zrzur/sdk`                   | The core: the HTTP client (every route typed from the OpenAPI document), the gateway, the API types, protocol events     |
| `@zrzur/sdk/solid`             | The live client of the Zrzur app (SolidJS): stores for servers, channels and messages                                    |
| `@zrzur/sdk/solid/voiceExtras` | Voice helpers for apps                                                                                                    |
| `@zrzur/sdk/rpc`               | Rich presence: a game or app tells the desktop app what it is doing (Node.js). See [Rich presence](/developers/docs/rich-presence) |

SolidJS is only needed for `@zrzur/sdk/solid`; a bot never downloads it.

## A first bot {#first-bot}

Register a command with `REST` and `Routes`, once or whenever the commands change:

```js
import { REST, Routes } from "@zrzur/sdk/bot";

const commands = [{ name: "ping", description: "Replies with Pong!" }];

const rest = new REST().setToken(process.env.ZRZUR_BOT_TOKEN);
await rest.put(Routes.applicationCommands(process.env.ZRZUR_BOT_ID), { body: commands });
```

Then answer it:

```js
import { Client, Events, GatewayIntentBits } from "@zrzur/sdk/bot";

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === "ping") await interaction.reply("Pong!");
});

client.login(process.env.ZRZUR_BOT_TOKEN);
```

`ZRZUR_BOT_ID` is the bot's id, the same as its application id. A self-hosted server passes its addresses: `new REST({ api })` and `new Client({ apiUrl, wsUrl, cdnUrl })`. [A complete bot with the SDK](/developers/docs/tutorial-sdk-bot) builds one step by step.

## The client {#client}

`new Client(options)`:

| Option            | What                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `intents`         | `GatewayIntentBits` names, numbers or an `IntentsBitField`. Left out: the free intents. Interactions always arrive |
| `presence`        | Status and status text to set when the bot is ready: `{ status: "online", activities: [{ name: "Helping" }] }`  |
| `token`           | The bot token, or pass it to `login(token)`                                                                       |
| `apiUrl`, `wsUrl`, `cdnUrl` | Addresses of a self-hosted Zrzur (defaults: `api.zrzur.com`, `events.zrzur.com`, `cdn.zrzur.com`)     |
| `messageCacheSize` | Messages kept per channel, 200 by default; a negative number keeps every message                                |
| `rest`            | `{ retries, timeout }` for the HTTP client                                                                        |
| `onError`         | Gets every error of a handler; without it, an `error` listener gets them, and without either the console          |

The client keeps caches filled from `Ready` and kept up to date by the gateway: `client.guilds.cache` (servers), `client.channels.cache`, `client.users.cache`, `client.emojis.cache`, and on each server `members`, `roles`, `channels`, `emojis`, `bans`. Every cache is a `Collection`, a `Map` with `find`, `filter`, `map`, `first` and more. `client.user` is the bot (`setPresence`, `setActivity`, `setStatus`, `setUsername`, `setAvatar`). `client.isReady()`, `client.readyAt`, `client.uptime`, `client.ws.ping` (milliseconds) and `client.application.commands` tell and change the rest.

### Intents {#intents}

Each name stands for one of Zrzur's [intents](/developers/docs/gateway#intents); several names share one intent. Use the names, not numbers.

| `GatewayIntentBits`                                                                                        | Zrzur intent              |
| ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| `Guilds`, `GuildModeration`, `GuildExpressions`, `GuildWebhooks`, `GuildInvites`, `GuildIntegrations`, `GuildScheduledEvents` | `SERVERS`       |
| `GuildMessages`, `GuildMessageTyping`, `GuildMessagePolls`                                                 | `SERVER_MESSAGES`         |
| `DirectMessages`, `DirectMessageTyping`, `DirectMessagePolls`                                              | `DIRECT_MESSAGES`         |
| `GuildMessageReactions`, `DirectMessageReactions`                                                          | `REACTIONS`               |
| `GuildVoiceStates`                                                                                         | `VOICE_STATES`            |
| `MessageContent`                                                                                           | `MESSAGE_CONTENT`, privileged |
| `GuildMembers`                                                                                             | `SERVER_MEMBERS`, privileged  |
| `GuildPresences`                                                                                           | `PRESENCE`, privileged        |

Without `Guilds` the bot gets no servers in `Ready`, so its caches stay empty. A privileged intent must be switched on in the Developer Portal first, or `login()` fails with the reason.

## Events {#events}

`client.on(Events.MessageCreate, (message) => …)`. Each event comes from a [gateway event](/developers/docs/events) and gets structures:

| `Events`                                                             | Arguments                     | From                                                   |
| -------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `ClientReady` (`clientReady`, also `ready`)                          | the client                    | `Ready`                                                |
| `InteractionCreate`                                                  | the interaction               | `InteractionCreate`                                    |
| `MessageCreate`, `MessageUpdate`, `MessageDelete`, `MessageBulkDelete` | message (old and new for an update) | `Message`, `MessageUpdate`, `MessageAppend`, `MessageDelete`, `BulkMessageDelete` |
| `MessageReactionAdd`, `MessageReactionRemove`, `MessageReactionRemoveEmoji`, `MessageReactionRemoveAll` | reaction, user | `MessageReact`, `MessageUnreact`, `MessageRemoveReaction`, `MessageUpdate` |
| `MessagePollVoteAdd`, `MessagePollVoteRemove`                        | answer (no user: Zrzur polls are anonymous on the gateway) | `MessagePollVoteAdd`, `MessagePollVoteRemove` |
| `TypingStart`                                                        | typing                        | `ChannelStartTyping`                                   |
| `GuildCreate`, `GuildUpdate`, `GuildDelete`                          | server                        | `ServerCreate`, `ServerUpdate`, `ServerDelete`         |
| `GuildMemberAdd`, `GuildMemberUpdate`, `GuildMemberRemove`, `GuildBanAdd` | member, or ban           | `ServerMemberJoin`, `ServerMemberUpdate`, `ServerMemberLeave` |
| `GuildRoleCreate`, `GuildRoleUpdate`, `GuildRoleDelete`              | role                          | `ServerRoleUpdate`, `ServerRoleRanksUpdate`, `ServerRoleDelete` |
| `ChannelCreate`, `ChannelUpdate`, `ChannelDelete`, `ThreadCreate`, `ThreadUpdate`, `ThreadDelete` | channel | `ChannelCreate`, `ChannelUpdate`, `ChannelDelete` |
| `GuildEmojiCreate`, `GuildEmojiUpdate`, `GuildEmojiDelete`           | emoji                         | `EmojiCreate`, `EmojiUpdate`, `EmojiDelete`            |
| `UserUpdate`, `PresenceUpdate`                                        | user, presence                | `UserUpdate`                                           |
| `VoiceStateUpdate`                                                   | old and new voice state       | `VoiceChannelJoin`, `VoiceChannelLeave`, `VoiceChannelMove`, `UserVoiceStateUpdate` |
| `WebhooksUpdate`                                                     | channel                       | `WebhookCreate`, `WebhookUpdate`, `WebhookDelete`      |
| `GuildScheduledEventCreate`, `GuildScheduledEventUpdate`, `GuildScheduledEventDelete` | the event       | `ServerEventCreate`, `ServerEventUpdate`, `ServerEventDelete` |
| `ShardResume`, `ShardDisconnect`, `ShardReconnecting`, `Error`, `Warn`, `Debug`, `Raw` | the connection's state, an error, a warning, every packet | the connection |

`GuildBanAdd` comes with `GuildMemberRemove` when the reason is a ban. There is no event when an invite is made or deleted, a ban is lifted, pins change or the audit log grows: read those with the routes of [Servers](/developers/docs/servers).

The gateway's own names still work and give the plain API objects: `client.on("Message", (packet) => …)`.

## Commands {#commands}

`SlashCommandBuilder`, the option builders and `ContextMenuCommandBuilder` build Zrzur's [command JSON](/developers/docs/commands):

```js
import { ApplicationCommandType, ContextMenuCommandBuilder, PermissionFlagsBits, SlashCommandBuilder } from "@zrzur/sdk/bot";

const ban = new SlashCommandBuilder()
  .setName("ban")
  .setDescription("Ban a member")
  .setDescriptionLocalizations({ ar: "حظر عضو", de: "Mitglied sperren" })
  .addUserOption((o) => o.setName("member").setDescription("Who").setRequired(true))
  .addStringOption((o) => o.setName("reason").setDescription("Why").setMaxLength(512))
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers);

const report = new ContextMenuCommandBuilder().setName("Report").setType(ApplicationCommandType.Message);
```

- Register them with `rest.put(Routes.applicationCommands(id), { body })`, `client.application.commands.set(list)` or `guild.commands.set(list)` for one server.
- Every option type works: string, integer, number, boolean, user, channel, role, mentionable, attachment, sub-commands and groups, choices, autocomplete, minimum and maximum, localizations, NSFW.
- `ApplicationCommandOptionType.String` is `"String"`: Zrzur names option types instead of numbering them.
- A command works wherever the bot is, in servers and in direct messages.
- Channel options can be limited to `ChannelType.GuildText` and `ChannelType.GuildVoice`.

## Interactions {#interactions}

The interaction has type guards (`isChatInputCommand`, `isButton`, `isStringSelectMenu`, `isUserSelectMenu`, `isModalSubmit`, `isAutocomplete`, `isUserContextMenuCommand`, `isMessageContextMenuCommand`, `isRepliable`, `inGuild`) and the option resolver:

```js
client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isAutocomplete()) {
    const typed = interaction.options.getFocused();
    return interaction.respond([{ name: `Search ${typed}`, value: typed }]);
  }
  if (!interaction.isChatInputCommand() || interaction.commandName !== "ban") return;
  const member = interaction.options.getMember("member");
  const reason = interaction.options.getString("reason") ?? "No reason";
  if (!interaction.memberPermissions.has(PermissionFlagsBits.BanMembers))
    return interaction.reply({ content: "You can't ban.", flags: MessageFlags.Ephemeral });
  await interaction.deferReply();
  await member.ban({ reason });
  await interaction.editReply(`${member.displayName} is banned.`);
});
```

| Answer                                         | What                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `reply(options)`                               | The first answer. `flags: MessageFlags.Ephemeral` makes it private                     |
| `deferReply()`                                 | Shows that the bot is thinking; finish with `editReply`                                |
| `editReply`, `deleteReply`, `followUp`         | After the first answer, for 15 minutes; up to 5 follow-ups                              |
| `update`, `deferUpdate`                        | Buttons and menus: change the message they are on                                      |
| `showModal(modal)`                             | Open a form                                                                            |
| `respond(choices)`                             | Autocomplete: up to 25 suggestions                                                     |
| `fetchReply()`, `reply({ withResponse: true })` | The answer's channel message (a private answer is no channel message)                 |

The first answer must come within 3 seconds. `interaction.user`, `member`, `channel`, `guild`, `targetUser`, `targetMember`, `targetMessage`, `customId`, `values` and `fields.getTextInputValue` give what the interaction is about. Answers carry no files: send them with `interaction.channel.send({ files })`. See [Answering interactions](/developers/docs/interactions).

## Buttons, menus, forms and blocks {#components}

`ActionRowBuilder`, `ButtonBuilder` (`ButtonStyle`), `StringSelectMenuBuilder`, `UserSelectMenuBuilder`, `RoleSelectMenuBuilder`, `ChannelSelectMenuBuilder`, `MentionableSelectMenuBuilder`, `ModalBuilder`, `LabelBuilder` and `TextInputBuilder` give Zrzur's [components](/developers/docs/components). Forms also take `CheckboxBuilder`, `CheckboxGroupBuilder`, `RadioGroupBuilder` and `FileUploadBuilder`. Layout blocks are `ContainerBuilder`, `SectionBuilder`, `TextDisplayBuilder`, `SeparatorBuilder`, `MediaGalleryBuilder`, `FileBuilder` and `ThumbnailBuilder`; a message mixes them with text and embeds. `setRestrict({ users, roles })` lets only those people use a button or menu.

Collectors: `message.createMessageComponentCollector`, `awaitMessageComponent`, `interaction.awaitModalSubmit`, `channel.createMessageCollector`, `awaitMessages`, `message.createReactionCollector` and `awaitReactions`.

## Messages and embeds {#messages}

`channel.send(options)`, `message.reply`, `message.edit`, `message.delete`, `message.react`, `message.pin`, `message.startThread` and `channel.bulkDelete` send and change messages:

```js
import { AttachmentBuilder, EmbedBuilder } from "@zrzur/sdk/bot";

await channel.send({
  content: "Report",
  embeds: [new EmbedBuilder().setTitle("Weekly").setColor(0xe0195f).setImage("attachment://chart.png")],
  files: [new AttachmentBuilder("./chart.png")],
  reply: { messageReference: message.id },
  allowedMentions: { repliedUser: false },
});
```

- **Files** are uploaded first. `attachment://name` in an embed or a block points at one of them.
- **Embeds** have [Zrzur's limits](/developers/docs/messages#embeds). A web address in `setImage` or `setThumbnail` loads through Zrzur's media proxy.
- **Flags:** `MessageFlags.SuppressNotifications` sends without a notification. `MessageFlags.SuppressEmbeds` removes link previews.
- **Polls:** `poll: { question: { text }, answers, duration, allowMultiselect }`, with `duration` in hours: 1, 4, 8, 24, 72, 168 or 336.
- **Mentions:** bot messages have no mention filter, so only `allowedMentions.repliedUser` applies. Write a mention only where it should ping.
- **Masquerade:** `masquerade: { name, avatar }` posts under another name and avatar. It needs the Masquerade permission.
- **Formatters** write Zrzur's markdown: `userMention`, `roleMention` (`<%id>`), `channelMention`, `time` with `TimestampStyles`, `bold`, `codeBlock`, `hyperlink`.

## Permissions {#permissions}

`PermissionFlagsBits` names every [permission](/developers/docs/roles) with its bit:

| `PermissionFlagsBits`                                       | Zrzur permission                                   |
| ----------------------------------------------------------- | -------------------------------------------------- |
| `ManageGuild`                                               | `ManageServer`                                     |
| `ManageChannels`                                            | `ManageChannel`                                    |
| `ManageRoles`                                               | `ManageRole`: make and change roles                |
| `AssignRoles`                                               | `AssignRoles`: give roles to members               |
| `ModerateMembers`                                           | `TimeoutMembers`                                   |
| `SendMessages`, `EmbedLinks`, `AttachFiles`, `AddReactions` | `SendMessage`, `SendEmbeds`, `UploadFiles`, `React` |
| `CreateInstantInvite`, `ViewAuditLog`, `Stream`             | `InviteOthers`, `ViewAuditLogs`, `Video`           |
| `ManageGuildExpressions`                                    | `ManageCustomisation`                              |
| `ManageThreads`, `PinMessages`                              | `ManageMessages`, which the server checks for those |
| `CreatePublicThreads`, `SendMessagesInThreads`              | `CreateThreads`, `SendMessageInThreads`            |

The other names are the permission's own name: `Administrator`, `KickMembers`, `BanMembers`, `ViewChannel`, `ReadMessageHistory`, `ManageMessages`, `ManageWebhooks`, `MentionEveryone`, `MentionRoles`, `UseExternalEmojis`, `Connect`, `Speak`, `MuteMembers`, `DeafenMembers`, `MoveMembers`, `Listen`, `ChangeNickname`, `ManageNicknames`, `ManagePermissions`, `Masquerade`, `ManageJoinRequests`, `CreateForumPosts`, `UseSoundboard`, `ManageSoundboard`, `ManageEvents`, `BypassSlowmode`. A name that is not a Zrzur permission throws and says what to use.

`PermissionsBitField` has `has`, `any`, `missing`, `toArray`, `add`, `remove` and `serialize`; Administrator counts as every permission. `member.permissions`, `member.permissionsIn(channel)` and `channel.permissionsFor(member)` follow the server's rules. `channel.permissionOverwrites.edit(role, { SendMessages: false })` sets the channel's allow and deny for a role. `guild.roles.everyone` is the server's default permissions.

Roles are ranked: a smaller rank is a higher role. `role.position` is larger for higher roles, and `role.rawPosition` is the rank. `member.manageable`, `kickable`, `bannable` and `moderatable` say whether the bot may act on a member: only on members below its highest role.

## Servers, members and channels {#structures}

| Structure                                               | What it has                                                                                                    |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `Guild`                                                 | `members`, `roles`, `channels`, `emojis`, `bans`, `invites`, `commands`, `fetchAuditLogs`, `fetchWebhooks`, `leave` |
| `GuildMember`                                           | `roles` (`add`, `remove`, `cache`, `highest`), `displayName`, `timeout`, `kick`, `ban`, `setNickname`, `voice`  |
| `Role`                                                  | `edit`, `setPermissions`, `setColor`, `setPosition`, `delete`, `members`                                       |
| `TextChannel`, `VoiceChannel`, `ForumChannel`, `ThreadChannel`, `DMChannel` | `send`, `messages`, `threads`, `permissionOverwrites`, `createWebhook`, `createInvite`, `setName`, `setTopic`, `setRateLimitPerUser` |
| `CategoryChannel`                                       | A Zrzur category shown as a channel: `children`, `setParent` on a channel moves it in                          |
| `User`, `ClientUser`                                    | `tag`, `displayName`, `displayAvatarURL`, `send`, `createDM`; the bot's own `setPresence`                      |
| `Webhook`, `WebhookClient`                              | `send` with `username` and `avatarURL`; `new WebhookClient({ url })` needs no bot                              |

Ids are Zrzur's ULIDs; `createdAt` reads the time from them. Every call goes to the routes in this reference, and errors are `ApiError`: `error.code` is the [error type](/developers/docs/errors) and equals `RESTJSONErrorCodes.UnknownMessage` and the like. Short [rate limits](/developers/docs/rate-limits) are waited out; `client.rest.on(RESTEvents.RateLimited, …)` reports them.

## The short style of version 2.1 {#short-style}

Version 2.1's API keeps working, and the two styles mix in one bot:

```js
import { Client } from "@zrzur/sdk/bot";

const client = new Client();
client.command("hello", (i) => i.reply(`Hello, ${i.user.username}!`));
await client.login(process.env.ZRZUR_BOT_TOKEN);
await client.syncCommands([{ name: "hello", description: "Say hello" }]);
```

| Area            | Methods                                                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Commands | `client.command`, `client.component`, `client.modal`, `client.autocomplete`, `client.syncCommands`, `client.fetchCommands`, `client.createCommand`, `client.fetchCommand`, `client.editCommand`, `client.deleteCommand` |
| Answers         | `i.reply`, `i.defer`, `i.update`, `i.deferUpdate`, `i.showModal`, `i.respond`, `i.editReply`, `i.followUp`, `i.deleteReply`                   |
| Events          | `client.on(type)`, `client.onMessage`, `client.onMemberJoin`, `client.onMemberLeave`, `client.onReaction`                                     |
| Messages | `client.messages.send`, `reply`, `fetch`, `fetchMany`, `edit`, `delete`, `bulkDelete`, `react`, `unreact`, `clearReactions`, `pin`, `unpin`, `pins` |
| Members         | `client.members.fetch`, `fetchAll`, `edit`, `addRole`, `removeRole`, `timeout`, `kick`, `ban`, `unban`                                         |
| Roles | `client.roles.create`, `edit`, `setPermissions`, `delete` |
| Channels | `client.channels.fetch`, `create`, `edit`, `delete`, `setPermissions`, `setMemberPermissions`, `createInvite`, `typing` |
| Servers | `client.servers.fetch`, `ensureCategory` |
| Threads, forums | `client.threads.create`, `list`, `edit`, `archive`, `reopen`; `client.forums.create`, `post`, `posts`, `setTags` |
| Invites | `client.invites.create`, `fetch`, `list`, `delete` |
| Users           | `client.users.fetch`, `openDM`, `sendDM`                                                                                                     |
| Webhooks        | `client.webhooks.create`, `list`, `listForServer`, `fetch`, `fetchWithToken`, `edit`, `regenerateToken`, `delete`, `send`, `sendSlack`, `fetchMessage`, `editMessage`, `deleteMessage` |
| Emojis          | `client.emojis.list`, `fetch`, `find`, `create`, `delete`                                                                                     |
| Voice           | `client.voice.nodes`, `client.voice.join`                                                                                                    |
| Connection | `client.login`, `client.loginHttp`, `client.listen`, `client.destroy`, `client.setStatus`, `client.typing` |
| Anything else   | `client.rest.get(path)`, `post`, `put`, `patch`, `delete` (typed for every route), `client.rest.uploadFile(tag, data, name, type)`          |

Each endpoint in this reference names the SDK method that calls it, when there is one.

## @zrzur/sdk (the core) {#core}

```js
import { Api, Gateway, Intents } from "@zrzur/sdk";

const api = new Api({ baseURL: "https://api.zrzur.com", authentication: { bot: process.env.ZRZUR_BOT_TOKEN } });
const me = await api.get("/users/@me");
```

Use it for tools that need only the HTTP API or the gateway, in any framework.

## @zrzur/sdk/solid (for apps) {#solid}

The client the Zrzur app is built on: a user client with live stores for servers, channels and messages. It has no interaction API (commands, components, forms). Use it for tools that act like an app; use `@zrzur/sdk/bot` for bots.

## Other languages {#other-languages}

The [Bot API document](/developers/bot-api.openapi.json) describes every route a bot can use, as OpenAPI 3.0, with the types they take and return. OpenAPI Generator makes a client from it in Python, Go, Java, C#, Rust, PHP and more. It needs Java 11 or newer.

```bash
curl -o zrzur-bot.json https://app.zrzur.com/developers/bot-api.openapi.json
npx @openapitools/openapi-generator-cli generate -i zrzur-bot.json -g python -o zrzur-bot
```

- The client calls `https://api.zrzur.com`, the first server in the document. A self-hosted server is the address you give the client instead.
- A bot signs in with the `BotToken` scheme, the `x-bot-token` header.
- The gateway is not part of it. `GET /gateway/schema` describes its events as JSON Schema; connect as in [Gateway](/developers/docs/gateway).
- `GET /openapi.json` on the API is the whole API, the app's own routes too. The Bot API document is the part a bot can call.
- For TypeScript, use `@zrzur/sdk`: it is generated from the same API and adds the gateway and the bot helpers.

## Without an SDK {#without-an-sdk}

Every feature is plain HTTP and WebSocket. See [Without a library](/developers/docs/raw-http).
