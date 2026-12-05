'use strict';

const {
  PermissionFlagsBits, MessageFlags,
} = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const selfRoleInteraction = require('../../events/selfRoleInteraction');

module.exports = {
  name: 'set_SR',
  async execute(message) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!isAdmin) {
      const c = buildContainer({ title: 'set_SR', body: 'You need **Administrator** permission.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const panel = selfRoleInteraction.createSetupPanel(message.guild.id, message.author.id);
    await message.reply({ components: [panel], flags: [MessageFlags.IsComponentsV2] });
  },
};
