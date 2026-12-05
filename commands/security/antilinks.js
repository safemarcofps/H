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
 name: 'antilinks',
 description: 'Toggle Security · delete links/invites + harsh punishment. Usage: antilinks <on|off|status>',
 async execute(message, args) {
 if (!message.guild) {
 const c = buildContainer({ title: 'antilinks', body: 'This command can only be used in a server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (!isAdmin(message)) {
 const c = buildContainer({ title: 'antilinks', body: 'You need **Administrator** permission to use this command.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const sub = (args[0] || 'status').toLowerCase();
 const cfg = security.getGuildConfig(message.guild.id);

 if (sub === 'on' || sub === 'enable') {
 security.setModule(message.guild.id, 'antilinks', true);
 const c = buildContainer({
 title: EMOJIS.vrs_verif + '・Security · antilinks',
 accentColor: 0x48ff00,
 body: '**ENABLED.** Messages containing **Discord server invites** will be deleted, the sender will be stripped of all roles and warned. **4 warns = auto-jail.** _Normal links are ignored._',
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (sub === 'off' || sub === 'disable') {
 security.setModule(message.guild.id, 'antilinks', false);
 const c = buildContainer({ title: EMOJIS.vrs_verif + '・Security · antilinks', accentColor: 0x48ff00, body: '**DISABLED.** Discord invites are no longer being filtered.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const c = buildContainer({
 title: 'Security · antilinks',
 body: `Status: ${cfg.antilinks ? '**ON**' : '**OFF**'}\n\nFilters **Discord server invites only** (normal links are allowed).\n\nUsage:\n\`+antilinks on\` — enable\n\`+antilinks off\` — disable\n\`+antilinks status\` — show current state`,
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 },
};
