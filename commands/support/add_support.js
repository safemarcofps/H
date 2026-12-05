'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'add_support',
  description:
    'Add (or remove) a role that can manage tickets. Usage: +add_support @role | +add_support remove @role | +add_support list',
  async execute(message, args) {
    if (!message.guild) return;
    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      const c = buildContainer({
        title: 'add_support',
        body: 'You need the **Manage Server** permission.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = (args[0] || '').toLowerCase();

    if (sub === 'list') {
      const cfg = extras.getTicketCfg(message.guild.id);
      const list = (cfg.supportRoles || [])
        .map(r => `<@&${r}>`).join('\n') || '_no support roles set yet_';
      const c = buildContainer({
        title: 'Support roles',
        body: list,
        guildId: message.guild.id,
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }

    const roleId =
      (message.mentions.roles.first() && message.mentions.roles.first().id) ||
      (message.content.match(/\d{15,22}/) || [])[0];

    if (!roleId || !message.guild.roles.cache.get(roleId)) {
      const c = buildContainer({
        title: 'add_support',
        body:
          'Provide a role.\n\n' +
          '`+add_support @role`\n' +
          '`+add_support remove @role`\n' +
          '`+add_support list`',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (sub === 'remove' || sub === 'rm' || sub === 'delete') {
      const ok = extras.removeSupportRole(message.guild.id, roleId);
      const c = buildContainer({
        title: ok ? EMOJIS.vrs_verif + '・Support role removed' : 'add_support',
        accentColor: ok ? 0x48ff00 : 0xffbc65,
        body: ok
          ? `<@&${roleId}> is no longer a ticket support role.`
          : `<@&${roleId}> was not in the support roles list.`,
        guildId: message.guild.id,
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }

    const ok = extras.addSupportRole(message.guild.id, roleId);
    const c = buildContainer({
      title: ok ? EMOJIS.vrs_verif + '・Support role added' : 'add_support',
      accentColor: ok ? 0x48ff00 : 0xffbc65,
      body: ok
        ? `<@&${roleId}> can now manage tickets and will be tagged when a ticket is opened.`
        : `<@&${roleId}> is already a support role.`,
      guildId: message.guild.id,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
