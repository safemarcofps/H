'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'set_jointracklogs',
  description:
    'Set the join-tracker log channel to an existing server channel. Usage: +set_jointracklogs [#channel|off]',
  async execute(message, args) {
    if (!message.guild) return;
    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      const c = buildContainer({
        title: 'set_jointracklogs',
        body: 'You need the **Manage Server** permission.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const arg = (args[0] || '').toLowerCase();

    if (!arg) {
      const current = extras.getJointrackLog(message.guild.id);
      const body = current
        ? `Current jointrack log channel: <#${current}> (\`${current}\`)\n\nUsage: +set_jointracklogs <#channel|off>`
        : 'No jointrack log channel set.\nUsage: +set_jointracklogs <#channel|off>';
      const c = buildContainer({
        title: 'set_jointracklogs',
        body,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (arg === 'off' || arg === 'disable') {
      extras.setJointrackLog(message.guild.id, null);
      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・Jointrack logs disabled',
        accentColor: 0x48ff00,
        body: 'Join-tracker logging is now disabled for this server.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const mentionedChannel = message.mentions.channels.first();
    const id = mentionedChannel ? mentionedChannel.id : (message.content.match(/\d{15,22}/) || [])[0];
    let ch = id && message.guild.channels.cache.get(id);
    if (ch && ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement) ch = null;

    if (!ch) {
      const c = buildContainer({
        title: 'set_jointracklogs',
        body: 'No jointrack log channel set.\nUsage: +set_jointracklogs <#channel|off>',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    extras.setJointrackLog(message.guild.id, ch.id);
    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Jointrack logs set',
      accentColor: 0x48ff00,
      body:
        `Join-tracker log channel: <#${ch.id}>\n` +
        `Every new member will be logged here with the same container layout as \`+jointracker\`.`,
      guildId: message.guild.id,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
