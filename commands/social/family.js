'use strict';
const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'family',
  description: 'Show your marriage / family chain. Usage: +family [@user]',
  async execute(message, args) {
    const target = message.mentions.members.first() || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null)) || message.member;
    const family = extras.getFamily(message.guild.id, target.id);
    if (family.length <= 1) {
      const c = buildContainer({ title: 'family', body: `<@${target.id}> has no family yet.` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }
    const list = family.map(id => `<@${id}>`).join(' · ');
    const c = buildContainer({
      title: `Family of ${target.user.tag}`,
      sectionText: `**Member**: <@${target.id}>`,
      avatarUrl: target.user.displayAvatarURL({ size: 256 }),
      body: list,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
