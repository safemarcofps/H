'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'set_noprefix',
  description:
    'Enable/disable no-prefix usage SERVER-WIDE. Admin only to toggle, everyone can use commands without prefix when ON. Usage: +set_noprefix on|off|status',
  async execute(message, args) {
    if (!message.guild) return;

    const isOwnerEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    const isMgr = message.member.permissions.has(PermissionFlagsBits.ManageGuild);
    if (!isOwnerEnv && !isMgr) {
      const c = buildContainer({
        title: 'set_noprefix',
        body: 'You need **Manage Server** permission to change this setting.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = (args[0] || '').toLowerCase();
    if (sub === 'on' || sub === 'enable' || sub === 'true') {
      extras.setServerNoPrefix(message.guild.id, true);
      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・No-prefix · ENABLED',
        accentColor: 0x48ff00,
        body: `**Scope**: entire server\n**Moderator**: <@${message.author.id}>\n\nAll members can now run commands **without** a prefix in this server.`,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }
    if (sub === 'off' || sub === 'disable' || sub === 'false') {
      extras.setServerNoPrefix(message.guild.id, false);
      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・No-prefix · DISABLED',
        accentColor: 0x48ff00,
        body: `**Scope**: entire server\n**Moderator**: <@${message.author.id}>\n\nMembers must again use the prefix to run commands.`,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const on = extras.getServerNoPrefix(message.guild.id);
    const c = buildContainer({
      title: 'set_noprefix',
      body: `**Current state**: \`${on ? 'ON' : 'OFF'}\`\n\nUsage:\n\`+set_noprefix on\` — enable for the whole server\n\`+set_noprefix off\` — disable\n\`+set_noprefix status\` — show current state`,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  },
};
