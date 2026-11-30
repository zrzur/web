# A complete bot with the SDK

This tutorial builds one complete bot with `@zrzur/sdk/bot`. It covers:

- slash commands, with autocomplete;
- a confirmation button and a form;
- a welcome message and reaction roles.

You need the bot of [Start your bot](/developers/docs/getting-started), installed in a test server, and Node.js 22.3 or newer.

## 1. Set up {#set-up}

```bash Terminal
mkdir my-bot
cd my-bot
npm install @zrzur/sdk
```

In the Developer Portal, on the Bot tab, switch on the Server Members intent: the welcome message needs it. Give the bot a role with Ban Members and Manage Roles, above the roles it bans and gives.

## 2. The whole bot {#bot}

Save this as bot.mjs:

```example sdk-bot.mjs
```

Run it with your token:

```bash Terminal
export ZRZUR_BOT_TOKEN=YOUR_BOT_TOKEN
node bot.mjs
```

## 3. What each part does {#parts}

- **The client.** `new Client({ intents })` asks for the [intents](/developers/docs/sdk#intents) the bot needs. Without `Guilds` the bot gets no servers, and without `GuildMembers` no `GuildMemberAdd`. The `presence` option sets the status text once the bot is ready.
- **Commands.** `SlashCommandBuilder` describes each command. `ready.application.commands.set(commands)` registers them all globally when the bot starts, and keeps the ids of commands that did not change. A server's own list is `guild.commands.set(commands)`, which shows at once.
- **Autocomplete.** An option with `setAutocomplete(true)` sends an interaction while the person types. `interaction.options.getFocused()` is what they typed so far; answer with up to 25 choices within 3 seconds.
- **Replies.** `interaction.reply` is the first answer, within 3 seconds. `MessageFlags.Ephemeral` makes it private. For slow work, use `deferReply` first and then `editReply`.
- **The confirmation.** `withResponse: true` gives the answer's message, and `awaitMessageComponent` waits for the click. The filter keeps it to the person who asked; `time` is in milliseconds. `click.update` changes the message the button is on.
- **Moderation.** `member.bannable` is false when the member's highest role is not below the bot's: Zrzur ranks roles, and you act only on lower ones. `member.ban({ reason })` puts the reason in the ban and the audit log. `setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)` hides the command from members who can't ban.
- **The form.** `showModal` must be the first answer. Its fields come back in `interaction.fields` when the person submits.
- **Welcome.** `GuildMemberAdd` gives the new member. `guild.systemChannel` is the channel the server picked for join messages.
- **Reaction roles.** `MessageReactionAdd` and `MessageReactionRemove` give the reaction and the user. `member.roles.add` and `remove` keep the member's other roles. Set `ROLES_MESSAGE_ID` to the id of the message people react to.
- **Errors.** An error in a listener goes to the `Error` event instead of ending the bot.

## 4. Mix in the short style {#short-style}

The 2.1 router of `@zrzur/sdk/bot` still works next to it, for example `client.command("hello", (i) => i.reply("Hello!"))`. See [SDKs](/developers/docs/sdk#short-style).

## You will need {#you-will-need}

- A bot token and the bot installed in a server: [Start your bot](/developers/docs/getting-started)
- The Server Members intent for the welcome message: [Gateway](/developers/docs/gateway#intents)

## Common errors {#common-errors}

- `Disallowed intents: SERVER_MEMBERS` when the bot starts: switch the intent on in the Developer Portal, or remove `GatewayIntentBits.GuildMembers`.
- `403 MissingPermission` on ban or roles: the bot's role lacks the permission, or is not above the member's highest role. See [Roles and permissions](/developers/docs/roles).
- A new global command doesn't show yet: reload the app, or register it for one server while you test.

## Next {#next}

- Commands, buttons and forms in depth: [Answering interactions](/developers/docs/interactions)
- Every class and method: [SDKs](/developers/docs/sdk)
