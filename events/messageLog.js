'use strict';

const { Events } = require('discord.js');
const modLogger = require('../lib/modLogger');

module.exports = [
  {
    name: Events.MessageUpdate,
    async execute(oldMessage, newMessage) {
      if (!newMessage.guild || !newMessage.author || newMessage.author.bot) return;
      if (oldMessage.content === newMessage.content) return;

      await modLogger.log(newMessage.guild, 'edit', {
        target: newMessage.author,
        moderator: newMessage.author,
        extra: {
          Channel: `<#${newMessage.channel.id}>`,
          Message: `[Jump to message](${newMessage.url})`,
          Before: oldMessage.content || '_empty_',
          After: newMessage.content || '_empty_',
        },
      });
    },
  },
];
