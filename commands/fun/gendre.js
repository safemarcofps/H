'use strict';

const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

const GENDERS = ['Male', 'Female', 'Non-binary', 'Genderfluid', 'Apache attack helicopter'];

module.exports = {
  name: 'gendre',
  description: "Guess someone's gender (fun)",
  async execute(message) {
    const target = message.mentions.members.first() || message.member;
    const g = GENDERS[Math.floor(Math.random() * GENDERS.length)];

    const c = buildContainer({
      title: 'Gender Guess',
      sectionText: `**User**: <@${target.id}>\n**ID**: \`${target.id}\``,
      avatarUrl: target.user.displayAvatarURL({ size: 1024, extension: 'png' }),
      body: `__<@${target.id}> is **${g}**__`,
    });
    return message.reply({
      components: [c],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
