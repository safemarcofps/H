'use strict';
const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'divorce',
  description: 'End your marriage.',
  async execute(message) {
    const partner = extras.divorce(message.guild.id, message.author.id);
    if (!partner) {
      const c = buildContainer({ title: 'divorce', body: 'You are not married.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const c = buildContainer({
      title: 'Divorced',
      body: `<@${message.author.id}> divorced <@${partner}>.`,
    });
    return message.channel.send({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
