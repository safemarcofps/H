'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const aliasStore = require('../../lib/aliasStore');
const access = require('../../lib/accessStore');

module.exports = {
  name: 'set_alias',
  description: 'Creates / removes a shortcut for an existing command. Usage: +set_alias <command> <alias>  |  +set_alias remove <alias>',
  async execute(message, args, client) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_alias', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isOwner = access.isOwner(message.author.id);
    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    const isAdmin = message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!isOwner && !isAdminEnv && !isAdmin) {
      const c = buildContainer({ title: 'set_alias', body: 'You need **Administrator** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const first  = (args[0] || '').toLowerCase().trim();
    const second = (args[1] || '').toLowerCase().trim();
    const prefix = access.getPrefix();

    if (first === 'remove' || first === 'rm' || first === 'delete' || first === 'del') {
      if (!second) {
        const c = buildContainer({
          title: 'set_alias',
          body: `Please provide the alias to remove.\n\n\`${prefix}set_alias remove <alias>\``,
        });
        return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
      }

      const existed = aliasStore.resolve(second);
      if (!existed) {
        const c = buildContainer({
          title: 'set_alias',
          body: `No alias named \`${second}\` exists.`,
        });
        return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
      }

      const ok = aliasStore.remove(second);
      if (!ok) {
        const c = buildContainer({ title: 'set_alias', body: 'Could not remove the alias.' });
        return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
      }

      const c = buildContainer({
        title: 'Alias removed',
        sectionText: `**Removed alias**: \`${prefix}${second}\`\n**Was running**: \`${prefix}${existed}\``,
        avatarUrl: client.user.displayAvatarURL({ size: 256, extension: 'png' }),
        body: [
          `**Moderator**: <@${message.author.id}>`,
          `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
          '',
          `\`${prefix}${second}\` no longer works as a shortcut.`,
        ].join('\n'),
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }

    const cmdName = first;
    const alias   = second;

    if (!cmdName || !alias) {
      const c = buildContainer({
        title: 'set_alias',
        body:
          'Please provide a command and an alias.\n\n' +
          `\`${prefix}set_alias <command> <alias>\`\n` +
          `\`${prefix}set_alias remove <alias>\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const target = client.commands.get(cmdName);
    if (!target) {
      const c = buildContainer({
        title: 'set_alias',
        body: `No command named \`${cmdName}\` exists.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (client.commands.get(alias)) {
      const c = buildContainer({
        title: 'set_alias',
        body: `\`${alias}\` is already a real command — pick a different alias.`,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const res = aliasStore.set(alias, cmdName);
    if (!res.ok) {
      const reason = res.reason === 'bad-alias'
        ? 'Alias must be 1-32 chars, only letters / numbers / `_` / `-`.'
        : 'Could not save the alias.';
      const c = buildContainer({ title: 'set_alias', body: reason });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Alias created',
      sectionText: `**Command**: \`${prefix}${cmdName}\`\n**Alias**: \`${prefix}${alias}\``,
      avatarUrl: client.user.displayAvatarURL({ size: 256, extension: 'png' }),
      accentColor: 0x48ff00,
      body: [
        `**Moderator**: <@${message.author.id}>`,
        `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
        '',
        `From now on, \`${prefix}${alias}\` will run \`${prefix}${cmdName}\`.`,
      ].join('\n'),
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
