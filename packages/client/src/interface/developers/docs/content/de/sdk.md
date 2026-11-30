# SDKs

`@zrzur/sdk` ist die offizielle Zrzur-Bibliothek für Bots und Apps: TypeScript, ESM, Node 22.3 oder neuer (oder Deno 2.2 oder neuer). Version 2.2 gibt Bots ein vollständiges Objektmodell: einen Client mit Caches und Ereignissen, Klassen für Server, Mitglieder, Kanäle und Nachrichten, Builder für alles, was eine Nachricht oder ein Befehl enthalten kann, und typisierte Berechtigungen.

@@0

Das Paket ist [@zrzur/sdk auf npm](https://www.npmjs.com/package/@zrzur/sdk), der Quelltext liegt auf [github.com/zrzur/sdk-js](https://github.com/zrzur/sdk-js). Ein Bot läuft auch ganz ohne Bibliothek: [Ohne Bibliothek](/developers/docs/raw-http) hat jeden Aufruf.

## Einstiege {#entry-points}

| Import                         | Was                                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `@zrzur/sdk/bot`               | Bots: der Client, Builder, Strukturen, `REST` und `Routes`, dazu der kurze Router aus Version 2.1 |
| `@zrzur/sdk`                   | Der Kern: der HTTP-Client (jede Route aus dem OpenAPI-Dokument typisiert), das Gateway, die API-Typen, Protokoll-Ereignisse |
| `@zrzur/sdk/solid`             | Der Live-Client der Zrzur-App (SolidJS): Stores für Server, Kanäle und Nachrichten                                      |
| `@zrzur/sdk/solid/voiceExtras` | Sprach-Helfer für Apps                                                                                                  |
| `@zrzur/sdk/rpc`               | Rich Presence: ein Spiel oder eine App sagt der Desktop-App, was es gerade tut (Node.js). Siehe [Rich Presence](/developers/docs/rich-presence) |

SolidJS braucht nur `@zrzur/sdk/solid`; ein Bot lädt es nie herunter.

## Ein erster Bot {#first-bot}

Registriere einen Befehl mit `REST` und `Routes`, einmal oder immer dann, wenn sich die Befehle ändern:

@@1

Dann beantworte ihn:

@@2

`ZRZUR_BOT_ID` ist die ID des Bots, dieselbe wie die ID seiner Anwendung. Ein selbst gehosteter Server gibt seine Adressen mit: `new REST({ api })` und `new Client({ apiUrl, wsUrl, cdnUrl })`. [Ein vollständiger Bot mit dem SDK](/developers/docs/tutorial-sdk-bot) baut einen Schritt für Schritt.

## Der Client {#client}

`new Client(options)`:

| Option            | Was                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `intents`         | Namen aus `GatewayIntentBits`, Zahlen oder ein `IntentsBitField`. Weggelassen: die freien Intents. Interaktionen kommen immer an |
| `presence`        | Status und Statustext, die gesetzt werden, sobald der Bot bereit ist: `{ status: "online", activities: [{ name: "Helping" }] }` |
| `token`           | Das Bot-Token, oder gib es an `login(token)`                                                                       |
| `apiUrl`, `wsUrl`, `cdnUrl` | Adressen eines selbst gehosteten Zrzur (Standard: `api.zrzur.com`, `events.zrzur.com`, `cdn.zrzur.com`)   |
| `messageCacheSize` | Nachrichten, die pro Kanal behalten werden, standardmäßig 200; eine negative Zahl behält jede Nachricht           |
| `rest`            | `{ retries, timeout }` für den HTTP-Client                                                                         |
| `onError`         | Bekommt jeden Fehler eines Handlers; ohne ihn bekommt sie ein `error`-Listener, und ohne beide die Konsole         |

Der Client hält Caches, die aus `Ready` gefüllt und vom Gateway aktuell gehalten werden: `client.guilds.cache` (Server), `client.channels.cache`, `client.users.cache`, `client.emojis.cache`, und auf jedem Server `members`, `roles`, `channels`, `emojis`, `bans`. Jeder Cache ist eine `Collection`, eine `Map` mit `find`, `filter`, `map`, `first` und mehr. `client.user` ist der Bot (`setPresence`, `setActivity`, `setStatus`, `setUsername`, `setAvatar`). `client.isReady()`, `client.readyAt`, `client.uptime`, `client.ws.ping` (Millisekunden) und `client.application.commands` zeigen und ändern den Rest.

### Intents {#intents}

Jeder Name steht für einen von Zrzurs [Intents](/developers/docs/gateway#intents); mehrere Namen teilen sich einen Intent. Nutze die Namen, keine Zahlen.

| `GatewayIntentBits`                                                                                        | Zrzur-Intent              |
| ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| `Guilds`, `GuildModeration`, `GuildExpressions`, `GuildWebhooks`, `GuildInvites`, `GuildIntegrations`, `GuildScheduledEvents` | `SERVERS`       |
| `GuildMessages`, `GuildMessageTyping`, `GuildMessagePolls`                                                 | `SERVER_MESSAGES`         |
| `DirectMessages`, `DirectMessageTyping`, `DirectMessagePolls`                                              | `DIRECT_MESSAGES`         |
| `GuildMessageReactions`, `DirectMessageReactions`                                                          | `REACTIONS`               |
| `GuildVoiceStates`                                                                                         | `VOICE_STATES`            |
| `MessageContent`                                                                                           | `MESSAGE_CONTENT`, privilegiert |
| `GuildMembers`                                                                                             | `SERVER_MEMBERS`, privilegiert  |
| `GuildPresences`                                                                                           | `PRESENCE`, privilegiert        |

Ohne `Guilds` bekommt der Bot in `Ready` keine Server, und seine Caches bleiben leer. Ein privilegierter Intent muss zuerst im Entwicklerportal eingeschaltet werden, sonst scheitert `login()` mit dem Grund.

## Ereignisse {#events}

`client.on(Events.MessageCreate, (message) => …)`. Jedes Ereignis kommt von einem [Gateway-Ereignis](/developers/docs/events) und bekommt Strukturen:

| `Events`                                                             | Argumente                     | Von                                                    |
| -------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `ClientReady` (`clientReady`, auch `ready`)                          | der Client                    | `Ready`                                                |
| `InteractionCreate`                                                  | die Interaktion               | `InteractionCreate`                                    |
| `MessageCreate`, `MessageUpdate`, `MessageDelete`, `MessageBulkDelete` | Nachricht (bei einer Änderung alt und neu) | `Message`, `MessageUpdate`, `MessageAppend`, `MessageDelete`, `BulkMessageDelete` |
| `MessageReactionAdd`, `MessageReactionRemove`, `MessageReactionRemoveEmoji`, `MessageReactionRemoveAll` | Reaktion, Benutzer | `MessageReact`, `MessageUnreact`, `MessageRemoveReaction`, `MessageUpdate` |
| `MessagePollVoteAdd`, `MessagePollVoteRemove`                        | Antwort (kein Benutzer: Zrzur-Umfragen sind im Gateway anonym) | `MessagePollVoteAdd`, `MessagePollVoteRemove` |
| `TypingStart`                                                        | Tippen                        | `ChannelStartTyping`                                   |
| `GuildCreate`, `GuildUpdate`, `GuildDelete`                          | Server                        | `ServerCreate`, `ServerUpdate`, `ServerDelete`         |
| `GuildMemberAdd`, `GuildMemberUpdate`, `GuildMemberRemove`, `GuildBanAdd` | Mitglied oder Bann       | `ServerMemberJoin`, `ServerMemberUpdate`, `ServerMemberLeave` |
| `GuildRoleCreate`, `GuildRoleUpdate`, `GuildRoleDelete`              | Rolle                         | `ServerRoleUpdate`, `ServerRoleRanksUpdate`, `ServerRoleDelete` |
| `ChannelCreate`, `ChannelUpdate`, `ChannelDelete`, `ThreadCreate`, `ThreadUpdate`, `ThreadDelete` | Kanal | `ChannelCreate`, `ChannelUpdate`, `ChannelDelete` |
| `GuildEmojiCreate`, `GuildEmojiUpdate`, `GuildEmojiDelete`           | Emoji                         | `EmojiCreate`, `EmojiUpdate`, `EmojiDelete`            |
| `UserUpdate`, `PresenceUpdate`                                        | Benutzer, Präsenz             | `UserUpdate`                                           |
| `VoiceStateUpdate`                                                   | alter und neuer Sprachstatus  | `VoiceChannelJoin`, `VoiceChannelLeave`, `VoiceChannelMove`, `UserVoiceStateUpdate` |
| `WebhooksUpdate`                                                     | Kanal                         | `WebhookCreate`, `WebhookUpdate`, `WebhookDelete`      |
| `GuildScheduledEventCreate`, `GuildScheduledEventUpdate`, `GuildScheduledEventDelete` | die Veranstaltung | `ServerEventCreate`, `ServerEventUpdate`, `ServerEventDelete` |
| `ShardResume`, `ShardDisconnect`, `ShardReconnecting`, `Error`, `Warn`, `Debug`, `Raw` | der Zustand der Verbindung, ein Fehler, eine Warnung, jedes Paket | die Verbindung |

`GuildBanAdd` kommt zusammen mit `GuildMemberRemove`, wenn der Grund ein Bann ist. Es gibt kein Ereignis, wenn eine Einladung erstellt oder gelöscht, ein Bann aufgehoben, Anheftungen geändert oder das Audit-Log länger wird: lies diese mit den Routen unter [Server](/developers/docs/servers).

Die eigenen Namen des Gateways funktionieren weiter und geben die einfachen API-Objekte: `client.on("Message", (packet) => …)`.

## Befehle {#commands}

`SlashCommandBuilder`, die Options-Builder und `ContextMenuCommandBuilder` bauen Zrzurs [Befehls-JSON](/developers/docs/commands):

@@3

- Registriere sie mit `rest.put(Routes.applicationCommands(id), { body })`, `client.application.commands.set(list)` oder `guild.commands.set(list)` für einen Server.
- Jeder Optionstyp funktioniert: Text, Ganzzahl, Zahl, Wahrheitswert, Benutzer, Kanal, Rolle, Erwähnbares, Anhang, Unterbefehle und Gruppen, Auswahlwerte, Autovervollständigung, Minimum und Maximum, Übersetzungen, NSFW.
- `ApplicationCommandOptionType.String` ist `"String"`: Zrzur benennt Optionstypen, statt sie zu nummerieren.
- Ein Befehl funktioniert überall, wo der Bot ist, auf Servern und in Direktnachrichten.
- Kanal-Optionen lassen sich auf `ChannelType.GuildText` und `ChannelType.GuildVoice` beschränken.

## Interaktionen {#interactions}

Die Interaktion hat Typprüfungen (`isChatInputCommand`, `isButton`, `isStringSelectMenu`, `isUserSelectMenu`, `isModalSubmit`, `isAutocomplete`, `isUserContextMenuCommand`, `isMessageContextMenuCommand`, `isRepliable`, `inGuild`) und den Options-Resolver:

@@4

| Antwort                                        | Was                                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `reply(options)`                               | Die erste Antwort. `flags: MessageFlags.Ephemeral` macht sie privat                    |
| `deferReply()`                                 | Zeigt, dass der Bot nachdenkt; schließe mit `editReply` ab                             |
| `editReply`, `deleteReply`, `followUp`         | Nach der ersten Antwort, 15 Minuten lang; bis zu 5 Folgenachrichten                    |
| `update`, `deferUpdate`                        | Schaltflächen und Menüs: ändern die Nachricht, an der sie hängen                       |
| `showModal(modal)`                             | Ein Formular öffnen                                                                    |
| `respond(choices)`                             | Autovervollständigung: bis zu 25 Vorschläge                                            |
| `fetchReply()`, `reply({ withResponse: true })` | Die Kanalnachricht der Antwort (eine private Antwort ist keine Kanalnachricht)        |

Die erste Antwort muss innerhalb von 3 Sekunden kommen. `interaction.user`, `member`, `channel`, `guild`, `targetUser`, `targetMember`, `targetMessage`, `customId`, `values` und `fields.getTextInputValue` geben an, worum es in der Interaktion geht. Antworten tragen keine Dateien: sende sie mit `interaction.channel.send({ files })`. Siehe [Auf Interaktionen antworten](/developers/docs/interactions).

## Schaltflächen, Menüs, Formulare und Blöcke {#components}

`ActionRowBuilder`, `ButtonBuilder` (`ButtonStyle`), `StringSelectMenuBuilder`, `UserSelectMenuBuilder`, `RoleSelectMenuBuilder`, `ChannelSelectMenuBuilder`, `MentionableSelectMenuBuilder`, `ModalBuilder`, `LabelBuilder` und `TextInputBuilder` ergeben Zrzurs [Komponenten](/developers/docs/components). Formulare nehmen auch `CheckboxBuilder`, `CheckboxGroupBuilder`, `RadioGroupBuilder` und `FileUploadBuilder`. Layout-Blöcke sind `ContainerBuilder`, `SectionBuilder`, `TextDisplayBuilder`, `SeparatorBuilder`, `MediaGalleryBuilder`, `FileBuilder` und `ThumbnailBuilder`; eine Nachricht mischt sie mit Text und Embeds. Mit `setRestrict({ users, roles })` dürfen nur diese Personen eine Schaltfläche oder ein Menü nutzen.

Collector: `message.createMessageComponentCollector`, `awaitMessageComponent`, `interaction.awaitModalSubmit`, `channel.createMessageCollector`, `awaitMessages`, `message.createReactionCollector` und `awaitReactions`.

## Nachrichten und Embeds {#messages}

`channel.send(options)`, `message.reply`, `message.edit`, `message.delete`, `message.react`, `message.pin`, `message.startThread` und `channel.bulkDelete` senden und ändern Nachrichten:

@@5

- **Dateien** werden zuerst hochgeladen. `attachment://name` in einem Embed oder einem Block zeigt auf eine davon.
- **Embeds** haben [Zrzurs Limits](/developers/docs/messages#embeds). Eine Webadresse in `setImage` oder `setThumbnail` lädt über Zrzurs Medien-Proxy.
- **Flags:** `MessageFlags.SuppressNotifications` sendet ohne Benachrichtigung. `MessageFlags.SuppressEmbeds` entfernt Link-Vorschauen.
- **Umfragen:** `poll: { question: { text }, answers, duration, allowMultiselect }`, mit `duration` in Stunden: 1, 4, 8, 24, 72, 168 oder 336.
- **Erwähnungen:** Bot-Nachrichten haben keinen Erwähnungsfilter, daher gilt nur `allowedMentions.repliedUser`. Schreib eine Erwähnung nur dort, wo sie jemanden benachrichtigen soll.
- **Masquerade:** `masquerade: { name, avatar }` postet unter einem anderen Namen und Avatar. Es braucht die Berechtigung Masquerade.
- **Formatter** schreiben Zrzurs Markdown: `userMention`, `roleMention` (`<%id>`), `channelMention`, `time` mit `TimestampStyles`, `bold`, `codeBlock`, `hyperlink`.

## Berechtigungen {#permissions}

`PermissionFlagsBits` nennt jede [Berechtigung](/developers/docs/roles) mit ihrem Bit:

| `PermissionFlagsBits`                                       | Zrzur-Berechtigung                                 |
| ----------------------------------------------------------- | -------------------------------------------------- |
| `ManageGuild`                                               | `ManageServer`                                     |
| `ManageChannels`                                            | `ManageChannel`                                    |
| `ManageRoles`                                               | `ManageRole`: Rollen erstellen und ändern          |
| `AssignRoles`                                               | `AssignRoles`: Mitgliedern Rollen geben            |
| `ModerateMembers`                                           | `TimeoutMembers`                                   |
| `SendMessages`, `EmbedLinks`, `AttachFiles`, `AddReactions` | `SendMessage`, `SendEmbeds`, `UploadFiles`, `React` |
| `CreateInstantInvite`, `ViewAuditLog`, `Stream`             | `InviteOthers`, `ViewAuditLogs`, `Video`           |
| `ManageGuildExpressions`                                    | `ManageCustomisation`                              |
| `ManageThreads`, `PinMessages`                              | `ManageMessages`, das der Server dafür prüft       |
| `CreatePublicThreads`, `SendMessagesInThreads`              | `CreateThreads`, `SendMessageInThreads`            |

Die anderen Namen sind der eigene Name der Berechtigung: `Administrator`, `KickMembers`, `BanMembers`, `ViewChannel`, `ReadMessageHistory`, `ManageMessages`, `ManageWebhooks`, `MentionEveryone`, `MentionRoles`, `UseExternalEmojis`, `Connect`, `Speak`, `MuteMembers`, `DeafenMembers`, `MoveMembers`, `Listen`, `ChangeNickname`, `ManageNicknames`, `ManagePermissions`, `Masquerade`, `ManageJoinRequests`, `CreateForumPosts`, `UseSoundboard`, `ManageSoundboard`, `ManageEvents`, `BypassSlowmode`. Ein Name, der keine Zrzur-Berechtigung ist, wirft einen Fehler und sagt, was du stattdessen nutzt.

`PermissionsBitField` hat `has`, `any`, `missing`, `toArray`, `add`, `remove` und `serialize`; Administrator zählt als jede Berechtigung. `member.permissions`, `member.permissionsIn(channel)` und `channel.permissionsFor(member)` folgen den Regeln des Servers. `channel.permissionOverwrites.edit(role, { SendMessages: false })` setzt das Erlauben und Verbieten des Kanals für eine Rolle. `guild.roles.everyone` sind die Standardberechtigungen des Servers.

Rollen haben einen Rang: ein kleinerer Rang ist eine höhere Rolle. `role.position` ist bei höheren Rollen größer, und `role.rawPosition` ist der Rang. `member.manageable`, `kickable`, `bannable` und `moderatable` sagen, ob der Bot an einem Mitglied handeln darf: nur an Mitgliedern unter seiner höchsten Rolle.

## Server, Mitglieder und Kanäle {#structures}

| Struktur                                                | Was sie hat                                                                                                    |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `Guild`                                                 | `members`, `roles`, `channels`, `emojis`, `bans`, `invites`, `commands`, `fetchAuditLogs`, `fetchWebhooks`, `leave` |
| `GuildMember`                                           | `roles` (`add`, `remove`, `cache`, `highest`), `displayName`, `timeout`, `kick`, `ban`, `setNickname`, `voice`  |
| `Role`                                                  | `edit`, `setPermissions`, `setColor`, `setPosition`, `delete`, `members`                                       |
| `TextChannel`, `VoiceChannel`, `ForumChannel`, `ThreadChannel`, `DMChannel` | `send`, `messages`, `threads`, `permissionOverwrites`, `createWebhook`, `createInvite`, `setName`, `setTopic`, `setRateLimitPerUser` |
| `CategoryChannel`                                       | Eine Zrzur-Kategorie, als Kanal dargestellt: `children`; `setParent` an einem Kanal verschiebt ihn hinein      |
| `User`, `ClientUser`                                    | `tag`, `displayName`, `displayAvatarURL`, `send`, `createDM`; beim Bot selbst `setPresence`                    |
| `Webhook`, `WebhookClient`                              | `send` mit `username` und `avatarURL`; `new WebhookClient({ url })` braucht keinen Bot                         |

IDs sind Zrzurs ULIDs; `createdAt` liest die Zeit aus ihnen. Jeder Aufruf geht an die Routen dieser Referenz, und Fehler sind `ApiError`: `error.code` ist der [Fehlertyp](/developers/docs/errors) und gleicht `RESTJSONErrorCodes.UnknownMessage` und Ähnlichem. Kurze [Ratenlimits](/developers/docs/rate-limits) werden abgewartet; `client.rest.on(RESTEvents.RateLimited, …)` meldet sie.

## Der kurze Stil aus Version 2.1 {#short-style}

Die API aus Version 2.1 funktioniert weiter, und beide Stile lassen sich in einem Bot mischen:

@@6

| Bereich         | Methoden                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Befehle | `client.command`, `client.component`, `client.modal`, `client.autocomplete`, `client.syncCommands`, `client.fetchCommands`, `client.createCommand`, `client.fetchCommand`, `client.editCommand`, `client.deleteCommand` |
| Antworten       | `i.reply`, `i.defer`, `i.update`, `i.deferUpdate`, `i.showModal`, `i.respond`, `i.editReply`, `i.followUp`, `i.deleteReply`                   |
| Ereignisse      | `client.on(type)`, `client.onMessage`, `client.onMemberJoin`, `client.onMemberLeave`, `client.onReaction`                                     |
| Nachrichten | `client.messages.send`, `reply`, `fetch`, `fetchMany`, `edit`, `delete`, `bulkDelete`, `react`, `unreact`, `clearReactions`, `pin`, `unpin`, `pins` |
| Mitglieder      | `client.members.fetch`, `fetchAll`, `edit`, `addRole`, `removeRole`, `timeout`, `kick`, `ban`, `unban`                                         |
| Rollen | `client.roles.create`, `edit`, `setPermissions`, `delete` |
| Kanäle | `client.channels.fetch`, `create`, `edit`, `delete`, `setPermissions`, `setMemberPermissions`, `createInvite`, `typing` |
| Server | `client.servers.fetch`, `ensureCategory` |
| Threads, Foren | `client.threads.create`, `list`, `edit`, `archive`, `reopen`; `client.forums.create`, `post`, `posts`, `setTags` |
| Einladungen | `client.invites.create`, `fetch`, `list`, `delete` |
| Benutzer        | `client.users.fetch`, `openDM`, `sendDM`                                                                                                     |
| Webhooks        | `client.webhooks.create`, `list`, `listForServer`, `fetch`, `fetchWithToken`, `edit`, `regenerateToken`, `delete`, `send`, `sendSlack`, `fetchMessage`, `editMessage`, `deleteMessage` |
| Emojis          | `client.emojis.list`, `fetch`, `find`, `create`, `delete`                                                                                     |
| Sprache         | `client.voice.nodes`, `client.voice.join`                                                                                                    |
| Verbindung | `client.login`, `client.loginHttp`, `client.listen`, `client.destroy`, `client.setStatus`, `client.typing` |
| Alles andere    | `client.rest.get(path)`, `post`, `put`, `patch`, `delete` (für jede Route typisiert), `client.rest.uploadFile(tag, data, name, type)`         |

Jeder Endpunkt in dieser Referenz nennt die SDK-Methode, die ihn aufruft, wenn es eine gibt.

## @zrzur/sdk (der Kern) {#core}

@@7

Nutze es für Werkzeuge, die nur die HTTP-API oder das Gateway brauchen, in jedem Framework.

## @zrzur/sdk/solid (für Apps) {#solid}

Der Client, auf dem die Zrzur-App aufbaut: ein Benutzer-Client mit Live-Stores für Server, Kanäle und Nachrichten. Er hat keine Interaktions-API (Befehle, Komponenten, Formulare). Nutze ihn für Werkzeuge, die sich wie eine App verhalten; nutze `@zrzur/sdk/bot` für Bots.

## Andere Sprachen {#other-languages}

Das [Bot-API-Dokument](/developers/bot-api.openapi.json) beschreibt jede Route, die ein Bot nutzen kann, als OpenAPI 3.0, mit den Typen, die sie nehmen und zurückgeben. OpenAPI Generator erzeugt daraus einen Client in Python, Go, Java, C#, Rust, PHP und mehr. Er braucht Java 11 oder neuer.

@@8

- Der Client ruft `https://api.zrzur.com` auf, den ersten Server im Dokument. Für einen selbst gehosteten Server gibst du dem Client stattdessen dessen Adresse.
- Ein Bot meldet sich mit dem Schema `BotToken` an, dem Header `x-bot-token`.
- Das Gateway gehört nicht dazu. `GET /gateway/schema` beschreibt seine Events als JSON Schema; verbinde dich wie unter [Gateway](/developers/docs/gateway).
- `GET /openapi.json` der API ist die ganze API, auch die Routen der App selbst. Das Bot-API-Dokument ist der Teil, den ein Bot aufrufen kann.
- Für TypeScript nimm `@zrzur/sdk`: Es wird aus derselben API erzeugt und bringt das Gateway und die Bot-Helfer mit.

## Ohne SDK {#without-an-sdk}

Jede Funktion ist einfaches HTTP und WebSocket. Siehe [Ohne Bibliothek](/developers/docs/raw-http).
