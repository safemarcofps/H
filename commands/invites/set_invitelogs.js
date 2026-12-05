'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags, ChannelType } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'set_invitelogs',
  description: 'Set the channel where invite usage is logged. Usage: +set_invitelogs <#channel|id|off>',
  async execute(message, args) {
    if (!message.guild) return;
    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      const c = buildContainer({ title: 'set_invitelogs', body: 'You need the **Manage Server** permission.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const arg = args[0] || '';
    if (arg.toLowerCase() === 'off' || arg.toLowerCase() === 'disable') {
      extras.setInviteLog(message.guild.id, null);
      const c = buildContainer({ title: EMOJIS.vrs_verif + '・Invite logs disabled', accentColor: 0x48ff00, body: 'Invite tracking log channel removed.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const id = (arg.match(/\d{15,22}/) || [])[0];
    const ch = id && message.guild.channels.cache.get(id);
    if (!ch || (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement)) {
      const c = buildContainer({ title: 'set_invitelogs', body: 'Provide a valid text channel.\n\n`+set_invitelogs #channel`', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    extras.setInviteLog(message.guild.id, ch.id);
    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Invite log set',
      accentColor: 0x48ff00,
      body: `New invite log channel: <#${ch.id}>\nJoins will now be tracked here with the inviter information.`,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
