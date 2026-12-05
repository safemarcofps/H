'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

function fmt(timestamp) {
 return `<t:${Math.floor(timestamp / 1000)}:F>`;
}

module.exports = {
 name: 'userinfo',
 description: 'Detailed member info (Components V2)',
 async execute(message, args) {
   const member = message.mentions.members.first()
     || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null))
     || message.member;
   const user = member.user;
   const avatar = member.displayAvatarURL({ size: 256, extension: 'png' });
   const roles = member.roles.cache
     .filter(role => role.id !== message.guild.id)
     .sort((left, right) => right.position - left.position)
     .map(role => `<@&${role.id}>`)
     .slice(0, 20);
   const highestRole = member.roles.highest && member.roles.highest.id !== message.guild.id
     ? `<@&${member.roles.highest.id}>`
     : 'None';

   const container = buildContainer({
     title: `<@${user.id}>'s Profile`,
     sectionText: [
       `__**Username :**__ ${user.username}`,
       `__**ID :**__ \`${user.id}\``,
       `__**Bot :**__ ${user.bot ? 'Yes' : 'No'}`,
       `__**Account Created :**__ ${EMOJIS.timer} ${fmt(user.createdTimestamp)}`,
       `__**Joined Server :**__ ${EMOJIS.timer} ${member.joinedTimestamp ? fmt(member.joinedTimestamp) : 'Unknown'}`,
       `__**Highest Role :**__ ${highestRole}`,
       `__**Voice Channel :**__ ${member.voice?.channel?.name || '—'}`,
     ].join('\n'),
     avatarUrl: avatar,
     body: `**Roles :**\n${roles.length ? roles.join(' ') : '_No roles_'}`,
   });

   return message.channel.send({
     components: [container],
     flags: [MessageFlags.IsComponentsV2],
     allowedMentions: { parse: [] },
   });
 },
};
