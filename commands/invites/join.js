'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { joinVoiceChannel } = require('@discordjs/voice');
const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

module.exports = {
  name: 'join',
  description: 'Joins the voice channel you are currently in',
  async execute(message) {
    if (!message.guild) {
      const c = buildContainer({ title: 'join', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const voiceChannel = message.member?.voice?.channel;
    const botVoiceChannel = message.guild.members.me?.voice?.channel;

    if (!voiceChannel) {
      const c = buildContainer({ title: 'join', body: 'You need to be in a voice channel for me to join!' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (botVoiceChannel && botVoiceChannel.id === voiceChannel.id) {
      const c = buildContainer({ title: 'join', body: 'I am already in your voice channel!' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const permissions = voiceChannel.permissionsFor(message.client.user);
    if (!permissions.has(PermissionFlagsBits.Connect) || !permissions.has(PermissionFlagsBits.Speak)) {
      const c = buildContainer({ title: 'join', body: 'I do not have permissions to **connect** and **speak** in your voice channel!' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    try {
      joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: voiceChannel.guild.id,
        adapterCreator: voiceChannel.guild.voiceAdapterCreator,
      });

      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・Voice channel joined',
        sectionText: `**Channel**: ${voiceChannel.name}\n**ID**: \`${voiceChannel.id}\``,
        avatarUrl: message.guild.iconURL({ size: 256 }) || undefined,
        accentColor: 0x48ff00,
        body: `**Requested by**: <@${message.author.id}>\n**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.error('[join] error:', error);
      const c = buildContainer({
        title: EMOJIS.vrs_reject + '・join failed',
        accentColor: 0xff0000,
        body: `There was an error while trying to join the voice channel.\n\nError: \`${error.message}\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
  },
};
