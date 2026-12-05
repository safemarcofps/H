'use strict';
const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'topinvites',
  description: 'Show the top inviters of the server. Usage: +topinvites',
  async execute(message) {
    if (!message.guild) return;

    const counts = {};
    try {
      const invites = await message.guild.invites.fetch();
      invites.forEach(i => {
        if (!i.inviter) return;
        counts[i.inviter.id] = (counts[i.inviter.id] || 0) + (i.uses || 0);
      });
    } catch {  }
    const tracked = extras.getTopInvites(message.guild.id, 50);
    for (const t of tracked) {
      counts[t.uid] = Math.max(counts[t.uid] || 0, t.count);
    }
    const list = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const body = list.length
      ? list.map(([uid, n], i) => `**#${i + 1}** <@${uid}> · \`${n}\` invites`).join('\n')
      : '_No invite data yet._';
    const c = buildContainer({
      title: 'Top inviters',
      body,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
