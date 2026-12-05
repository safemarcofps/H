'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MessageFlags,
} = require('discord.js');

const { addCopyrightFooter } = require('../../lib/v2');

const EMO = EMOJIS.white_flag_rainbow;

module.exports = {
  name: 'howgay',
  description: 'How gay is someone? (just for fun)',
  async execute(message) {
    const target = message.mentions.members.first() || message.member;

    const p = Math.floor(Math.random() * 101);
    const filled = Math.round(p / 5);
    const bar = '█'.repeat(filled).padEnd(20, '░');
    const emojiRow = EMO.repeat(4);

    const container = new ContainerBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`## ${EMOJIS.white_flag_rainbow} ${target.user.username}・Gay Rate`)
      )
      .addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`\`${bar}\`  **${p}%**`)
      )
      .addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('__zamel ghir zamel wa5a ykoun 1%__')
      );

    addCopyrightFooter(container);

    return message.reply({
      components: [container],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
