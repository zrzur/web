# المكتبات

`@zrzur/sdk` هي مكتبة زرزور الرسمية للبوتات والتطبيقات: TypeScript وESM وNode 22.3 أو أحدث (أو Deno 2.2 أو أحدث). ويعطي الإصدار 2.2 البوتات نموذج كائنات كاملًا: عميلًا بذاكرات مؤقتة وأحداث، وأصنافًا للسيرفرات والأعضاء والقنوات والرسائل، ومنشئات لكل ما تحمله الرسالة أو الأمر، وصلاحيات مكتوبة الأنواع.

@@0

الحزمة هي [‎@zrzur/sdk على npm](https://www.npmjs.com/package/@zrzur/sdk)، ومصدرها في [github.com/zrzur/sdk-js](https://github.com/zrzur/sdk-js). ويعمل البوت أيضًا دون أي مكتبة: في [بلا مكتبة](/developers/docs/raw-http) كل الطلبات.

## نقاط الدخول {#entry-points}

| الاستيراد                      | ما هو                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `@zrzur/sdk/bot`               | البوتات: العميل، والمنشئات، والبُنى، و`REST` و`Routes`، ومعها الموجِّه المختصر من الإصدار 2.1           |
| `@zrzur/sdk`                   | الأساس: عميل HTTP (كل مسار مكتوب من مستند OpenAPI)، والبوابة، وأنواع الواجهة، وأحداث البروتوكول                         |
| `@zrzur/sdk/solid`             | العميل الحي لتطبيق زرزور (SolidJS): مخازن للسيرفرات والقنوات والرسائل                                                    |
| `@zrzur/sdk/solid/voiceExtras` | أدوات الصوت للتطبيقات                                                                                                    |
| `@zrzur/sdk/rpc`               | الحضور الغني: تخبر لعبةٌ أو تطبيقٌ تطبيقَ سطح المكتب بما تفعله (Node.js). انظر [الحضور الغني](/developers/docs/rich-presence) |

لا تحتاج إلى SolidJS إلا مع `@zrzur/sdk/solid`، ولا ينزله البوت أبدًا.

## أول بوت {#first-bot}

سجّل أمرًا باستخدام `REST` و`Routes`، مرة واحدة أو كلما تغيرت الأوامر:

@@1

ثم أجب عنه:

@@2

`ZRZUR_BOT_ID` هو معرّف البوت، وهو نفسه معرّف تطبيقه. ويمرّر السيرفر المستضاف ذاتيًا عناوينه: `new REST({ api })` و`new Client({ apiUrl, wsUrl, cdnUrl })`. ويبني [بوت كامل بالمكتبة](/developers/docs/tutorial-sdk-bot) بوتًا خطوة بخطوة.

## العميل {#client}

`new Client(options)`:

| الخيار                      | ما هو                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `intents`                   | أسماء `GatewayIntentBits` أو أرقام أو `IntentsBitField`. إن تُرك: النيّات المجانية. وتصل التفاعلات دائمًا          |
| `presence`                  | الحالة ونص الحالة اللذان يُضبطان حين يصبح البوت جاهزًا: `{ status: "online", activities: [{ name: "Helping" }] }` |
| `token`                     | رمز البوت، أو مرّره إلى `login(token)`                                                                          |
| `apiUrl`, `wsUrl`, `cdnUrl` | عناوين زرزور مستضاف ذاتيًا (الافتراضي: `api.zrzur.com` و`events.zrzur.com` و`cdn.zrzur.com`)                    |
| `messageCacheSize`          | عدد الرسائل المحفوظة لكل قناة، 200 افتراضيًا؛ والعدد السالب يحفظ كل رسالة                                       |
| `rest`                      | `{ retries, timeout }` لعميل HTTP                                                                                |
| `onError`                   | يتلقى كل خطأ في معالج؛ ودونه يتلقاها مستمع `error`، ودون كليهما تذهب إلى وحدة التحكم                            |

يحفظ العميل ذاكرات مؤقتة تُملأ من `Ready` وتبقيها البوابة محدّثة: `client.guilds.cache` (السيرفرات) و`client.channels.cache` و`client.users.cache` و`client.emojis.cache`، وفي كل سيرفر `members` و`roles` و`channels` و`emojis` و`bans`. وكل ذاكرة مؤقتة هي `Collection`، أي `Map` فيها `find` و`filter` و`map` و`first` وغيرها. و`client.user` هو البوت (`setPresence` و`setActivity` و`setStatus` و`setUsername` و`setAvatar`). وتخبرك `client.isReady()` و`client.readyAt` و`client.uptime` و`client.ws.ping` (بالمللي ثانية) و`client.application.commands` بالباقي وتغيّره.

### النيّات {#intents}

يمثّل كل اسم إحدى [نيّات](/developers/docs/gateway#intents) زرزور؛ وتشترك عدة أسماء في نيّة واحدة. استخدم الأسماء، لا الأرقام.

| `GatewayIntentBits`                                                                                                           | نيّة زرزور                 |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `Guilds`, `GuildModeration`, `GuildExpressions`, `GuildWebhooks`, `GuildInvites`, `GuildIntegrations`, `GuildScheduledEvents` | `SERVERS`                  |
| `GuildMessages`, `GuildMessageTyping`, `GuildMessagePolls`                                                                    | `SERVER_MESSAGES`          |
| `DirectMessages`, `DirectMessageTyping`, `DirectMessagePolls`                                                                 | `DIRECT_MESSAGES`          |
| `GuildMessageReactions`, `DirectMessageReactions`                                                                             | `REACTIONS`                |
| `GuildVoiceStates`                                                                                                            | `VOICE_STATES`             |
| `MessageContent`                                                                                                              | `MESSAGE_CONTENT`، مميّزة  |
| `GuildMembers`                                                                                                                | `SERVER_MEMBERS`، مميّزة   |
| `GuildPresences`                                                                                                              | `PRESENCE`، مميّزة         |

دون `Guilds` لا يتلقى البوت أي سيرفر في `Ready`، فتبقى ذاكراته المؤقتة فارغة. ويجب تفعيل النيّة المميّزة في بوابة المطورين أولًا، وإلا فشل `login()` مع ذكر السبب.

## الأحداث {#events}

`client.on(Events.MessageCreate, (message) => …)`. يأتي كل حدث من [حدث بوابة](/developers/docs/events) ويتلقى بُنى:

| `Events`                                                                                                 | المعاملات                                                  | المصدر                                                                              |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `ClientReady` (`clientReady`، وأيضًا `ready`)                                                        | العميل                                                     | `Ready`                                                                             |
| `InteractionCreate`                                                                                      | التفاعل                                                    | `InteractionCreate`                                                                 |
| `MessageCreate`, `MessageUpdate`, `MessageDelete`, `MessageBulkDelete`                                   | الرسالة (القديمة والجديدة عند التعديل)                     | `Message`, `MessageUpdate`, `MessageAppend`, `MessageDelete`, `BulkMessageDelete`   |
| `MessageReactionAdd`, `MessageReactionRemove`, `MessageReactionRemoveEmoji`, `MessageReactionRemoveAll` | التفاعل بالرمز، والمستخدم                                  | `MessageReact`, `MessageUnreact`, `MessageRemoveReaction`, `MessageUpdate`          |
| `MessagePollVoteAdd`, `MessagePollVoteRemove`                                                            | الإجابة (دون مستخدم: استطلاعات زرزور مجهولة على البوابة)    | `MessagePollVoteAdd`, `MessagePollVoteRemove`                                       |
| `TypingStart`                                                                                            | الكتابة                                                    | `ChannelStartTyping`                                                                |
| `GuildCreate`, `GuildUpdate`, `GuildDelete`                                                              | السيرفر                                                    | `ServerCreate`, `ServerUpdate`, `ServerDelete`                                      |
| `GuildMemberAdd`, `GuildMemberUpdate`, `GuildMemberRemove`, `GuildBanAdd`                                | العضو، أو الحظر                                            | `ServerMemberJoin`, `ServerMemberUpdate`, `ServerMemberLeave`                       |
| `GuildRoleCreate`, `GuildRoleUpdate`, `GuildRoleDelete`                                                  | الدور                                                      | `ServerRoleUpdate`, `ServerRoleRanksUpdate`, `ServerRoleDelete`                     |
| `ChannelCreate`, `ChannelUpdate`, `ChannelDelete`, `ThreadCreate`, `ThreadUpdate`, `ThreadDelete`        | القناة                                                     | `ChannelCreate`, `ChannelUpdate`, `ChannelDelete`                                   |
| `GuildEmojiCreate`, `GuildEmojiUpdate`, `GuildEmojiDelete`                                               | الرمز التعبيري                                             | `EmojiCreate`, `EmojiUpdate`, `EmojiDelete`                                         |
| `UserUpdate`, `PresenceUpdate`                                                                           | المستخدم، والحضور                                          | `UserUpdate`                                                                        |
| `VoiceStateUpdate`                                                                                       | الحالة الصوتية القديمة والجديدة                            | `VoiceChannelJoin`, `VoiceChannelLeave`, `VoiceChannelMove`, `UserVoiceStateUpdate` |
| `WebhooksUpdate`                                                                                         | القناة                                                     | `WebhookCreate`, `WebhookUpdate`, `WebhookDelete`                                   |
| `GuildScheduledEventCreate`, `GuildScheduledEventUpdate`, `GuildScheduledEventDelete`                    | الفعالية                                                   | `ServerEventCreate`, `ServerEventUpdate`, `ServerEventDelete`                       |
| `ShardResume`, `ShardDisconnect`, `ShardReconnecting`, `Error`, `Warn`, `Debug`, `Raw`                   | حالة الاتصال، أو خطأ، أو تحذير، أو كل حزمة                  | الاتصال                                                                             |

يأتي `GuildBanAdd` مع `GuildMemberRemove` حين يكون السبب حظرًا. ولا يوجد حدث حين تُنشأ دعوة أو تُحذف، أو يُرفع حظر، أو تتغير التثبيتات، أو يكبر سجل التدقيق: اقرأ ذلك بمسارات [السيرفرات](/developers/docs/servers).

وما زالت أسماء البوابة نفسها تعمل وتعطي كائنات الواجهة المجردة: `client.on("Message", (packet) => …)`.

## الأوامر {#commands}

تبني `SlashCommandBuilder` ومنشئات الخيارات و`ContextMenuCommandBuilder` [JSON الأوامر](/developers/docs/commands) في زرزور:

@@3

- سجّلها باستخدام `rest.put(Routes.applicationCommands(id), { body })` أو `client.application.commands.set(list)` أو `guild.commands.set(list)` لسيرفر واحد.
- يعمل كل نوع خيار: النص، والعدد الصحيح، والعدد، والقيمة المنطقية، والمستخدم، والقناة، والدور، والقابل للإشارة، والمرفق، والأوامر الفرعية ومجموعاتها، والاختيارات، والإكمال التلقائي، والحد الأدنى والأقصى، والترجمات، وNSFW.
- `ApplicationCommandOptionType.String` هو `"String"`: يسمّي زرزور أنواع الخيارات بدل أن يرقّمها.
- يعمل الأمر حيثما كان البوت، في السيرفرات وفي الرسائل الخاصة.
- يمكن قصر خيارات القنوات على `ChannelType.GuildText` و`ChannelType.GuildVoice`.

## التفاعلات {#interactions}

في التفاعل حُرّاس الأنواع (`isChatInputCommand` و`isButton` و`isStringSelectMenu` و`isUserSelectMenu` و`isModalSubmit` و`isAutocomplete` و`isUserContextMenuCommand` و`isMessageContextMenuCommand` و`isRepliable` و`inGuild`) وقارئ الخيارات:

@@4

| الجواب                                          | ما هو                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| `reply(options)`                                | الجواب الأول. و`flags: MessageFlags.Ephemeral` يجعله خاصًا                             |
| `deferReply()`                                  | يُظهر أن البوت يفكر؛ وأنهِه بـ`editReply`                                              |
| `editReply`, `deleteReply`, `followUp`          | بعد الجواب الأول، لمدة 15 دقيقة؛ وحتى خمس رسائل لاحقة                                  |
| `update`, `deferUpdate`                         | الأزرار والقوائم: تغيير الرسالة التي هي فيها                                           |
| `showModal(modal)`                              | فتح نموذج                                                                              |
| `respond(choices)`                              | الإكمال التلقائي: حتى 25 اقتراحًا                                                      |
| `fetchReply()`, `reply({ withResponse: true })` | رسالة الجواب في القناة (الجواب الخاص ليس رسالة في القناة)                              |

يجب أن يصل الجواب الأول خلال 3 ثوانٍ. وتعمل `interaction.user` و`member` و`channel` و`guild` و`targetUser` و`targetMember` و`targetMessage` و`customId` و`values` و`fields.getTextInputValue` ما يتعلق به التفاعل. ولا تحمل الأجوبة ملفات: أرسلها باستخدام `interaction.channel.send({ files })`. انظر [الرد على التفاعلات](/developers/docs/interactions).

## الأزرار والقوائم والنماذج والكتل {#components}

تعطي `ActionRowBuilder` و`ButtonBuilder` (`ButtonStyle`) و`StringSelectMenuBuilder` و`UserSelectMenuBuilder` و`RoleSelectMenuBuilder` و`ChannelSelectMenuBuilder` و`MentionableSelectMenuBuilder` و`ModalBuilder` و`LabelBuilder` و`TextInputBuilder` [مكوّنات](/developers/docs/components) زرزور. وتأخذ النماذج أيضًا `CheckboxBuilder` و`CheckboxGroupBuilder` و`RadioGroupBuilder` و`FileUploadBuilder`. وكتل التخطيط هي `ContainerBuilder` و`SectionBuilder` و`TextDisplayBuilder` و`SeparatorBuilder` و`MediaGalleryBuilder` و`FileBuilder` و`ThumbnailBuilder`؛ وتمزجها الرسالة بالنص والتضمينات. و`setRestrict({ users, roles })` تجعل الزر أو القائمة لهؤلاء الأشخاص وحدهم.

الجامعات: `message.createMessageComponentCollector` و`awaitMessageComponent` و`interaction.awaitModalSubmit` و`channel.createMessageCollector` و`awaitMessages` و`message.createReactionCollector` و`awaitReactions`.

## الرسائل والتضمينات {#messages}

ترسل `channel.send(options)` و`message.reply` و`message.edit` و`message.delete` و`message.react` و`message.pin` و`message.startThread` و`channel.bulkDelete` الرسائل وتغيّرها:

@@5

- **الملفات** تُرفع أولًا. ويشير `attachment://name` في تضمين أو كتلة إلى أحدها.
- **التضمينات** لها [حدود زرزور](/developers/docs/messages#embeds). والعنوان الشبكي في `setImage` أو `setThumbnail` يُحمَّل عبر وسيط الوسائط في زرزور.
- **الأعلام:** `MessageFlags.SuppressNotifications` يرسل دون إشعار. و`MessageFlags.SuppressEmbeds` يزيل معاينات الروابط.
- **الاستطلاعات:** `poll: { question: { text }, answers, duration, allowMultiselect }`، و`duration` بالساعات: 1 أو 4 أو 8 أو 24 أو 72 أو 168 أو 336.
- **الإشارات:** ليس لرسائل البوتات مرشّح إشارات، فلا يسري إلا `allowedMentions.repliedUser`. اكتب الإشارة فقط حيث يجب أن تنبّه.
- **التنكّر:** ينشر `masquerade: { name, avatar }` باسم وصورة أخريين. ويحتاج إلى صلاحية التنكّر.
- **المنسِّقات** تكتب ماركداون زرزور: `userMention` و`roleMention` (`<%id>`) و`channelMention` و`time` مع `TimestampStyles` و`bold` و`codeBlock` و`hyperlink`.

## الصلاحيات {#permissions}

يسمّي `PermissionFlagsBits` كل [صلاحية](/developers/docs/roles) مع البت الخاص بها:

| `PermissionFlagsBits`                                       | صلاحية زرزور                                        |
| ----------------------------------------------------------- | --------------------------------------------------- |
| `ManageGuild`                                               | `ManageServer`                                      |
| `ManageChannels`                                            | `ManageChannel`                                     |
| `ManageRoles`                                               | `ManageRole`: إنشاء الأدوار وتغييرها                |
| `AssignRoles`                                               | `AssignRoles`: إعطاء الأدوار للأعضاء                |
| `ModerateMembers`                                           | `TimeoutMembers`                                    |
| `SendMessages`, `EmbedLinks`, `AttachFiles`, `AddReactions` | `SendMessage`, `SendEmbeds`, `UploadFiles`, `React` |
| `CreateInstantInvite`, `ViewAuditLog`, `Stream`             | `InviteOthers`, `ViewAuditLogs`, `Video`            |
| `ManageGuildExpressions`                                    | `ManageCustomisation`                               |
| `ManageThreads`, `PinMessages`                              | `ManageMessages`، الذي يتحقق منه الخادم لهذين       |
| `CreatePublicThreads`, `SendMessagesInThreads`              | `CreateThreads`, `SendMessageInThreads`             |

والأسماء الأخرى هي اسم الصلاحية نفسه: `Administrator` و`KickMembers` و`BanMembers` و`ViewChannel` و`ReadMessageHistory` و`ManageMessages` و`ManageWebhooks` و`MentionEveryone` و`MentionRoles` و`UseExternalEmojis` و`Connect` و`Speak` و`MuteMembers` و`DeafenMembers` و`MoveMembers` و`Listen` و`ChangeNickname` و`ManageNicknames` و`ManagePermissions` و`Masquerade` و`ManageJoinRequests` و`CreateForumPosts` و`UseSoundboard` و`ManageSoundboard` و`ManageEvents` و`BypassSlowmode`. والاسم الذي ليس صلاحية في زرزور يرمي خطأً ويذكر ما يُستخدم بدلًا منه.

في `PermissionsBitField` الدوال `has` و`any` و`missing` و`toArray` و`add` و`remove` و`serialize`؛ وتُحسب صلاحية المسؤول كل الصلاحيات. وتتبع `member.permissions` و`member.permissionsIn(channel)` و`channel.permissionsFor(member)` قواعد السيرفر. ويضبط `channel.permissionOverwrites.edit(role, { SendMessages: false })` السماح والمنع في القناة لدور. و`guild.roles.everyone` هو الصلاحيات الافتراضية للسيرفر.

الأدوار مرتّبة: الرتبة الأصغر دور أعلى. و`role.position` أكبر للأدوار الأعلى، و`role.rawPosition` هو الرتبة. وتخبرك `member.manageable` و`kickable` و`bannable` و`moderatable` هل يجوز للبوت أن يتصرف في عضو: فقط في الأعضاء الذين تحت أعلى أدواره.

## السيرفرات والأعضاء والقنوات {#structures}

| البنية                                                                      | ما فيها                                                                                                                                |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Guild`                                                                     | `members`, `roles`, `channels`, `emojis`, `bans`, `invites`, `commands`, `fetchAuditLogs`, `fetchWebhooks`, `leave`                    |
| `GuildMember`                                                               | `roles` (`add`, `remove`, `cache`, `highest`), `displayName`, `timeout`, `kick`, `ban`, `setNickname`, `voice`                         |
| `Role`                                                                      | `edit`, `setPermissions`, `setColor`, `setPosition`, `delete`, `members`                                                               |
| `TextChannel`, `VoiceChannel`, `ForumChannel`, `ThreadChannel`, `DMChannel` | `send`, `messages`, `threads`, `permissionOverwrites`, `createWebhook`, `createInvite`, `setName`, `setTopic`, `setRateLimitPerUser`   |
| `CategoryChannel`                                                           | فئة زرزور معروضة كقناة: `children`، و`setParent` على قناة ينقلها إليها                                                                 |
| `User`, `ClientUser`                                                        | `tag`, `displayName`, `displayAvatarURL`, `send`, `createDM`؛ و`setPresence` الخاصة بالبوت                                             |
| `Webhook`, `WebhookClient`                                                  | `send` مع `username` و`avatarURL`؛ و`new WebhookClient({ url })` لا يحتاج إلى بوت                                                     |

المعرّفات هي ULID في زرزور؛ ويقرأ `createdAt` الوقت منها. ويذهب كل طلب إلى المسارات في هذا المرجع، والأخطاء من نوع `ApiError`: `error.code` هو [نوع الخطأ](/developers/docs/errors) ويساوي `RESTJSONErrorCodes.UnknownMessage` وما شابهه. وتُنتظر [حدود المعدل](/developers/docs/rate-limits) القصيرة؛ ويبلّغ عنها `client.rest.on(RESTEvents.RateLimited, …)`.

## الأسلوب المختصر من الإصدار 2.1 {#short-style}

ما زالت واجهة الإصدار 2.1 تعمل، ويمتزج الأسلوبان في بوت واحد:

@@6

| المجال              | الدوال                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| الأوامر             | `client.command` و`client.component` و`client.modal` و`client.autocomplete` و`client.syncCommands` و`client.fetchCommands` و`client.createCommand` و`client.fetchCommand` و`client.editCommand` و`client.deleteCommand` |
| الردود              | `i.reply` و`i.defer` و`i.update` و`i.deferUpdate` و`i.showModal` و`i.respond` و`i.editReply` و`i.followUp` و`i.deleteReply`                  |
| الأحداث             | `client.on(type)` و`client.onMessage` و`client.onMemberJoin` و`client.onMemberLeave` و`client.onReaction`                                    |
| الرسائل             | `client.messages.send` و`reply` و`fetch` و`fetchMany` و`edit` و`delete` و`bulkDelete` و`react` و`unreact` و`clearReactions` و`pin` و`unpin` و`pins` |
| الأعضاء             | `client.members.fetch` و`fetchAll` و`edit` و`addRole` و`removeRole` و`timeout` و`kick` و`ban` و`unban`                                       |
| الأدوار             | `client.roles.create` و`edit` و`setPermissions` و`delete`                                                                                    |
| القنوات             | `client.channels.fetch` و`create` و`edit` و`delete` و`setPermissions` و`setMemberPermissions` و`createInvite` و`typing`                      |
| السيرفرات           | `client.servers.fetch` و`ensureCategory`                                                                                                     |
| المواضيع والمنتديات | `client.threads.create` و`list` و`edit` و`archive` و`reopen`؛ `client.forums.create` و`post` و`posts` و`setTags`                             |
| الدعوات             | `client.invites.create` و`fetch` و`list` و`delete`                                                                                           |
| المستخدمون          | `client.users.fetch` و`openDM` و`sendDM`                                                                                                     |
| الويب هوك           | `client.webhooks.create` و`list` و`listForServer` و`fetch` و`fetchWithToken` و`edit` و`regenerateToken` و`delete` و`send` و`sendSlack` و`fetchMessage` و`editMessage` و`deleteMessage` |
| الرموز التعبيرية    | `client.emojis.list` و`fetch` و`find` و`create` و`delete`                                                                                    |
| الصوت               | `client.voice.nodes` و`client.voice.join`                                                                                                    |
| الاتصال             | `client.login` و`client.loginHttp` و`client.listen` و`client.destroy` و`client.setStatus` و`client.typing`                                   |
| أي شيء آخر          | `client.rest.get(path)` و`post` و`put` و`patch` و`delete` (مكتوبة لكل مسار)، و`client.rest.uploadFile(tag, data, name, type)`               |

تذكر كل نقطة نهاية في هذا المرجع دالة المكتبة التي تستدعيها، إن وُجدت.

## @zrzur/sdk (الأساس) {#core}

@@7

استخدمها لأدوات لا تحتاج إلا إلى واجهة HTTP أو البوابة، في أي إطار عمل.

## @zrzur/sdk/solid (للتطبيقات) {#solid}

العميل الذي بُني عليه تطبيق زرزور: عميل مستخدم بمخازن حية للسيرفرات والقنوات والرسائل. ليس فيه واجهة تفاعلات (أوامر ومكوّنات ونماذج). استخدمه لأدوات تتصرف كتطبيق، واستخدم `@zrzur/sdk/bot` للبوتات.

## لغات أخرى {#other-languages}

يصف [مستند واجهة البوتات](/developers/bot-api.openapi.json) كل مسار يستطيع البوت استخدامه بصيغة OpenAPI 3.0، مع الأنواع التي يأخذها ويعيدها. ويصنع منه OpenAPI Generator عميلًا بلغة Python أو Go أو Java أو C# أو Rust أو PHP وغيرها. ويحتاج إلى Java 11 أو أحدث.

@@8

- يتصل العميل بـ `https://api.zrzur.com`، أول سيرفر في المستند. ولسيرفر مستضاف ذاتيًا تعطي العميل عنوانه بدلًا منه.
- يسجّل البوت دخوله بالمخطط `BotToken`، أي الترويسة `x-bot-token`.
- البوابة ليست جزءًا منه. يصف `GET /gateway/schema` أحداثها بصيغة JSON Schema، واتصل بها كما في [البوابة](/developers/docs/gateway).
- `GET /openapi.json` في الواجهة هو الواجهة كلها، ومعها مسارات التطبيق نفسه. ومستند واجهة البوتات هو الجزء الذي يستطيع البوت استدعاءه.
- للغة TypeScript استخدم `@zrzur/sdk`: فهو مولَّد من الواجهة نفسها، ويضيف البوابة وأدوات البوتات.

## دون مكتبة {#without-an-sdk}

كل ميزة هي HTTP وWebSocket عاديان. انظر [بلا مكتبة](/developers/docs/raw-http).
