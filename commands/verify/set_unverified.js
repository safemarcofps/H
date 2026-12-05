'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const unverifiedStore = require('../../lib/unverifiedStore');

module.exports = {
  name: 'set_unverified',
  description: 'Manage the unverified role(s) removed when a member is verified via +vb/+vg. Usage: +set_unverified [add|remove|list|clear] [@role|role_id]',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_unverified', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !message.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !message.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_unverified', body: 'You need the **Manage Roles** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = (args[0] || '').toLowerCase();

    // +set_unverified / +set_unverified list
    if (!sub || sub === 'list') {
      const current = unverifiedStore.getForGuild(message.guild.id);
      const body = current.length
        ? `**Unverified roles (${current.length}):**\n${current.map((id, i) => `${i + 1}. <@&${id}> (\`${id}\`)`).join('\n')}\n\n` +
          `\`+set_unverified add @role\` — add\n\`+set_unverified remove @role\` — remove\n\`+set_unverified clear\` — remove all`
        : 'No unverified roles set.\n\nWhen a member gets verified via `+vb` or `+vg`, these roles will be removed.\n\n`+set_unverified add @role` — add a role';
      const c = buildContainer({ title: 'Unverified roles', body });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // +set_unverified clear
    if (['clear', 'off', 'disable', 'none'].includes(sub)) {
      const had = unverifiedStore.clearForGuild(message.guild.id);
      const c = buildContainer({
        title: 'set_unverified',
        body: had ? 'All unverified roles have been removed.' : 'No unverified roles were set.',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (!['add', 'remove'].includes(sub)) {
      const c = buildContainer({
        title: 'set_unverified',
        body: 'Unknown subcommand.\n\n`+set_unverified add @role` — add\n`+set_unverified remove @role` — remove\n`+set_unverified list` — show all\n`+set_unverified clear` — remove all',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // Resolve role from mention or ID
    const mentioned = message.mentions.roles.first();
    let role = mentioned;
    if (!role) {
      const idMatch = (args[1] || '').match(/\d{15,22}/);
      if (idMatch) role = message.guild.roles.cache.get(idMatch[0]);
    }

    if (!role) {
      const c = buildContainer({
        title: 'set_unverified',
        body: `Role not found.\n\n\`+set_unverified ${sub} @role\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // Remove
    if (sub === 'remove') {
      const ok = unverifiedStore.removeFromGuild(message.guild.id, role.id);
      const c = buildContainer({
        title: ok ? 'Unverified role removed' : 'No change',
        body: ok
          ? `<@&${role.id}> will no longer be removed on verify.`
          : `<@&${role.id}> was not in the unverified role list.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // Add
    const ok = unverifiedStore.addForGuild(message.guild.id, role.id);
    const all = unverifiedStore.getForGuild(message.guild.id);
    const c = buildContainer({
      title: ok ? 'Unverified role added' : 'Already set',
      body: ok
        ? `<@&${role.id}> will now be removed when a member is verified via \`+vb\` or \`+vg\`.\n\n**All unverified roles (${all.length}):**\n${all.map(id => `<@&${id}>`).join(', ')}`
        : `<@&${role.id}> is already in the unverified role list.`,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },

  data: new SlashCommandBuilder()
    .setName('set_unverified')
    .setDescription('Manage the unverified role(s) removed when a member is verified via /vb, /vg.')
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add an unverified role.')
        .addRoleOption((opt) => opt.setName('role').setDescription('Role to add').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove an unverified role.')
        .addRoleOption((opt) => opt.setName('role').setDescription('Role to remove').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List all unverified roles.'))
    .addSubcommand((sub) => sub.setName('clear').setDescription('Remove all unverified roles.')),

  async executeSlash(interaction) {
    if (!interaction.guild) {
      const c = buildContainer({ title: 'set_unverified', body: 'This command can only be used in a server.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && interaction.user.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !interaction.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !interaction.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_unverified', body: 'You need the **Manage Roles** permission to use this command.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const current = unverifiedStore.getForGuild(interaction.guild.id);
      const body = current.length
        ? `**Unverified roles (${current.length}):**\n${current.map((id, i) => `${i + 1}. <@&${id}> (\`${id}\`)`).join('\n')}`
        : 'No unverified roles set.\n\nWhen a member gets verified via `+vb` or `+vg`, these roles will be removed.';
      const c = buildContainer({ title: 'Unverified roles', body });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    if (sub === 'clear') {
      const had = unverifiedStore.clearForGuild(interaction.guild.id);
      const c = buildContainer({
        title: 'set_unverified',
        body: had ? 'All unverified roles have been removed.' : 'No unverified roles were set.',
      });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const role = interaction.options.getRole('role', true);

    if (sub === 'remove') {
      const ok = unverifiedStore.removeFromGuild(interaction.guild.id, role.id);
      const c = buildContainer({
        title: ok ? EMOJIS.vrs_verif + '・Unverified role removed' : EMOJIS.vrs_verif + '・No change',
        accentColor: ok ? 0x48ff00 : 0xffbc65,
        body: ok
          ? `<@&${role.id}> will no longer be removed on verify.`
          : `<@&${role.id}> was not in the unverified role list.`,
      });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // add
    const ok = unverifiedStore.addForGuild(interaction.guild.id, role.id);
    const all = unverifiedStore.getForGuild(interaction.guild.id);
    const c = buildContainer({
      title: ok ? EMOJIS.vrs_verif + '・Unverified role added' : EMOJIS.vrs_verif + '・Already set',
      accentColor: ok ? 0x48ff00 : 0xffbc65,
      body: ok
        ? `<@&${role.id}> will now be removed when a member is verified via \`+vb\` or \`+vg\`.\n\n**All unverified roles (${all.length}):**\n${all.map((id) => `<@&${id}>`).join(', ')}`
        : `<@&${role.id}> is already in the unverified role list.`,
    });
    return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
