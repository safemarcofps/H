'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'set_verificator',
  description:
    'Add/remove a role as verificator. Anyone with that role can use the verify commands. Usage: +set_verificator @role [add|remove]',
  async execute(message, args) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.ManageGuild);
    if (!isAdmin) {
      const c = buildContainer({
        title: 'set_verificator',
        body: 'You need **Manage Server** permission.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const role =
      message.mentions.roles.first() ||
      (args[0] && (await message.guild.roles.fetch((args[0].match(/\d{15,22}/) || [])[0]).catch(() => null)));

    if (!role) {
      const list = extras.getVerificatorRoles(message.guild.id);
      const c = buildContainer({
        title: 'Verificator roles',
        body: list.length
          ? list.map(id => `<@&${id}>`).join(', ')
          : '_None set._\n\n`+set_verificator @role` — add\n`+set_verificator @role remove` — remove',
        guildId: message.guild.id,
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }

    const mode = (args.find(a => /^(add|remove)$/i.test(a)) || 'add').toLowerCase();
    const ok = mode === 'add'
      ? extras.addVerificatorRole(message.guild.id, role.id)
      : extras.removeVerificatorRole(message.guild.id, role.id);

    const c = buildContainer({
      title: ok ? EMOJIS.vrs_verif + '・Verificator role updated' : EMOJIS.vrs_verif + '・No change',
      accentColor: ok ? 0x48ff00 : 0xffbc65,
      body: `**Role**: <@&${role.id}>\n**Mode**: \`${mode}\`\n**Moderator**: <@${message.author.id}>`,
      guildId: message.guild.id,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
