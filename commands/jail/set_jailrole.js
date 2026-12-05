'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const jailStore = require('../../lib/jailStore');

module.exports = {
  name: 'set_jailrole',
  description: 'Set the role that jailed members receive. Usage: +set_jailrole <@role|role_id>',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_jailrole', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !message.member.permissions.has(PermissionFlagsBits.ManageRoles) &&
      !message.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      const c = buildContainer({ title: 'set_jailrole', body: 'You need the **Manage Roles** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // No args → show current
    if (!args.length) {
      const cfg = jailStore.getConfig(message.guild.id);
      const body = cfg.role
        ? `**Current jail role:** <@&${cfg.role}> (\`${cfg.role}\`)\n\n\`+set_jailrole @role\` — change\n\`+set_jailrole off\` — remove`
        : 'No jail role set.\n\n`+set_jailrole @role` — set the role jailed members receive';
      const c = buildContainer({ title: 'Jail role', body });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const sub = args[0].toLowerCase();

    // +set_jailrole off
    if (['off', 'none', 'remove', 'clear'].includes(sub)) {
      jailStore.setRole(message.guild.id, null);
      const c = buildContainer({ title: 'set_jailrole', body: 'Jail role has been removed.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    // Resolve role
    const mentioned = message.mentions.roles.first();
    let role = mentioned;
    if (!role) {
      const idMatch = sub.match(/\d{15,22}/);
      if (idMatch) role = message.guild.roles.cache.get(idMatch[0]);
    }

    if (!role) {
      const c = buildContainer({ title: 'set_jailrole', body: 'Role not found.\n\n`+set_jailrole <@role|role_id>`' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.id === message.guild.id) {
      const c = buildContainer({ title: 'set_jailrole', body: 'You cannot use **@everyone** as the jail role.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.managed) {
      const c = buildContainer({ title: 'set_jailrole', body: `**${role.name}** is managed by an integration and cannot be assigned manually.` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      const c = buildContainer({ title: 'set_jailrole', body: 'I do not have the **Manage Roles** permission in this server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (role.position >= me.roles.highest.position) {
      const c = buildContainer({
        title: 'set_jailrole',
        body: `I cannot assign <@&${role.id}> because it is higher than or equal to my highest role. Move my role above it.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    jailStore.setRole(message.guild.id, role.id);

    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Jail role set',
      accentColor: 0x48ff00,
      body: `Jailed members will now receive <@&${role.id}>.\n\nUse \`+jail @user\` to jail someone.`,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};