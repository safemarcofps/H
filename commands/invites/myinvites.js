'use strict';
const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'myinvites',
  description: 'Show how many users you have invited. Usage: +myinvites',
  async execute(message) {
    if (!message.guild) return;
    let live = 0;
    try {
      const invites = await message.guild.invites.fetch();
      live = invites.filter(i => i.inviter?.id === message.author.id).reduce((acc, i) => acc + (i.uses || 0), 0);
    } catch {  }
    const stored = extras.getInviteCount(message.guild.id, message.author.id);
    const count = Math.max(live, stored);
    const c = buildContainer({
      title: 'Your invites',
      sectionText: `**User**: <@${message.author.id}>`,
      avatarUrl: message.author.displayAvatarURL({ size: 512 }),
      body: `**Total joins via your invites**: \`${count}\`\n**Tracked**: \`${stored}\`\n**Live (Discord)**: \`${live}\``,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
