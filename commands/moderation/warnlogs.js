'use strict';
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize, MessageFlags } = require('discord.js');
const extras = require('../../lib/extras');
const { decorate, addCopyrightFooter, HEART, LMASI } = require('../../lib/v2');

const ACCENT = 0xffbc65;

module.exports = {
  name: 'warnlogs',
  description: 'Show all warnings for a member. Usage: +warnlogs [@user]',
  async execute(message, args) {
    const target = message.mentions.members.first()
      || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null))
      || message.member;
    const warns = extras.getWarns(message.guild.id, target.id);
    const lines = warns.length
      ? warns.map((w, i) => {
          const date = new Date(w.at).toLocaleString('en-GB');
          return `**#${i + 1}** \`${w.id}\` · <@${w.by}> · ${date}\n> ${w.reason}`;
        }).join('\n\n')
      : '_No warnings on record._';

    const container = new ContainerBuilder()
      .setAccentColor(ACCENT)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(decorate(`## Warnings for ${target.user.tag}`)),
        new TextDisplayBuilder().setContent(decorate(`Total: **${warns.length}**`)),
      )
      .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(decorate(lines)));

    addCopyrightFooter(container);

    return message.channel.send({
      components: [container],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
