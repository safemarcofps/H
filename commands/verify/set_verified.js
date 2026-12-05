'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const verifyStore = require('../../lib/verifyStore');

function resolveRole(message, arg) {
  const mentioned = message.mentions.roles.first();
  if (mentioned) return mentioned;
  const idMatch = (arg || '').match(/\d{15,22}/);
  if (idMatch) return message.guild.roles.cache.get(idMatch[0]);
  return null;
}

module.exports = {
  name: 'set_verified',
  description:
    'Set the role given by +vb (Verified) or +vg (Verified Female). Usage: +set_verified <@role|off> or +set_verified female <@role|off>',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_verified', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !message.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !message.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_verified', body: 'You need the **Manage Roles** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isFemale = (args[0] || '').toLowerCase() === 'female';
    const rest = isFemale ? args.slice(1) : args;
    const label = isFemale ? 'Verified Female' : 'Verified';
    const usage = isFemale ? '+set_verified female <@role|off>' : '+set_verified <@role|off>';

    // No target arg → show current
    if (!rest.length) {
      const cfg = verifyStore.getConfig(message.guild.id);
      const roleId = isFemale ? cfg.verifiedFemaleRole : cfg.verifiedRole;
      const body = roleId
        ? `**Current ${label} role:** <@&${roleId}> (\`${roleId}\`)\n\n\`${usage}\` — change\n\`${isFemale ? '+set_verified female off' : '+set_verified off'}\` — remove`
        : `No **${label}** role set.\n\nThis role is used by ${isFemale ? '\`+vg\`' : '\`+vb\`'} and is no longer auto-created — set it here first.\n\n\`${usage}\``;
      const c = buildContainer({ title: `${label} role`, body });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const sub = rest[0].toLowerCase();

    // +set_verified off / +set_verified female off
    if (['off', 'none', 'remove', 'clear'].includes(sub)) {
      if (isFemale) verifyStore.setVerifiedFemaleRole(message.guild.id, null);
      else verifyStore.setVerifiedRole(message.guild.id, null);
      const c = buildContainer({ title: 'set_verified', body: `**${label}** role has been removed. \`+${isFemale ? 'vg' : 'vb'}\` will stop working until it is set again.` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const role = resolveRole(message, sub);
    if (!role) {
      const c = buildContainer({ title: 'set_verified', body: `Role not found.\n\n\`${usage}\`` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.id === message.guild.id) {
      const c = buildContainer({ title: 'set_verified', body: 'You cannot use **@everyone** as a verification role.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.managed) {
      const c = buildContainer({ title: 'set_verified', body: `**${role.name}** is managed by an integration and cannot be assigned manually.` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      const c = buildContainer({ title: 'set_verified', body: 'I do not have the **Manage Roles** permission in this server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.position >= me.roles.highest.position) {
      const c = buildContainer({
        title: 'set_verified',
        body: `I cannot assign <@&${role.id}> because it is higher than or equal to my highest role. Move my role above it.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    if (isFemale) verifyStore.setVerifiedFemaleRole(message.guild.id, role.id);
    else verifyStore.setVerifiedRole(message.guild.id, role.id);

    const c = buildContainer({
      title: `${label} role set`,
      body: `<@&${role.id}> will now be given by \`+${isFemale ? 'vg' : 'vb'}\`.`,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },

  data: new SlashCommandBuilder()
    .setName('set_verified')
    .setDescription('Configure the Verified / Verified Female role given by /vb, /vg (+vb, +vg).')
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('Show the current verified role.')
        .addStringOption((opt) =>
          opt
            .setName('gender')
            .setDescription('Which role to view (default: Verified)')
            .addChoices({ name: 'Verified', value: 'male' }, { name: 'Verified Female', value: 'female' })
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set the verified role.')
        .addStringOption((opt) =>
          opt
            .setName('gender')
            .setDescription('Which role to set')
            .setRequired(true)
            .addChoices({ name: 'Verified', value: 'male' }, { name: 'Verified Female', value: 'female' })
        )
        .addRoleOption((opt) => opt.setName('role').setDescription('Role to assign').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove the verified role.')
        .addStringOption((opt) =>
          opt
            .setName('gender')
            .setDescription('Which role to remove')
            .setRequired(true)
            .addChoices({ name: 'Verified', value: 'male' }, { name: 'Verified Female', value: 'female' })
        )
    ),

  async executeSlash(interaction) {
    if (!interaction.guild) {
      const c = buildContainer({ title: 'set_verified', body: 'This command can only be used in a server.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && interaction.user.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !interaction.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !interaction.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_verified', body: 'You need the **Manage Roles** permission to use this command.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = interaction.options.getSubcommand();
    const isFemale = (interaction.options.getString('gender') || 'male') === 'female';
    const label = isFemale ? 'Verified Female' : 'Verified';

    if (sub === 'view') {
      const cfg = verifyStore.getConfig(interaction.guild.id);
      const roleId = isFemale ? cfg.verifiedFemaleRole : cfg.verifiedRole;
      const body = roleId
        ? `**Current ${label} role:** <@&${roleId}> (\`${roleId}\`)`
        : `No **${label}** role set.\n\nThis role is used by ${isFemale ? '\`+vg\`' : '\`+vb\`'} and is no longer auto-created — set it here first.`;
      const c = buildContainer({ title: `${label} role`, body });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    if (sub === 'remove') {
      if (isFemale) verifyStore.setVerifiedFemaleRole(interaction.guild.id, null);
      else verifyStore.setVerifiedRole(interaction.guild.id, null);
      const c = buildContainer({
        title: 'set_verified',
        body: `**${label}** role has been removed. \`+${isFemale ? 'vg' : 'vb'}\` will stop working until it is set again.`,
      });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // sub === 'set'
    const role = interaction.options.getRole('role', true);

    if (role.id === interaction.guild.id) {
      const c = buildContainer({ title: 'set_verified', body: 'You cannot use **@everyone** as a verification role.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.managed) {
      const c = buildContainer({ title: 'set_verified', body: `**${role.name}** is managed by an integration and cannot be assigned manually.` });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = interaction.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      const c = buildContainer({ title: 'set_verified', body: 'I do not have the **Manage Roles** permission in this server.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.position >= me.roles.highest.position) {
      const c = buildContainer({
        title: 'set_verified',
        body: `I cannot assign <@&${role.id}> because it is higher than or equal to my highest role. Move my role above it.`,
      });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    if (isFemale) verifyStore.setVerifiedFemaleRole(interaction.guild.id, role.id);
    else verifyStore.setVerifiedRole(interaction.guild.id, role.id);

    const c = buildContainer({
      title: `${EMOJIS.vrs_verif}・${label} role set`,
      accentColor: 0x48ff00,
      body: `<@&${role.id}> will now be given by \`+${isFemale ? 'vg' : 'vb'}\`.`,
    });
    return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
