'use strict';

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const access = require('../../lib/accessStore');

function isAllowed(message) {
 if (access.isOwner(message.author.id)) return true;
 if (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) return true;
 if (!message.member) return false;
 return message.member.permissions.has(PermissionFlagsBits.Administrator);
}

function reply(message, title, body) {
 const c = buildContainer({ title, body });
 return message.reply({
 components: [c],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { parse: [] },
 });
}

module.exports = {
 name: 'changeprefix',
 description: 'Change the bot prefix (Owner / Administrator only). Usage: changeprefix <new_prefix>',
 async execute(message, args) {
 if (!isAllowed(message)) {
 return reply(message, 'changeprefix', 'Only the bot **Owner** or a server **Administrator** can change the prefix.');
 }

 const newPrefix = (args[0] || '').trim();
 if (!newPrefix) {
 const current = access.getPrefix();
 return reply(
 message,
 'changeprefix',
 `Current prefix: \`${current}\`\n\nUsage: \`${current}changeprefix <new_prefix>\``
 );
 }

 if (newPrefix.length > 5) {
 return reply(message, 'changeprefix', 'Prefix is too long. Use **1 to 5** characters.');
 }
 if (/\s/.test(newPrefix)) {
 return reply(message, 'changeprefix', 'Prefix cannot contain whitespace.');
 }

 const old = access.getPrefix();
 access.setPrefix(newPrefix);
 return reply(
 message,
 'Prefix updated',
 `Prefix changed from \`${old}\` to \`${newPrefix}\`.\n\nTry it: \`${newPrefix}help\``
 );
 },
};
