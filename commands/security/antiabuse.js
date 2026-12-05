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
 name: 'antiabuse',
 description: 'Toggle Security · block mass-mention / spam / slurs / caps. Usage: antiabuse <on|off|status>',
 async execute(message, args) {
 if (!message.guild) {
 const c = buildContainer({ title: 'antiabuse', body: 'This command can only be used in a server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (!isAdmin(message)) {
 const c = buildContainer({ title: 'antiabuse', body: 'You need **Administrator** permission to use this command.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const sub = (args[0] || 'status').toLowerCase();
 const cfg = security.getGuildConfig(message.guild.id);

 if (sub === 'on' || sub === 'enable') {
 security.setModule(message.guild.id, 'antiabuse', true);
 const c = buildContainer({
 title: EMOJIS.vrs_verif + '・Security · antiabuse',
 accentColor: 0x48ff00,
 body: '**ENABLED.** The bot will detect and punish:\n• Mass mentions (5+ targets)\n• Slurs / hate speech\n• Caps spam (≥70% uppercase)\n• Message spam (5 msgs / 5s)\n\nOffenders lose all roles + DM warn. **4 warns = auto-jail.**',
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (sub === 'off' || sub === 'disable') {
 security.setModule(message.guild.id, 'antiabuse', false);
 const c = buildContainer({ title: EMOJIS.vrs_verif + '・Security · antiabuse', accentColor: 0x48ff00, body: '**DISABLED.** Abuse detection is off.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const c = buildContainer({
 title: 'Security · antiabuse',
 body: `Status: ${cfg.antiabuse ? '**ON**' : '**OFF**'}\n\nUsage:\n\`+antiabuse on\` — enable\n\`+antiabuse off\` — disable\n\`+antiabuse status\` — show current state`,
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 },
};
