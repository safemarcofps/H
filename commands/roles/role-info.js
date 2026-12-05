'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { EmbedBuilder } = require('discord.js');

module.exports = {
 name: 'role-info',
 description: 'Show info about a role. Usage: +role-info <@role|id>',
 async execute(message, args) {
 const role = message.mentions.roles.first() || message.guild.roles.cache.get(args[0]) || message.guild.roles.cache.get((args.join(' ').match(/\d{15,22}/) || [])[0]);
 if (!role) return message.reply({ embeds: [new EmbedBuilder().setColor(0xff5555).setDescription(EMOJIS.cross_mark + ' Role not found.')] });
 const embed = new EmbedBuilder()
 .setTitle(`Role · ${role.name}`)
 .setColor(role.color || 0xa1a1a1)
 .addFields(
 { name: 'ID', value: role.id, inline: true },
 { name: 'Color', value: role.hexColor, inline: true },
 { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
 { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
 { name: 'Position', value: String(role.position), inline: true },
 { name: 'Members', value: String(role.members.size), inline: true },
 { name: 'Created', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:F>`, inline: false },
 );
 return message.reply({ embeds: [embed] });
 },
};
