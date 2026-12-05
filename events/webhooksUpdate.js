'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const extras = require('../lib/extras');

module.exports = {
 name: Events.WebhooksUpdate,
 async execute(channel) {
 try {
 const cfg = extras.getCfg(channel.guild.id);
 if (!cfg.antiwebhook) return;

 const hooks = await channel.fetchWebhooks();
 if (!hooks.size) return;

 let recent = new Map();
 try {
 const log = await channel.guild.fetchAuditLogs({ type: AuditLogEvent.WebhookCreate, limit: 10 });
 log.entries.forEach(e => recent.set(e.target?.id, e));
 } catch {}

 for (const [, hook] of hooks) {
 try {
 await hook.delete('Antiwebhook is enabled');
 const entry = recent.get(hook.id);
 if (entry?.executor && !entry.executor.bot) {
 const m = await channel.guild.members.fetch(entry.executor.id).catch(() => null);
 if (m && m.bannable) await m.ban({ reason: 'Antiwebhook · created webhook' }).catch(() => {});
 }
 } catch (e) {
 console.warn('[antiwebhook] failed:', e.message);
 }
 }
 } catch (e) {
 console.error('[antiwebhook event]', e);
 }
 },
};
