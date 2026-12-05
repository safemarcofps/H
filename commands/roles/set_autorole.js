'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const autoroleStore = require('../../lib/autoroleStore');

module.exports = {
  name: 'set_autorole',
  description: 'Manage autoroles given to every new member. Usage: set_autorole [add|remove|list|clear] [@role|role_id]',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_autorole', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !message.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !message.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_autorole', body: 'You need the **Manage Roles** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = (args[0] || '').toLowerCase();

    // +set_autorole / +set_autorole list
    if (!sub || sub === 'list') {
      const current = autoroleStore.getForGuild(message.guild.id);
      const body = current.length
        ? `**Autoroles (${current.length}):**\n${current.map((id, i) => `${i + 1}. <@&${id}> (\`${id}\`)`).join('\n')}\n\n` +
          `\`+set_autorole add @role\` — add a role\n\`+set_autorole remove @role\` — remove a role\n\`+set_autorole clear\` — remove all`
        : 'No autoroles set for this server.\n\n`+set_autorole add @role` — add a role';
      const c = buildContainer({ title: 'Autoroles', body });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // +set_autorole clear
    if (['clear', 'off', 'disable', 'none'].includes(sub)) {
      const had = autoroleStore.clearForGuild(message.guild.id);
      const c = buildContainer({
        title: 'set_autorole',
        body: had ? 'All autoroles have been removed for this server.' : 'No autoroles were set.',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // +set_autorole add / remove — need a role argument
    if (!['add', 'remove'].includes(sub)) {
      const c = buildContainer({
        title: 'set_autorole',
        body: 'Unknown subcommand.\n\n`+set_autorole add @role` — add\n`+set_autorole remove @role` — remove\n`+set_autorole list` — show all\n`+set_autorole clear` — remove all',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const mentioned = message.mentions.roles.first();
    let role = mentioned;
    if (!role) {
      const idMatch = (args[1] || '').match(/\d{15,22}/);
      if (idMatch) role = message.guild.roles.cache.get(idMatch[0]);
    }

    if (!role) {
      const c = buildContainer({
        title: 'set_autorole',
        body: `Role not found.\n\n\`+set_autorole ${sub} @role\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // Remove
    if (sub === 'remove') {
      const ok = autoroleStore.removeFromGuild(message.guild.id, role.id);
      const c = buildContainer({
        title: ok ? 'Autorole removed' : 'No change',
        body: ok
          ? `<@&${role.id}> will no longer be given to new members.`
          : `<@&${role.id}> was not in the autorole list.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // Add — validate first
    if (role.id === message.guild.id) {
      const c = buildContainer({ title: 'set_autorole', body: 'You cannot use the **@everyone** role as autorole.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.managed) {
      const c = buildContainer({
        title: 'set_autorole',
        body: `**${role.name}** is managed by an integration and cannot be assigned manually.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      const c = buildContainer({ title: 'set_autorole', body: 'I do not have the **Manage Roles** permission in this server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.position >= me.roles.highest.position) {
      const c = buildContainer({
        title: 'set_autorole',
        body: `I cannot assign <@&${role.id}> because it is higher than or equal to my highest role. Move my role above it.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const ok = autoroleStore.addForGuild(message.guild.id, role.id);
    const all = autoroleStore.getForGuild(message.guild.id);
    const c = buildContainer({
      title: ok ? EMOJIS.vrs_verif + '・Autorole added' : EMOJIS.vrs_verif + '・Already set',
      accentColor: ok ? 0x48ff00 : 0xffbc65,
      body: ok
        ? `New members will now receive <@&${role.id}>.\n\n**All autoroles (${all.length}):**\n${all.map(id => `<@&${id}>`).join(', ')}`
        : `<@&${role.id}> is already in the autorole list.`,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
