'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const security = require('../../lib/securityStore');

function isAdmin(message) {
 if (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) return true;
 return message.member?.permissions.has(PermissionFlagsBits.Administrator);
}

module.exports = {
 name: 'antibots',
 description: 'Toggle Security · auto-kick any bot that joins this server. Usage: antibots <on|off|status>',
 async execute(message, args) {
 if (!message.guild) {
 const c = buildContainer({ title: 'antibots', body: 'This command can only be used in a server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (!isAdmin(message)) {
 const c = buildContainer({ title: 'antibots', body: 'You need **Administrator** permission to use this command.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const sub = (args[0] || 'status').toLowerCase();
 const cfg = security.getGuildConfig(message.guild.id);

 if (sub === 'on' || sub === 'enable') {
 security.setModule(message.guild.id, 'antibots', true);
 const c = buildContainer({
 title: EMOJIS.vrs_verif + '・Security · antibots',
 accentColor: 0x48ff00,
 body: '**ENABLED.** Any bot that joins this server will be **kicked instantly**.',
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (sub === 'off' || sub === 'disable') {
 security.setModule(message.guild.id, 'antibots', false);
 const c = buildContainer({ title: EMOJIS.vrs_verif + '・Security · antibots', accentColor: 0x48ff00, body: '**DISABLED.** Bots can now join freely.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const c = buildContainer({
 title: 'Security · antibots',
 body: `Status: ${cfg.antibots ? '**ON**' : '**OFF**'}\n\nUsage:\n\`+antibots on\` — enable\n\`+antibots off\` — disable\n\`+antibots status\` — show current state`,
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 },
};
