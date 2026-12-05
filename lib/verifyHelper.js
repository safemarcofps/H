'use strict';
const EMOJIS = require('./emojis.json');
const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const extras = require('./extras');

async function ensureRole(guild, name, color) {
  let role = guild.roles.cache.find(r => r.name.toLowerCase() === name.toLowerCase());
  if (role) return role;
  return guild.roles.create({ name, color, reason: 'Auto-created by Herox verify system' });
}

function callerAllowed(message) {
  if (message.member.permissions.has(PermissionFlagsBits.ManageRoles)) return true;
  if (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) return true;
  if (extras.memberIsVerificator(message.guild.id, message.member)) return true;
  return false;
}

async function assign(message, args, roleName, color, label) {
  if (!callerAllowed(message)) {
    return message.reply({ embeds: [new EmbedBuilder().setColor(0xff5555).setDescription(EMOJIS.cross_mark + ' You need **Manage Roles** or a configured verificator role.')] });
  }
  const target = message.mentions.members.first() || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null));
  if (!target) return message.reply({ embeds: [new EmbedBuilder().setColor(0xff5555).setDescription(`${EMOJIS.cross_mark} Usage: \`+${label} @user\``)] });
  try {
    const role = await ensureRole(message.guild, roleName, color);
    if (target.roles.cache.has(role.id)) return message.reply({ embeds: [new EmbedBuilder().setColor(0xff5555).setDescription(`${EMOJIS.cross_mark} <@${target.id}> already has **${roleName}**.`)] });
    await target.roles.add(role, `Verified via +${label} by ${message.author.tag}`);

    try { extras.recordVerification(message.guild.id, target.id, message.author.id, roleName); } catch {}
    try { await require('./modLogger').log(message.guild, 'verify', { target, moderator: message.author, extra: { Role: roleName } }); } catch {}
    return message.reply({ embeds: [new EmbedBuilder().setColor(color).setDescription(`${EMOJIS.check_mark} <@${target.id}> verified as **${roleName}**`)] });
  } catch (e) {
    return message.reply({ embeds: [new EmbedBuilder().setColor(0xff5555).setDescription(`${EMOJIS.cross_mark} Failed: \`${e.message}\``)] });
  }
}

module.exports = { assign, ensureRole };
