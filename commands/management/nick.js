'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

module.exports = {
  name: 'nick',
  description: "Change a user's nickname. Usage: +nick @user <new nick|reset>",
  async execute(message, args) {
    if (!message.member.permissions.has(PermissionFlagsBits.ManageNicknames)) {
      const c = buildContainer({ title: 'nick', body: 'You need the **Manage Nicknames** permission.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const target = message.mentions.members.first() || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null));
    if (!target) {
      const c = buildContainer({ title: 'nick', body: 'Mention a user or pass a user ID.\n\n`+nick @user <new nick|reset>`' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const oldNick = target.nickname || target.user.username;
    const rest = args.slice(1).join(' ').trim();
    const newNick = !rest || rest.toLowerCase() === 'reset' ? null : rest;
    try {
      await target.setNickname(newNick, `By ${message.author.tag}`);
      try { await require('../../lib/modLogger').log(message.guild, 'nick', { target, moderator: message.author, extra: { 'Old Nickname': oldNick, 'New Nickname': newNick || '_reset_' } }); } catch {}
      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・Nickname updated',
        sectionText: `**User**: <@${target.id}>\n**ID**: \`${target.id}\``,
        avatarUrl: target.user.displayAvatarURL({ size: 1024, extension: 'png' }),
        accentColor: 0x48ff00,
        body: [
          `**Old Nickname**: \`${oldNick}\``,
          `**New Nickname**: ${newNick ? `\`${newNick}\`` : '_reset_'}`,
          `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
        ].join('\n'),
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    } catch (e) {
      const c = buildContainer({ title: EMOJIS.vrs_reject + '・nick failed', accentColor: 0xff0000, body: `Could not change nickname for <@${target.id}>.\n\nError: \`${e.message}\`` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }
  },
};
