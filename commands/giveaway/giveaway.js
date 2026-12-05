'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');

const DURATION_RE = /^(\d+)(s|m|h|d|w)$/i;
const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};
const MAX_DURATION = 30 * 24 * 60 * 60 * 1000;
const giveaways = new Map();

function parseDuration(value) {
  const match = String(value || '').match(DURATION_RE);
  if (!match) return null;

  const duration = Number(match[1]) * UNIT_MS[match[2].toLowerCase()];
  return duration > 0 && duration <= MAX_DURATION ? duration : null;
}

function formatDuration(duration) {
  const units = [
    ['w', UNIT_MS.w],
    ['d', UNIT_MS.d],
    ['h', UNIT_MS.h],
    ['m', UNIT_MS.m],
    ['s', UNIT_MS.s],
  ];
  const unit = units.find(([, size]) => duration >= size) || units.at(-1);
  return `${Math.floor(duration / unit[1])}${unit[0]}`;
}

function help(message) {
  return message.reply({
    content: 'Usage: `+giveaway <duration> <prize> [winner_count]`\nExample: `+giveaway 1d Nitro Gaming 10$ 1`',
    allowedMentions: { parse: [] },
  });
}

function chooseWinners(entrants, count, excludedIds = new Set()) {
  const pool = entrants.filter(user => !excludedIds.has(user.id));
  const winners = [];
  while (pool.length && winners.length < count) {
    const index = Math.floor(Math.random() * pool.length);
    winners.push(pool.splice(index, 1)[0]);
  }
  return winners;
}

async function reroll(message, args) {
  if (!message.guild) return;

  const isAdmin =
    (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
    message.member.permissions.has(PermissionFlagsBits.ManageGuild);
  if (!isAdmin) {
    return message.reply({
      content: 'You need the **Manage Server** permission to reroll a giveaway.',
      allowedMentions: { parse: [] },
    });
  }

  const giveawayId = args[0];
  const giveaway = giveaways.get(giveawayId);
  if (!giveaway || giveaway.guildId !== message.guild.id || !giveaway.ended) {
    return message.reply({
      content: 'Giveaway not found or it has not ended yet. Use the giveaway message ID: `+reroll <message_id>`',
      allowedMentions: { parse: [] },
    });
  }

  const winner = chooseWinners(giveaway.entrants, 1, giveaway.winnerIds);
  if (!winner.length) {
    return message.reply({ content: 'There are no eligible entrants left to reroll.', allowedMentions: { parse: [] } });
  }

  giveaway.winnerIds.add(winner[0].id);
  const winnerMention = `<@${winner[0].id}>`;
  const resultEmbed = new EmbedBuilder()
    .setColor(0xff73d1)
    .setTitle(EMOJIS.drink + ' __Giveaway・rerolled__')
    .setDescription(`**${giveaway.prize}**\n\nNew winner: ${winnerMention}`)
    .setFooter({ text: `Rerolled by ${message.author.tag}` });

  await giveaway.message.edit({ embeds: [resultEmbed] }).catch(() => {});
  return message.channel.send({
    content: `Congratulations, ${winnerMention}! You won the reroll for **${giveaway.prize}**!`,
    allowedMentions: { users: [winner[0].id] },
  });
}

module.exports = {
  name: 'giveaway',
  description: 'Start a reaction giveaway. Usage: +giveaway <duration> <prize> [winner_count]',

  async execute(message, args) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.ManageGuild);
    if (!isAdmin) {
      return message.reply({
        content: 'You need the **Manage Server** permission to start a giveaway.',
        allowedMentions: { parse: [] },
      });
    }

    const duration = parseDuration(args[0]);
    if (!duration || args.length < 2) return help(message);

    let winnerCount = 1;
    const lastArg = args.at(-1);
    if (/^\d+$/.test(lastArg)) {
      winnerCount = Number(lastArg);
      args = args.slice(0, -1);
    }
    if (winnerCount < 1 || winnerCount > 20 || args.length < 2) return help(message);

    const prize = args.slice(1).join(' ').trim();
    const endsAt = Date.now() + duration;
    const endTimestamp = Math.floor(endsAt / 1000);
    const entryEmoji = EMOJIS.star;
    const entryEmojiId = '1554207077424177297';

    const giveawayEmbed = new EmbedBuilder()
      .setColor(0xffd885)
      .setTitle(`${EMOJIS.custom_heart} __${message.guild.name}・Giveaway__`)
      .setDescription(
        `• **Prize:** ${prize}\n` +
        `• **Winner(s):** ${winnerCount}\n` +
        `• **Ends:** <t:${endTimestamp}:R>`
      )
      .setFooter({ text: `Hosted by ${message.author.tag}` });

    const giveawayMessage = await message.channel.send({
      embeds: [giveawayEmbed],
      allowedMentions: { parse: [] },
    });
    await giveawayMessage.react(entryEmoji);
    await message.delete().catch(() => {});

    giveaways.set(giveawayMessage.id, {
      message: giveawayMessage,
      guildId: message.guild.id,
      prize,
      entrants: [],
      winnerIds: new Set(),
      ended: false,
    });

    const collector = giveawayMessage.createReactionCollector({
      filter: (reaction, user) => reaction.emoji.id === entryEmojiId && !user.bot,
      time: duration,
    });

    collector.once('end', async () => {
      const reaction = giveawayMessage.reactions.cache.get(entryEmojiId);
      const users = reaction
        ? await reaction.users.fetch().catch(() => null)
        : null;
      const entrants = users ? [...users.values()].filter(user => !user.bot) : [];
      const giveaway = giveaways.get(giveawayMessage.id);
      if (giveaway) {
        giveaway.entrants = entrants;
        giveaway.ended = true;
      }
      const winners = chooseWinners(entrants, winnerCount);
      if (giveaway) winners.forEach(user => giveaway.winnerIds.add(user.id));

      const winnerText = winners.length
        ? winners.map(user => `<@${user.id}>`).join(', ')
        : 'No valid entries';
      const resultEmbed = new EmbedBuilder()
        .setColor(0xffb500)
        .setTitle(EMOJIS.drink + ' __Giveaway・ended__')
        .setDescription(`**${prize}**\n\nWinner(s): ${winnerText}`)
        .setFooter({ text: `Hosted by ${message.author.tag}` });

      await giveawayMessage.edit({ embeds: [resultEmbed] }).catch(() => {});
      await message.channel.send({
        content: winners.length
          ? `${EMOJIS.custom_heart} Congratulations ${winnerText}! You won **${prize}**!`
          : `The giveaway for **${prize}** ended with no valid entries.`,
        allowedMentions: { users: winners.map(user => user.id) },
      }).catch(() => {});
    });
  },

  reroll,
};