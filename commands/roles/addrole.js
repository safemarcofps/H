'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

function resolveRole(message, raw) {
 if (!raw) return null;
 return (
 message.mentions.roles.first() ||
 message.guild.roles.cache.get((raw.match(/\d{15,22}/) || [])[0]) ||
 message.guild.roles.cache.find(r => r.name.toLowerCase() === raw.toLowerCase())
 );
}

async function resolveMember(message, raw, client) {
 if (!raw) return null;
 const mentioned = message.mentions.members?.first();
 if (mentioned) return mentioned;
 const idMatch = raw.match(/\d{15,22}/);
 if (!idMatch) return null;
 return message.guild.members.fetch(idMatch[0]).catch(() => null);
}

module.exports = {
 name: 'addrole',
 description: 'Gives a role to a member. Usage: addrole <@user|id> <@role|role_id|name>',
 async execute(message, args, client) {
 if (!message.guild) {
 const c = buildContainer({ title: 'addrole', body: 'This command can only be used in a server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
 if (!isAdminEnv && !message.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
 const c = buildContainer({ title: 'addrole', body: 'You need the **Manage Roles** permission to use this command.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
 const c = buildContainer({ title: 'addrole', body: 'I do not have the **Manage Roles** permission in this server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 if (args.length < 2) {
 const c = buildContainer({ title: 'addrole', body: 'Usage:\n`+addrole <@user|user_id> <@role|role_id|role_name>`' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 const member = await resolveMember(message, args[0], client);
 if (!member) {
 const c = buildContainer({ title: 'addrole', body: 'Could not find that member in this server.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 const role = resolveRole(message, args.slice(1).join(' '));
 if (!role) {
 const c = buildContainer({ title: 'addrole', body: 'Role not found. Mention the role, use its ID, or its exact name.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (role.id === message.guild.id) {
 const c = buildContainer({ title: 'addrole', body: 'You cannot assign the **@everyone** role.' });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 if (role.managed) {
 const c = buildContainer({ title: 'addrole', body: `**${role.name}** is managed by an integration and cannot be assigned.` });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 const me = message.guild.members.me;
 if (role.position >= me.roles.highest.position) {
 const c = buildContainer({ title: 'addrole', body: `<@&${role.id}> is above my highest role – I cannot assign it.` });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
 }
 if (message.member.id !== message.guild.ownerId && role.position >= message.member.roles.highest.position) {
 const c = buildContainer({ title: 'addrole', body: `<@&${role.id}> is at/above your highest role – you cannot assign it.` });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
 }
 if (member.roles.cache.has(role.id)) {
 const c = buildContainer({ title: 'addrole', body: `<@${member.id}> already has <@&${role.id}>.` });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
 }

 try {
 await member.roles.add(role, `Role added by ${message.author.tag}`);
 } catch (e) {
 const c = buildContainer({ title: EMOJIS.vrs_reject + '・addrole failed', accentColor: 0xff0000, body: `Could not give the role.\n\nError: \`${e.message}\`` });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }
 try { await require('../../lib/modLogger').log(message.guild, 'addrole', { target: member, moderator: message.author, extra: { Role: role.name, 'Audit Action': 25, 'Target ID': `\`${member.id}\`` } }); } catch {}

 const c = buildContainer({
 title: EMOJIS.vrs_verif + '・Role added',
 accentColor: 0x48ff00,
 body: `<@&${role.id}> has been given to <@${member.id}>.\n**Moderator**: <@${message.author.id}>`,
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
 },
};
