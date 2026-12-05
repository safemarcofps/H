'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits, ChannelType, SlashCommandBuilder } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const modLogStore = require('../../lib/modLogStore');

module.exports = {
  name: 'set_verifylogs',
  description: 'Sets the log channel for +vb / +vg verifications. Usage: +set_verifylogs <#channel|off>',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !message.member.permissions.has(PermissionFlagsBits.Administrator) &&
      !message.member.permissions.has(PermissionFlagsBits.ManageGuild)
    ) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'You need the **Manage Server** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const arg = (args[0] || '').toLowerCase();

    if (!arg) {
      const current = modLogStore.getChannel(message.guild.id, 'verify');
      const body = current
        ? `Current verify-log channel: <#${current}> (\`${current}\`)\n\nUsage: \`+set_verifylogs <#channel|off>\``
        : 'No verify-log channel set.\n\nUsage: `+set_verifylogs <#channel|off>`';
      const c = buildContainer({ title: 'set_verifylogs', body });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (['off', 'none', 'disable', 'clear'].includes(arg)) {
      modLogStore.setChannel(message.guild.id, 'verify', null);
      const c = buildContainer({ title: 'set_verifylogs', body: 'Verify logging has been disabled for this server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const channel =
      message.mentions.channels.first() ||
      message.guild.channels.cache.get((args[0].match(/\d{15,22}/) || [])[0]);

    if (!channel || channel.type !== ChannelType.GuildText) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'Channel not found or not a text channel.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    modLogStore.setChannel(message.guild.id, 'verify', channel.id);
    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Verify log channel set',
      accentColor: 0x48ff00,
      body: `\`+vb\` / \`+vg\` verifications will now be logged in <#${channel.id}>.`,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },

  data: new SlashCommandBuilder()
    .setName('set_verifylogs')
    .setDescription('Sets the log channel for /vb, /vg (+vb, +vg) verifications.')
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Set the verify-log channel.')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Text channel for verify logs')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText)
        )
    )
    .addSubcommand((sub) => sub.setName('disable').setDescription('Disable verify logging.'))
    .addSubcommand((sub) => sub.setName('view').setDescription('Show the current verify-log channel.')),

  async executeSlash(interaction) {
    if (!interaction.guild) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'This command can only be used in a server.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && interaction.user.id === process.env.ADMIN_ID;
    if (
      !isAdminEnv &&
      !interaction.member.permissions.has(PermissionFlagsBits.Administrator) &&
      !interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)
    ) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'You need the **Manage Server** permission to use this command.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const current = modLogStore.getChannel(interaction.guild.id, 'verify');
      const body = current
        ? `Current verify-log channel: <#${current}> (\`${current}\`)`
        : 'No verify-log channel set.';
      const c = buildContainer({ title: 'set_verifylogs', body });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (sub === 'disable') {
      modLogStore.setChannel(interaction.guild.id, 'verify', null);
      const c = buildContainer({ title: 'set_verifylogs', body: 'Verify logging has been disabled for this server.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const channel = interaction.options.getChannel('channel', true);
    if (channel.type !== ChannelType.GuildText) {
      const c = buildContainer({ title: 'set_verifylogs', body: 'Please choose a text channel.' });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    modLogStore.setChannel(interaction.guild.id, 'verify', channel.id);
    const c = buildContainer({
      title: EMOJIS.vrs_verif + '・Verify log channel set',
      accentColor: 0x48ff00,
      body: `\`+vb\` / \`+vg\` verifications will now be logged in <#${channel.id}>.`,
    });
    return interaction.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
