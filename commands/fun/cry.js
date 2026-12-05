'use strict';

const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const tenor = require('../../lib/tenorGifs');

module.exports = {
  name: 'cry',
  description: 'Cry. A lot.',
  async execute(message) {
    const gif = await tenor.getRandom('cry');
    const c = buildContainer({
      title: 'Crying',
      body: `<@${message.author.id}> is crying...`,
      mediaUrl: gif || null,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
