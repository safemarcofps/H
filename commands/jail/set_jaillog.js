'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits, ChannelType } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const jailStore = require('../../lib/jailStore');

module.exports = {
 name: 'set_jaillog',
 description: 'Sets the log channel for jail/unjail actions. Usage: set_jaillog <#channel|channel_id>',
 async execute(message, args) {
 if (!message.guild) {
 const c = buildContainer({ title: 'set_jaillog', body: 'This command can only be used in a server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
 if (!isAdminEnv && !message.member.permissions.has(PermissionFlagsBits.Administrator)) {
 const c = buildContainer({ title: 'set_jaillog', body: 'You need **Administrator** permission to use this command.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const arg = args[0] || '';
 if (!arg) {
 const cfg = jailStore.getConfig(message.guild.id);
 const body = cfg.logChannel
 ? `Current jail-log channel: <#${cfg.logChannel}> (\`${cfg.logChannel}\`)\n\nUsage: \`+set_jaillog <#channel|channel_id>\``
 : 'No jail-log channel set.\n\nUsage: `+set_jaillog <#channel|channel_id>`';
 const c = buildContainer({ title: 'set_jaillog', body });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const channel =
 message.mentions.channels.first() ||
 message.guild.channels.cache.get((arg.match(/\d{15,22}/) || [])[0]);

 if (!channel || channel.type !== ChannelType.GuildText) {
 const c = buildContainer({ title: 'set_jaillog', body: 'Channel not found or not a text channel.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 jailStore.setLogChannel(message.guild.id, channel.id);
 const c = buildContainer({
 title: EMOJIS.vrs_verif + '・Jail log channel set',
 accentColor: 0x48ff00,
 body: `Jail / unjail actions will now be logged in <#${channel.id}>.`,
 });
 return message.reply({
 components: [c],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { parse: [] },
 });
 },
};
