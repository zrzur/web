# Ein vollständiger Bot mit dem SDK

Dieses Tutorial baut einen vollständigen Bot mit `@zrzur/sdk/bot`. Es zeigt:

- Slash-Befehle, mit Autovervollständigung;
- eine Bestätigungs-Schaltfläche und ein Formular;
- eine Willkommensnachricht und Reaktionsrollen.

Du brauchst den Bot aus [Starte deinen Bot](/developers/docs/getting-started), installiert in einem Testserver, und Node.js 22.3 oder neuer.

## 1. Einrichten {#set-up}

@@0

Schalte im Entwicklerportal im Tab „Bot“ den Intent Servermitglieder ein: die Willkommensnachricht braucht ihn. Gib dem Bot eine Rolle mit „Mitglieder bannen“ und „Rollen verwalten“, über den Rollen, die er bannt und vergibt.

## 2. Der ganze Bot {#bot}

Speichere das als bot.mjs:

@@1

Starte ihn mit deinem Token:

@@2

## 3. Was jeder Teil tut {#parts}

- **Der Client.** `new Client({ intents })` fragt nach den [Intents](/developers/docs/sdk#intents), die der Bot braucht. Ohne `Guilds` bekommt der Bot keine Server, und ohne `GuildMembers` kein `GuildMemberAdd`. Die Option `presence` setzt den Statustext, sobald der Bot bereit ist.
- **Befehle.** `SlashCommandBuilder` beschreibt jeden Befehl. `ready.application.commands.set(commands)` registriert beim Start alle global und behält die IDs unveränderter Befehle. Die eigene Liste eines Servers ist `guild.commands.set(commands)`, die sofort erscheint.
- **Autovervollständigung.** Eine Option mit `setAutocomplete(true)` sendet eine Interaktion, während die Person tippt. `interaction.options.getFocused()` ist, was sie bisher getippt hat; antworte mit bis zu 25 Auswahlwerten innerhalb von 3 Sekunden.
- **Antworten.** `interaction.reply` ist die erste Antwort, innerhalb von 3 Sekunden. `MessageFlags.Ephemeral` macht sie privat. Für langsame Arbeit nutze zuerst `deferReply` und dann `editReply`.
- **Die Bestätigung.** `withResponse: true` gibt die Nachricht der Antwort, und `awaitMessageComponent` wartet auf den Klick. Der Filter lässt nur die Person zu, die gefragt hat; `time` ist in Millisekunden. `click.update` ändert die Nachricht, an der die Schaltfläche hängt.
- **Moderation.** `member.bannable` ist false, wenn die höchste Rolle des Mitglieds nicht unter der des Bots liegt: Zrzur gibt Rollen einen Rang, und du handelst nur an niedrigeren. `member.ban({ reason })` schreibt den Grund in den Bann und ins Audit-Log. `setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)` blendet den Befehl für Mitglieder aus, die nicht bannen dürfen.
- **Das Formular.** `showModal` muss die erste Antwort sein. Seine Felder kommen in `interaction.fields` zurück, wenn die Person es absendet.
- **Willkommen.** `GuildMemberAdd` gibt das neue Mitglied. `guild.systemChannel` ist der Kanal, den der Server für Beitrittsnachrichten gewählt hat.
- **Reaktionsrollen.** `MessageReactionAdd` und `MessageReactionRemove` geben die Reaktion und den Benutzer. `member.roles.add` und `remove` behalten die anderen Rollen des Mitglieds. Setze `ROLES_MESSAGE_ID` auf die ID der Nachricht, auf die Menschen reagieren.
- **Fehler.** Ein Fehler in einem Listener geht an das Ereignis `Error`, statt den Bot zu beenden.

## 4. Mische den kurzen Stil hinein {#short-style}

Der Router aus 2.1 von `@zrzur/sdk/bot` funktioniert weiter daneben, zum Beispiel `client.command("hello", (i) => i.reply("Hello!"))`. Siehe [SDKs](/developers/docs/sdk#short-style).

## Das brauchst du {#you-will-need}

- Ein Bot-Token und den Bot, installiert auf einem Server: [Starte deinen Bot](/developers/docs/getting-started)
- Den Intent Servermitglieder für die Willkommensnachricht: [Gateway](/developers/docs/gateway#intents)

## Häufige Fehler {#common-errors}

- `Disallowed intents: SERVER_MEMBERS` beim Start des Bots: schalte den Intent im Entwicklerportal ein, oder entferne `GatewayIntentBits.GuildMembers`.
- `403 MissingPermission` beim Bannen oder bei Rollen: der Rolle des Bots fehlt die Berechtigung, oder sie liegt nicht über der höchsten Rolle des Mitglieds. Siehe [Rollen und Berechtigungen](/developers/docs/roles).
- Ein neuer globaler Befehl erscheint noch nicht: lade die App neu, oder registriere ihn zum Testen für einen Server.

## Weiter {#next}

- Befehle, Schaltflächen und Formulare im Detail: [Auf Interaktionen antworten](/developers/docs/interactions)
- Jede Klasse und Methode: [SDKs](/developers/docs/sdk)
