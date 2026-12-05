'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const jailerStore = require('../../lib/jailerStore');

module.exports = {
  name: 'set_jailerrole',
  description: 'Set or view the jailer role (who can use +jail). Usage: +set_jailerrole [@role|role-id|add|remove|status]',
  async execute(message, args) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);

    if (!isAdmin) {
      const c = buildContainer({
        title: 'set_jailerrole',
        body: 'You need **Administrator** permission.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = (args[0] || '').toLowerCase();

    if (!args.length || sub === 'status') {
      const jailerRoles = jailerStore.getJailerRoles(message.guild.id);
      if (!jailerRoles || jailerRoles.length === 0) {
        const c = buildContainer({
          title: 'set_jailerrole — status',
          body: 'No jailer roles configured.\n\nUse `+set_jailerrole @role add` to add one.',
          guildId: message.guild.id,
        });
        return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
      }

      const roleList = jailerRoles
        .map(id => {
          const role = message.guild.roles.cache.get(id);
          return role ? `• <@&${role.id}>` : `• \`${id}\` (deleted)`;
        })
        .join('\n');

      const c = buildContainer({
        title: 'set_jailerrole — status',
        body: `**Jailer roles** (can use \`+jail\`):\n\n${roleList}\n\nUse \`+set_jailerrole @role add\` to add more.\nUse \`+set_jailerrole @role remove\` to remove.`,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const roleId = (message.content.match(/(\d{15,22})/g) || [])[0];
    if (!roleId) {
      const c = buildContainer({
        title: 'set_jailerrole',
        body: 'Please mention a role or provide a role ID.\n\n`+set_jailerrole @role add`\n`+set_jailerrole @role remove`',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const role = message.guild.roles.cache.get(roleId);
    if (!role) {
      const c = buildContainer({
        title: 'set_jailerrole',
        body: 'Role not found. Please provide a valid role.',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const action = args[1] || 'add';

    if (action.toLowerCase() === 'remove') {
      const removed = jailerStore.removeJailerRole(message.guild.id, role.id);
      const c = buildContainer({
        title: removed ? EMOJIS.vrs_verif + '・Jailer role removed' : EMOJIS.vrs_verif + '・Not a jailer role',
        accentColor: removed ? 0x48ff00 : 0xffbc65,
        body: removed
          ? `<@&${role.id}> can no longer use \`+jail\`.`
          : `<@&${role.id}> was not configured as a jailer role.`,
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    jailerStore.addJailerRole(message.guild.id, role.id);

    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Jailer role added',
      accentColor: 0x48ff00,
      body: `<@&${role.id}> can now use \`+jail\` to jail members.\n\nAnyone with this role can jail users even without Manage Roles permission.`,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
