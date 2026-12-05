'use strict';

const {
 MessageFlags, PermissionFlagsBits,
} = require('discord.js');
const { buildContainer } = require('./v2');
const security = require('./securityStore');
const jailStore = require('./jailStore');

const RED = 0xffbc65;

async function punish(message, { module: moduleName, reason }) {
 const guild = message.guild;
 if (!guild) return;
 const member = message.member;
 if (!member) return;
 const me = guild.members.me;
 if (!me) return;

 if (message.deletable) {
 message.delete().catch(() => {});
 }

 const previousRoles = member.roles.cache
 .filter(r => r.id !== guild.id && !r.managed && r.position < me.roles.highest.position)
 .map(r => r.id);

 let strippedOk = false;
 if (me.permissions.has(PermissionFlagsBits.ManageRoles) && previousRoles.length) {
 try {
 await member.roles.remove(previousRoles, `Security violation (${moduleName})`);
 strippedOk = true;
 } catch (e) {
 console.error('[security] role strip failed:', e.message);
 }
 }

 const warnCount = security.addWarn(guild.id, member.id, `${moduleName}: ${reason}`);
 const maxWarns = security.MAX_WARNS;

 const willJail = warnCount >= maxWarns;
 const dmBody = [
 `**Server**: ${guild.name}`,
 `**Module**: \`${moduleName}\``,
 `**Reason**: ${reason}`,
 `**Warn**: \`${warnCount}/${maxWarns}\``,
 strippedOk ? `**Action**: All your roles were stripped.` : null,
 willJail
 ? `\nYou have reached the warn limit and will now be **jailed**.`
 : `\nIf you reach **${maxWarns}** warns you will be jailed.`,
 ].filter(Boolean).join('\n');

 try {
 const dm = buildContainer({
 title: `Security violation`,
 avatarUrl: guild.iconURL({ size: 256 }) || undefined,
 sectionText: guild.iconURL() ? `**Server**: ${guild.name}` : null,
 body: dmBody,
 });
 await member.user.send({ components: [dm], flags: [MessageFlags.IsComponentsV2] });
 } catch {  }

 if (willJail) {
 const cfg = jailStore.getConfig(guild.id);
 if (cfg.role) {
 const jailRole = await guild.roles.fetch(cfg.role).catch(() => null);
 if (jailRole && me.permissions.has(PermissionFlagsBits.ManageRoles)
 && jailRole.position < me.roles.highest.position) {
 try {
 await member.roles.set([jailRole.id], `Auto-jail: ${maxWarns} security warns`);
 jailStore.recordJail(guild.id, member.id, {
 previousRoles,
 jailedAt: new Date().toISOString(),
 jailedBy: me.id,
 reason: `Auto-jail after ${maxWarns} security warns`,
 });
 } catch (e) {
 console.error('[security] auto-jail failed:', e.message);
 }
 }
 }
 security.clearWarns(guild.id, member.id);
 }

 try {
 const c = buildContainer({
 title: `Security · ${moduleName}`,
 body: [
 `<@${member.id}> triggered the **${moduleName}** filter.`,
 `**Reason**: ${reason}`,
 `**Warns**: \`${willJail ? maxWarns : warnCount}/${maxWarns}\``,
 willJail ? `**Action**: roles stripped + **auto-jailed**.` : `**Action**: roles stripped + DM warn.`,
 ].join('\n'),
 });

 c.setAccentColor(RED);
 await message.channel.send({
 components: [c],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { parse: [] },
 });
 } catch {  }
}

module.exports = { punish };
