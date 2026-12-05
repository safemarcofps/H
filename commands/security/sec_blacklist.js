'use strict';

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const access = require('../../lib/accessStore');
const security = require('../../lib/securityStore');

function isAdmin(message) {
 if (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) return true;
 if (access.isOwner && access.isOwner(message.author.id)) return true;
 return message.member?.permissions.has(PermissionFlagsBits.Administrator);
}

function parseUserId(args, message) {
 const mentioned = message.mentions.users.first();
 if (mentioned) return mentioned.id;
 const m = args.join(' ').match(/\d{15,22}/);
 return m ? m[0] : null;
}

function reply(message, title, body) {
 const c = buildContainer({ title, body });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
}

module.exports = {
 name: 'sec_blacklist',
 description: 'Security blacklist – users punished on sight by Security. Usage: sec_blacklist <add|remove|list> [user]',
 async execute(message, args) {
 if (!isAdmin(message)) {
 return reply(message, 'sec_blacklist', 'You need **Administrator** permission to use this command.');
 }
 const sub = (args.shift() || 'list').toLowerCase();
 const rest = args;

 if (sub === 'add') {
 const id = parseUserId(rest, message);
 if (!id) return reply(message, 'sec_blacklist add', 'Usage: `+sec_blacklist add <@user|user_id>`');
 if (access.isOwner && access.isOwner(id)) {
 return reply(message, 'sec_blacklist add', 'You cannot security-blacklist the bot owner.');
 }
 const ok = security.addBlacklist(id);
 return reply(message, 'sec_blacklist add',
 ok ? `Added <@${id}> (\`${id}\`) to the **security blacklist**. Their next message will trigger punishment.`
 : `<@${id}> (\`${id}\`) is already on the security blacklist.`);
 }
 if (sub === 'remove' || sub === 'rm' || sub === 'del') {
 const id = parseUserId(rest, message);
 if (!id) return reply(message, 'sec_blacklist remove', 'Usage: `+sec_blacklist remove <@user|user_id>`');
 const ok = security.removeBlacklist(id);
 return reply(message, 'sec_blacklist remove',
 ok ? `Removed <@${id}> (\`${id}\`) from the security blacklist.`
 : `<@${id}> (\`${id}\`) was not on the security blacklist.`);
 }
 if (sub === 'list' || sub === 'ls' || sub === '') {
 const list = security.getBlacklist();
 const body = list.length
 ? list.map((id, i) => `\`${i + 1}.\` <@${id}> — \`${id}\``).join('\n')
 : '_The security blacklist is empty._';
 return reply(message, `Security blacklist (${list.length})`, body);
 }
 return reply(message, 'sec_blacklist',
 'Usage:\n`+sec_blacklist add <@user|user_id>`\n`+sec_blacklist remove <@user|user_id>`\n`+sec_blacklist list`');
 },
};
