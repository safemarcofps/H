'use strict';

const {
  PermissionFlagsBits, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { buildContainer } = require('../../lib/v2');

module.exports = {
  name: 'set_rolereq',
  async execute(message) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!isAdmin) {
      const c = buildContainer({ title: 'set_rolereq', body: 'You need **Administrator** permission.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('rolereq_setup_btn')
        .setLabel('Configure Role Requests')
        .setStyle(ButtonStyle.Secondary)
    );

    const c = buildContainer({
      title: 'Role Request System Setup',
      body: 'Click the button below to start configuring the role request panel.\n\nYou will set up the container design and choose between Buttons or a SelectMenu.',
      guildId: message.guild.id,
    });
    c.addActionRowComponents(row);

    await message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  },
};
