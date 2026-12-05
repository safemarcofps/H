'use strict';

const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const tenor = require('../../lib/tenorGifs');

module.exports = {
  name: 'dance',
  description: 'Bust a move',
  async execute(message) {
    const gif = await tenor.getRandom('dance');
    const c = buildContainer({
      title: 'Dance',
      body: `<@${message.author.id}> is dancing!`,
      mediaUrl: gif || null,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
