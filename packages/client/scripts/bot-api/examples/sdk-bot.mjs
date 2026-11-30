// A complete bot with @zrzur/sdk/bot: commands,
// autocomplete, a confirmation button, a form, a welcome message and
// reaction roles.
//
//   ZRZUR_BOT_TOKEN=... node bot.mjs
//   (ZRZUR_API_URL / ZRZUR_WS_URL for a self-hosted server)

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  ComponentType,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  time,
} from "@zrzur/sdk/bot";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    // privileged: switch it on for the bot in the Developer Portal
    GatewayIntentBits.GuildMembers,
  ],
  apiUrl: process.env.ZRZUR_API_URL,
  wsUrl: process.env.ZRZUR_WS_URL,
  presence: { status: "online", activities: [{ name: "Type /help" }] },
});

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Replies with Pong!"),
  new SlashCommandBuilder()
    .setName("user")
    .setDescription("Shows information about a user")
    .addUserOption((o) => o.setName("target").setDescription("The user")),
  new SlashCommandBuilder()
    .setName("city")
    .setDescription("Looks up a city")
    .addStringOption((o) => o.setName("name").setDescription("City").setAutocomplete(true).setRequired(true)),
  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Bans a member")
    .addUserOption((o) => o.setName("member").setDescription("Who").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("Why").setMaxLength(512))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  new SlashCommandBuilder().setName("feedback").setDescription("Sends feedback to the team"),
];

const CITIES = ["Amman", "Beirut", "Berlin", "Cairo", "Damascus", "Vienna"];
// emoji → role name, for the message whose id is in ROLES_MESSAGE_ID
const REACTION_ROLES = { "🎮": "Gamers", "🎨": "Artists" };

client.once(Events.ClientReady, async (ready) => {
  await ready.application.commands.set(commands);
  console.log(`ready as ${ready.user.tag} in ${ready.guilds.cache.size} servers`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isAutocomplete()) {
    const typed = interaction.options.getFocused().toLowerCase();
    await interaction.respond(
      CITIES.filter((city) => city.toLowerCase().startsWith(typed)).map((city) => ({ name: city, value: city })),
    );
    return;
  }

  if (interaction.isModalSubmit() && interaction.customId === "feedback") {
    const text = interaction.fields.getTextInputValue("text");
    await interaction.reply({ content: `Thanks! We got: ${text}`, flags: MessageFlags.Ephemeral });
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "ping") {
    await interaction.reply(`Pong! The gateway answers in ${client.ws.ping} ms.`);
  } else if (interaction.commandName === "user") {
    const user = interaction.options.getUser("target") ?? interaction.user;
    const embed = new EmbedBuilder()
      .setTitle(user.displayName)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: "Username", value: user.tag, inline: true },
        { name: "Joined Zrzur", value: time(user.createdAt), inline: true },
      )
      .setColor(0xe0195f);
    await interaction.reply({ embeds: [embed] });
  } else if (interaction.commandName === "city") {
    await interaction.reply(`You picked ${interaction.options.getString("name", true)}.`);
  } else if (interaction.commandName === "ban") {
    const member = interaction.options.getMember("member");
    const reason = interaction.options.getString("reason") ?? "No reason given";
    if (!member?.bannable) {
      await interaction.reply({ content: "I can't ban that member.", flags: MessageFlags.Ephemeral });
      return;
    }
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("confirm").setLabel("Ban").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary),
    );
    const response = await interaction.reply({
      content: `Ban ${member} for: ${reason}?`,
      components: [row],
      withResponse: true,
    });
    try {
      const click = await response.resource.message.awaitMessageComponent({
        filter: (i) => i.user.id === interaction.user.id,
        componentType: ComponentType.Button,
        time: 60_000,
      });
      if (click.customId === "confirm") {
        await member.ban({ reason });
        await click.update({ content: `${member.displayName} is banned.`, components: [] });
      } else {
        await click.update({ content: "Cancelled.", components: [] });
      }
    } catch {
      await interaction.editReply({ content: "No answer within a minute.", components: [] });
    }
  } else if (interaction.commandName === "feedback") {
    await interaction.showModal(
      new ModalBuilder()
        .setCustomId("feedback")
        .setTitle("Feedback")
        .addLabelComponents(
          new LabelBuilder()
            .setLabel("What do you think?")
            .setTextInputComponent(new TextInputBuilder().setCustomId("text").setStyle(TextInputStyle.Paragraph).setMaxLength(1000)),
        ),
    );
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  const channel = member.guild.systemChannel;
  if (channel?.isTextBased()) await channel.send(`Welcome ${member} to ${member.guild.name}!`);
});

async function toggleRole(reaction, user, add) {
  if (user.bot || reaction.message.id !== process.env.ROLES_MESSAGE_ID) return;
  const guild = reaction.message.guild;
  const role = guild?.roles.cache.find((r) => r.name === REACTION_ROLES[reaction.emoji.name]);
  if (!role) return;
  const member = await guild.members.fetch(user.id);
  if (add) await member.roles.add(role, "reaction role");
  else await member.roles.remove(role, "reaction role");
}
client.on(Events.MessageReactionAdd, (reaction, user) => toggleRole(reaction, user, true));
client.on(Events.MessageReactionRemove, (reaction, user) => toggleRole(reaction, user, false));

client.on(Events.Error, (error) => console.error(error));

client.login(process.env.ZRZUR_BOT_TOKEN);
