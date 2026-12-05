'use strict';

const { Events, MessageFlags, PermissionFlagsBits, ChannelType } = require('discord.js');
const modLogStore = require('../lib/modLogStore');
const { LOG_CATEGORIES } = require('../lib/logCategories');
const access = require('../lib/accessStore');

function canConfigure(interaction) {
  return access.isOwner(interaction.user.id)
    || (process.env.ADMIN_ID && interaction.user.id === process.env.ADMIN_ID)
    || interaction.member?.permissions.has(PermissionFlagsBits.Administrator);
}

function isPanelUser(interaction) {
  const [, guildId, userId] = interaction.customId.split(':');
  return guildId === interaction.guildId && userId === interaction.user.id;
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (!interaction.guild || !canConfigure(interaction)) return;

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('set_logs_category:')) {
      if (!isPanelUser(interaction)) {
        return interaction.reply({ content: 'Only the administrator who opened this panel can use it.', ephemeral: true });
      }

      const selectedCategory = interaction.values[0];
      if (!LOG_CATEGORIES[selectedCategory]) return;
      const buildPanel = require('../commands/setup/set_logs').buildPanel;
      return interaction.update({
        components: [buildPanel(interaction.guild.id, interaction.user.id, selectedCategory)],
        flags: [MessageFlags.IsComponentsV2],
      });
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('set_logs_action:')) {
      if (!isPanelUser(interaction)) {
        return interaction.reply({ content: 'Only the administrator who opened this panel can use it.', ephemeral: true });
      }

      const [, guildId, userId, categoryKey] = interaction.customId.split(':');
      const category = LOG_CATEGORIES[categoryKey];
      const action = interaction.values[0];
      if (!category || !category.actions.includes(action)) return;
      const buildPanel = require('../commands/setup/set_logs').buildPanel;
      return interaction.update({
        components: [buildPanel(guildId, userId, categoryKey, action)],
        flags: [MessageFlags.IsComponentsV2],
      });
    }

    if (interaction.isChannelSelectMenu() && interaction.customId.startsWith('set_logs_channel:')) {
      if (!isPanelUser(interaction)) {
        return interaction.reply({ content: 'Only the administrator who opened this panel can use it.', ephemeral: true });
      }

      const channel = interaction.guild.channels.cache.get(interaction.values[0]);
      if (!channel || channel.type !== ChannelType.GuildText) {
        return interaction.reply({ content: 'Please select an existing text channel.', ephemeral: true });
      }

      const [, guildId, userId, categoryKey, action] = interaction.customId.split(':');
      const category = LOG_CATEGORIES[categoryKey];
      if (!category || !category.actions.includes(action)) return interaction.reply({ content: 'Invalid log action.', ephemeral: true });
      modLogStore.setChannel(interaction.guild.id, action, channel.id);

      const buildPanel = require('../commands/setup/set_logs').buildPanel;
      return interaction.update({
        components: [buildPanel(guildId, userId, categoryKey, action)],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }

    if (interaction.isButton() && interaction.customId.startsWith('set_logs_disable:')) {
      if (!isPanelUser(interaction)) {
        return interaction.reply({ content: 'Only the administrator who opened this panel can use it.', ephemeral: true });
      }

      const [, guildId, userId, categoryKey, action] = interaction.customId.split(':');
      const category = LOG_CATEGORIES[categoryKey];
      if (!category || !category.actions.includes(action)) return interaction.reply({ content: 'Invalid log action.', ephemeral: true });
      modLogStore.setChannel(interaction.guild.id, action, null);

      const buildPanel = require('../commands/setup/set_logs').buildPanel;
      return interaction.update({
        components: [buildPanel(guildId, userId, categoryKey, action)],
        flags: [MessageFlags.IsComponentsV2],
      });
    }
  },
};
