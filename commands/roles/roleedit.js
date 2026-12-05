'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'roleedit',
  description: 'Edit a role: name, color, icon. Usage: +roleedit <@role|id> name|color|icon <value>',
  async execute(message, args) {
    if (!message.guild) return;
    const role = message.mentions.roles.first()
      || (args[0] && /^\d{15,22}$/.test(args[0]) && message.guild.roles.cache.get(args[0]));
    if (!role) {
      const c = buildContainer({ title: 'roleedit', body: 'Mention a role or provide ID.\n\n`+roleedit @role name <new name>`\n`+roleedit @role color #ff0000`\n`+roleedit @role icon <url|none>`', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const isAdmin = message.member.permissions.has(PermissionFlagsBits.ManageRoles);
    const isManager = extras.canManageRole(message.guild.id, message.author.id, role.id);
    if (!isAdmin && !isManager) {
      const c = buildContainer({ title: 'roleedit', body: 'You need **Manage Roles** or be set as role manager for this role.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const fieldIdx = args.findIndex(a => /^(name|color|colour|icon)$/i.test(a));
    if (fieldIdx === -1) {
      const c = buildContainer({ title: 'roleedit', body: 'Provide field: `name`, `color` or `icon`.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const field = args[fieldIdx].toLowerCase();
    const value = args.slice(fieldIdx + 1).join(' ').trim();
    if (!value) {
      const c = buildContainer({ title: 'roleedit', body: `Provide a value for \`${field}\`.`, guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    try {
      const patch = {};
      if (field === 'name') patch.name = value.slice(0, 100);
      else if (field === 'color' || field === 'colour') {
        const hex = value.replace('#', '');
        const n = /^[0-9a-fA-F]{6}$/.test(hex) ? parseInt(hex, 16) : parseInt(value, 10);
        if (!Number.isFinite(n)) throw new Error('invalid color');
        patch.color = n;
      } else if (field === 'icon') {
        if (value.toLowerCase() === 'none' || value.toLowerCase() === 'remove') patch.icon = null;
        else patch.icon = value;
      }
      await role.edit(patch, `roleedit by ${message.author.tag}`);
      try { await require('../../lib/modLogger').log(message.guild, 'roleedit', { target: message.guild.members.me?.user, moderator: message.author, extra: { Role: role.name, Field: field, Value: value } }); } catch {}
      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・Role updated',
        accentColor: 0x48ff00,
        body: `**Role**: <@&${role.id}>\n**Field**: \`${field}\`\n**Value**: \`${value}\`\n**Moderator**: <@${message.author.id}>\n**Time**: <t:${Math.floor(Date.now()/1000)}:F>`,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    } catch (e) {
      const c = buildContainer({ title: EMOJIS.vrs_reject + '・roleedit failed', accentColor: 0xff0000, body: `Error: \`${e.message}\``, guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
  },
};
