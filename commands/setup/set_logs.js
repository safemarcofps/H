'use strict';

const {
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');

const { buildContainer } = require('../../lib/v2');
const modLogStore = require('../../lib/modLogStore');
const { ACTIONS } = require('../../lib/modLogger');
const { LOG_CATEGORIES } = require('../../lib/logCategories');
const access = require('../../lib/accessStore');

function actionLabel(action) {
  if (ACTIONS[action]?.label) return ACTIONS[action].label;
  return action
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function buildPanel(guildId, userId, selectedCategory = 'roles', selectedAction) {
  const cfg = modLogStore.getConfig(guildId);
  const category = LOG_CATEGORIES[selectedCategory];
  const action = category.actions.includes(selectedAction) ? selectedAction : category.actions[0];
  const currentChannelId = cfg.channels[action];
  const currentChannel = currentChannelId ? `<#${currentChannelId}>` : '_not configured_';

  const c = buildContainer({
    title: 'Mod Logs Setup',
    body: 'Choose a log group and action, then select one existing text channel for that action. This panel will not create or rename channels.\n\n' +
      `**${actionLabel(action)}**: ${currentChannel}`,
    guildId,
  });
  c.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`set_logs_category:${guildId}:${userId}`)
        .setPlaceholder('Select log group')
        .addOptions(Object.entries(LOG_CATEGORIES).map(([value, item]) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(item.label)
            .setValue(value)
            .setDefault(value === selectedCategory)
        ))
    )
  );
  c.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`set_logs_action:${guildId}:${userId}:${selectedCategory}`)
        .setPlaceholder('Select log action')
        .addOptions(category.actions.map((item) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(actionLabel(item).slice(0, 100))
            .setValue(item)
            .setDefault(item === action)
        ))
    )
  );
  c.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId(`set_logs_channel:${guildId}:${userId}:${selectedCategory}:${action}`)
        .setPlaceholder(`Select channel for ${actionLabel(action)}`.slice(0, 150))
        .setChannelTypes(ChannelType.GuildText)
        .setMinValues(1)
        .setMaxValues(1)
    )
  );
  c.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`set_logs_disable:${guildId}:${userId}:${selectedCategory}:${action}`)
        .setLabel(`Disable ${actionLabel(action)} Logs`.slice(0, 80))
        .setStyle(ButtonStyle.Secondary)
    )
  );
  return c;
}

module.exports = {
  name: 'set_logs',
  description: 'Open the moderation logs setup panel. Admin/Owner only.',
  buildPanel,
  async execute(message) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_logs', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isOwner = access.isOwner(message.author.id);
    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    const isAdmin = message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!isOwner && !isAdminEnv && !isAdmin) {
      const c = buildContainer({ title: 'set_logs', body: 'You need **Administrator** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ViewChannel)
      || !me.permissions.has(PermissionFlagsBits.SendMessages)) {
      const c = buildContainer({ title: 'set_logs', body: 'I do not have the **View Channel** and **Send Messages** permissions here.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    return message.reply({
      components: [buildPanel(message.guild.id, message.author.id)],
      flags: [MessageFlags.IsComponentsV2],
    });
  },
};
